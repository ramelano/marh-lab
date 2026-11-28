import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://ramelano.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const allowedActions = new Set(["create", "update", "delete", "remove", "login", "logout", "sync", "export"]);
const encoder = new TextEncoder();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const countryPattern = /^[A-Z0-9-]{2,3}$/;
const ipv4Pattern = /^(?:(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})\.){3}(?:25[0-5]|2[0-4][0-9]|1?[0-9]{1,2})$/;
const ipv6Pattern = /^[0-9a-f:]+$/i;

type SafeError = { code: string; status: number; detail: string };
type VisitRow = { visit_date: string; visitor_hash: string; page_path: string; device_type: string; location_country: string | null; location_city: string | null; created_at: string };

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
    return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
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

async function currentSessionEpoch(service: ReturnType<typeof serviceClient>) {
  const { data, error } = await service.from("admin_session_control").select("epoch").eq("id", true).single();
  if (error) throw dbFailure(error, "session_control");
  return Number(data?.epoch || 1);
}

async function createSession(username: string, service: ReturnType<typeof serviceClient>) {
  const epoch = await currentSessionEpoch(service);
  const payload = toBase64Url(encoder.encode(JSON.stringify({ sub: username, exp: Date.now() + 8 * 60 * 60 * 1000, epoch })));
  return `${payload}.${await signature(payload)}`;
}

async function validSession(req: Request, service: ReturnType<typeof serviceClient>) {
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
    return parsed.sub === env("MARHLAB_ADMIN_USERNAME", "marhlab-admin") && Number(parsed.exp) > Date.now() && Number(parsed.epoch) === await currentSessionEpoch(service);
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
  if (code === "42P01" || code === "PGRST205") {
    if (operation === "site_analytics" || operation === "track_visit") return fail("site_visits_table_missing", 500, "site_visits tablosu bulunamadı; admin-audit.sql migration çalıştırılmalı.");
    return fail("audit_table_missing", 500, "audit_logs tablosu bulunamadı; migration çalıştırılmalı.");
  }
  if (code === "42501") return fail("audit_permission_denied", 500, "Service-role erişim izni doğrulanamadı.");
  if (code === "23505") return fail("audit_idempotency_conflict", 409, "Audit idempotency_key çakışması; unique index yapılandırmasını kontrol edin.");
  if (code === "22P02") return fail("audit_invalid_value", 400, "Audit veya ziyaret kaydındaki UUID, tarih ya da başka bir alan biçimi geçersiz.");
  if (code === "23514") return fail("audit_action_invalid", 400, "Audit action değeri tablo CHECK kısıtıyla uyumlu değil.");
  console.error("admin-audit-log database failure", { operation, code, status: value?.status });
  return fail("audit_database_error", 500, "Audit veritabanı işlemi tamamlanamadı.");
}

function normalizedHeaderValue(value: string | null, maxLength: number) {
  if (!value) return null;
  let decoded = value.trim();
  try { decoded = decodeURIComponent(decoded); } catch { /* geçersiz kaçış karakteri ham içerikle saklanmaz */ }
  decoded = decoded.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return decoded ? decoded.slice(0, maxLength) : null;
}

function requestLocation(req: Request) {
  const rawCountry = (req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || "").trim().toUpperCase();
  const country = countryPattern.test(rawCountry) && rawCountry !== "XX" ? rawCountry : null;
  const city = normalizedHeaderValue(req.headers.get("cf-ipcity") || req.headers.get("x-vercel-ip-city"), 120);
  const region = normalizedHeaderValue(req.headers.get("cf-region") || req.headers.get("x-vercel-ip-country-region"), 120);
  return { country, city: city || region };
}

