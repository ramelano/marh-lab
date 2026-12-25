import { packWorkflowMeta, unpackWorkflowMeta } from "./quote-workflow";
import { supabase } from "./supabase";
import { AUTH_MODE, TENANT_PUBLIC_COLUMNS } from "./auth";
import { changedRows, indexCloudRows, rememberRows, resolveCloudId, stampUpdatedAt } from "./sync-plan";
import { type FinanceExtras } from "../finance/model";
import { packQuoteItemsForCloud, unpackQuoteDeliveryDate } from "./quote-schedule";
import { EXTRA_TABLES, type ExtraKey, accountToRow, billToRow, cashCountToRow, chequeToRow, entryToRow, installmentToRow, isUuidLike, partyToRow, recurringToRow, rowPrint, transferToRow } from "../finance/cloud";
import { type QueueJob, changedFinanceRows, enqueueJob, financeFingerprint, isAuthRejection, isDue, isStaleAuditJob, isUserVisibleJob, pendingTombstones, queuedRowsFor, recordFailure } from "./sync-utils";

const QUEUE_KEY = "marhlab.supabase.pending.v1";
const FAILED_QUEUE_KEY = "marhlab.supabase.failed.v1";
const QUEUE_STATUS_EVENT = "marhlab:queue-status";
const STATUS_EVENT = "marhlab:supabase-status";
const AUTH_REQUIRED_EVENT = "marhlab:auth-required";
const ADMIN_AUDIT_SESSION_KEY = "marhlab.audit.session";
const ADMIN_AUDIT_SESSION_EVENT = "marhlab:admin-audit-session";
const ADMIN_AUDIT_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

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

function readJobs(key: string): QueueJob[] {
  try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; }
}
function readQueue(): QueueJob[] { return readJobs(QUEUE_KEY); }
function readFailedQueue(): QueueJob[] { return readJobs(FAILED_QUEUE_KEY); }
function writeJobs(key: string, jobs: QueueJob[]) {
  try { localStorage.setItem(key, JSON.stringify(jobs)); } catch { /* kota doluysa uygulama yine yerel çalışır */ }
}
function writeQueue(queue: QueueJob[]) { writeJobs(QUEUE_KEY, queue); emitQueueStatus(); }
function writeFailedQueue(queue: QueueJob[]) { writeJobs(FAILED_QUEUE_KEY, queue); emitQueueStatus(); }

/** Rows of a table still waiting in the pending or failed queue for this tenant. */
export function readQueuedRows(table: string, tenantId: string) {
  return queuedRowsFor([...readFailedQueue(), ...readQueue()], table, tenantId);
}

/**
 * A firm data request was refused as unauthenticated (401/403/42501/JWT). The app
 * listens for this and, when there is no valid Supabase session, shows the login
 * screen. Local data and the queue are kept.
 */
export function reportCloudAuthFailure(error: unknown, job?: Pick<QueueJob, "operation">) {
  if (job?.operation === "audit" || !isAuthRejection(error)) return false;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT));
  return true;
}
export function subscribeToAuthRequired(handler: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(AUTH_REQUIRED_EVENT, handler);
  return () => window.removeEventListener(AUTH_REQUIRED_EVENT, handler);
}

export type CloudQueueStatus = { pending: number; failing: number; failed: number; lastError: string | null };
/** Counts user data jobs only; admin audit events are delivered best-effort and not shown. */
export function getCloudQueueStatus(): CloudQueueStatus {
  const pending = readQueue().filter(isUserVisibleJob);
  const failed = readFailedQueue().filter(isUserVisibleJob);
  const failing = pending.filter((job) => (job.attempts || 0) > 0);
  const last = [...failed, ...failing].map((job) => job.lastError).filter(Boolean).pop() || null;
  return { pending: pending.length, failing: failing.length, failed: failed.length, lastError: last };
}
function emitQueueStatus() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(QUEUE_STATUS_EVENT, { detail: getCloudQueueStatus() }));
}
export function subscribeToCloudQueueStatus(handler: (status: CloudQueueStatus) => void) {
  if (typeof window === "undefined") return () => {};
  const listener = (event: Event) => handler((event as CustomEvent<CloudQueueStatus>).detail);
  window.addEventListener(QUEUE_STATUS_EVENT, listener);
  handler(getCloudQueueStatus());
  return () => window.removeEventListener(QUEUE_STATUS_EVENT, listener);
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
  writeQueue(enqueueJob(readQueue(), job));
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
  const { error } = await supabase.from(job.table).upsert(job.rows, { onConflict: job.conflict, ...(job.ignoreDuplicates ? { ignoreDuplicates: true } : {}) });
  if (error) throw error;
}

