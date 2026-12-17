// Ön muhasebe ↔ Supabase satır dönüşümleri ve yerel/bulut birleştirme (saf fonksiyonlar).
import type { FinanceAccount, FinanceEntry, FinanceExtras, FinanceInstallment, FinanceRecurring, FinanceTransfer } from "./model";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuidLike = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const uuidOrNull = (v: unknown) => (isUuidLike(v) ? v : null);
const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v: unknown) => (v == null ? "" : String(v));
const dateOrNull = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : null);

export const EXTRA_TABLES = {
  accounts: "finance_accounts",
  transfers: "finance_transfers",
  installments: "finance_installments",
  recurring: "finance_recurring",
} as const;
export type ExtraKey = keyof typeof EXTRA_TABLES;

/** Bulut satırı → istemci kaydı. payment_method NULL ise "" (ekranda "Belirtilmemiş"). */
export function entryFromRow(row: any): FinanceEntry {
  return {
    id: str(row.id),
    customerId: str(row.customer_id),
    customerName: str(row.customer_name),
    quoteCode: str(row.quote_code),
    quoteId: str(row.quote_id),
    kind: str(row.kind) || "expense",
    amount: num(row.amount),
    date: str(row.transaction_date).slice(0, 10),
    dueDate: str(row.due_date).slice(0, 10),
    isClosed: Boolean(row.is_closed),
    description: str(row.description),
    paymentMethod: str(row.payment_method),
    category: str(row.category),
    accountId: str(row.account_id),
    vatRate: row.vat_rate == null ? null : num(row.vat_rate),
    installmentId: str(row.installment_id),
    attachmentPath: str(row.attachment_path),
    recurringId: str(row.recurring_id),
    updatedAt: str(row.updated_at),
  };
}

export function entryToRow(tenantId: string, entry: FinanceEntry, refs: { customerId: string | null; quoteId: string | null }) {
  return {
    id: entry.id,
    tenant_id: tenantId,
    customer_id: refs.customerId,
    customer_name: entry.customerName || "",
    quote_code: entry.quoteCode || null,
    kind: entry.kind,
    amount: num(entry.amount),
    transaction_date: entry.date,
    due_date: entry.dueDate || null,
    is_closed: Boolean(entry.isClosed),
    description: entry.description || "",
    payment_method: entry.paymentMethod ? String(entry.paymentMethod) : null,
    category: entry.category ? String(entry.category) : null,
    quote_id: refs.quoteId,
    account_id: uuidOrNull(entry.accountId),
    vat_rate: entry.vatRate == null || !Number.isFinite(Number(entry.vatRate)) ? null : Number(entry.vatRate),
    installment_id: uuidOrNull(entry.installmentId),
    attachment_path: entry.attachmentPath || null,
    recurring_id: uuidOrNull(entry.recurringId),
    updated_at: entry.updatedAt || new Date().toISOString(),
  };
}

