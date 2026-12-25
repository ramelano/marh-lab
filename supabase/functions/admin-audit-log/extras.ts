// MARH-LAB admin-audit-log: sales, security and legal operations.
// Every table used here is service-role only (RLS on, no anon/authenticated grants).
// deno-lint-ignore-file no-explicit-any

export type Ctx = {
  service: any;
  req: Request;
  json: (body: unknown, status?: number) => Response;
  fail: (code: string, status: number, detail: string) => { code: string; status: number; detail: string };
  dbFailure: (error: unknown, operation: string) => unknown;
  clientIp: () => string | null;
  clientKey: () => Promise<string>;
  rateLimit: (bucket: string, windowSeconds: number, max: number) => Promise<boolean>;
  location: () => { country: string | null; city: string | null };
  adminActor: string;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const usernamePattern = /^[a-z0-9._-]{3,40}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 24 * 60 * 60 * 1000;
export const RETENTION_DAYS = 180;
const LEGAL_DEFAULTS = { service_name: "MARH-LAB Software", controller_name: "", contact_email: "durmazdurmaz982@gmail.com", address: "", phone: "", kep: "", mersis: "" };

function uuid(value: unknown) { return typeof value === "string" && uuidPattern.test(value) ? value : null; }
function text(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}
function oneLine(value: unknown, max: number) { return text(value, max).replace(/\s+/g, " "); }
function money(value: unknown) { const n = Number(value); return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? Math.round(n * 100) / 100 : null; }
function isoDate(value: unknown) { return typeof value === "string" && datePattern.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z")) ? value : null; }
async function must<T>(ctx: Ctx, op: string, promise: PromiseLike<{ data: T; error: any }>) {
  const { data, error } = await promise;
  if (error) throw ctx.dbFailure(error, op);
  return data;
}

// ---- user agent (kept in sync with src/lib/user-agent.ts) ----
export function parseUserAgent(ua: string | null) {
  const value = ua || "";
  const device = /iPad|Tablet/i.test(value) ? "Tablet" : /Mobi|iPhone|Android/i.test(value) ? "Mobil" : value ? "Masaüstü" : "Bilinmiyor";
  const browser = /Edg\//.test(value) ? "Edge" : /OPR\//.test(value) ? "Opera" : /SamsungBrowser/.test(value) ? "Samsung Internet" : /Firefox\/|FxiOS/.test(value) ? "Firefox" : /CriOS|Chrome\//.test(value) ? "Chrome" : /Safari\//.test(value) ? "Safari" : value ? "Diğer" : "Bilinmiyor";
  const os = /iPhone|iPad|iPod/.test(value) ? "iOS" : /Android/.test(value) ? "Android" : /Windows/.test(value) ? "Windows" : /Mac OS X|Macintosh/.test(value) ? "macOS" : /Linux/.test(value) ? "Linux" : value ? "Diğer" : "Bilinmiyor";
  return { device, browser, os };
}

function loginRow(ctx: Ctx, tenantId: string | null, username: string, event: string) {
  const ua = ctx.req.headers.get("user-agent")?.slice(0, 400) || null;
  const { country, city } = ctx.location();
  return { tenant_id: tenantId, username: username.slice(0, 40), event, ip_address: ctx.clientIp(), country, city, user_agent: ua, ...parseUserAgent(ua) };
}

/** Opportunistic KVKK cleanup in case pg_cron is not available (runs on ~2% of writes). */
async function maybeRetention(ctx: Ctx) {
  if (Math.random() > 0.02) return;
  try { await ctx.service.rpc("marhlab_kvkk_retention"); } catch { /* pg_cron job is the primary path */ }
}

// ============================ public (no session) ============================
export async function handlePublic(op: string, body: Record<string, unknown>, ctx: Ctx): Promise<Response | null> {
  if (op === "legal_info") {
    if (!(await ctx.rateLimit("legal:" + (await ctx.clientKey()), 60, 60))) return ctx.json({ ok: true, legal: LEGAL_DEFAULTS, fallback: true });
    const { data, error } = await ctx.service.from("app_legal_settings").select("service_name,controller_name,contact_email,address,phone,kep,mersis").eq("id", true).maybeSingle();
    return ctx.json({ ok: true, legal: { ...LEGAL_DEFAULTS, ...(error || !data ? {} : data) }, fallback: Boolean(error || !data) });
  }

  if (op === "packages_public") {
    if (!(await ctx.rateLimit("public-packages:" + (await ctx.clientKey()), 60, 30))) return ctx.json({ ok: false, error: "rate_limited" }, 429);
    const { data, error } = await ctx.service.from("plan_packages")
      .select("id,name,description,price_label,monthly_price,yearly_price,currency,features,sort_order,is_active,is_custom")
      .eq("is_active", true).order("sort_order").limit(20);
    if (error) return ctx.json({ ok: false, error: "packages_unavailable" }, 503);
    return ctx.json({ ok: true, packages: data || [] });
  }

  if (op === "demo_request") {
    // Honeypot: bots fill the hidden "website" field. Pretend success, store nothing.
    if (text(body.website, 200)) return ctx.json({ ok: true });
    const who = await ctx.clientKey();
    if (!(await ctx.rateLimit("demo:" + who, 3600, 3)) || !(await ctx.rateLimit("demo-day:" + who, 86400, 8)) || !(await ctx.rateLimit("demo:global", 3600, 60))) {
      const response = ctx.json({ ok: false, error: "rate_limited", detail: "Çok fazla talep gönderildi; lütfen daha sonra tekrar deneyin veya WhatsApp'tan yazın." }, 429);
      response.headers.set("Retry-After", "3600");
      return response;
    }
    const name = oneLine(body.name, 120);
    const company = oneLine(body.company, 160);
    const phone = oneLine(body.phone, 30);
    const note = text(body.note, 1000);
    const digits = phone.replace(/\D/g, "");
    const errors: Record<string, string> = {};
    if (name.length < 2) errors.name = "Ad soyad gerekli.";
    if (company.length < 2) errors.company = "Firma adı gerekli.";
    if (!/^[+0-9 ()-]{7,30}$/.test(phone) || digits.length < 10 || digits.length > 13) errors.phone = "Geçerli bir telefon numarası girin.";
    if (body.kvkk !== true) errors.kvkk = "KVKK aydınlatma metnini onaylayın.";
    if (Object.keys(errors).length) return ctx.json({ ok: false, error: "invalid_demo_request", detail: "Formu kontrol edin.", fields: errors }, 400);
    const ua = ctx.req.headers.get("user-agent")?.slice(0, 400) || null;
    await must(ctx, "demo_request", ctx.service.from("demo_requests").insert({ name, company, phone, note, kvkk_consent: true, kvkk_version: oneLine(body.kvkk_version, 40) || null, ip_hash: who, user_agent: ua }));
    await maybeRetention(ctx);
    return ctx.json({ ok: true });
  }

  if (op === "login_failed") {
    // Reported by the login screen after Supabase Auth rejects a password.
    // Unauthenticated by nature, so it is rate limited and never trusted for anything but display.
    const username = oneLine(body.username, 40).toLowerCase();
    if (!usernamePattern.test(username)) return ctx.json({ ok: true });
    if (!(await ctx.rateLimit("lf:" + (await ctx.clientKey()), 900, 20)) || !(await ctx.rateLimit("lf:global", 900, 300))) return ctx.json({ ok: true, throttled: true });
    const tenant = await must<any>(ctx, "login_failed", ctx.service.from("tenants").select("id").eq("username", username).maybeSingle());
    if (!tenant) return ctx.json({ ok: true });
    await must(ctx, "login_failed", ctx.service.from("tenant_login_events").insert(loginRow(ctx, tenant.id, username, "login_failed")));
    await maybeRetention(ctx);
    return ctx.json({ ok: true });
  }
  return null;
}

// ============================ member (Supabase Auth JWT) ============================
async function memberFromJwt(ctx: Ctx) {
  const header = ctx.req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.split(".").length !== 3) return null;
  const { data, error } = await ctx.service.auth.getUser(token);
  const user = data?.user;
  if (error || !user) return null;
  const tenantId = uuid(user.app_metadata?.tenant_id);
  if (!tenantId) return null;
  const tenant = await must<any>(ctx, "member_auth", ctx.service.from("tenants").select("id,username,auth_user_id,is_active").eq("id", tenantId).maybeSingle());
  if (!tenant || tenant.auth_user_id !== user.id) return null;
  return { tenantId, userId: user.id as string, username: String(tenant.username || ""), active: tenant.is_active !== false };
}

export async function handleMember(op: string, body: Record<string, unknown>, ctx: Ctx): Promise<Response | null> {
  if (!op.startsWith("member_")) return null;
  const member = await memberFromJwt(ctx);
  if (!member) return ctx.json({ ok: false, error: "member_session_required", detail: "Firma oturumu gerekli." }, 401);

  if (op === "member_event") {
    const event = String(body.event || "");
    if (!["login_success", "session_resume", "logout"].includes(event)) return ctx.json({ ok: false, error: "invalid_event" }, 400);
    if (!(await ctx.rateLimit("me:" + member.tenantId, 600, 30))) return ctx.json({ ok: true, throttled: true });
    const row = loginRow(ctx, member.tenantId, member.username, event);
    if (event === "session_resume") {
      // One resume per IP + browser every 6 hours is enough for the history.
      const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
      const recent = await must<any[]>(ctx, "member_event", ctx.service.from("tenant_login_events").select("id").eq("tenant_id", member.tenantId).in("event", ["login_success", "session_resume"]).eq("ip_address", row.ip_address ?? "").eq("user_agent", row.user_agent ?? "").gte("created_at", since).limit(1));
      if (recent?.length) return ctx.json({ ok: true, deduped: true });
    }
    await must(ctx, "member_event", ctx.service.from("tenant_login_events").insert(row));
    await maybeRetention(ctx);
    return ctx.json({ ok: true });
  }

  if (op === "member_bootstrap") {
    const now = new Date().toISOString();
    const [consents, announcements, targets, dismissals] = await Promise.all([
      must<any[]>(ctx, "member_bootstrap", ctx.service.from("tenant_consents").select("document,version,accepted_at").eq("tenant_id", member.tenantId).order("accepted_at", { ascending: false }).limit(20)),
      must<any[]>(ctx, "member_bootstrap", ctx.service.from("announcements").select("id,title,body,level,target_all,expires_at,created_at").eq("is_active", true).order("created_at", { ascending: false }).limit(30)),
      must<any[]>(ctx, "member_bootstrap", ctx.service.from("announcement_targets").select("announcement_id").eq("tenant_id", member.tenantId)),
      must<any[]>(ctx, "member_bootstrap", ctx.service.from("announcement_dismissals").select("announcement_id").eq("tenant_id", member.tenantId)),
    ]);
    const targeted = new Set((targets || []).map((row: any) => row.announcement_id));
    const dismissed = new Set((dismissals || []).map((row: any) => row.announcement_id));
    const visible = (announcements || []).filter((row: any) => (row.target_all || targeted.has(row.id)) && !dismissed.has(row.id) && (!row.expires_at || row.expires_at > now))
      .map(({ id, title, body: content, level, created_at }: any) => ({ id, title, body: content, level, created_at }));
    const terms = (consents || []).find((row: any) => row.document === "terms") || null;
    return ctx.json({ ok: true, consent: terms ? { version: terms.version, accepted_at: terms.accepted_at } : null, consents: consents || [], announcements: visible });
  }

  if (op === "member_accept_terms") {
    const version = oneLine(body.version, 40);
    if (!/^[0-9A-Za-z._-]{1,40}$/.test(version)) return ctx.json({ ok: false, error: "invalid_version" }, 400);
    const ua = ctx.req.headers.get("user-agent")?.slice(0, 400) || null;
    const rows = ["terms", "kvkk"].map((document) => ({ tenant_id: member.tenantId, auth_user_id: member.userId, document, version, ip_address: ctx.clientIp(), user_agent: ua, accepted_at: new Date().toISOString() }));
    await must(ctx, "member_accept_terms", ctx.service.from("tenant_consents").upsert(rows, { onConflict: "tenant_id,document,version", ignoreDuplicates: true }));
    return ctx.json({ ok: true, version });
  }

  if (op === "member_dismiss_announcement") {
    const id = uuid(body.id);
    if (!id) return ctx.json({ ok: false, error: "invalid_id" }, 400);
    await must(ctx, "member_dismiss", ctx.service.from("announcement_dismissals").upsert({ announcement_id: id, tenant_id: member.tenantId }, { onConflict: "announcement_id,tenant_id", ignoreDuplicates: true }));
    return ctx.json({ ok: true });
  }
  return ctx.json({ ok: false, error: "invalid_operation" }, 400);
}

// ============================ starter template ============================
export async function applyStarterTemplate(service: any, tenantId: string) {
  const existing = await service.from("tenant_settings").select("tenant_id").eq("tenant_id", tenantId).maybeSingle();
  if (existing.error || existing.data) return false;
  const settings = {
    tenant_id: tenantId,
    tagline: "ÖRNEK AYARLAR · Lütfen firmanıza göre düzenleyin",
    order_prefix: "TKL",
    next_order_number: 1,
    aluminum_kg_price: 450,
    default_profit_margin: 35,
    vat_rate: 20,
    daily_allowance: 1500,
    watermark_text: "ÖRNEK",
    city_tariffs: [
      { city: "Merkez (örnek fiyat)", unitPrice: 13300, travel: 0 },
      { city: "İlçe (örnek fiyat)", unitPrice: 13800, travel: 750 },
      { city: "Şehir dışı (örnek fiyat)", unitPrice: 14500, travel: 2500 },
    ],
    updated_at: new Date().toISOString(),
  };
  const inserted = await service.from("tenant_settings").insert(settings);
  if (inserted.error) return false;
  await service.from("customers").insert({ id: crypto.randomUUID(), tenant_id: tenantId, name: "Örnek Müşteri (silebilirsiniz)", phone: "", city: "", address: "", notes: "Başlangıç şablonu ile eklendi; dilediğiniz zaman silebilir veya düzenleyebilirsiniz.", is_deleted: false, updated_at: new Date().toISOString() });
  return true;
}

// ============================ admin (session already validated) ============================
function weekKey(date: Date) {
  const day = (date.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day));
  return monday.toISOString().slice(0, 10);
}

