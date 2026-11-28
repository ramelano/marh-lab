import { supabase } from "./supabase";

const QUEUE_KEY = "marhlab.supabase.pending.v1";
const STATUS_EVENT = "marhlab:supabase-status";
const ADMIN_AUDIT_SESSION_KEY = "marhlab.audit.session";
const ADMIN_AUDIT_SESSION_EVENT = "marhlab:admin-audit-session";
const ADMIN_AUDIT_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

type QueueJob = { id: string; table: string; rows: Record<string, unknown>[]; conflict: string; operation?: "upsert" | "delete" | "audit"; filterId?: string; updatedAt?: string };
export type CustomerRecord = { id: string; name: string; phone?: string; addresses?: string[]; address?: string; city?: string; district?: string; notes?: string };
export type QuoteRecord = Record<string, any>;
export type SiteAnalytics = {
  rangeDays: number;
  startDate: string | null;
  endDate: string | null;
  allTime: boolean;
  totalViews: number;
  uniqueVisitorDays: number;
  daily: Array<{ date: string; views: number; uniqueVisitors: number; operations: number }>;
  devices: Array<{ name: string; count: number }>;
  countries: Array<{ name: string; count: number }>;
  cities: Array<{ name: string; country: string | null; count: number }>;
};
export type AdminFirmSummary = {
  id: string;
  username: string;
  companyName: string;
  plan: string | null;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string | null;
  lastUpdatedAt: string | null;
  lastLoginAt: string | null;
  lastSyncAt: string | null;
  deviceSummary: string | null;
  browserSummary: string | null;
  customerCount: number;
  quoteCount: number;
  recentActivity: Array<{ action: string; module: string | null; details: string | null; createdAt: string }>;
};

export function publishSyncStatus(status: "local" | "syncing" | "synced" | "queued" | "error", message?: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail: { status, message } }));
}

function stableUuid(value: string) {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (const char of value) {
    a = Math.imul(a ^ char.charCodeAt(0), 0x01000193);
    b = Math.imul(b ^ char.charCodeAt(0), 0x85ebca6b);
  }
  const hex = `${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0")}${((a ^ (b >>> 1)) >>> 0).toString(16).padStart(8, "0")}${(Math.imul(a, b) >>> 0).toString(16).padStart(8, "0")}`.replace(/[^0-9a-f]/gi, "0").padStart(32, "0").slice(-32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function readQueue(): QueueJob[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); } catch { return []; }
}
function writeQueue(queue: QueueJob[]) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); } catch { /* kota doluysa uygulama yine yerel çalışır */ }
}
function readableCloudError(error: unknown, fallback: string) {
  const value = error as any;
  const code = String(value?.code || value?.status || "");
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : String(value?.message || "");
  const lower = raw.toLocaleLowerCase("tr");
  if (code === "42501" || lower.includes("42501") || lower.includes("permission denied") || lower.includes("row-level security")) return "Bulut erişim izni reddedildi (42501). Yerel modda devam ediliyor; Supabase GRANT/RLS politikalarını kontrol edin.";
  if (code === "42P01" || code === "PGRST205" || lower.includes("does not exist") || lower.includes("table") && lower.includes("not found")) return "Supabase tablosu bulunamadı; yerel modda devam ediliyor. Gerekli migration ve tablo yetkilerini kontrol edin.";
  if (raw && raw !== "[object Object]") return raw;
  if (value && typeof value === "object") { try { const json = JSON.stringify(value); return json === "{}" ? fallback : json; } catch { return fallback; } }
  return fallback;
}

type StoredAdminAuditSession = { token: string; expiresAt: number };

function getAdminAuditTokenExpiry(token: string) {
  try {
    const payload = token.split(".")[0];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    const value = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0))));
    const expiry = Number(value?.exp);
    if (!Number.isFinite(expiry)) return null;
    return expiry < 1_000_000_000_000 ? expiry * 1000 : expiry;
  } catch { return null; }
}

function clearAdminAuditSession() {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.removeItem(ADMIN_AUDIT_SESSION_KEY); } catch { /* storage kapalı olabilir */ }
  window.dispatchEvent(new CustomEvent(ADMIN_AUDIT_SESSION_EVENT, { detail: { available: false } }));
}