export type QueueUpsertOptions = { ignoreDuplicates?: boolean; bestEffort?: boolean };
export async function queueUpsert(table: string, rows: Record<string, unknown>[], conflict: string, announce = true, options: QueueUpsertOptions = {}): Promise<boolean> {
  if (!rows.length) return true;
  const job: QueueJob = { id: crypto.randomUUID(), table, rows, conflict, updatedAt: new Date().toISOString(), ...(options.ignoreDuplicates ? { ignoreDuplicates: true } : {}), ...(options.bestEffort ? { bestEffort: true } : {}) };
  if (!supabase || !navigator.onLine) {
    enqueue(job);
    if (announce) publishSyncStatus("queued", "Bağlantı yok; değişiklikler bu cihazda sıraya alındı.");
    return false;
  }
  try {
    if (announce) publishSyncStatus("syncing");
    await perform(job);
    if (announce) publishSyncStatus("synced");
    return true;
  } catch (error) {
    if (!options.bestEffort) reportCloudAuthFailure(error, job);
    const result = recordFailure(job, error);
    if (result.drop) console.warn("MARH-LAB: isteğe bağlı bulut kaydı atlandı", { table, error: result.job.lastError });
    else enqueue(result.job);
    if (announce) publishSyncStatus("queued", readableCloudError(error, "Bulut bağlantısı geçici olarak kurulamadı."));
    return false;
  }
}

export async function queueDelete(table: string, id: string, announce = true): Promise<boolean> {
  const job: QueueJob = { id: crypto.randomUUID(), table, rows: [], conflict: "id", operation: "delete", filterId: id, updatedAt: new Date().toISOString() };
  if (!supabase || !navigator.onLine) {
    enqueue(job);
    if (announce) publishSyncStatus("queued", "Silme işlemi bağlantı gelince buluta uygulanacak.");
    return false;
  }
  try { await perform(job); if (announce) publishSyncStatus("synced"); return true; }
  catch (error) {
    reportCloudAuthFailure(error, job);
    enqueue(recordFailure(job, error).job);
    if (announce) publishSyncStatus("queued", readableCloudError(error, "Silme işlemi kuyruğa alındı."));
    return false;
  }
}

let flushInFlight: Promise<boolean> | null = null;

/**
 * Sends due jobs in order. Failures get exponential backoff; data jobs that fail
 * permanently MAX_PERMANENT_ATTEMPTS times move to a separate failed list (never
 * silently deleted) so the user can retry them. Jobs added while a flush is running
 * are preserved.
 */
export async function flushCloudQueue(options: { force?: boolean } = {}): Promise<boolean> {
  if (!supabase || !navigator.onLine) {
    if (readQueue().some(isUserVisibleJob)) publishSyncStatus("queued", "Bağlantı yok; değişiklikler bağlantı gelince yeniden denenecek.");
    return false;
  }
  if (flushInFlight) return flushInFlight;
  flushInFlight = (async () => {
    const snapshot = readQueue();
    if (!snapshot.length) { emitQueueStatus(); return true; }
    const hasDataJobs = snapshot.some(isUserVisibleJob);
    if (hasDataJobs) publishSyncStatus("syncing");
    const done = new Set<string>();
    const updated = new Map<string, QueueJob>();
    const failedNow: QueueJob[] = [];
    const now = Date.now();
    for (const job of snapshot) {
      if (isStaleAuditJob(job, now)) { console.warn("MARH-LAB: teslim edilemeyen eski audit olayı kuyruktan çıkarıldı", { id: job.id }); done.add(job.id); continue; }
      if (!options.force && !isDue(job, now)) continue;
      try { await perform(job); done.add(job.id); }
      catch (error) {
        if (!job.bestEffort) reportCloudAuthFailure(error, job);
        const result = recordFailure(job, error);
        if (result.drop) {
          console.warn("MARH-LAB: isteğe bağlı bulut kaydı kalıcı hata nedeniyle kuyruktan çıkarıldı", { table: job.table, error: result.job.lastError });
          done.add(job.id);
        } else if (result.moveToFailed) {
          console.error("MARH-LAB: bulut işlemi kalıcı olarak başarısız; kaydedilemeyenler listesine taşındı", { table: job.table, operation: job.operation || "upsert", attempts: result.job.attempts, error: result.job.lastError });
          failedNow.push(result.job);
          done.add(job.id);
        } else updated.set(job.id, result.job);
      }
    }
    // Re-read so jobs enqueued during this flush are not lost.
    const remaining = readQueue().filter((job) => !done.has(job.id)).map((job) => updated.get(job.id) || job);
    writeQueue(remaining);
    if (failedNow.length) writeFailedQueue([...readFailedQueue(), ...failedNow]);
    const status = getCloudQueueStatus();
    if (status.failed) publishSyncStatus("error", `${status.failed} değişiklik buluta kaydedilemedi; bu cihazda saklanıyor.`);
    else if (status.pending) publishSyncStatus("queued", `${status.pending} işlem daha sonra yeniden denenecek.`);
    else if (hasDataJobs) publishSyncStatus("synced", "Bekleyen değişiklikler buluta aktarıldı.");
    return status.pending === 0 && status.failed === 0;
  })();
  try { return await flushInFlight; } finally { flushInFlight = null; }
}