const FEATURE_KEYS = ["quotes", "customers", "pdf_share", "cut_list", "branding", "data_export", "finance", "priority_support"];
async function auditAdmin(ctx: Ctx, details: string, module: string, tenantId: string | null, extra: Record<string, unknown> = {}) {
  await ctx.service.from("audit_logs").insert({ idempotency_key: crypto.randomUUID(), actor: ctx.adminActor, tenant_id: tenantId, action: "update", module, record_id: tenantId, ip_address: ctx.clientIp(), user_agent: ctx.req.headers.get("user-agent")?.slice(0, 400) || null, device_type: null, source: "supabase-edge", details, before_data: null, after_data: extra, created_at: new Date().toISOString() });
}

export async function handleAdmin(op: string, body: Record<string, unknown>, ctx: Ctx): Promise<Response | null> {
  const s = ctx.service;

  if (op === "legal_settings_get") {
    const data = await must<any>(ctx, "legal_get", s.from("app_legal_settings").select("service_name,controller_name,contact_email,address,phone,kep,mersis,updated_at").eq("id", true).maybeSingle());
    return ctx.json({ ok: true, legal: { ...LEGAL_DEFAULTS, ...(data || {}) } });
  }
  if (op === "legal_settings_set") {
    const input = (body.legal || {}) as Record<string, unknown>;
    const email = oneLine(input.contact_email, 160);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ctx.json({ ok: false, error: "invalid_email", detail: "Geçerli bir e-posta girin." }, 400);
    const row = { id: true, service_name: oneLine(input.service_name, 120) || LEGAL_DEFAULTS.service_name, controller_name: oneLine(input.controller_name, 200), contact_email: email, address: text(input.address, 400), phone: oneLine(input.phone, 40), kep: oneLine(input.kep, 160), mersis: oneLine(input.mersis, 40), updated_at: new Date().toISOString() };
    await must(ctx, "legal_set", s.from("app_legal_settings").upsert(row, { onConflict: "id" }));
    await auditAdmin(ctx, "Yasal bilgiler (veri sorumlusu / iletişim) güncellendi.", "legal", null);
    return ctx.json({ ok: true, legal: row });
  }

  if (op === "tenant_branding_set") {
    const tenantId = uuid(body.tenant_id);
    if (!tenantId) return ctx.json({ ok: false, error: "invalid_tenant_id" }, 400);
    const color = oneLine(body.brand_color, 7);
    const preset = oneLine(body.accent_preset, 40);
    const logo = oneLine(body.logo_url, 1000);
    if (color && !/^#[0-9a-f]{6}$/i.test(color)) return ctx.json({ ok: false, error: "invalid_color", detail: "Renk #RRGGBB biçiminde olmalı." }, 400);
    if (preset && !/^[a-z0-9-]{1,40}$/.test(preset)) return ctx.json({ ok: false, error: "invalid_preset" }, 400);
    if (logo && !/^https:\/\//i.test(logo)) return ctx.json({ ok: false, error: "invalid_logo", detail: "Logo adresi https:// ile başlamalı." }, 400);
    const patch: Record<string, unknown> = { tenant_id: tenantId, brand_color: color.toLowerCase(), accent_preset: preset || null, updated_at: new Date().toISOString() };
    if (typeof body.logo_url === "string") patch.logo_url = logo;
    await must(ctx, "branding_set", s.from("tenant_settings").upsert(patch, { onConflict: "tenant_id" }));
    await auditAdmin(ctx, "Firma markası güncellendi.", "branding", tenantId, { brand_color: patch.brand_color, accent_preset: patch.accent_preset });
    return ctx.json({ ok: true });
  }
  if (op === "features_list") {
    let result: any = await s.from("tenant_features").select("tenant_id,finance_enabled,plan_id,finance_override,features,updated_at");
    if (result.error && String(result.error.code || "") === "42703") result = await s.from("tenant_features").select("tenant_id,finance_enabled,updated_at");
    if (result.error && ["PGRST205", "42P01"].includes(String(result.error.code || ""))) return ctx.json({ ok: true, features: [] });
    if (result.error) return ctx.json({ ok: false, error: "features_list_failed" }, 500);
    return ctx.json({ ok: true, features: result.data || [] });
  }
  if (op === "tenant_features_set") {
    const tenantId = typeof body.tenant_id === "string" && /^[0-9a-f-]{36}$/i.test(body.tenant_id) ? body.tenant_id : "";
    // finance_override: true/false = yönetici istisnası, null = pakete göre. Eski istemci finance_enabled gönderir (istisna sayılır).
    const override = body.finance_override === null ? null : typeof body.finance_override === "boolean" ? body.finance_override : typeof body.finance_enabled === "boolean" ? body.finance_enabled : undefined;
    if (!tenantId || override === undefined) return ctx.json({ ok: false, error: "invalid_features" }, 400);
    const current = await must<any[]>(ctx, "features_get", s.from("tenant_features").select("plan_id,features").eq("tenant_id", tenantId));
    const features = (current && current[0] && current[0].features) || {};
    const planFinance = typeof features.finance === "boolean" ? features.finance : true;
    const row = { tenant_id: tenantId, finance_override: override, finance_enabled: override === null ? planFinance : override, updated_at: new Date().toISOString() };
    await must(ctx, "features_set", s.from("tenant_features").upsert(row, { onConflict: "tenant_id" }));
    await auditAdmin(ctx, override === null ? "Muhasebe modülü pakete göre ayarlandı (" + (row.finance_enabled ? "açık" : "kapalı") + ")." : override ? "Muhasebe modülü açıldı (yönetici istisnası)." : "Muhasebe modülü kapatıldı (veriler korunur).", "features", tenantId, { finance_override: override, finance_enabled: row.finance_enabled });
    return ctx.json({ ok: true, features: row });
  }
  if (op === "packages_list") {
    const result = await s.from("plan_packages").select("*").order("sort_order", { ascending: true });
    if (result.error && ["PGRST205", "42P01"].includes(String(result.error.code || ""))) return ctx.json({ ok: true, packages: [] });
    if (result.error) return ctx.json({ ok: false, error: "packages_list_failed" }, 500);
    return ctx.json({ ok: true, packages: result.data || [] });
  }
  if (op === "package_save") {
    const id = String(body.id || "").trim().toLowerCase();
    if (!/^[a-z0-9_-]{2,30}$/.test(id)) return ctx.json({ ok: false, error: "invalid_package", detail: "Paket kodu 2-30 karakter; küçük harf, rakam, - veya _ olmalı." }, 400);
    const name = oneLine(body.name, 60);
    if (!name) return ctx.json({ ok: false, error: "invalid_package", detail: "Paket adı zorunlu." }, 400);
    const optMoney = (v: unknown) => (v === null || v === undefined || v === "" ? null : money(v));
    const monthly = optMoney(body.monthly_price); const yearly = optMoney(body.yearly_price);
    if ((body.monthly_price && monthly === null) || (body.yearly_price && yearly === null)) return ctx.json({ ok: false, error: "invalid_package", detail: "Fiyat geçersiz." }, 400);
    const raw = (body.features && typeof body.features === "object") ? body.features as Record<string, unknown> : {};
    const features: Record<string, boolean> = {};
    for (const key of FEATURE_KEYS) features[key] = raw[key] === true;
    const row = { id, name, description: text(body.description, 400), price_label: oneLine(body.price_label, 60) || null, monthly_price: monthly, yearly_price: yearly, currency: "TRY", features, sort_order: Math.trunc(Number(body.sort_order) || 0), is_active: body.is_active !== false, is_custom: body.is_custom === true, updated_at: new Date().toISOString() };
    await must(ctx, "package_save", s.from("plan_packages").upsert(row, { onConflict: "id" }));
    // Bu paketi kullanan firmaların özelliklerini güncelle (yönetici istisnası korunur).
    const linked = await must<any[]>(ctx, "package_tenants", s.from("tenant_features").select("tenant_id,finance_override").eq("plan_id", id));
    for (const item of linked || []) {
      await must(ctx, "package_apply", s.from("tenant_features").update({ features, finance_enabled: item.finance_override === null || item.finance_override === undefined ? features.finance : item.finance_override, updated_at: new Date().toISOString() }).eq("tenant_id", item.tenant_id));
    }
    await auditAdmin(ctx, "Abonelik paketi kaydedildi: " + name + ".", "billing", null, { package: id });
    return ctx.json({ ok: true, package: row, applied: (linked || []).length });
  }
  if (op === "tenant_plan_set") {
    const tenantId = uuid(body.tenant_id);
    const planId = String(body.plan_id || "").trim().toLowerCase();
    if (!tenantId || !/^[a-z0-9_-]{2,30}$/.test(planId)) return ctx.json({ ok: false, error: "invalid_plan" }, 400);
    const pkgs = await must<any[]>(ctx, "plan_get", s.from("plan_packages").select("*").eq("id", planId));
    const pkg = pkgs && pkgs[0];
    if (!pkg) return ctx.json({ ok: false, error: "invalid_plan", detail: "Paket bulunamadı." }, 404);
    const current = await must<any[]>(ctx, "features_get", s.from("tenant_features").select("finance_override").eq("tenant_id", tenantId));
    const override = current && current[0] ? current[0].finance_override : null;
    const features = pkg.features || {};
    const row = { tenant_id: tenantId, plan_id: planId, features, finance_override: override ?? null, finance_enabled: override === null || override === undefined ? features.finance !== false : override, updated_at: new Date().toISOString() };
    await must(ctx, "plan_features", s.from("tenant_features").upsert(row, { onConflict: "tenant_id" }));
    await must(ctx, "plan_tenant", s.from("tenants").update({ plan: pkg.name }).eq("id", tenantId));
    await auditAdmin(ctx, "Firma paketi " + pkg.name + " olarak ayarlandı.", "tenants", tenantId, { plan_id: planId });
    return ctx.json({ ok: true, features: row, plan: pkg.name });
  }
  if (op === "tenant_expiry_set") {
    const tenantId = uuid(body.tenant_id);
    const expires = body.expires_at === null ? null : isoDate(body.expires_at);
    if (!tenantId || (body.expires_at !== null && !expires)) return ctx.json({ ok: false, error: "invalid_expiry", detail: "Bitiş tarihi geçersiz." }, 400);
    const rows = await must<any[]>(ctx, "expiry_set", s.from("tenants").update({ expires_at: expires }).eq("id", tenantId).select("id,username,company_name,plan,expires_at,is_active"));
    if (!rows || !rows.length) return ctx.json({ ok: false, error: "tenant_not_found" }, 404);
    await auditAdmin(ctx, rows[0].company_name + " üyelik bitiş tarihi " + (expires || "süresiz") + " olarak kaydedildi.", "tenants", tenantId, { expires_at: expires, reason: oneLine(body.reason, 120) });
    return ctx.json({ ok: true, tenant: rows[0] });
  }
  if (op === "branding_list") {
    const rows = await must<any[]>(ctx, "branding_list", s.from("tenant_settings").select("tenant_id,brand_color,accent_preset,logo_url"));
    return ctx.json({ ok: true, branding: (rows || []).map((row: any) => ({ tenant_id: row.tenant_id, brand_color: row.brand_color || "", accent_preset: row.accent_preset || "", logo_url: /^https:\/\//i.test(row.logo_url || "") ? row.logo_url : "", has_logo: Boolean(row.logo_url) })) });
  }

  if (op === "billing_overview") {
    const since = new Date(Date.now() - 400 * DAY).toISOString().slice(0, 10);
    const [subscriptions, payments] = await Promise.all([
      must<any[]>(ctx, "billing", s.from("tenant_subscriptions").select("*")),
      must<any[]>(ctx, "billing", s.from("tenant_payments").select("*").gte("due_date", since).order("due_date", { ascending: false }).limit(2000)),
    ]);
    return ctx.json({ ok: true, subscriptions: subscriptions || [], payments: payments || [] });
  }
  if (op === "subscription_upsert") {
    const tenantId = uuid(body.tenant_id);
    const fee = money(body.monthly_fee);
    const day = Math.trunc(Number(body.billing_day || 1));
    if (!tenantId || fee === null || !(day >= 1 && day <= 28)) return ctx.json({ ok: false, error: "invalid_subscription", detail: "Paket, aylık ücret veya ödeme günü geçersiz." }, 400);
    const row = { tenant_id: tenantId, package: oneLine(body.package, 80), monthly_fee: fee, currency: "TRY", billing_day: day, note: text(body.note, 500), updated_at: new Date().toISOString() };
    await must(ctx, "subscription_upsert", s.from("tenant_subscriptions").upsert(row, { onConflict: "tenant_id" }));
    await auditAdmin(ctx, "Abonelik bilgisi güncellendi: " + row.package + " · " + fee + " TL/ay.", "billing", tenantId);
    return ctx.json({ ok: true, subscription: row });
  }
  if (op === "payment_upsert") {
    const tenantId = uuid(body.tenant_id);
    const amount = money(body.amount);
    const period = isoDate(body.period);
    const due = isoDate(body.due_date);
    const paid = body.paid_at ? isoDate(body.paid_at) : null;
    if (!tenantId || amount === null || !period || !due || (body.paid_at && !paid)) return ctx.json({ ok: false, error: "invalid_payment", detail: "Ödeme tutarı veya tarihleri geçersiz." }, 400);
    const row: Record<string, unknown> = { tenant_id: tenantId, amount, period, due_date: due, paid_at: paid, method: oneLine(body.method, 40), note: text(body.note, 500), updated_at: new Date().toISOString() };
    const id = uuid(body.id);
    if (id) row.id = id;
    const saved = await must<any>(ctx, "payment_upsert", s.from("tenant_payments").upsert(row, { onConflict: "id" }).select("*").single());
    await auditAdmin(ctx, (paid ? "Ödeme alındı olarak işaretlendi: " : "Ödeme kaydı güncellendi: ") + amount + " TL (" + period.slice(0, 7) + ").", "billing", tenantId);
    return ctx.json({ ok: true, payment: saved });
  }
  if (op === "payment_delete") {
    const id = uuid(body.id);
    if (!id) return ctx.json({ ok: false, error: "invalid_id" }, 400);
    await must(ctx, "payment_delete", s.from("tenant_payments").delete().eq("id", id));
    return ctx.json({ ok: true });
  }

  if (op === "demo_list") {
    const rows = await must<any[]>(ctx, "demo_list", s.from("demo_requests").select("id,name,phone,company,note,status,kvkk_consent,kvkk_version,tenant_id,created_at,updated_at").order("created_at", { ascending: false }).limit(500));
    return ctx.json({ ok: true, requests: rows || [] });
  }
  if (op === "demo_update") {
    const id = uuid(body.id);
    const status = String(body.status || "");
    if (!id || !["new", "contacted", "converted", "dropped"].includes(status)) return ctx.json({ ok: false, error: "invalid_demo_update" }, 400);
    const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
    const tenantId = uuid(body.tenant_id);
    if (tenantId) patch.tenant_id = tenantId;
    await must(ctx, "demo_update", s.from("demo_requests").update(patch).eq("id", id));
    return ctx.json({ ok: true });
  }

  if (op === "announcements_list") {
    const [rows, targets, dismissals] = await Promise.all([
      must<any[]>(ctx, "ann_list", s.from("announcements").select("*").order("created_at", { ascending: false }).limit(100)),
      must<any[]>(ctx, "ann_list", s.from("announcement_targets").select("announcement_id,tenant_id")),
      must<any[]>(ctx, "ann_list", s.from("announcement_dismissals").select("announcement_id")),
    ]);
    return ctx.json({ ok: true, announcements: (rows || []).map((row: any) => ({ ...row, tenant_ids: (targets || []).filter((t: any) => t.announcement_id === row.id).map((t: any) => t.tenant_id), dismissed_count: (dismissals || []).filter((d: any) => d.announcement_id === row.id).length })) });
  }
  if (op === "announcement_create") {
    const title = oneLine(body.title, 120);
    const content = text(body.body, 2000);
    const level = ["info", "success", "warning"].includes(String(body.level)) ? String(body.level) : "info";
    const targetAll = body.target_all !== false;
    const tenantIds = Array.isArray(body.tenant_ids) ? body.tenant_ids.map(uuid).filter(Boolean).slice(0, 500) as string[] : [];
    const expires = body.expires_at ? isoDate(body.expires_at) : null;
    if (!title || !content || (!targetAll && !tenantIds.length)) return ctx.json({ ok: false, error: "invalid_announcement", detail: "Başlık, mesaj ve en az bir hedef firma gerekli." }, 400);
    const saved = await must<any>(ctx, "ann_create", s.from("announcements").insert({ title, body: content, level, target_all: targetAll, expires_at: expires ? expires + "T23:59:59Z" : null }).select("*").single());
    if (!targetAll) await must(ctx, "ann_targets", s.from("announcement_targets").insert(tenantIds.map((tenant_id) => ({ announcement_id: saved.id, tenant_id }))));
    await auditAdmin(ctx, "Duyuru gönderildi: " + title + (targetAll ? " (tüm firmalar)" : " (" + tenantIds.length + " firma)"), "announcements", null);
    return ctx.json({ ok: true, announcement: { ...saved, tenant_ids: tenantIds, dismissed_count: 0 } });
  }
  if (op === "announcement_set_active") {
    const id = uuid(body.id);
    if (!id) return ctx.json({ ok: false, error: "invalid_id" }, 400);
    await must(ctx, "ann_active", s.from("announcements").update({ is_active: body.is_active === true }).eq("id", id));
    return ctx.json({ ok: true });
  }

  if (op === "login_events") {
    const tenantId = uuid(body.tenant_id);
    const limit = Math.min(Math.max(Math.trunc(Number(body.limit) || 300), 1), 2000);
    const since = new Date(Date.now() - RETENTION_DAYS * DAY).toISOString();
    let query = s.from("tenant_login_events").select("id,tenant_id,username,event,ip_address,country,city,user_agent,device,browser,os,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(limit);
    if (tenantId) query = query.eq("tenant_id", tenantId);
    const rows = await must<any[]>(ctx, "login_events", query);
    await maybeRetention(ctx);
    return ctx.json({ ok: true, events: rows || [], retention_days: RETENTION_DAYS });
  }

  if (op === "tenant_revoke_sessions") {
    const tenantId = uuid(body.tenant_id);
    if (!tenantId) return ctx.json({ ok: false, error: "invalid_tenant_id" }, 400);
    const tenant = await must<any>(ctx, "revoke", s.from("tenants").select("id,username,auth_user_id").eq("id", tenantId).maybeSingle());
    if (!tenant?.auth_user_id) return ctx.json({ ok: false, error: "no_login", detail: "Bu firmanın giriş hesabı yok." }, 404);
    const { data: removed, error } = await s.rpc("marhlab_revoke_user_sessions", { p_user_id: tenant.auth_user_id });
    if (error) throw ctx.dbFailure(error, "revoke_sessions");
    await s.from("tenant_login_events").insert({ ...loginRow(ctx, tenantId, tenant.username, "sessions_revoked"), ip_address: null, country: null, city: null, user_agent: null, device: "Yönetici", browser: null, os: null });
    await auditAdmin(ctx, tenant.username + " için tüm oturumlar kapatıldı (" + Number(removed || 0) + " oturum).", "authentication", tenantId);
    return ctx.json({ ok: true, revoked: Number(removed || 0) });
  }

  if (op === "consents_list") {
    const rows = await must<any[]>(ctx, "consents", s.from("tenant_consents").select("tenant_id,document,version,accepted_at,ip_address").eq("document", "terms").order("accepted_at", { ascending: false }).limit(2000));
    const latest = new Map<string, any>();
    for (const row of rows || []) if (!latest.has(row.tenant_id)) latest.set(row.tenant_id, row);
    return ctx.json({ ok: true, consents: [...latest.values()] });
  }

  if (op === "tenant_insights") {
    const now = Date.now();
    const since56 = new Date(now - 56 * DAY).toISOString();
    const since30 = new Date(now - 30 * DAY).toISOString();
    const [tenants, quotes, customers, finance, settings, logins, quoteHistory] = await Promise.all([
      must<any[]>(ctx, "insights", s.from("tenants").select("id,created_at,is_active")),
      must<any[]>(ctx, "insights", s.from("quotes").select("tenant_id,created_at").gte("created_at", since56).limit(20000)),
      must<any[]>(ctx, "insights", s.from("customers").select("tenant_id,updated_at").gte("updated_at", since30).limit(20000)),
      must<any[]>(ctx, "insights", s.from("financial_transactions").select("tenant_id,updated_at").gte("updated_at", since30).limit(20000)),
      must<any[]>(ctx, "insights", s.from("tenant_settings").select("tenant_id,updated_at").gte("updated_at", since30)),
      must<any[]>(ctx, "insights", s.from("tenant_login_events").select("tenant_id,event,created_at").in("event", ["login_success", "session_resume"]).gte("created_at", since30).limit(20000)),
      must<any[]>(ctx, "insights", s.from("quotes").select("created_at").gte("created_at", new Date(now - 84 * DAY).toISOString()).limit(50000)),
    ]);
    const perTenant: Record<string, any> = {};
    const bucket = (id: string) => (perTenant[id] ||= { quotes_by_day: {} as Record<string, number>, active_hours: Array(24).fill(0), modules: [] as string[], last_login_at: null as string | null });
    for (const row of quotes || []) { const b = bucket(row.tenant_id); const d = String(row.created_at).slice(0, 10); b.quotes_by_day[d] = (b.quotes_by_day[d] || 0) + 1; const h = (new Date(row.created_at).getUTCHours() + 3) % 24; b.active_hours[h] += 1; if (row.created_at >= since30 && !b.modules.includes("quotes")) b.modules.push("quotes"); }
    for (const row of customers || []) { const b = bucket(row.tenant_id); if (!b.modules.includes("customers")) b.modules.push("customers"); }
    for (const row of finance || []) { const b = bucket(row.tenant_id); if (!b.modules.includes("finance")) b.modules.push("finance"); }
    for (const row of settings || []) { const b = bucket(row.tenant_id); if (!b.modules.includes("settings")) b.modules.push("settings"); }
    for (const row of logins || []) { if (!row.tenant_id) continue; const b = bucket(row.tenant_id); if (!b.last_login_at || row.created_at > b.last_login_at) b.last_login_at = row.created_at; const h = (new Date(row.created_at).getUTCHours() + 3) % 24; b.active_hours[h] += 1; }
    const quotesByWeek: Record<string, number> = {};
    for (const row of quoteHistory || []) { const k = weekKey(new Date(row.created_at)); quotesByWeek[k] = (quotesByWeek[k] || 0) + 1; }
    return ctx.json({ ok: true, tenants: perTenant, global: { tenant_created: (tenants || []).map((t: any) => t.created_at), quotes_by_week: quotesByWeek } });
  }
  return null;
}
