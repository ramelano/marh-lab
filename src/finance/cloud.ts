// Ön muhasebe ↔ Supabase satır dönüşümleri ve yerel/bulut birleştirme (saf fonksiyonlar).
import type { FinanceAccount, FinanceBill, FinanceCashCount, FinanceCheque, FinanceEntry, FinanceExtras, FinanceInstallment, FinanceParty, FinanceRecurring, FinanceTransfer } from "./model";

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
  parties: "finance_parties",
  bills: "finance_bills",
  cheques: "finance_cheques",
  cashCounts: "finance_cash_counts",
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
    partyId: str(row.party_id),
    documentType: str(row.document_type),
    documentNo: str(row.document_no),
    chequeId: str(row.cheque_id),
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
    party_id: uuidOrNull(entry.partyId),
    document_type: entry.documentType ? String(entry.documentType) : null,
    document_no: entry.documentNo ? String(entry.documentNo).slice(0, 60) : null,
    cheque_id: uuidOrNull(entry.chequeId),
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
const del = (row: any) => ({ isDeleted: Boolean(row.is_deleted), deletedAt: row.deleted_at || null, updatedAt: str(row.updated_at) });
export function partyFromRow(row: any): FinanceParty {
  return { id: str(row.id), name: str(row.name), kind: (["supplier", "subcontractor", "other"].includes(row.kind) ? row.kind : "supplier"), phone: str(row.phone), email: str(row.email), taxOffice: str(row.tax_office), taxNo: str(row.tax_no), iban: str(row.iban), address: str(row.address), note: str(row.note), openingBalance: num(row.opening_balance), isArchived: Boolean(row.is_archived), ...del(row) };
}
export function billFromRow(row: any): FinanceBill {
  return { id: str(row.id), partyId: str(row.party_id), date: str(row.bill_date).slice(0, 10), dueDate: str(row.due_date).slice(0, 10), amount: num(row.amount), documentType: str(row.document_type), documentNo: str(row.document_no), category: str(row.category), quoteId: str(row.quote_id), quoteCode: str(row.quote_code), description: str(row.description), vatRate: row.vat_rate == null ? null : num(row.vat_rate), attachmentPath: str(row.attachment_path), ...del(row) };
}
const CHEQUE_STATUSES = ["portfolio", "collected", "endorsed", "paid", "bounced", "returned", "cancelled"];
export function chequeFromRow(row: any): FinanceCheque {
  return { id: str(row.id), kind: row.kind === "senet" ? "senet" : "cek", direction: row.direction === "out" ? "out" : "in", serialNo: str(row.serial_no), bankName: str(row.bank_name), drawerName: str(row.drawer_name), partyId: str(row.party_id), customerId: str(row.customer_id), customerName: str(row.customer_name), quoteId: str(row.quote_id), quoteCode: str(row.quote_code), amount: num(row.amount), issueDate: str(row.issue_date).slice(0, 10), dueDate: str(row.due_date).slice(0, 10), status: (CHEQUE_STATUSES.includes(row.status) ? row.status : "portfolio"), entryId: str(row.entry_id), settleEntryId: str(row.settle_entry_id), endorsedPartyId: str(row.endorsed_party_id), note: str(row.note), ...del(row) };
}
export function cashCountFromRow(row: any): FinanceCashCount {
  const breakdown: Record<string, number> = {};
  if (row.breakdown && typeof row.breakdown === "object") for (const [k, v] of Object.entries(row.breakdown)) if (Number.isFinite(Number(v))) breakdown[k] = Number(v);
  return { id: str(row.id), date: str(row.count_date).slice(0, 10), accountId: str(row.account_id), expected: num(row.expected), counted: num(row.counted), difference: num(row.difference), breakdown, note: str(row.note), adjustmentEntryId: str(row.adjustment_entry_id), ...del(row) };
}
const soft = (item: { isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string }) => ({ is_deleted: Boolean(item.isDeleted), deleted_at: item.isDeleted ? item.deletedAt || item.updatedAt || new Date().toISOString() : null, updated_at: item.updatedAt || new Date().toISOString() });
export function accountToRow(tenantId: string, a: FinanceAccount) { return { id: a.id, tenant_id: tenantId, name: a.name || "Hesap", account_type: a.type || "cash", opening_balance: num(a.openingBalance), sort_order: Math.trunc(num(a.sortOrder)), is_archived: Boolean(a.isArchived), ...soft(a) }; }
export function transferToRow(tenantId: string, t: FinanceTransfer) { return { id: t.id, tenant_id: tenantId, from_account_id: t.fromAccountId, to_account_id: t.toAccountId, amount: num(t.amount), transfer_date: dateOrNull(t.date), description: t.description || "", ...soft(t) }; }
export function installmentToRow(tenantId: string, i: FinanceInstallment, refs: { customerId: string | null; quoteId: string | null }) { return { id: i.id, tenant_id: tenantId, quote_id: refs.quoteId, quote_code: i.quoteCode || null, customer_id: refs.customerId, customer_name: i.customerName || "", direction: i.direction === "out" ? "out" : "in", amount: num(i.amount), due_date: dateOrNull(i.dueDate), description: i.description || "", status: i.status || "open", paid_entry_id: uuidOrNull(i.paidEntryId), ...soft(i) }; }
export function recurringToRow(tenantId: string, r: FinanceRecurring) { return { id: r.id, tenant_id: tenantId, name: r.name || "", category: r.category || "", amount: num(r.amount), account_id: uuidOrNull(r.accountId), payment_method: r.paymentMethod || null, day_of_month: Math.min(28, Math.max(1, Math.trunc(num(r.dayOfMonth, 1)))), start_period: r.startPeriod, is_active: r.isActive !== false, ...soft(r) }; }

