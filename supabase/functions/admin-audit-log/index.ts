import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://ramelano.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const allowedActions = new Set(["create", "update", "delete", "remove", "login", "logout", "sync", "export"]);
const encoder = new TextEncoder();

function corsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  const allowOrigin = allowedOrigins.has(origin) ? origin : "https://ramelano.github.io";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("cf-connecting-ip")?.trim() || null;
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function signature(value: string) {
  const secret = Deno.env.get("MARHLAB_AUDIT_SECRET");
  if (!secret) throw new Error("MARHLAB_AUDIT_SECRET yapılandırılmamış.");
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

async function createSession(username: string) {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ sub: username, exp: Date.now() + 8 * 60 * 60 * 1000 })));
  return `${payload}.${await signature(payload)}`;
}

async function validSession(req: Request) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const [payload, provided] = token.split(".");
  if (!payload || !provided) return false;
  const expected = await signature(payload);
  if (expected.length !== provided.length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) mismatch |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
  if (mismatch !== 0) return false;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return parsed.sub === (Deno.env.get("MARHLAB_ADMIN_USERNAME") || "marhlab-admin") && Number(parsed.exp) > Date.now();
  } catch {
    return false;
  }
}

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => !/password|pass|secret|token/i.test(key)).map(([key, item]) => [key, redact(item)]));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (!allowedOrigins.has(req.headers.get("origin") || "") && req.headers.get("origin")) return json(req, { error: "origin_not_allowed" }, 403);
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  try {
    const body = await req.json();
    const operation = String(body?.operation || "");
    const configuredUsername = Deno.env.get("MARHLAB_ADMIN_USERNAME") || "marhlab-admin";
    const configuredPassword = Deno.env.get("MARHLAB_ADMIN_PASSWORD");

    if (operation === "authenticate") {
      if (!configuredPassword || body.username !== configuredUsername || body.password !== configuredPassword) return json(req, { error: "invalid_admin_credentials" }, 401);
      return json(req, { ok: true, token: await createSession(configuredUsername), expires_in: 8 * 60 * 60 });
    }
    if (!(await validSession(req))) return json(req, { error: "admin_session_required" }, 401);

    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (operation === "list") {
      const limit = Math.min(Math.max(Number(body.limit) || 500, 1), 500);
      const { data, error } = await service.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(limit);
      if (error) return json(req, { error: "audit_read_failed", detail: error.message }, 500);
      return json(req, { ok: true, audits: data || [] });
    }
    if (operation === "write") {
      const audit = body?.audit;
      if (!audit?.idempotency_key || !allowedActions.has(String(audit.action))) return json(req, { error: "invalid_audit_payload" }, 400);
      const payload = {
        idempotency_key: audit.idempotency_key,
        actor: audit.actor || null,
        tenant_id: audit.tenant_id || null,
        action: audit.action,
        module: audit.module || null,
        record_id: audit.record_id || null,
        ip_address: clientIp(req),
        user_agent: req.headers.get("user-agent") || null,
        device_type: audit.device_type || null,
        source: "supabase-edge",
        details: audit.details || null,
        before_data: redact(audit.before_data),
        after_data: redact(audit.after_data),
        created_at: new Date().toISOString(),
      };
      const { data, error } = await service.from("audit_logs").upsert(payload, { onConflict: "idempotency_key" }).select("id,idempotency_key,created_at,ip_address").single();
      if (error) return json(req, { error: "audit_write_failed", detail: error.message }, 500);
      return json(req, { ok: true, audit: data });
    }
    return json(req, { error: "invalid_operation" }, 400);
  } catch (error) {
    return json(req, { error: "invalid_request", detail: error instanceof Error ? error.message : "unknown_error" }, 400);
  }
});
