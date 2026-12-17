// Pure helpers for the offline queue and finance sync. Kept free of browser /
// Supabase dependencies so they can be unit tested.

export type QueueJob = {
  id: string;
  table: string;
  rows: Record<string, unknown>[];
  conflict: string;
  operation?: "upsert" | "delete" | "audit";
  filterId?: string;
  updatedAt?: string;
  ignoreDuplicates?: boolean;
  /**
   * Optional side-channel write (e.g. finance tombstones). Never shown in the
   * "kaydedilemedi" banner; dropped with a warning on a permanent error.
   */
  bestEffort?: boolean;
  /** Number of failed attempts so far. */
  attempts?: number;
  /** Epoch ms; the job is skipped by flush until this time. */
  nextAttemptAt?: number;
  lastError?: string;
  failedAt?: string;
};

/** After this many permanent (non-network) failures a data job is moved to the failed list. */
export const MAX_PERMANENT_ATTEMPTS = 5;
/** Audit jobs that cannot be delivered are dropped after this age. */
export const AUDIT_JOB_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function backoffMs(attempts: number) {
  const step = Math.max(1, attempts);
  return Math.min(15_000 * 2 ** (step - 1), 30 * 60 * 1000);
}

const PERMANENT_CODES = new Set(["42501", "42P01", "42703", "PGRST204", "PGRST205", "22P02", "23502", "23503", "23505", "23514", "22001", "22003"]);

/** Network/offline problems are transient; schema, permission and validation errors are permanent. */
export function isPermanentError(error: unknown) {
  const value = error as any;
  const code = String(value?.code ?? "");
  if (PERMANENT_CODES.has(code)) return true;
  const status = Number(value?.status ?? value?.statusCode ?? 0);
  if ([400, 401, 403, 404, 409, 422].includes(status)) return true;
  const message = String(value?.message ?? value ?? "").toLowerCase();
  if (message.includes("failed to fetch") || message.includes("network") || message.includes("load failed") || message.includes("timeout")) return false;
  if (message.includes("permission denied") || message.includes("row-level security") || message.includes("does not exist")) return true;
  return false;
}

export function jobKey(job: QueueJob) {
  if (job.operation === "delete") return `${job.table}:delete:${job.filterId}`;
  return `${job.table}:${job.operation || "upsert"}:${job.conflict}:${job.rows.map((row) => String(row[job.conflict] || row.id || "")).join(",")}`;
}

/**
 * A delete for (table, id) supersedes pending upserts of that row only. Other rows
 * in the same batch job are kept (the old code dropped the whole batch).
 */
export function removeRowFromUpsertJobs(queue: QueueJob[], table: string, id: string) {
  const output: QueueJob[] = [];
  for (const item of queue) {
    if (item.table !== table || item.operation === "delete" || item.operation === "audit") { output.push(item); continue; }
    const rows = item.rows.filter((row) => String(row.id || "") !== String(id));
    if (rows.length === item.rows.length) output.push(item);
    else if (rows.length) output.push({ ...item, rows });
  }
  return output;
}

export function enqueueJob(queue: QueueJob[], job: QueueJob) {
  let next = job.operation === "delete" && job.filterId ? removeRowFromUpsertJobs(queue, job.table, job.filterId) : [...queue];
  const key = jobKey(job);
  const index = next.findIndex((item) => jobKey(item) === key);
  if (index >= 0) next[index] = { ...job, attempts: 0, nextAttemptAt: undefined, lastError: undefined };
  else next.push(job);
  return next;
}

/** Mark a failed attempt. Returns the updated job and whether it should move to the failed list. */
export function recordFailure(job: QueueJob, error: unknown, now = Date.now()) {
  const attempts = (job.attempts || 0) + 1;
  const permanent = isPermanentError(error);
  const message = String((error as any)?.message ?? (error as any)?.code ?? error ?? "").slice(0, 300);
  const updated: QueueJob = { ...job, attempts, nextAttemptAt: now + backoffMs(attempts), lastError: message };
  const drop = isBestEffortJob(job) && permanent;
  const moveToFailed = !drop && !isBestEffortJob(job) && job.operation !== "audit" && permanent && attempts >= MAX_PERMANENT_ATTEMPTS;
  return { job: moveToFailed ? { ...updated, failedAt: new Date(now).toISOString() } : updated, moveToFailed, drop };
}