export function partyToRow(tenantId: string, p: FinanceParty) { return { id: p.id, tenant_id: tenantId, name: (p.name || "Cari").slice(0, 120), kind: p.kind || "supplier", phone: p.phone || "", email: p.email || "", tax_office: p.taxOffice || "", tax_no: p.taxNo || "", iban: p.iban || "", address: p.address || "", note: p.note || "", opening_balance: num(p.openingBalance), is_archived: Boolean(p.isArchived), ...soft(p) }; }
export function billToRow(tenantId: string, b: FinanceBill, refs: { quoteId: string | null }) { return { id: b.id, tenant_id: tenantId, party_id: uuidOrNull(b.partyId), bill_date: dateOrNull(b.date), due_date: dateOrNull(b.dueDate), amount: num(b.amount), document_type: b.documentType || "", document_no: b.documentNo || "", category: b.category || "", quote_id: refs.quoteId, quote_code: b.quoteCode || null, description: b.description || "", vat_rate: b.vatRate == null || !Number.isFinite(Number(b.vatRate)) ? null : Number(b.vatRate), attachment_path: b.attachmentPath || null, ...soft(b) }; }
export function chequeToRow(tenantId: string, c: FinanceCheque, refs: { customerId: string | null; quoteId: string | null }) { return { id: c.id, tenant_id: tenantId, kind: c.kind === "senet" ? "senet" : "cek", direction: c.direction === "out" ? "out" : "in", serial_no: c.serialNo || "", bank_name: c.bankName || "", drawer_name: c.drawerName || "", party_id: uuidOrNull(c.partyId), customer_id: refs.customerId, customer_name: c.customerName || "", quote_id: refs.quoteId, quote_code: c.quoteCode || null, amount: num(c.amount), issue_date: dateOrNull(c.issueDate), due_date: dateOrNull(c.dueDate), status: c.status || "portfolio", entry_id: uuidOrNull(c.entryId), settle_entry_id: uuidOrNull(c.settleEntryId), endorsed_party_id: uuidOrNull(c.endorsedPartyId), note: c.note || "", ...soft(c) }; }
export function cashCountToRow(tenantId: string, c: FinanceCashCount) { return { id: c.id, tenant_id: tenantId, count_date: dateOrNull(c.date), account_id: uuidOrNull(c.accountId), expected: num(c.expected), counted: num(c.counted), difference: num(c.difference), breakdown: c.breakdown || {}, note: c.note || "", adjustment_entry_id: uuidOrNull(c.adjustmentEntryId), ...soft(c) }; }

export function extrasFromSnapshot(snapshot: { financeAccounts?: any[] | null; financeTransfers?: any[] | null; financeInstallments?: any[] | null; financeRecurring?: any[] | null; financeParties?: any[] | null; financeBills?: any[] | null; financeCheques?: any[] | null; financeCashCounts?: any[] | null }): FinanceExtras {
  return {
    accounts: (snapshot.financeAccounts || []).filter(Boolean).map(accountFromRow),
    transfers: (snapshot.financeTransfers || []).filter(Boolean).map(transferFromRow),
    installments: (snapshot.financeInstallments || []).filter(Boolean).map(installmentFromRow),
    recurring: (snapshot.financeRecurring || []).filter(Boolean).map(recurringFromRow),
    parties: (snapshot.financeParties || []).filter(Boolean).map(partyFromRow),
    bills: (snapshot.financeBills || []).filter(Boolean).map(billFromRow),
    cheques: (snapshot.financeCheques || []).filter(Boolean).map(chequeFromRow),
    cashCounts: (snapshot.financeCashCounts || []).filter(Boolean).map(cashCountFromRow),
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
