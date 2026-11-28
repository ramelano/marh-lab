import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://ramelano.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const allowedActions = new Set(["create", "update", "delete", "remove", "login", "logout", "sync", "export"]);
const encoder = new TextEncoder();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ipv4Pattern = /^(?:(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})\.){3}(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})$/;
const ipv6Pattern = /^[0-9a-f:]+$/i;

type SafeError = { code: string; status: number; detail: string };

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

function fail(code: string, status: number, detail: string): SafeError {
  return { code, status, detail };
}

function env(name: string, fallback?: string) {
  return Deno.env.get(name)?.trim() || fallback || "";
}

function serviceClient() {
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY");
  if (!url || !key) throw fail("service_config_missing", 500, "Supabase service erişimi yapılandırılmamış.");
  try {
    return createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  } catch {
    throw fail("service_client_invalid", 500, "Supabase service istemcisi başlatılamadı.");
  }
}

function clientIp(req: Request) {
  const candidates = [
    ...(req.headers.get("x-forwarded-for") || "").split(","),
    req.headers.get("cf-connecting-ip") || "",
  ].map((value) => value.trim()).filter(Boolean);
  return candidates.find((value) => ipv4Pattern.test(value) || (value.includes(":") && ipv6Pattern.test(value))) || null;
}

function validUuid(value: unknown) {
  return typeof value === "string" && uuidPattern.test(value) ? value : null;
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
  const secret = env("MARHLAB_AUDIT_SECRET");
  if (!secret) throw fail("audit_secret_missing", 500, "Audit session secret yapılandırılmamış.");
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

async function createSession(username: string) {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ sub: username, exp: Date.now() + 8 * 60 * 60 * 1000 })));
  return `${payload}.${await signature(payload)}`;
}

async function validSession(req: Request) {
  try {
    const header = req.headers.get("authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const [payload, provided] = token.split(".");
    if (!payload || !provided || provided.length > 256) return false;
    const expected = await signature(payload);
    if (expected.length !== provided.length) return false;
    let mismatch = 0;
    for (let index = 0; index < expected.length; index += 1) mismatch |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
    if (mismatch !== 0) return false;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    return parsed.sub === env("MARHLAB_ADMIN_USERNAME", "marhlab-admin") && Number(parsed.exp) > Date.now();
  } catch {
    return false;
  }
}

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([key]) => !/password|pass|secret|token/i.test(key))
    .map(([key, item]) => [key, redact(item)]));
}

