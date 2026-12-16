// Pure planning helpers for id-based, changed-rows-only sync of customers,
// quotes and settings. No browser / Supabase dependencies (unit tested).

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

const VOLATILE = new Set(["updated_at", "deleted_at"]);

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).sort().reduce((out, key) => {
      if (!VOLATILE.has(key)) out[key] = stable((value as Record<string, unknown>)[key]);
      return out;
    }, {} as Record<string, unknown>);
  }
  return value;
}

/** Content fingerprint of a cloud row, ignoring timestamps that change on every write. */
export function rowFingerprint(row: Record<string, unknown>) {
  return JSON.stringify(stable(row));
}

/** Rows whose content differs from the last synced fingerprint (keyed by row id). */
export function changedRows<T extends Record<string, unknown>>(rows: T[], fingerprints: Record<string, string>, key = "id") {
  return rows.filter((row) => fingerprints[String(row[key])] !== rowFingerprint(row));
}

export function rememberRows(rows: Record<string, unknown>[], fingerprints: Record<string, string>, key = "id") {
  rows.forEach((row) => { fingerprints[String(row[key])] = rowFingerprint(row); });
  return fingerprints;
}

const lower = (value: unknown) => String(value || "").toLocaleLowerCase("tr");

/**
 * Chooses the cloud id for a local record. Priority:
 *   1. the local id, when it is a UUID that already exists in the cloud;
 *   2. the cloud row with the same natural key (customer name / order code),
 *      so records created by older app versions are not duplicated;
 *   3. the local id when it is a UUID (new record);
 *   4. a deterministic fallback id.
 */
export function resolveCloudId(localId: unknown, naturalKey: unknown, cloudIds: Set<string>, idByNaturalKey: Map<string, string>, fallback: () => string) {
  if (isUuid(localId) && cloudIds.has(localId)) return localId;
  const byKey = idByNaturalKey.get(lower(naturalKey));
  if (byKey) return byKey;
  if (isUuid(localId)) return localId;
  return fallback();
}

export function indexCloudRows(rows: Array<Record<string, unknown>> | null | undefined, naturalKey: string) {
  const ids = new Set<string>();
  const byKey = new Map<string, string>();
  (rows || []).forEach((row) => {
    const id = String(row.id || "");
    if (!id) return;
    ids.add(id);
    const key = lower(row[naturalKey]);
    if (key && !byKey.has(key)) byKey.set(key, id);
  });
  return { ids, byKey };
}

/** Stamps updated_at on the rows that are about to be uploaded. */
export function stampUpdatedAt<T extends Record<string, unknown>>(rows: T[], nowIso: string, enabled = true) {
  return enabled ? rows.map((row) => ({ ...row, updated_at: nowIso })) : rows;
}