function isPublicIp(ip: string) {
  if (ipv4Pattern.test(ip)) {
    const parts = ip.split(".").map(Number);
    return !(parts[0] === 10 || parts[0] === 127 || parts[0] === 0 || (parts[0] === 169 && parts[1] === 254) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || parts[0] >= 224);
  }
  const normalized = ip.toLowerCase();
  return normalized !== "::1" && !normalized.startsWith("fe80:") && !normalized.startsWith("fc") && !normalized.startsWith("fd") && normalized !== "::";
}

async function resolveLocation(req: Request) {
  const location = requestLocation(req);
  if (location.country && location.city) return location;
  const ip = clientIp(req);
  if (!ip || !isPublicIp(ip)) return location;
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(2000), headers: { Accept: "application/json" } });
    if (!response.ok) return location;
    const result = await response.json();
    if (result?.success === false) return location;
    const rawCountry = String(result?.country_code || "").trim().toUpperCase();
    const country = location.country || (countryPattern.test(rawCountry) ? rawCountry : null);
    const city = location.city || normalizedHeaderValue(typeof result?.city === "string" ? result.city : null, 120);
    return { country, city };
  } catch {
    return location;
  }
}

async function dailyVisitorHash(visitorId: string, day: string) {
  const secret = env("MARHLAB_AUDIT_SECRET");
  if (!secret) throw fail("audit_secret_missing", 500, "Ziyaret hash anahtarı yapılandırılmamış.");
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`marhlab-site-visit:${day}:${visitorId}`)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function utcDate(date: Date) { return date.toISOString().slice(0, 10); }
function dateRange(days: number) {
  const today = new Date();
  const output: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    output.push(utcDate(date));
  }
  return output;
}

function increment(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) || 0) + 1);
}