function dbFailure(error: unknown, operation: string): SafeError {
  const value = error as { code?: string; status?: number; details?: string; hint?: string } | null;
  const code = String(value?.code || "database_error");
  if (code === "42P01" || code === "PGRST205") return fail("audit_table_missing", 500, "audit_logs tablosu bulunamadı; migration çalıştırılmalı.");
  if (code === "42501") return fail("audit_permission_denied", 500, "audit_logs erişimi service-role için yetkilendirilemedi.");
  if (code === "23505") return fail("audit_idempotency_conflict", 409, "idempotency_key çakışması; unique index ve upsert yapılandırmasını kontrol edin.");
  if (code === "22P02") return fail("audit_invalid_value", 400, "Audit kaydındaki UUID, IP veya başka bir alan biçimi geçersiz.");
  if (code === "23514") return fail("audit_action_invalid", 400, "Audit action değeri tablo CHECK kısıtıyla uyumlu değil.");
  console.error("admin-audit-log database failure", { operation, code, status: value?.status });
  return fail("audit_database_error", 500, "Audit veritabanı işlemi tamamlanamadı.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (!allowedOrigins.has(req.headers.get("origin") || "") && req.headers.get("origin")) return json(req, { ok: false, error: "origin_not_allowed" }, 403);
  if (req.method !== "POST") return json(req, { ok: false, error: "method_not_allowed" }, 405);

  try {
    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not_object");
      body = parsed as Record<string, unknown>;
    } catch {
      return json(req, { ok: false, error: "invalid_json", detail: "İstek gövdesi geçerli JSON olmalıdır." }, 400);
    }

    const operation = String(body.operation || "");
    const configuredUsername = env("MARHLAB_ADMIN_USERNAME", "marhlab-admin");
    const configuredPassword = env("MARHLAB_ADMIN_PASSWORD");

    if (operation === "authenticate") {
      if (!configuredPassword || body.username !== configuredUsername || body.password !== configuredPassword) return json(req, { ok: false, error: "invalid_admin_credentials", detail: "Admin kimlik bilgileri geçersiz." }, 401);
      return json(req, { ok: true, token: await createSession(configuredUsername), expires_in: 8 * 60 * 60 });
    }

    if (!(await validSession(req))) return json(req, { ok: false, error: "admin_session_required", detail: "Geçerli admin audit oturumu gerekli." }, 401);

    const service = serviceClient();
    if (operation === "list") {
      const requestedLimit = Number(body.limit);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 500) : 500;
      const { data, error } = await service.from("audit_logs").select("id,idempotency_key,actor,tenant_id,action,module,record_id,ip_address,user_agent,device_type,source,details,before_data,after_data,created_at").order("created_at", { ascending: false }).limit(limit);
      if (error) throw dbFailure(error, "list");
      return json(req, { ok: true, audits: data || [] });
    }

    if (operation === "write") {
      const audit = body.audit;
      if (!audit || typeof audit !== "object" || Array.isArray(audit)) return json(req, { ok: false, error: "invalid_audit_payload", detail: "audit nesnesi gerekli." }, 400);
      const input = audit as Record<string, unknown>;
      const idempotencyKey = validUuid(input.idempotency_key);
      const action = String(input.action || "");
      if (!idempotencyKey) return json(req, { ok: false, error: "invalid_idempotency_key", detail: "idempotency_key geçerli UUID olmalıdır." }, 400);
      if (!allowedActions.has(action)) return json(req, { ok: false, error: "invalid_audit_action", detail: "Audit action değeri desteklenmiyor." }, 400);
      const payload = {
        idempotency_key: idempotencyKey,
        actor: input.actor ? String(input.actor).slice(0, 160) : null,
        tenant_id: validUuid(input.tenant_id),
        action,
        module: input.module ? String(input.module).slice(0, 120) : null,
        record_id: input.record_id ? String(input.record_id).slice(0, 160) : null,
        ip_address: clientIp(req),
        user_agent: req.headers.get("user-agent")?.slice(0, 1000) || null,
        device_type: input.device_type ? String(input.device_type).slice(0, 120) : null,
        source: "supabase-edge",
        details: input.details ? String(input.details).slice(0, 4000) : null,
        before_data: redact(input.before_data) ?? null,
        after_data: redact(input.after_data) ?? null,
        created_at: new Date().toISOString(),
      };
      const { data, error } = await service.from("audit_logs").upsert(payload, { onConflict: "idempotency_key", ignoreDuplicates: false }).select("id,idempotency_key,created_at,ip_address").maybeSingle();
      if (error) throw dbFailure(error, "write");
      if (!data) throw fail("audit_write_empty", 500, "Audit kaydı yazıldı ancak veritabanı satırı döndürmedi.");
      return json(req, { ok: true, audit: data });
    }

    return json(req, { ok: false, error: "invalid_operation", detail: "operation list veya write olmalıdır." }, 400);
  } catch (error) {
    const safe = (error && typeof error === "object" && "code" in error && "status" in error && "detail" in error)
      ? error as SafeError
      : fail("audit_unhandled_error", 500, "Audit isteği işlenirken beklenmeyen bir sunucu hatası oluştu.");
    console.error("admin-audit-log request failure", { code: safe.code, status: safe.status });
    return json(req, { ok: false, error: safe.code, detail: safe.detail }, safe.status);
  }
});