export function isDue(job: QueueJob, now = Date.now()) {
  return !job.nextAttemptAt || job.nextAttemptAt <= now;
}

export function isStaleAuditJob(job: QueueJob, now = Date.now()) {
  if (job.operation !== "audit") return false;
  const created = Date.parse(job.updatedAt || "");
  return Number.isFinite(created) && now - created > AUDIT_JOB_MAX_AGE_MS;
}

/** Fingerprint of a financial_transactions payload, ignoring updated_at. */
export function financeFingerprint(row: Record<string, any>) {
  return JSON.stringify([
    String(row.id ?? ""),
    row.customer_id ?? null,
    String(row.customer_name ?? ""),
    row.quote_code ?? null,
    String(row.kind ?? ""),
    Number(row.amount || 0),
    row.transaction_date ?? null,
    row.due_date ?? null,
    Boolean(row.is_closed),
    String(row.description ?? ""),
    // Ön muhasebe alanları (finance_pro migration)
    row.payment_method ?? null,
    row.category ?? null,
    row.quote_id ?? null,
    row.account_id ?? null,
    row.vat_rate == null ? null : Number(row.vat_rate),
    row.installment_id ?? null,
    row.attachment_path ?? null,
    row.recurring_id ?? null,
    // 2. tur: cari, belge, çek bağlantısı
    row.party_id ?? null,
    row.document_type ?? null,
    row.document_no ?? null,
    row.cheque_id ?? null,
  ]);
}

/** Rows whose content changed since the last successful sync. */
export function changedFinanceRows<T extends Record<string, any>>(rows: T[], synced: Record<string, string>) {
  return rows.filter((row) => synced[String(row.id)] !== financeFingerprint(row));
}

/** Tombstones not yet handed to the cloud, each with its original deletion time. */
export function pendingTombstones(deletedIds: string[], sent: Set<string>, deletedAt: Record<string, string>, tenantId: string, nowIso = new Date().toISOString()) {
  const unique = [...new Set(deletedIds.map(String))];
  return unique.filter((id) => !sent.has(id)).map((id) => ({ id, tenant_id: tenantId, deleted_at: deletedAt[id] || nowIso }));
}

/** Jobs the user sees in the queue banner: real data writes, not audit or best-effort jobs. */
export function isUserVisibleJob(job: QueueJob) {
  return job.operation !== "audit" && !isBestEffortJob(job);
}

/** Tombstone jobs queued before the bestEffort flag existed are treated the same way. */
export function isBestEffortJob(job: QueueJob) {
  return Boolean(job.bestEffort) || job.table === "financial_transaction_tombstones";
}

/**
 * True when Supabase refused the request because the caller is not (or no longer)
 * signed in: 401/403, permission denied (42501) or an expired / invalid JWT.
 */
export function isAuthRejection(error: unknown) {
  const value = error as any;
  if (!value) return false;
  const code = String(value?.code ?? "");
  if (code === "42501" || code === "PGRST301" || code === "PGRST302" || code === "PGRST303") return true;
  const status = Number(value?.status ?? value?.statusCode ?? 0);
  if (status === 401 || status === 403) return true;
  const message = String(value?.message ?? value ?? "").toLowerCase();
  return message.includes("permission denied") || message.includes("jwt expired") || message.includes("invalid jwt");
}

/**
 * Rows of a table that are still waiting in the offline queue (pending or failed
 * upserts) for one tenant. Later jobs win, so pass the failed list first.
 */
export function queuedRowsFor(jobs: QueueJob[], table: string, tenantId: string) {
  const byId = new Map<string, Record<string, unknown>>();
  for (const job of jobs || []) {
    if (!job || job.table !== table || (job.operation && job.operation !== "upsert") || job.bestEffort) continue;
    for (const row of job.rows || []) {
      if (!row || String(row.tenant_id || "") !== tenantId || !row.id) continue;
      byId.set(String(row.id), row);
    }
  }
  return [...byId.values()];
}