function browserSummary(userAgent: string | null) {
  if (!userAgent) return null;
  if (/Edg\//i.test(userAgent)) return "Edge";
  if (/Firefox\//i.test(userAgent)) return "Firefox";
  if (/Chrome\//i.test(userAgent) && !/Chromium/i.test(userAgent)) return "Chrome";
  if (/Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)) return "Safari";
  return "Diğer tarayıcı";
}

async function countTenantRows(service: ReturnType<typeof serviceClient>, table: "customers" | "quotes", tenantId: string) {
  let result = await service.from(table).select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("is_deleted", false);
  if (result.error && /is_deleted|column/i.test(`${result.error.message || ""} ${result.error.code || ""}`)) {
    result = await service.from(table).select("id", { count: "exact", head: true }).eq("tenant_id", tenantId);
  }
  if (result.error) throw dbFailure(result.error, "tenant_summaries");
  return Number(result.count || 0);
}

async function buildTenantSummaries(service: ReturnType<typeof serviceClient>) {
  const tenantResult = await service.from("tenants").select("id,username,company_name,plan,expires_at,is_active,created_at").order("created_at", { ascending: false }).limit(500);
  if (tenantResult.error) throw dbFailure(tenantResult.error, "tenant_summaries");
  const tenants = tenantResult.data || [];
  let logs: any[];
  try {
    logs = await readAllRows<any>(service.from("audit_logs").select("id,tenant_id,record_id,actor,action,module,details,device_type,user_agent,created_at").in("action", ["login", "sync", "update", "create", "remove"]).order("created_at", { ascending: false }).order("id", { ascending: false }));
  } catch (error) { throw dbFailure(error, "tenant_summaries"); }
  const groups: Array<typeof tenants> = [];
  for (let index = 0; index < tenants.length; index += 12) groups.push(tenants.slice(index, index + 12));
  const summaries: Record<string, unknown>[] = [];
  for (const group of groups) {
    const rows = await Promise.all(group.map(async (tenant: any) => {
      const id = String(tenant.id);
      const username = String(tenant.username || "").toLowerCase();
      const associated = logs.filter((entry: any) => String(entry.tenant_id || "") === id || String(entry.record_id || "") === id || String(entry.record_id || "").toLowerCase() === username || String(entry.actor || "").toLowerCase() === username);
      const latest = (predicate: (entry: any) => boolean) => associated.find(predicate)?.created_at || null;
      const lastActivity = latest((entry: any) => ["update", "create", "remove"].includes(entry.action));
      const latestLogin = associated.find((entry: any) => entry.action === "login");
      const [customerCount, quoteCount] = await Promise.all([
        countTenantRows(service, "customers", id),
        countTenantRows(service, "quotes", id),
      ]);
      return {
        id,
        username: String(tenant.username || ""),
        companyName: String(tenant.company_name || tenant.username || "Firma"),
        plan: tenant.plan ? String(tenant.plan) : null,
        isActive: tenant.is_active !== false,
        expiresAt: tenant.expires_at ? String(tenant.expires_at) : null,
        createdAt: tenant.created_at ? String(tenant.created_at) : null,
        lastUpdatedAt: lastActivity || (tenant.created_at ? String(tenant.created_at) : null),
        lastLoginAt: latest((entry: any) => entry.action === "login"),
        lastSyncAt: latest((entry: any) => entry.action === "sync"),
        deviceSummary: latestLogin?.device_type ? String(latestLogin.device_type).slice(0, 80) : null,
        browserSummary: browserSummary(latestLogin?.user_agent || null),
        customerCount,
        quoteCount,
        recentActivity: associated.slice(0, 10).map((entry: any) => ({ action: String(entry.action || ""), module: entry.module ? String(entry.module) : null, details: entry.details ? String(entry.details).slice(0, 500) : null, createdAt: String(entry.created_at) })),
      };
    }));
    summaries.push(...rows);
  }
  return summaries;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && utcDate(date) === value;
}

async function readAllRows<T>(query: any): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await query.range(offset, offset + 999);
    if (error) throw error;
    const page = (data || []) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function buildSiteAnalytics(service: ReturnType<typeof serviceClient>, params: Record<string, unknown>) {
  const allTime = params.allTime === true;
  const days = Number(params.days) === 30 ? 30 : 7;
  let requestedStart: string | null = null;
  let requestedEnd: string | null = null;
  if (!allTime) {
    if (params.startDate !== undefined && !isIsoDate(params.startDate)) throw fail("invalid_analytics_range", 400, "Başlangıç tarihi YYYY-MM-DD biçiminde olmalıdır.");
    if (params.endDate !== undefined && !isIsoDate(params.endDate)) throw fail("invalid_analytics_range", 400, "Bitiş tarihi YYYY-MM-DD biçiminde olmalıdır.");
    const today = utcDate(new Date());
    const defaults = dateRange(days);
    requestedStart = (params.startDate as string | undefined) || defaults[0];
    requestedEnd = (params.endDate as string | undefined) || today;
    if (requestedStart > requestedEnd || requestedEnd > today) throw fail("invalid_analytics_range", 400, "Tarih aralığı geçersiz veya gelecekte.");
  }
  let visitsQuery: any = service.from("site_visits").select("visit_date,visitor_hash,page_path,device_type,location_country,location_city,created_at").order("visit_date", { ascending: true }).order("id", { ascending: true });
  let auditQuery: any = service.from("audit_logs").select("created_at,action").in("action", ["login", "logout", "create", "update", "delete", "remove", "sync", "export"]).order("created_at", { ascending: true }).order("id", { ascending: true });
  if (!allTime) {
    visitsQuery = visitsQuery.gte("visit_date", requestedStart).lte("visit_date", requestedEnd);
    auditQuery = auditQuery.gte("created_at", `${requestedStart}T00:00:00.000Z`).lte("created_at", `${requestedEnd}T23:59:59.999Z`);
  }
  let visits: VisitRow[];
  let auditRows: Array<{ created_at: string; action: string }>;
  try {
    [visits, auditRows] = await Promise.all([readAllRows<VisitRow>(visitsQuery), readAllRows<{ created_at: string; action: string }>(auditQuery)]);
  } catch (error) {
    throw dbFailure(error, "site_analytics");
  }
  const today = utcDate(new Date());
  const startDate = requestedStart || [...visits.map((item) => item.visit_date), ...auditRows.map((item) => utcDate(new Date(item.created_at)))].sort()[0] || today;
  const endDate = requestedEnd || today;
  const dates: string[] = [];
  for (let cursor = new Date(`${startDate}T00:00:00.000Z`), final = new Date(`${endDate}T00:00:00.000Z`); cursor <= final; cursor.setUTCDate(cursor.getUTCDate() + 1)) dates.push(utcDate(cursor));
  const operationsByDay = new Map<string, number>();
  for (const entry of auditRows) increment(operationsByDay, utcDate(new Date(entry.created_at)));
  const byDay = new Map<string, VisitRow[]>();
  visits.forEach((item) => { const list = byDay.get(item.visit_date) || []; list.push(item); byDay.set(item.visit_date, list); });
  const daily = dates.map((date) => {
    const dayVisits = byDay.get(date) || [];
    return { date, views: dayVisits.length, uniqueVisitors: new Set(dayVisits.map((item) => item.visitor_hash)).size, operations: operationsByDay.get(date) || 0 };
  });
  const countBy = (keyOf: (entry: VisitRow) => string | null) => {
    const map = new Map<string, number>();
    visits.forEach((entry) => { const key = keyOf(entry); if (key) increment(map, key); });
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 10);
  };
  const cities = new Map<string, { name: string; country: string | null; count: number }>();
  visits.forEach((entry) => {
    if (!entry.location_city) return;
    const key = `${entry.location_city}\u0000${entry.location_country || ""}`;
    const item = cities.get(key) || { name: entry.location_city, country: entry.location_country || null, count: 0 };
    item.count += 1; cities.set(key, item);
  });
  return {
    rangeDays: dates.length, startDate: allTime ? (visits.length ? startDate : null) : startDate, endDate: allTime ? (visits.length ? endDate : null) : endDate, allTime,
    totalViews: visits.length, uniqueVisitorDays: daily.reduce((total, day) => total + day.uniqueVisitors, 0), daily,
    devices: countBy((entry) => entry.device_type), countries: countBy((entry) => entry.location_country),
    cities: [...cities.values()].sort((a, b) => b.count - a.count).slice(0, 10),
  };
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
      return json(req, { ok: true, token: await createSession(configuredUsername, serviceClient()), expires_in: 8 * 60 * 60 });
    }

    if (operation === "track_visit") {
      const visitorId = validUuid(body.visitorId);
      const deviceType = ["Mobil", "Masaüstü", "Tablet"].includes(String(body.deviceType)) ? String(body.deviceType) : null;
      const rawPath = typeof body.path === "string" ? body.path : "";
      if (!visitorId || !deviceType || !rawPath.startsWith("/") || /[?#\u0000-\u001f]/.test(rawPath)) return json(req, { ok: false, error: "invalid_visit_payload" }, 400);
      const pagePath = rawPath.slice(0, 180);
      const visitDate = utcDate(new Date());
      const visitorHash = await dailyVisitorHash(visitorId, visitDate);
      const { country, city } = await resolveLocation(req);
      const service = serviceClient();
      const { error } = await service.from("site_visits").upsert({
        visit_date: visitDate,
        visitor_hash: visitorHash,
        page_path: pagePath,
        device_type: deviceType,
        location_country: country,
        location_city: city,
      }, { onConflict: "visit_date,visitor_hash,page_path", ignoreDuplicates: true });
      if (error) throw dbFailure(error, "track_visit");
      return json(req, { ok: true });
    }

    const service = serviceClient();
    if (!(await validSession(req, service))) return json(req, { ok: false, error: "admin_session_required", detail: "Geçerli admin audit oturumu gerekli." }, 401);
    if (operation === "list") {
      const requestedLimit = Number(body.limit);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 500) : 500;
      const { data, error } = await service.from("audit_logs").select("id,idempotency_key,actor,tenant_id,action,module,record_id,ip_address,user_agent,device_type,source,details,before_data,after_data,created_at").order("created_at", { ascending: false }).limit(limit);
      if (error) throw dbFailure(error, "list");
      return json(req, { ok: true, audits: data || [] });
    }

    if (operation === "site_analytics") {
      const analytics = await buildSiteAnalytics(service, body);
      return json(req, { ok: true, analytics });
    }

    if (operation === "tenant_summaries") {
      const tenants = await buildTenantSummaries(service);
      return json(req, { ok: true, tenants });
    }

    if (operation === "clear_audits") {
      const scope = body.scope === "older_than_30_days" ? "older_than_30_days" : body.scope === "all" ? "all" : null;
      if (!scope) return json(req, { ok: false, error: "invalid_clear_scope", detail: "Temizlik kapsamı geçersiz." }, 400);
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      let deletion: any = service.from("audit_logs").delete({ count: "exact" });
      if (scope === "older_than_30_days") deletion = deletion.lt("created_at", cutoff);
      else deletion = deletion.not("id", "is", null);
      const { count, error } = await deletion;
      if (error) throw dbFailure(error, "clear_audits");
      const audit = { idempotency_key: crypto.randomUUID(), actor: configuredUsername, tenant_id: null, action: "delete", module: "audit_logs", record_id: null, ip_address: null, user_agent: null, device_type: null, source: "supabase-edge", details: scope === "all" ? `Tüm denetim kayıtları temizlendi (${Number(count || 0)} kayıt).` : `30 günden eski denetim kayıtları temizlendi (${Number(count || 0)} kayıt).`, before_data: { deleted_count: Number(count || 0), scope, cutoff: scope === "older_than_30_days" ? cutoff : null }, after_data: { remaining_policy: scope }, created_at: new Date().toISOString() };
      const { error: auditError } = await service.from("audit_logs").insert(audit);
      if (auditError) throw dbFailure(auditError, "clear_audits");
      return json(req, { ok: true, deleted: Number(count || 0) });
    }

    if (operation === "revoke_sessions") {
      const { data: control, error: readError } = await service.from("admin_session_control").select("epoch").eq("id", true).single();
      if (readError) throw dbFailure(readError, "session_control");
      const beforeEpoch = Number(control?.epoch || 1);
      const nextEpoch = beforeEpoch + 1;
      const { error: auditError } = await service.from("audit_logs").insert({ idempotency_key: crypto.randomUUID(), actor: configuredUsername, action: "update", module: "authentication", record_id: null, tenant_id: null, ip_address: null, user_agent: null, device_type: null, source: "supabase-edge", details: "Yönetici tüm admin oturumlarını sonlandırdı.", before_data: { session_epoch: beforeEpoch }, after_data: { session_epoch: nextEpoch, revoked_all_sessions: true }, created_at: new Date().toISOString() });
      if (auditError) throw dbFailure(auditError, "revoke_sessions");
      const { error } = await service.from("admin_session_control").update({ epoch: nextEpoch, updated_at: new Date().toISOString() }).eq("id", true);
      if (error) throw dbFailure(error, "session_control");
      return json(req, { ok: true, revoked: true });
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

    return json(req, { ok: false, error: "invalid_operation", detail: "Desteklenmeyen operation." }, 400);
  } catch (error) {
    const safe = (error && typeof error === "object" && "code" in error && "status" in error && "detail" in error)
      ? error as SafeError
      : fail("audit_unhandled_error", 500, "Audit isteği işlenirken beklenmeyen bir sunucu hatası oluştu.");
    console.error("admin-audit-log request failure", { code: safe.code, status: safe.status });
    return json(req, { ok: false, error: safe.code, detail: safe.detail }, safe.status);
  }
});