export function accountFromRow(row: any): FinanceAccount {
  return { id: str(row.id), name: str(row.name), type: (["cash", "bank", "card", "other"].includes(row.account_type) ? row.account_type : "cash"), openingBalance: num(row.opening_balance), sortOrder: num(row.sort_order), isArchived: Boolean(row.is_archived), isDeleted: Boolean(row.is_deleted), deletedAt: row.deleted_at || null, updatedAt: str(row.updated_at) };
}
export function transferFromRow(row: any): FinanceTransfer {
  return { id: str(row.id), fromAccountId: str(row.from_account_id), toAccountId: str(row.to_account_id), amount: num(row.amount), date: str(row.transfer_date).slice(0, 10), description: str(row.description), isDeleted: Boolean(row.is_deleted), deletedAt: row.deleted_at || null, updatedAt: str(row.updated_at) };
}
export function installmentFromRow(row: any): FinanceInstallment {
  return { id: str(row.id), quoteId: str(row.quote_id), quoteCode: str(row.quote_code), customerId: str(row.customer_id), customerName: str(row.customer_name), direction: row.direction === "out" ? "out" : "in", amount: num(row.amount), dueDate: str(row.due_date).slice(0, 10), description: str(row.description), status: (["open", "paid", "cancelled"].includes(row.status) ? row.status : "open"), paidEntryId: str(row.paid_entry_id), isDeleted: Boolean(row.is_deleted), deletedAt: row.deleted_at || null, updatedAt: str(row.updated_at) };
}
export function recurringFromRow(row: any): FinanceRecurring {
  return { id: str(row.id), name: str(row.name), category: str(row.category), amount: num(row.amount), accountId: str(row.account_id), paymentMethod: str(row.payment_method), dayOfMonth: num(row.day_of_month, 1), startPeriod: str(row.start_period), isActive: row.is_active !== false, isDeleted: Boolean(row.is_deleted), deletedAt: row.deleted_at || null, updatedAt: str(row.updated_at) };
}
const soft = (item: { isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string }) => ({ is_deleted: Boolean(item.isDeleted), deleted_at: item.isDeleted ? item.deletedAt || item.updatedAt || new Date().toISOString() : null, updated_at: item.updatedAt || new Date().toISOString() });
export function accountToRow(tenantId: string, a: FinanceAccount) { return { id: a.id, tenant_id: tenantId, name: a.name || "Hesap", account_type: a.type || "cash", opening_balance: num(a.openingBalance), sort_order: Math.trunc(num(a.sortOrder)), is_archived: Boolean(a.isArchived), ...soft(a) }; }
export function transferToRow(tenantId: string, t: FinanceTransfer) { return { id: t.id, tenant_id: tenantId, from_account_id: t.fromAccountId, to_account_id: t.toAccountId, amount: num(t.amount), transfer_date: dateOrNull(t.date), description: t.description || "", ...soft(t) }; }
export function installmentToRow(tenantId: string, i: FinanceInstallment, refs: { customerId: string | null; quoteId: string | null }) { return { id: i.id, tenant_id: tenantId, quote_id: refs.quoteId, quote_code: i.quoteCode || null, customer_id: refs.customerId, customer_name: i.customerName || "", direction: i.direction === "out" ? "out" : "in", amount: num(i.amount), due_date: dateOrNull(i.dueDate), description: i.description || "", status: i.status || "open", paid_entry_id: uuidOrNull(i.paidEntryId), ...soft(i) }; }
export function recurringToRow(tenantId: string, r: FinanceRecurring) { return { id: r.id, tenant_id: tenantId, name: r.name || "", category: r.category || "", amount: num(r.amount), account_id: uuidOrNull(r.accountId), payment_method: r.paymentMethod || null, day_of_month: Math.min(28, Math.max(1, Math.trunc(num(r.dayOfMonth, 1)))), start_period: r.startPeriod, is_active: r.isActive !== false, ...soft(r) }; }

export function extrasFromSnapshot(snapshot: { financeAccounts?: any[] | null; financeTransfers?: any[] | null; financeInstallments?: any[] | null; financeRecurring?: any[] | null }): FinanceExtras {
  return {
    accounts: (snapshot.financeAccounts || []).filter(Boolean).map(accountFromRow),
    transfers: (snapshot.financeTransfers || []).filter(Boolean).map(transferFromRow),
    installments: (snapshot.financeInstallments || []).filter(Boolean).map(installmentFromRow),
    recurring: (snapshot.financeRecurring || []).filter(Boolean).map(recurringFromRow),
  };
}

/** Değişiklik tespiti için kararlı parmak izi (updated_at hariç, sıralı anahtarlar). */
export function rowPrint(row: Record<string, unknown>) {
  const { updated_at: _u, ...rest } = row;
  return JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k] ?? null]));
}

/**
 * Bulut yüklemesinde kuyruk koruması:
 *  - Bulut kopyası esastır,
 *  - Kuyrukta bekleyen (henüz gönderilmemiş) kayıtların yerel kopyası korunur,
 *  - Hiç eşitlenmemiş yeni yerel kayıtlar (bulutta yok, silinmemiş) kaybolmaz,
 *  - Daha önce eşitlenmiş ama buluttan kalkmış kayıtlar (başka cihazda silinmiş) düşer.
 */
export function mergeCloudWithLocal<T extends { id: string }>(remote: T[], local: T[], options: { syncedIds: Set<string>; queuedIds: Set<string>; deletedIds?: Set<string> }) {
  const deleted = options.deletedIds || new Set<string>();
  const localById = new Map(local.map((item) => [String(item.id), item]));
  const out = new Map<string, T>();
  for (const item of remote) {
    const id = String(item.id);
    if (deleted.has(id)) continue;
    out.set(id, options.queuedIds.has(id) && localById.has(id) ? localById.get(id)! : item);
  }
  for (const item of local) {
    const id = String(item.id);
    if (out.has(id) || deleted.has(id)) continue;
    if (options.queuedIds.has(id) || !options.syncedIds.has(id)) out.set(id, item);
  }
  return [...out.values()];
}
