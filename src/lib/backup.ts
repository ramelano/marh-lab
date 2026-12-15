// JSON backup format. Version 2 adds finance data; version 1 files (no
// "version" field) are still accepted.

export const BACKUP_VERSION = 2;

export type BackupInput = {
  firmSettings: Record<string, any>;
  customers: any[];
  quotes: any[];
  trash: any[];
  financeEntries: any[];
  deletedFinanceIds: string[];
  deletedFinanceAt?: Record<string, string>;
};

export type ParsedBackup = {
  version: number;
  firmSettings?: Record<string, any>;
  customers?: any[];
  quotes?: any[];
  trash?: any[];
  financeEntries?: any[];
  deletedFinanceIds?: string[];
  deletedFinanceAt?: Record<string, string>;
  warnings: string[];
};

const SECRET_KEYS = /password|pass|secret|token/i;

export function stripSecrets<T extends Record<string, any>>(value: T): T {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !SECRET_KEYS.test(key))) as T;
}

export function buildBackup(input: BackupInput, now = new Date()) {
  return {
    app: "marh-lab",
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    firmSettings: stripSecrets(input.firmSettings || {}),
    customers: input.customers || [],
    quotes: input.quotes || [],
    trash: input.trash || [],
    financeEntries: input.financeEntries || [],
    deletedFinanceIds: [...new Set((input.deletedFinanceIds || []).map(String))],
    deletedFinanceAt: input.deletedFinanceAt || {},
  };
}

function listField(data: Record<string, any>, key: string, label: string, warnings: string[]) {
  if (data[key] === undefined) return undefined;
  if (Array.isArray(data[key])) return data[key];
  warnings.push(`${label} listesi dizi değil; mevcut liste korundu.`);
  return undefined;
}

export function parseBackup(raw: unknown): ParsedBackup {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Yedek dosyasının üst düzeyi nesne olmalıdır.");
  const data = raw as Record<string, any>;
  const warnings: string[] = [];
  const version = Number.isFinite(Number(data.version)) ? Number(data.version) : 1;
  const firmSettings = data.firmSettings && typeof data.firmSettings === "object" && !Array.isArray(data.firmSettings) ? stripSecrets(data.firmSettings) : undefined;
  const deletedRaw = listField(data, "deletedFinanceIds", "Silinen hareket", warnings);
  const deletedFinanceAt = data.deletedFinanceAt && typeof data.deletedFinanceAt === "object" && !Array.isArray(data.deletedFinanceAt)
    ? Object.fromEntries(Object.entries(data.deletedFinanceAt).filter(([, v]) => typeof v === "string")) as Record<string, string>
    : undefined;
  return {
    version,
    firmSettings,
    customers: listField(data, "customers", "Müşteri", warnings),
    quotes: listField(data, "quotes", "Teklif", warnings),
    trash: listField(data, "trash", "Çöp kutusu", warnings),
    financeEntries: listField(data, "financeEntries", "Muhasebe", warnings),
    deletedFinanceIds: deletedRaw ? deletedRaw.map((value: unknown) => String(value)) : undefined,
    deletedFinanceAt,
    warnings,
  };
}

/**
 * Finance restore: union of tombstones (a deleted row can not be revived because the
 * cloud tombstone would hide it again) and backup entries minus deleted ones.
 */
export function mergeFinanceRestore(currentDeleted: string[], backup: ParsedBackup) {
  const deleted = new Set([...(currentDeleted || []).map(String), ...(backup.deletedFinanceIds || [])]);
  if (!backup.financeEntries) return { financeEntries: undefined, deletedFinanceIds: [...deleted], skipped: 0 };
  const entries = backup.financeEntries.filter((entry) => entry && !deleted.has(String(entry.id)));
  return { financeEntries: entries, deletedFinanceIds: [...deleted], skipped: backup.financeEntries.length - entries.length };
}