/** Moves failed jobs back to the queue with a fresh retry budget and flushes. */
export async function retryFailedCloudJobs() {
  const failed = readFailedQueue();
  if (failed.length) {
    let queue = readQueue();
    for (const job of failed) queue = enqueueJob(queue, { ...job, attempts: 0, nextAttemptAt: undefined, failedAt: undefined });
    writeJobs(FAILED_QUEUE_KEY, []);
    writeQueue(queue);
  }
  return flushCloudQueue({ force: true });
}

const QUEUE_RETRY_INTERVAL_MS = 60_000;
export function subscribeToCloudQueue() {
  if (typeof window === "undefined") return () => {};
  const retry = () => { void flushCloudQueue(); };
  window.addEventListener("online", retry);
  const timer = window.setInterval(() => {
    if (navigator.onLine && readQueue().length) retry();
  }, QUEUE_RETRY_INTERVAL_MS);
  return () => { window.removeEventListener("online", retry); window.clearInterval(timer); };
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
    // tenants_list (admin edge) reports whether the firm has a Supabase Auth login.
    ...(typeof row.has_login === "boolean" ? { hasLogin: row.has_login } : {}),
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
    // Only used by the edge function when the firm is created (prefills sample settings).
    ...(firm.starterTemplate === true ? { starter_template: true } : {}),
  };
}

export async function fetchTenant(username: string) {
  if (!supabase) return null;
  // Explicit columns: after the lockdown the password column is not readable.
  const { data, error } = await supabase.from("tenants").select(TENANT_PUBLIC_COLUMNS).eq("username", username).maybeSingle();
  if (error) throw error;
  return data;
}

/** Transition only (AUTH_MODE "hybrid"): the old plaintext check needs the password column. */
export async function fetchTenantForLegacyLogin(username: string) {
  if (!supabase || AUTH_MODE === "strict") return null;
  const { data, error } = await supabase.from("tenants").select("*").eq("username", username).maybeSingle();
  if (error) throw error;
  return data;
}

function isMissingEdgeOperation(error: unknown) {
  return /invalid_operation/.test(String((error as any)?.message || error || ""));
}