function readAdminAuditSessionToken() {
  if (typeof window === "undefined") return null;
  let stored: string | null;
  try { stored = window.sessionStorage.getItem(ADMIN_AUDIT_SESSION_KEY); } catch { return null; }
  if (!stored) return null;

  let token = stored;
  let storedExpiry: number | null = null;
  try {
    const session = JSON.parse(stored) as Partial<StoredAdminAuditSession>;
    if (typeof session?.token === "string") {
      token = session.token;
      storedExpiry = Number.isFinite(Number(session.expiresAt)) ? Number(session.expiresAt) : null;
    }
  } catch { /* Eski sürümün düz sessionStorage token'ı olabilir. */ }

  const signedExpiry = getAdminAuditTokenExpiry(token);
  const expiresAt = signedExpiry === null ? null : Math.min(signedExpiry, storedExpiry ?? signedExpiry);
  if (!expiresAt || expiresAt <= Date.now()) {
    clearAdminAuditSession();
    return null;
  }

  // Eski düz token'ı da imzalı exp değerine bağlı oturum zarfına yükselt.
  if (storedExpiry === null) {
    try { window.sessionStorage.setItem(ADMIN_AUDIT_SESSION_KEY, JSON.stringify({ token, expiresAt })); } catch { /* Eski token mevcut sekmede kullanılabilir. */ }
  }
  return token;
}

function storeAdminAuditSession(token: string) {
  const signedExpiry = getAdminAuditTokenExpiry(token);
  if (!signedExpiry || signedExpiry <= Date.now()) return false;
  const session: StoredAdminAuditSession = { token, expiresAt: Math.min(signedExpiry, Date.now() + ADMIN_AUDIT_SESSION_TTL_MS) };
  if (typeof window === "undefined") return false;
  try {
    window.sessionStorage.setItem(ADMIN_AUDIT_SESSION_KEY, JSON.stringify(session));
    window.dispatchEvent(new CustomEvent(ADMIN_AUDIT_SESSION_EVENT, { detail: { available: true } }));
    return true;
  } catch { return false; }
}

function clearAdminAuditSessionIfCurrentToken(expectedToken: string) {
  if (readAdminAuditSessionToken() === expectedToken) clearAdminAuditSession();
}

export function hasAdminAuditSession() {
  return Boolean(readAdminAuditSessionToken());
}

export function subscribeToAdminAuditSession(handler: (available: boolean) => void) {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => handler(Boolean((event as CustomEvent<{ available?: boolean }>).detail?.available));
  window.addEventListener(ADMIN_AUDIT_SESSION_EVENT, listener);
  handler(hasAdminAuditSession());
  return () => window.removeEventListener(ADMIN_AUDIT_SESSION_EVENT, listener);
}

