// JSON backup format. Version 2 adds finance data, version 3 adds the
// ön muhasebe extras (kasa/banka hesapları, virmanlar, taksitler, tekrarlayan
// giderler). Version 1 files (no "version" field) are still accepted.

export const BACKUP_VERSION = 5;

export type BackupFinanceExtras = { accounts: any[]; transfers: any[]; installments: any[]; recurring: any[]; parties?: any[]; bills?: any[]; cheques?: any[]; cashCounts?: any[] };
const EXTRA_KEYS = ["accounts", "transfers", "installments", "recurring", "parties", "bills", "cheques", "cashCounts"] as const;

export type BackupInput = {
  firmSettings: Record<string, any>;
  customers: any[];
  quotes: any[];
  trash: any[];
  financeEntries: any[];
  deletedFinanceIds: string[];
  deletedFinanceAt?: Record<string, string>;
  financeExtras?: BackupFinanceExtras | null;
  glassOrders?: any[];
  glassPrices?: any[];
  glassPayments?: any[];
  workshopSettings?: Record<string, any> | null;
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
  financeExtras?: BackupFinanceExtras;
  glassOrders?: any[];
  glassPrices?: any[];
  glassPayments?: any[];
  workshopSettings?: Record<string, any>;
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
    financeExtras: {
      accounts: input.financeExtras?.accounts || [],
      transfers: input.financeExtras?.transfers || [],
      installments: input.financeExtras?.installments || [],
      recurring: input.financeExtras?.recurring || [],
      parties: input.financeExtras?.parties || [],
      bills: input.financeExtras?.bills || [],
      cheques: input.financeExtras?.cheques || [],
      cashCounts: input.financeExtras?.cashCounts || [],
    },
    glassOrders: input.glassOrders || [],
    glassPrices: input.glassPrices || [],
    glassPayments: input.glassPayments || [],
    workshopSettings: input.workshopSettings || {},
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
  let financeExtras: BackupFinanceExtras | undefined;
  if (data.financeExtras !== undefined) {
    if (data.financeExtras && typeof data.financeExtras === "object" && !Array.isArray(data.financeExtras)) {
      financeExtras = { accounts: [], transfers: [], installments: [], recurring: [], parties: [], bills: [], cheques: [], cashCounts: [] };
      for (const key of EXTRA_KEYS) {
        const list = data.financeExtras[key];
        if (list === undefined) continue;
        if (Array.isArray(list)) financeExtras[key] = list.filter((item: any) => item && typeof item === "object" && typeof item.id === "string");
        else warnings.push(key + " listesi dizi değil; atlandı.");
      }
    } else warnings.push("Ön muhasebe ek verisi nesne değil; atlandı.");
  }
  return {
    version,
    financeExtras,
    firmSettings,
    customers: listField(data, "customers", "Müşteri", warnings),
    quotes: listField(data, "quotes", "Teklif", warnings),
    trash: listField(data, "trash", "Çöp kutusu", warnings),
    financeEntries: listField(data, "financeEntries", "Muhasebe", warnings),
    glassOrders: listField(data, "glassOrders", "Cam siparişi", warnings),
    glassPrices: listField(data, "glassPrices", "Cam fiyat listesi", warnings),
    glassPayments: listField(data, "glassPayments", "Camcı ödemesi", warnings),
    workshopSettings: data.workshopSettings && typeof data.workshopSettings === "object" && !Array.isArray(data.workshopSettings) ? data.workshopSettings : undefined,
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

/** Ek muhasebe listelerini kimliğe göre birleştirir; aynı kayıtta daha yeni updatedAt kazanır. */
export function mergeExtrasRestore(current: BackupFinanceExtras, backup: BackupFinanceExtras | undefined): BackupFinanceExtras {
  if (!backup) return current;
  const out = { ...current } as BackupFinanceExtras;
  for (const key of EXTRA_KEYS) {
    const map = new Map<string, any>((current[key] || []).map((item: any) => [String(item.id), item]));
    for (const item of backup[key] || []) {
      const existing = map.get(String(item.id));
      if (!existing || String(item.updatedAt || "") > String(existing.updatedAt || "")) map.set(String(item.id), item);
    }
    out[key] = [...map.values()];
  }
  for (const key of EXTRA_KEYS) if (!Array.isArray(out[key])) out[key] = [];
  return out;
}