export async function fetchAdminTenants() {
  if (!supabase) return [];
  if (hasAdminAuditSession()) {
    try {
      const data = await invokeAudit({ operation: "tenants_list" });
      if (Array.isArray(data?.tenants)) return data.tenants;
    } catch (error) {
      // Old edge function (no tenants_list yet): fall back to the anon read while in hybrid mode.
      if (!isMissingEdgeOperation(error) || AUTH_MODE === "strict") throw error;
    }
  } else if (AUTH_MODE === "strict") return [];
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

export type PersistTenantsResult = { via: "edge" | "anon" | "none"; passwordSetFor: string[] };
/**
 * Saves the admin's firm list. Preferred path: the admin edge function (service role),
 * which also turns a typed password into the firm's Supabase Auth login and never
 * stores it in the tenants table. The anon upsert remains only for hybrid mode with an
 * old edge function.
 */
export async function persistTenants(firms: any[]): Promise<PersistTenantsResult> {
  if (!supabase || !firms.length) return { via: "none", passwordSetFor: [] };
  if (hasAdminAuditSession()) {
    try {
      const tenants = firms.map((firm) => {
        const { password, ...row } = tenantToCloud(firm);
        return firm.password ? { ...row, password: String(firm.password) } : row;
      });
      const data = await invokeAudit({ operation: "tenants_upsert", tenants });
      const results = Array.isArray(data?.results) ? data.results : [];
      return { via: "edge", passwordSetFor: results.filter((item: any) => item?.password_set).map((item: any) => String(item.username)) };
    } catch (error) {
      if (!isMissingEdgeOperation(error) || AUTH_MODE === "strict") {
        publishSyncStatus("error", readableCloudError(error, "Firma kayıtları kaydedilemedi."));
        return { via: "none", passwordSetFor: [] };
      }
    }
  }
  if (AUTH_MODE === "strict") return { via: "none", passwordSetFor: [] };
  await queueUpsert("tenants", firms.map((firm) => { const { starter_template: _starter, ...row } = tenantToCloud(firm) as Record<string, unknown>; return row; }), "username");
  return { via: "anon", passwordSetFor: [] };
}

/** Admin: sets or resets a firm's login password in Supabase Auth (never stored in the tenants table). */
export async function setAdminTenantPassword(username: string, password: string) {
  const data = await invokeAudit({ operation: "tenant_set_password", username: String(username || "").trim().toLowerCase(), password });
  if (!data?.ok) throw new Error(data?.detail || "Firma şifresi ayarlanamadı.");
  return true;
}

/** Admin support mode: read a firm's data through the edge function (service role). */
export async function fetchTenantSnapshotAsAdmin(tenantId: string) {
  const data = await invokeAudit({ operation: "tenant_snapshot", tenant_id: tenantId });
  const snapshot = data?.snapshot;
  if (!snapshot) return null;
  const financeEnabled = snapshot.financeEnabled !== false;
  const featureRow = snapshot.features || null;
  return { ...snapshot, financeEnabled, planFeatures: featureRow && featureRow.features && typeof featureRow.features === "object" ? featureRow.features : null, planId: featureRow ? String(featureRow.plan_id || "") : "", financeExtrasSupported: Array.isArray(snapshot.financeAccounts), financeCloudEnabled: financeEnabled };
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
    // Per-firm branding (tenant_settings.brand_color / accent_preset): the firm sees it on every device.
    brand_color: /^#[0-9a-f]{6}$/i.test(String(settings.brandColor || "")) ? String(settings.brandColor).toLowerCase() : "",
    accent_preset: /^[a-z0-9-]{1,40}$/.test(String(settings.memberAccentTheme || "")) ? String(settings.memberAccentTheme) : null,
    // Ön muhasebe: KDV takibi isteğe bağlı (varsayılan kapalı).
    finance_vat_enabled: Boolean(settings.financeVatEnabled),
    finance_default_vat_rate: Number.isFinite(Number(settings.financeDefaultVatRate)) ? Math.min(100, Math.max(0, Number(settings.financeDefaultVatRate))) : 20,
    finance_locked_until: /^\d{4}-\d{2}-\d{2}$/.test(String(settings.financeLockedUntil || "")) ? String(settings.financeLockedUntil) : null,
    finance_receipt_prefix: String(settings.financeReceiptPrefix || "MKB").slice(0, 8) || "MKB",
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
    brandColor: typeof row.brand_color === "string" ? row.brand_color : fallback.brandColor,
    memberAccentTheme: typeof row.accent_preset === "string" && row.accent_preset ? row.accent_preset : fallback.memberAccentTheme,
    financeVatEnabled: typeof row.finance_vat_enabled === "boolean" ? row.finance_vat_enabled : Boolean(fallback.financeVatEnabled),
    financeDefaultVatRate: row.finance_default_vat_rate != null && Number.isFinite(Number(row.finance_default_vat_rate)) ? Number(row.finance_default_vat_rate) : (fallback.financeDefaultVatRate ?? 20),
    financeLockedUntil: row.finance_locked_until !== undefined ? String(row.finance_locked_until || "").slice(0, 10) : (fallback.financeLockedUntil || ""),
    financeReceiptPrefix: row.finance_receipt_prefix ? String(row.finance_receipt_prefix) : (fallback.financeReceiptPrefix || "MKB"),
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
    items: packWorkflowMeta(packQuoteItemsForCloud(quote.items || [], quote.deliveryDate), quote),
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
  return unpackWorkflowMeta(unpackQuoteDeliveryDate({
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
  }));
}

function syncKey(tenantId: string, name: string) { return `marhlab.sync.${tenantId}.${name}`; }
function readSyncSet(tenantId: string, name: string) {
  try { const value = JSON.parse(localStorage.getItem(syncKey(tenantId, name)) || "[]"); return new Set<string>(Array.isArray(value) ? value.map(String) : []); } catch { return new Set<string>(); }
}
function writeSyncSet(tenantId: string, name: string, value: Set<string>) {
  try { localStorage.setItem(syncKey(tenantId, name), JSON.stringify([...value])); } catch { /* kota */ }
}
function readSyncMap(tenantId: string, name: string): Record<string, string> {
  try { const value = JSON.parse(localStorage.getItem(syncKey(tenantId, name)) || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
function writeSyncMap(tenantId: string, name: string, value: Record<string, string>) {
  try { localStorage.setItem(syncKey(tenantId, name), JSON.stringify(value)); } catch { /* kota */ }
}

type CloudIndex = { ids: Set<string>; byKey: Map<string, string> };
function readCloudIndex(tenantId: string, name: string): CloudIndex {
  const map = readSyncMap(tenantId, name);
  return { ids: new Set(Object.values(map)), byKey: new Map(Object.entries(map)) };
}
function writeCloudIndex(tenantId: string, name: string, index: CloudIndex) {
  const map: Record<string, string> = {};
  index.byKey.forEach((id, key) => { map[key] = id; });
  index.ids.forEach((id) => { if (!Object.values(map).includes(id)) map["#" + id] = id; });
  writeSyncMap(tenantId, name, map);
}

const lowerTr = (value: unknown) => String(value || "").toLocaleLowerCase("tr");

/** Builds the cloud rows for settings, customers and quotes (shared by sync and post-load bookkeeping). */
export function buildTenantRows(tenantId: string, settings: any, customers: CustomerRecord[], quotes: QuoteRecord[], trash: any[], customerIndex: CloudIndex, quoteIndex: CloudIndex) {
  const settingsRow = settingsToCloud(tenantId, settings);
  const customerRows: Record<string, any>[] = [];
  const seenCustomers = new Set<string>();
  for (const customer of customers || []) {
    const base = customerToCloud(tenantId, customer);
    const id = resolveCloudId(customer.id, customer.name, customerIndex.ids, customerIndex.byKey, () => base.id);
    if (seenCustomers.has(id)) continue;
    seenCustomers.add(id);
    customerRows.push({ ...base, id, is_deleted: false, deleted_at: null });
  }
  for (const entry of (trash || []).filter((item: any) => item?.type === "customer" && item.data)) {
    const base = customerToCloud(tenantId, entry.data);
    const id = resolveCloudId(entry.data.id, entry.data.name, customerIndex.ids, customerIndex.byKey, () => base.id);
    if (seenCustomers.has(id)) continue;
    seenCustomers.add(id);
    customerRows.push({ ...base, id, is_deleted: true, deleted_at: entry.deletedAt || new Date().toISOString() });
  }
  const customerIdByName = new Map(customerIndex.byKey);
  customerRows.forEach((row) => { if (!row.is_deleted || !customerIdByName.has(lowerTr(row.name))) customerIdByName.set(lowerTr(row.name), row.id); });

  const quoteRows: Record<string, any>[] = [];
  const seenQuotes = new Set<string>();
  const deletedCodes = new Set((trash || []).filter((entry: any) => entry?.type === "quote").map((entry: any) => entry.data?.orderCode).filter(Boolean));
  const fallbackQuoteId = (quote: QuoteRecord) => stableUuid(tenantId + ":quote:" + String(quote.orderCode || quote.id || ""));
  for (const quote of quotes || []) {
    const id = resolveCloudId(quote.id, quote.orderCode, quoteIndex.ids, quoteIndex.byKey, () => fallbackQuoteId(quote));
    if (seenQuotes.has(id)) continue;
    seenQuotes.add(id);
    const customerId = customerIdByName.get(lowerTr(quote.customerName)) || null;
    quoteRows.push({ ...quoteToCloud(tenantId, quote, customerId, deletedCodes.has(quote.orderCode)), id });
  }
  for (const entry of (trash || []).filter((item: any) => item?.type === "quote" && item.data)) {
    const quote = entry.data;
    if ((quotes || []).some((item) => item.orderCode === quote.orderCode)) continue;
    const id = resolveCloudId(quote.id, quote.orderCode, quoteIndex.ids, quoteIndex.byKey, () => fallbackQuoteId(quote));
    if (seenQuotes.has(id)) continue;
    seenQuotes.add(id);
    quoteRows.push({ ...quoteToCloud(tenantId, { ...quote, deletedAt: entry.deletedAt }, null, true), id });
  }
  return { settingsRow, customerRows, quoteRows };
}

/**
 * Called after a successful cloud snapshot load: records what the cloud already has,
 * so the next sync uploads only rows the user actually changed.
 */
export function rememberSyncedTenantRows(tenantId: string, settings: any, customers: CustomerRecord[], quotes: QuoteRecord[], trash: any[], cloudCustomers: any[], cloudQuotes: any[]) {
  if (!tenantId) return;
  const customerIndex = indexCloudRows(cloudCustomers, "name");
  const quoteIndex = indexCloudRows(cloudQuotes, "order_code");
  writeCloudIndex(tenantId, "customer-index", customerIndex);
  writeCloudIndex(tenantId, "quote-index", quoteIndex);
  const planned = buildTenantRows(tenantId, settings, customers, quotes, trash, customerIndex, quoteIndex);
  writeSyncMap(tenantId, "settings-fp", rememberRows([planned.settingsRow], {}, "tenant_id"));
  writeSyncMap(tenantId, "customer-fp", rememberRows(planned.customerRows, {}));
  writeSyncMap(tenantId, "quote-fp", rememberRows(planned.quoteRows, {}));
}

/** Called after a cloud snapshot load: these tombstones already exist remotely. */
export function markTombstonesSent(tenantId: string, ids: string[]) {
  if (!tenantId || !ids.length) return;
  const sent = readSyncSet(tenantId, "tombstones-sent");
  ids.forEach((id) => sent.add(String(id)));
  writeSyncSet(tenantId, "tombstones-sent", sent);
}

/** Called after a cloud snapshot load: remember what the cloud rows look like, so unchanged rows are not re-uploaded. */
export function rememberSyncedFinanceRows(tenantId: string, rows: any[]) {
  if (!tenantId) return;
  const map: Record<string, string> = {};
  (rows || []).forEach((row) => { if (row && row.id) map[String(row.id)] = financeFingerprint(row); });
  writeSyncMap(tenantId, "finance-fp", map);
}

/** Finance rows the cloud has confirmed (fingerprint map); used to protect unsynced local rows on load. */
export function readSyncedFinanceIds(tenantId: string) {
  return new Set(Object.keys(readSyncMap(tenantId, "finance-fp")));
}
/** Ids of rows still waiting in the pending/failed queue for a table. */
export function readQueuedIds(table: string, tenantId: string) {
  return new Set(readQueuedRows(table, tenantId).map((row) => String(row.id)));
}
export function readSyncedExtraIds(tenantId: string, key: ExtraKey) {
  return new Set(Object.keys(readSyncMap(tenantId, "fx-" + key + "-fp")));
}
/** After a cloud load: remember the cloud copies of the extra finance tables. */
export function rememberSyncedFinanceExtras(tenantId: string, rows: Partial<Record<ExtraKey, any[]>>) {
  if (!tenantId) return;
  (Object.keys(rows) as ExtraKey[]).forEach((key) => {
    const map: Record<string, string> = {};
    (rows[key] || []).forEach((row: any) => { if (row && row.id) map[String(row.id)] = rowPrint(normalizeExtraRow(key, row)); });
    writeSyncMap(tenantId, "fx-" + key + "-fp", map);
  });
}
const EXTRA_COLUMNS: Record<ExtraKey, string[]> = {
  accounts: ["id", "tenant_id", "name", "account_type", "opening_balance", "sort_order", "is_archived", "is_deleted", "deleted_at", "updated_at"],
  transfers: ["id", "tenant_id", "from_account_id", "to_account_id", "amount", "transfer_date", "description", "is_deleted", "deleted_at", "updated_at"],
  installments: ["id", "tenant_id", "quote_id", "quote_code", "customer_id", "customer_name", "direction", "amount", "due_date", "description", "status", "paid_entry_id", "is_deleted", "deleted_at", "updated_at"],
  recurring: ["id", "tenant_id", "name", "category", "amount", "account_id", "payment_method", "day_of_month", "start_period", "is_active", "is_deleted", "deleted_at", "updated_at"],
  parties: ["id", "tenant_id", "name", "kind", "phone", "email", "tax_office", "tax_no", "iban", "address", "note", "opening_balance", "is_archived", "is_deleted", "deleted_at", "updated_at"],
  bills: ["id", "tenant_id", "party_id", "bill_date", "due_date", "amount", "document_type", "document_no", "category", "quote_id", "quote_code", "description", "vat_rate", "attachment_path", "is_deleted", "deleted_at", "updated_at"],
  cheques: ["id", "tenant_id", "kind", "direction", "serial_no", "bank_name", "drawer_name", "party_id", "customer_id", "customer_name", "quote_id", "quote_code", "amount", "issue_date", "due_date", "status", "entry_id", "settle_entry_id", "endorsed_party_id", "note", "is_deleted", "deleted_at", "updated_at"],
  cashCounts: ["id", "tenant_id", "count_date", "account_id", "expected", "counted", "difference", "breakdown", "note", "adjustment_entry_id", "is_deleted", "deleted_at", "updated_at"],
};
function normalizeExtraRow(key: ExtraKey, row: Record<string, any>) {
  const out: Record<string, unknown> = {};
  for (const column of EXTRA_COLUMNS[key]) {
    let value = row[column] ?? null;
    if (["opening_balance", "amount", "sort_order", "day_of_month", "expected", "counted", "difference", "vat_rate"].includes(column) && value !== null) value = Number(value);
    if (column === "breakdown" && value && typeof value === "object") value = JSON.stringify(Object.keys(value).sort().map((k) => [k, Number(value[k])]));
    if (column === "deleted_at" && value) value = "set";
    out[column] = value;
  }
  return out;
}

export async function syncTenantSnapshot(tenantId: string, settings: any, customers: CustomerRecord[], quotes: QuoteRecord[], trash: any[], financeEntries: any[] = [], financeCloudEnabled = false, deletedFinanceIds: string[] = [], deletedFinanceAt: Record<string, string> = {}, financeExtras: FinanceExtras | null = null) {
  if (!supabase) { publishSyncStatus("local"); return; }
  const nowIso = new Date().toISOString();
  // One read per table (instead of one query per quote) to map legacy local ids.
  const [customerRead, quoteRead] = await Promise.all([
    supabase.from("customers").select("id,name,updated_at").eq("tenant_id", tenantId),
    supabase.from("quotes").select("id,order_code").eq("tenant_id", tenantId),
  ]);
  let customerCloudRows: any[] | null = customerRead.error ? null : customerRead.data;
  let customersHaveUpdatedAt = readSyncMap(tenantId, "caps")["customers.updated_at"] !== "no";
  if (customerRead.error && customerRead.error.code === "42703") {
    // Phase 1 migration not applied yet: customers.updated_at does not exist.
    customersHaveUpdatedAt = false;
    const retry = await supabase.from("customers").select("id,name").eq("tenant_id", tenantId);
    customerCloudRows = retry.error ? null : retry.data;
  } else if (!customerRead.error) customersHaveUpdatedAt = true;
  writeSyncMap(tenantId, "caps", { ...readSyncMap(tenantId, "caps"), "customers.updated_at": customersHaveUpdatedAt ? "yes" : "no" });
  // Offline / failed read: use the last known id index so queued rows keep their cloud ids.
  const customerIndex = customerCloudRows ? indexCloudRows(customerCloudRows, "name") : readCloudIndex(tenantId, "customer-index");
  const quoteIndex = !quoteRead.error && quoteRead.data ? indexCloudRows(quoteRead.data, "order_code") : readCloudIndex(tenantId, "quote-index");
  if (customerCloudRows) writeCloudIndex(tenantId, "customer-index", customerIndex);
  if (!quoteRead.error && quoteRead.data) writeCloudIndex(tenantId, "quote-index", quoteIndex);

  const planned = buildTenantRows(tenantId, settings, customers, quotes, trash, customerIndex, quoteIndex);

  const settingsFps = readSyncMap(tenantId, "settings-fp");
  const settingsChanged = changedRows([planned.settingsRow], settingsFps, "tenant_id");
  if (settingsChanged.length && await queueUpsert("tenant_settings", settingsChanged, "tenant_id", false)) writeSyncMap(tenantId, "settings-fp", rememberRows(settingsChanged, settingsFps, "tenant_id"));

  const customerFps = readSyncMap(tenantId, "customer-fp");
  const customersChanged = stampUpdatedAt(changedRows(planned.customerRows, customerFps), nowIso, customersHaveUpdatedAt);
  if (customersChanged.length && await queueUpsert("customers", customersChanged, "id", false)) writeSyncMap(tenantId, "customer-fp", rememberRows(customersChanged, customerFps));

  const quoteFps = readSyncMap(tenantId, "quote-fp");
  const quotesChanged = stampUpdatedAt(changedRows(planned.quoteRows, quoteFps), nowIso);
  if (quotesChanged.length && await queueUpsert("quotes", quotesChanged, "id", false)) writeSyncMap(tenantId, "quote-fp", rememberRows(quotesChanged, quoteFps));
  const cloudCustomers = planned.customerRows;
  if (financeCloudEnabled && deletedFinanceIds.length) {
    // Each tombstone is sent once (insert-or-ignore keeps the original deleted_at in the cloud).
    const sent = readSyncSet(tenantId, "tombstones-sent");
    const tombstones = pendingTombstones(deletedFinanceIds, sent, deletedFinanceAt, tenantId);
    if (tombstones.length) {
      // bestEffort: the live table may not accept writes yet (RLS without policy); the delete below still propagates.
    await queueUpsert("financial_transaction_tombstones", tombstones, "id", false, { ignoreDuplicates: true, bestEffort: true });
      for (const row of tombstones) await queueDelete("financial_transactions", row.id, false);
      // Either applied or persisted in the offline queue; never resend from here.
      tombstones.forEach((row) => sent.add(row.id));
      writeSyncSet(tenantId, "tombstones-sent", sent);
    }
  }
  // Kimlik çözümleme: müşteri önce kendi bulut kimliğiyle, yoksa adıyla; teklif önce kimliği, yoksa koduyla.
  let syncedCustomerIds: Map<string, string> | null = null;
  let syncedCustomerIdSet = new Set<string>();
  const quoteIdByCode = new Map<string, string>(quoteIndex.byKey);
  const quoteIdSet = new Set<string>(quoteIndex.ids);
  planned.quoteRows.forEach((row: any) => { if (row?.id) { quoteIdSet.add(String(row.id)); const key = String(row.order_code || "").toLocaleLowerCase("tr"); if (key && !quoteIdByCode.has(key)) quoteIdByCode.set(key, String(row.id)); } });
  const ensureCustomerIds = async () => {
    if (syncedCustomerIds) return syncedCustomerIds;
    const { data: syncedCustomers } = await supabase!.from("customers").select("id,name").eq("tenant_id", tenantId);
    syncedCustomerIds = new Map((syncedCustomers || []).map((row: any) => [String(row.name).toLocaleLowerCase("tr"), row.id]));
    cloudCustomers.forEach((row: any) => { if (!syncedCustomerIds!.has(String(row.name).toLocaleLowerCase("tr"))) syncedCustomerIds!.set(String(row.name).toLocaleLowerCase("tr"), row.id); });
    syncedCustomerIdSet = new Set([...(syncedCustomers || []).map((row: any) => String(row.id)), ...cloudCustomers.map((row: any) => String(row.id))]);
    return syncedCustomerIds;
  };
  const refsFor = async (item: { customerId?: string; customerName?: string; quoteId?: string; quoteCode?: string }) => {
    const byName = await ensureCustomerIds();
    const customerId = isUuidLike(item.customerId) && syncedCustomerIdSet.has(item.customerId) ? item.customerId : (byName.get(String(item.customerName || "").toLocaleLowerCase("tr")) || null);
    const quoteId = isUuidLike(item.quoteId) && quoteIdSet.has(item.quoteId) ? item.quoteId : (item.quoteCode ? quoteIdByCode.get(String(item.quoteCode).toLocaleLowerCase("tr")) || null : null);
    return { customerId, quoteId };
  };
  if (financeCloudEnabled && financeExtras) {
    // Hesaplar önce: hareketler bu hesaplara başvurur.
    const order: ExtraKey[] = ["accounts", "parties", "recurring", "transfers", "installments", "bills", "cheques", "cashCounts"];
    for (const key of order) {
      const items: any[] = (financeExtras as any)[key] || [];
      if (!items.length) continue;
      const rows: Record<string, unknown>[] = [];
      for (const item of items) {
        if (key === "accounts") rows.push(accountToRow(tenantId, item));
        else if (key === "transfers") rows.push(transferToRow(tenantId, item));
        else if (key === "recurring") rows.push(recurringToRow(tenantId, item));
        else if (key === "parties") rows.push(partyToRow(tenantId, item));
        else if (key === "bills") rows.push(billToRow(tenantId, item, { quoteId: (await refsFor(item)).quoteId }));
        else if (key === "cheques") rows.push(chequeToRow(tenantId, item, await refsFor(item)));
        else if (key === "cashCounts") rows.push(cashCountToRow(tenantId, item));
        else rows.push(installmentToRow(tenantId, item, await refsFor(item)));
      }
      const fps = readSyncMap(tenantId, "fx-" + key + "-fp");
      const changed = rows.filter((row) => fps[String(row.id)] !== rowPrint(normalizeExtraRow(key, row as Record<string, any>)));
      if (changed.length && await queueUpsert(EXTRA_TABLES[key], changed, "id", false)) {
        changed.forEach((row) => { fps[String(row.id)] = rowPrint(normalizeExtraRow(key, row as Record<string, any>)); });
        writeSyncMap(tenantId, "fx-" + key + "-fp", fps);
      }
    }
  }
  if (financeCloudEnabled && financeEntries.length) {
    const deleted = new Set(deletedFinanceIds.map(String));
    const rows: Record<string, any>[] = [];
    for (const entry of financeEntries) {
      if (deleted.has(String(entry.id)) || !isUuidLike(entry.id)) continue;
      rows.push(entryToRow(tenantId, entry, await refsFor(entry)));
    }
    const fingerprints = readSyncMap(tenantId, "finance-fp");
    const changed = changedFinanceRows(rows, fingerprints);
    if (changed.length) {
      const applied = await queueUpsert("financial_transactions", changed, "id", false);
      if (applied) {
        changed.forEach((row) => { fingerprints[String(row.id)] = financeFingerprint(row); });
        writeSyncMap(tenantId, "finance-fp", fingerprints);
      }
    }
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
  // Tüm okumalar tek dalgada, paralel (girişte bekleme süresini kısaltır).
  const optional = async (table: string, order: string) => {
    const result = await supabase!.from(table).select("*").eq("tenant_id", tenantId).order(order, { ascending: true });
    if (result.error) { if (["PGRST205", "42P01"].includes(result.error.code || "")) return null; throw result.error; }
    return result.data || [];
  };
  const [settingsResult, customersResult, quotesResult, financeResult, tombstoneResult, features, financeAccounts, financeTransfers, financeInstallments, financeRecurring, financeParties, financeBills, financeCheques, financeCashCounts] = await Promise.all([
    supabase.from("tenant_settings").select("*").eq("tenant_id", tenantId).maybeSingle(),
    supabase.from("customers").select("*").eq("tenant_id", tenantId).order("created_at", { ascending: true }),
    supabase.from("quotes").select("*,customer:customers(name,phone,address)").eq("tenant_id", tenantId).order("created_at", { ascending: false }),
    supabase.from("financial_transactions").select("*").eq("tenant_id", tenantId).order("transaction_date", { ascending: false }),
    supabase.from("financial_transaction_tombstones").select("id").eq("tenant_id", tenantId),
    optional("tenant_features", "tenant_id"),
    optional("finance_accounts", "created_at"),
    optional("finance_transfers", "transfer_date"),
    optional("finance_installments", "due_date"),
    optional("finance_recurring", "created_at"),
    optional("finance_parties", "created_at"),
    optional("finance_bills", "bill_date"),
    optional("finance_cheques", "due_date"),
    optional("finance_cash_counts", "count_date"),
  ]);
  const error = settingsResult.error || customersResult.error || quotesResult.error;
  if (error) throw error;
  const missingFinanceTable = financeResult.error && ["PGRST205", "42P01"].includes(financeResult.error.code || "");
  const missingTombstoneTable = tombstoneResult.error && ["PGRST205", "42P01"].includes(tombstoneResult.error.code || "");
  if (financeResult.error && !missingFinanceTable) throw financeResult.error;
  if (tombstoneResult.error && !missingTombstoneTable) throw tombstoneResult.error;
  const featureRow = features && features.length ? (features[0] as any) : null;
  const financeEnabled = featureRow ? featureRow.finance_enabled !== false : true;
  return {
    settings: settingsResult.data,
    customers: customersResult.data || [],
    quotes: quotesResult.data || [],
    financeEntries: financeResult.data || [],
    financeCloudEnabled: !missingFinanceTable && financeEnabled,
    financeEnabled,
    planFeatures: featureRow && featureRow.features && typeof featureRow.features === "object" ? featureRow.features as Record<string, boolean> : null,
    planId: featureRow ? String(featureRow.plan_id || "") : "",
    financeExtrasSupported: financeAccounts !== null,
    financeAccounts: financeAccounts || [],
    financeTransfers: financeTransfers || [],
    financeInstallments: financeInstallments || [],
    financeRecurring: financeRecurring || [],
    financeParties: financeParties || [],
    financeBills: financeBills || [],
    financeCheques: financeCheques || [],
    financeCashCounts: financeCashCounts || [],
    deletedFinanceIds: (tombstoneResult.data || []).map((row: any) => String(row.id)),
  };
}

/** Admin session call to the admin-audit-log edge function (used by lib/admin-api). */
export function invokeAdminEdge(body: Record<string, unknown>) {
  return invokeAudit(body);
}