async function invokeAudit(body: Record<string, unknown>, options: { sessionRequired?: boolean } = {}) {
  if (!supabase) throw new Error("Supabase yapılandırılmamış.");
  const sessionRequired = options.sessionRequired !== false;
  let retriedWithLatestSession = false;
  while (true) {
    const token = sessionRequired ? readAdminAuditSessionToken() : null;
    if (sessionRequired && !token) throw new Error("Admin audit oturumu bulunamadı veya 8 saatlik süresi doldu; yeniden admin girişi yapın.");
    const { data, error } = await supabase.functions.invoke("admin-audit-log", {
      body,
      ...(sessionRequired ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    });
    if (!error) return data;

    const context = (error as any)?.context;
    let payload: any = null;
    try { payload = context?.clone ? await context.clone().json() : null; } catch { /* Yanıt JSON değilse genel hata kullanılacak. */ }
    if (payload?.error === "admin_session_required") {
      const latestToken = sessionRequired ? readAdminAuditSessionToken() : null;
      if (sessionRequired && token && latestToken && latestToken !== token && !retriedWithLatestSession) {
        retriedWithLatestSession = true;
        continue;
      }
      if (token) clearAdminAuditSessionIfCurrentToken(token);
      throw new Error("Admin audit oturumu sona erdi veya geçersiz; yeniden admin girişi yapın.");
    }
    const detail = [payload?.error, payload?.detail].filter(Boolean).join(": ");
    if (detail) throw new Error(detail);
    throw new Error("admin-audit-log isteği başarısız oldu.");
  }
}
function enqueue(job: QueueJob) {
  let queue = readQueue();
  if (job.operation === "delete" && job.filterId) {
    queue = queue.filter((item) => !(item.table === job.table && item.operation !== "delete" && item.rows.some((row) => String(row.id || "") === String(job.filterId))));
  }
  const key = job.operation === "delete" ? `${job.table}:delete:${job.filterId}` : `${job.table}:upsert:${job.conflict}:${job.rows.map((row) => String(row[job.conflict] || row.id || "")).join(",")}`;
  const index = queue.findIndex((item) => {
    const itemKey = item.operation === "delete" ? `${item.table}:delete:${item.filterId}` : `${item.table}:upsert:${item.conflict}:${item.rows.map((row) => String(row[item.conflict] || row.id || "")).join(",")}`;
    return itemKey === key;
  });
  if (index >= 0) queue[index] = job; else queue.push(job);
  writeQueue(queue);
}

async function perform(job: QueueJob) {
  if (!supabase) return;
  if (job.operation === "audit") {
    await invokeAudit({ operation: "write", audit: job.rows[0] });
    return;
  }
  if (job.operation === "delete" && job.filterId) {
    const { error } = await supabase.from(job.table).delete().eq("id", job.filterId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from(job.table).upsert(job.rows, { onConflict: job.conflict });
  if (error) throw error;
}

export async function queueUpsert(table: string, rows: Record<string, unknown>[], conflict: string, announce = true): Promise<boolean> {
  if (!rows.length) return true;
  if (!supabase || !navigator.onLine) {
    enqueue({ id: crypto.randomUUID(), table, rows, conflict, updatedAt: new Date().toISOString() });
    if (announce) publishSyncStatus("queued", "Bağlantı yok; değişiklikler bu cihazda sıraya alındı.");
    return false;
  }
  try {
    if (announce) publishSyncStatus("syncing");
    await perform({ id: crypto.randomUUID(), table, rows, conflict });
    if (announce) publishSyncStatus("synced");
    return true;
  } catch (error) {
    enqueue({ id: crypto.randomUUID(), table, rows, conflict, updatedAt: new Date().toISOString() });
    if (announce) publishSyncStatus("queued", readableCloudError(error, "Bulut bağlantısı geçici olarak kurulamadı."));
    return false;
  }
}

export async function queueDelete(table: string, id: string, announce = true): Promise<boolean> {
  const job: QueueJob = { id: crypto.randomUUID(), table, rows: [], conflict: "id", operation: "delete", filterId: id };
  if (!supabase || !navigator.onLine) {
    enqueue(job);
    if (announce) publishSyncStatus("queued", "Silme işlemi bağlantı gelince buluta uygulanacak.");
    return false;
  }
  try { await perform(job); if (announce) publishSyncStatus("synced"); return true; }
  catch (error) {
    enqueue(job);
    if (announce) publishSyncStatus("queued", readableCloudError(error, "Silme işlemi kuyruğa alındı."));
    return false;
  }
}

export async function flushCloudQueue(): Promise<boolean> {
  if (!supabase || !navigator.onLine) {
    publishSyncStatus("queued", "Bağlantı yok; değişiklikler bağlantı gelince yeniden denenecek.");
    return false;
  }
  const queue = readQueue();
  if (!queue.length) return true;
  publishSyncStatus("syncing");
  const remaining: QueueJob[] = [];
  for (const job of queue) {
    try { await perform(job); } catch { remaining.push(job); }
  }
  writeQueue(remaining);
  publishSyncStatus(remaining.length ? "queued" : "synced", remaining.length ? `${remaining.length} işlem daha sonra yeniden denenecek.` : "Bekleyen değişiklikler buluta aktarıldı.");
  return remaining.length === 0;
}

export function subscribeToCloudQueue() {
  if (typeof window === "undefined") return () => {};
  const retry = () => { void flushCloudQueue(); };
  window.addEventListener("online", retry);
  return () => { window.removeEventListener("online", retry); };
}

const TENANT_MUTATION_KEY = "marhlab.tenant.mutation.v1";
export function publishTenantMutation(username: string, action: string) {
  if (typeof window === "undefined") return;
  const message = { username: username.toLowerCase(), action, at: new Date().toISOString() };
  try { localStorage.setItem(TENANT_MUTATION_KEY, JSON.stringify(message)); } catch { /* localStorage kapalı olabilir */ }
  try { new BroadcastChannel("marhlab-tenant-mutations").postMessage(message); } catch { /* desteklenmeyen tarayıcı */ }
}

export function subscribeToTenantMutations(handler: (message: { username?: string; action?: string }) => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => { if (event.key !== TENANT_MUTATION_KEY || !event.newValue) return; try { handler(JSON.parse(event.newValue)); } catch { /* bozuk olay yok sayılır */ } };
  window.addEventListener("storage", onStorage);
  let channel: BroadcastChannel | null = null;
  try { channel = new BroadcastChannel("marhlab-tenant-mutations"); channel.onmessage = (event) => handler(event.data || {}); } catch { /* desteklenmeyen tarayıcı */ }
  return () => { window.removeEventListener("storage", onStorage); channel?.close(); };
}

export function tenantFromCloud(row: any) {
  return {
    id: row.id,
    username: row.username,
    password: row.password || "",
    companyName: row.company_name || row.username,
    ownerName: row.owner_name || "",
    phone: row.phone || "",
    city: row.city || "",
    address: row.address || "",
    plan: row.plan || "Starter (1 Aylık)",
    expiresAt: row.expires_at || "",
    isActive: row.is_active !== false,
  };
}

export function tenantToCloud(firm: any) {
  return {
    id: firm.id && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(firm.id) ? firm.id : crypto.randomUUID(),
    username: firm.username,
    password: firm.password || "",
    company_name: firm.companyName || firm.username,
    owner_name: firm.ownerName || "",
    phone: firm.phone || "",
    city: firm.city || "",
    plan: firm.plan || "Starter (1 Aylık)",
    expires_at: firm.expiresAt || null,
    is_active: firm.isActive !== false,
  };
}

export async function fetchTenant(username: string) {
  if (!supabase) return null;
  const { data, error } = await supabase.from("tenants").select("*").eq("username", username).maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchAdminTenants() {
  if (!supabase) return [];
  const { data, error } = await supabase.from("tenants").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchAdminAuditLogs(limit = 500) {
  const data = await invokeAudit({ operation: "list", limit });
  return Array.isArray(data?.audits) ? data.audits : [];
}

export async function trackSiteVisit(visit: { visitorId: string; path: string; deviceType: "Mobil" | "Masaüstü" | "Tablet" }) {
  if (!supabase) return false;
  try {
    await invokeAudit({ operation: "track_visit", ...visit }, { sessionRequired: false });
    return true;
  } catch {
    return false;
  }
}

export type SiteAnalyticsRange = { days?: 7 | 30; startDate?: string; endDate?: string; allTime?: boolean };
export async function fetchSiteAnalytics(range: SiteAnalyticsRange): Promise<SiteAnalytics> {
  const data = await invokeAudit({ operation: "site_analytics", ...range });
  return data?.analytics as SiteAnalytics;
}

export async function clearAdminAudits(scope: "older_than_30_days" | "all") {
  return invokeAudit({ operation: "clear_audits", scope });
}

export async function revokeAdminSessions() {
  const result = await invokeAudit({ operation: "revoke_sessions" });
  clearAdminAuditSession();
  return result;
}

export async function fetchAdminFirmSummaries(): Promise<AdminFirmSummary[]> {
  const data = await invokeAudit({ operation: "tenant_summaries" });
  return Array.isArray(data?.tenants) ? data.tenants as AdminFirmSummary[] : [];
}

export async function createAdminAuditSession(username: string, password: string) {
  if (!supabase) return null;
  clearAdminAuditSession();
  let data: any;
  try { data = await invokeAudit({ operation: "authenticate", username, password }, { sessionRequired: false }); } catch { return null; }
  const token = typeof data?.token === "string" ? data.token : "";
  if (!token || !storeAdminAuditSession(token)) return null;
  return token;
}

export async function writeAdminAuditLog(entry: Record<string, unknown>) {
  const payload = { ...entry, idempotency_key: entry.idempotency_key || crypto.randomUUID() };
  if (!supabase || !navigator.onLine) {
    enqueue({ id: crypto.randomUUID(), table: "audit_logs", rows: [payload], conflict: "idempotency_key", operation: "audit", updatedAt: new Date().toISOString() });
    publishSyncStatus("queued", "Audit olayı çevrimdışı kuyruğa alındı; bağlantı gelince tekil olarak gönderilecek.");
    return false;
  }
  try {
    await invokeAudit({ operation: "write", audit: payload });
    return true;
  } catch { /* Edge erişilemiyorsa offline kuyruğuna düş */ }
  enqueue({ id: crypto.randomUUID(), table: "audit_logs", rows: [payload], conflict: "idempotency_key", operation: "audit", updatedAt: new Date().toISOString() });
  publishSyncStatus("queued", "Audit Edge Function erişilemiyor; olay benzersiz anahtarıyla kuyruğa alındı.");
  return false;
}

export async function persistTenants(firms: any[]) {
  if (!supabase || !firms.length) return;
  await queueUpsert("tenants", firms.map(tenantToCloud), "username");
}

export function settingsToCloud(tenantId: string, settings: any) {
  return {
    tenant_id: tenantId,
    tagline: settings.tagline || "",
    email: settings.email || "",
    address: settings.address || "",
    order_prefix: settings.orderPrefix || "PRJ",
    next_order_number: Number(settings.nextOrderNumber || 1),
    aluminum_kg_price: Number(settings.aluminumKgPrice || 0),
    default_profit_margin: Number(settings.defaultProfitMargin || 0),
    vat_rate: Number(settings.vatRate || 20),
    daily_allowance: Number(settings.dailyAllowance || 0),
    logo_url: settings.logoUrl || "",
    watermark_text: settings.watermarkText || "",
    city_tariffs: settings.cityTariffs || [],
    updated_at: new Date().toISOString(),
  };
}

export function settingsFromCloud(row: any, fallback: any) {
  if (!row) return fallback;
  return {
    ...fallback,
    tagline: row.tagline ?? fallback.tagline,
    email: row.email ?? fallback.email,
    address: row.address ?? fallback.address,
    orderPrefix: row.order_prefix ?? fallback.orderPrefix,
    nextOrderNumber: row.next_order_number ?? fallback.nextOrderNumber,
    aluminumKgPrice: row.aluminum_kg_price ?? fallback.aluminumKgPrice,
    defaultProfitMargin: row.default_profit_margin ?? fallback.defaultProfitMargin,
    vatRate: row.vat_rate ?? fallback.vatRate,
    dailyAllowance: row.daily_allowance ?? fallback.dailyAllowance,
    logoUrl: row.logo_url ?? fallback.logoUrl,
    watermarkText: row.watermark_text ?? fallback.watermarkText,
    cityTariffs: row.city_tariffs ?? fallback.cityTariffs,
  };
}

export function customerToCloud(tenantId: string, customer: CustomerRecord) {
  const address = customer.address || customer.addresses?.[0] || "";
  return {
    id: /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(customer.id) ? customer.id : stableUuid(`${tenantId}:${customer.id}:${customer.name}`),
    tenant_id: tenantId,
    name: customer.name,
    phone: customer.phone || "",
    city: customer.city || "",
    district: customer.district || "",
    address,
    notes: customer.notes || "",
  };
}

export function customerFromCloud(row: any): CustomerRecord {
  return { id: row.id, name: row.name, phone: row.phone || "", address: row.address || "", addresses: row.address ? [row.address] : [], city: row.city || "", district: row.district || "", notes: row.notes || "" };
}

export function quoteToCloud(tenantId: string, quote: QuoteRecord, customerId: string | null, deleted = false) {
  return {
    tenant_id: tenantId,
    customer_id: customerId,
    order_code: quote.orderCode,
    project_title: quote.projectTitle || "",
    status: quote.status || "pending",
    stage: quote.productionStage || quote.stage || "",
    items: quote.items || [],
    discount_percent: Number(quote.discountPercent || 0),
    vat_included: Boolean(quote.vatIncluded),
    site_city: quote.siteCity || "",
    travel_cost: Number(quote.travelCost || 0),
    team_size: Number(quote.teamSize || 0),
    work_days: Number(quote.workDays || 0),
    terms: quote.terms || "",
    validity_days: Number(quote.validityDays || 0),
    is_deleted: deleted,
    deleted_at: deleted ? (quote.deletedAt || new Date().toISOString()) : null,
    updated_at: new Date().toISOString(),
  };
}

export function quoteFromCloud(row: any) {
  return {
    id: row.id,
    orderCode: row.order_code,
    date: row.created_at ? new Date(row.created_at).toLocaleDateString("tr-TR") : "",
    projectTitle: row.project_title || "",
    customerName: row.customer?.name || row.customer_name || "Sayın Müşteri",
    customerPhone: row.customer?.phone || "",
    customerAddress: row.customer?.address || "",
    status: row.status || "pending",
    productionStage: row.stage || "Üretimde",
    vatIncluded: Boolean(row.vat_included),
    showValidity: Boolean(row.validity_days),
    validityDays: Number(row.validity_days || 7),
    discountPercent: Number(row.discount_percent || 0),
    terms: row.terms || "",
    items: Array.isArray(row.items) ? row.items : [],
    siteCity: row.site_city || "",
    travelCost: Number(row.travel_cost || 0),
    teamSize: Number(row.team_size || 0),
    workDays: Number(row.work_days || 0),
    deletedAt: row.deleted_at || null,
  };
}

export async function syncTenantSnapshot(tenantId: string, settings: any, customers: CustomerRecord[], quotes: QuoteRecord[], trash: any[], financeEntries: any[] = [], financeCloudEnabled = false, deletedFinanceIds: string[] = []) {
  if (!supabase) { publishSyncStatus("local"); return; }
  await queueUpsert("tenant_settings", [settingsToCloud(tenantId, settings)], "tenant_id", false);
  const { data: existingCustomers } = await supabase.from("customers").select("id,name,is_deleted").eq("tenant_id", tenantId);
  const existingCustomerIds = new Map((existingCustomers || []).map((row: any) => [String(row.name).toLocaleLowerCase("tr"), row.id]));
  const cloudCustomers = customers.map((customer) => ({
    ...customerToCloud(tenantId, customer),
    ...(existingCustomerIds.has(String(customer.name).toLocaleLowerCase("tr"))
      ? { id: existingCustomerIds.get(String(customer.name).toLocaleLowerCase("tr")) }
      : {}),
  }));
  if (cloudCustomers.length) await queueUpsert("customers", cloudCustomers, "id", false);
  const byName = new Map(existingCustomerIds);
  cloudCustomers.forEach((row: any) => byName.set(String(row.name).toLocaleLowerCase("tr"), row.id));
  for (const entry of (trash || []).filter((item: any) => item.type === "customer" && item.data)) {
    const id = existingCustomerIds.get(String(entry.data.name || "").toLocaleLowerCase("tr")) || customerToCloud(tenantId, entry.data).id;
    await queueUpsert("customers", [{ ...customerToCloud(tenantId, entry.data), id, is_deleted: true, deleted_at: entry.deletedAt || new Date().toISOString() }], "id", false);
  }
  const deletedCodes = new Set((trash || []).filter((entry: any) => entry.type === "quote").map((entry: any) => entry.data?.orderCode).filter(Boolean));
  for (const quote of quotes) {
    const customerId = byName.get(String(quote.customerName || "").toLocaleLowerCase("tr")) as string | undefined;
    const payload = quoteToCloud(tenantId, quote, customerId || null, deletedCodes.has(quote.orderCode));
    const { data: existing } = await supabase.from("quotes").select("id").eq("tenant_id", tenantId).eq("order_code", quote.orderCode).maybeSingle();
    if (existing?.id) {
      await queueUpsert("quotes", [{ ...payload, id: existing.id }], "id", false);
    } else {
      await queueUpsert("quotes", [payload], "id", false);
    }
  }
  // Eski/silinmiş cloud teklifleri dahil çöp kutusunu, cihazlar arası erişilebilir tut.
  for (const entry of (trash || []).filter((item: any) => item.type === "quote" && item.data)) {
    const quote = entry.data;
    if (quotes.some((item) => item.orderCode === quote.orderCode)) continue;
    const payload = quoteToCloud(tenantId, { ...quote, deletedAt: entry.deletedAt }, null, true);
    const { data: existing } = await supabase.from("quotes").select("id").eq("tenant_id", tenantId).eq("order_code", quote.orderCode).maybeSingle();
    if (existing?.id) await queueUpsert("quotes", [{ ...payload, id: existing.id }], "id", false);
    else await queueUpsert("quotes", [payload], "id", false);
  }
  if (financeCloudEnabled && deletedFinanceIds.length) {
    await queueUpsert("financial_transaction_tombstones", deletedFinanceIds.map((id) => ({
      id,
      tenant_id: tenantId,
      deleted_at: new Date().toISOString(),
    })), "id", false);
    for (const id of deletedFinanceIds) await queueDelete("financial_transactions", id, false);
  }
  if (financeCloudEnabled && financeEntries.length) {
    const { data: syncedCustomers } = await supabase.from("customers").select("id,name").eq("tenant_id", tenantId);
    const syncedCustomerIds = new Map((syncedCustomers || []).map((row: any) => [String(row.name).toLocaleLowerCase("tr"), row.id]));
    cloudCustomers.forEach((row: any) => { if (!syncedCustomerIds.has(String(row.name).toLocaleLowerCase("tr"))) syncedCustomerIds.set(String(row.name).toLocaleLowerCase("tr"), row.id); });
    await queueUpsert("financial_transactions", financeEntries.map((entry) => ({
      id: entry.id,
      tenant_id: tenantId,
      customer_id: syncedCustomerIds.get(String(entry.customerName || "").toLocaleLowerCase("tr")) || null,
      customer_name: entry.customerName || "",
      quote_code: entry.quoteCode || null,
      kind: entry.kind,
      amount: Number(entry.amount || 0),
      transaction_date: entry.date,
      due_date: entry.dueDate || null,
      is_closed: Boolean(entry.isClosed),
      description: entry.description || "",
      updated_at: new Date().toISOString(),
    })), "id", false);
  }
  await flushCloudQueue();
}

export async function uploadFirmLogo(tenantId: string, file: File) {
  if (!supabase) return null;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${tenantId}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from("firm-logos").upload(path, file, { upsert: true, contentType: file.type || undefined });
  if (error) throw error;
  return supabase.storage.from("firm-logos").getPublicUrl(path).data.publicUrl;
}

export async function fetchTenantSnapshot(tenantId: string) {
  if (!supabase) return null;
  const [settingsResult, customersResult, quotesResult] = await Promise.all([
    supabase.from("tenant_settings").select("*").eq("tenant_id", tenantId).maybeSingle(),
    supabase.from("customers").select("*").eq("tenant_id", tenantId).order("created_at", { ascending: true }),
    supabase.from("quotes").select("*,customer:customers(name,phone,address)").eq("tenant_id", tenantId).order("created_at", { ascending: false }),
  ]);
  const error = settingsResult.error || customersResult.error || quotesResult.error;
  if (error) throw error;
  const [financeResult, tombstoneResult] = await Promise.all([
    supabase.from("financial_transactions").select("*").eq("tenant_id", tenantId).order("transaction_date", { ascending: false }),
    supabase.from("financial_transaction_tombstones").select("id").eq("tenant_id", tenantId),
  ]);
  const missingFinanceTable = financeResult.error && ["PGRST205", "42P01"].includes(financeResult.error.code || "");
  const missingTombstoneTable = tombstoneResult.error && ["PGRST205", "42P01"].includes(tombstoneResult.error.code || "");
  if (financeResult.error && !missingFinanceTable) throw financeResult.error;
  if (tombstoneResult.error && !missingTombstoneTable) throw tombstoneResult.error;
  return {
    settings: settingsResult.data,
    customers: customersResult.data || [],
    quotes: quotesResult.data || [],
    financeEntries: financeResult.data || [],
    financeCloudEnabled: !missingFinanceTable,
    deletedFinanceIds: (tombstoneResult.data || []).map((row: any) => String(row.id)),
  };
}
