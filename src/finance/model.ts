// Ön muhasebe: saf hesaplama modülü (tarayıcı/Supabase bağımlılığı yok, birim testli).
// Tutarlar KDV dahildir. Bakiye kuralları:
//  * Gider (expense) müşteri alacağını ETKİLEMEZ; yalnız kasa/kâr. İşe bağlıysa "maliyet" sayılır.
//  * Onaylı teklifler "tahsilat bekleyen iş"tir; işe bağlı tahsilatlar doğrudan, bağlanmamış
//    müşteri tahsilatları en eski işten başlayarak (FIFO) dağıtılır; artan kısım "avans"tır.
//  * Vadeli eski kayıtlar (dueDate dolu, kapatılmamış) gerçekleşmiş sayılmaz (beklenen ödeme).

export type FinanceKind = "income" | "expense" | "refund" | "adjustment_in" | "adjustment_out";
export type FinanceEntry = {
  id: string;
  customerId?: string;
  customerName?: string;
  quoteCode?: string;
  quoteId?: string;
  kind: FinanceKind | string;
  amount: number;
  date: string;
  paymentMethod?: string;
  dueDate?: string;
  isClosed?: boolean;
  description?: string;
  category?: string;
  accountId?: string;
  vatRate?: number | null;
  installmentId?: string;
  attachmentPath?: string;
  recurringId?: string;
  partyId?: string;
  documentType?: string;
  documentNo?: string;
  chequeId?: string;
  updatedAt?: string;
};
export type AccountType = "cash" | "bank" | "card" | "other";
export type FinanceAccount = { id: string; name: string; type: AccountType; openingBalance: number; sortOrder: number; isArchived?: boolean; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type FinanceTransfer = { id: string; fromAccountId: string; toAccountId: string; amount: number; date: string; description?: string; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type FinanceInstallment = { id: string; quoteId?: string; quoteCode?: string; customerId?: string; customerName: string; direction: "in" | "out"; amount: number; dueDate: string; description?: string; status: "open" | "paid" | "cancelled"; paidEntryId?: string; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type FinanceRecurring = { id: string; name: string; category: string; amount: number; accountId?: string; paymentMethod?: string; dayOfMonth: number; startPeriod: string; isActive: boolean; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type PartyKind = "supplier" | "subcontractor" | "other";
export type FinanceParty = { id: string; name: string; kind: PartyKind; phone?: string; email?: string; taxOffice?: string; taxNo?: string; iban?: string; address?: string; note?: string; openingBalance: number; isArchived?: boolean; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type FinanceBill = { id: string; partyId: string; date: string; dueDate?: string; amount: number; documentType?: string; documentNo?: string; category?: string; quoteId?: string; quoteCode?: string; description?: string; vatRate?: number | null; attachmentPath?: string; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type ChequeStatus = "portfolio" | "collected" | "endorsed" | "paid" | "bounced" | "returned" | "cancelled";
export type FinanceCheque = { id: string; kind: "cek" | "senet"; direction: "in" | "out"; serialNo?: string; bankName?: string; drawerName?: string; partyId?: string; customerId?: string; customerName?: string; quoteId?: string; quoteCode?: string; amount: number; issueDate?: string; dueDate: string; status: ChequeStatus; entryId?: string; settleEntryId?: string; endorsedPartyId?: string; note?: string; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type FinanceCashCount = { id: string; date: string; accountId: string; expected: number; counted: number; difference: number; breakdown?: Record<string, number>; note?: string; adjustmentEntryId?: string; isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string };
export type FinanceExtras = { accounts: FinanceAccount[]; transfers: FinanceTransfer[]; installments: FinanceInstallment[]; recurring: FinanceRecurring[]; parties: FinanceParty[]; bills: FinanceBill[]; cheques: FinanceCheque[]; cashCounts: FinanceCashCount[] };
export type CustomerLike = { id: string; name: string };
export type JobLike = { id: string; orderCode: string; customerName: string; total: number; date?: string; projectTitle?: string };

export const EMPTY_EXTRAS: FinanceExtras = { accounts: [], transfers: [], installments: [], recurring: [], parties: [], bills: [], cheques: [], cashCounts: [] };
/** Eski yedek/yerel kayıtlarda olmayan dizileri tamamlar. */
export function normalizeExtras(value: Partial<FinanceExtras> | null | undefined): FinanceExtras {
  const v = value || {};
  const arr = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
  return { accounts: arr(v.accounts), transfers: arr(v.transfers), installments: arr(v.installments), recurring: arr(v.recurring), parties: arr(v.parties), bills: arr(v.bills), cheques: arr(v.cheques), cashCounts: arr(v.cashCounts) };
}
export const PAYMENT_METHODS = ["Nakit", "Havale/EFT", "Kredi kartı", "Çek", "Senet", "Diğer"];
export const UNSPECIFIED_METHOD = "Belirtilmemiş";
export const INCOME_CATEGORIES = ["Tahsilat", "Kapora", "Diğer gelir"];
export const EXPENSE_CATEGORIES = ["Malzeme", "İşçilik", "Kira", "Yakıt / Ulaşım", "Fatura (elektrik, su, internet)", "Vergi / SGK", "Maaş", "Ekipman", "Tedarikçi ödemesi", "Diğer gider"];
export const KIND_LABELS: Record<string, string> = { income: "Para geldi", expense: "Para çıktı", refund: "İade", adjustment_in: "Düzeltme (+)", adjustment_out: "Düzeltme (−)" };
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = { cash: "Nakit kasa", bank: "Banka", card: "Kredi kartı", other: "Diğer" };
export const VAT_RATES = [0, 1, 10, 20];

export function methodLabel(value: unknown) { const v = String(value || "").trim(); return v || UNSPECIFIED_METHOD; }
export const isIncomingKind = (kind: string) => kind === "income" || kind === "adjustment_in";
export const isCustomerMoneyKind = (kind: string) => kind === "income" || kind === "adjustment_in" || kind === "refund" || kind === "adjustment_out";
export function signedAmount(entry: Pick<FinanceEntry, "kind" | "amount">) { const a = Number(entry.amount) || 0; return isIncomingKind(String(entry.kind)) ? a : -a; }
export function isRealized(entry: Pick<FinanceEntry, "dueDate" | "isClosed">) { return !entry.dueDate || Boolean(entry.isClosed); }
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const lower = (v: unknown) => String(v || "").trim().toLocaleLowerCase("tr");

/** Türkiye saatine göre bugünün tarihi (YYYY-MM-DD). */
export function todayTR(now = new Date()) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch { return new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10); }
}
export const monthOf = (date: string) => String(date || "").slice(0, 7);
export function addMonths(date: string, months: number) {
  const [y, m, d] = String(date).slice(0, 10).split("-").map(Number);
  if (!y || !m) return date;
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12); const nm = total % 12 + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return ny + "-" + String(nm).padStart(2, "0") + "-" + String(Math.min(d || 1, last)).padStart(2, "0");
}
export function monthRange(endMonth: string, count: number) {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(addMonths(endMonth + "-01", -i).slice(0, 7));
  return out;
}
const TR_MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
export function monthLabel(month: string, long = false) {
  const [y, m] = month.split("-").map(Number);
  const names = long ? ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"] : TR_MONTHS;
  return (names[(m || 1) - 1] || "") + (long ? " " + y : " " + String(y).slice(2));
}
/** "17.12.2026" veya "2026-12-17T..." → "2026-12-17". */
export function isoDate(value: unknown) {
  const s = String(value || "").trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + "-" + iso[2] + "-" + iso[3];
  const tr = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (tr) return tr[3] + "-" + tr[2].padStart(2, "0") + "-" + tr[1].padStart(2, "0");
  return "";
}

/** Deterministik UUID: aynı girdi her cihazda aynı kimliği üretir (kapora/tekrarlayan kayıt idempotent). */
export function stableUuid(value: string) {
  let a = 0x811c9dc5; let b = 0x9e3779b9; let c = 0x27d4eb2f; let d = 0x165667b1;
  for (const ch of value) {
    const k = ch.codePointAt(0) || 0;
    a = Math.imul(a ^ k, 0x01000193); b = Math.imul(b ^ k, 0x85ebca6b);
    c = Math.imul(c ^ (k + 0x9e37), 0xc2b2ae35); d = Math.imul(d ^ (k * 31), 0x27d4eb2d);
  }
  const hex = [a, b, c, d].map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-4" + hex.slice(13, 16) + "-a" + hex.slice(17, 20) + "-" + hex.slice(20, 32);
}
export const depositEntryId = (quoteId: string) => stableUuid("deposit:" + quoteId);
export const recurringEntryId = (templateId: string, period: string) => stableUuid("recurring:" + templateId + ":" + period);
export const defaultAccountId = (username: string) => stableUuid("default-cash:" + lower(username));

export function vatPart(amount: number, rate: number | null | undefined) {
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0) return 0;
  return round2((Number(amount) || 0) * r / (100 + r));
}

// ------------------------------ Müşteri eşleştirme ------------------------------
export function customerKeyOf(entry: Pick<FinanceEntry, "customerId" | "customerName">, customersById: Map<string, CustomerLike>) {
  const byId = entry.customerId ? customersById.get(String(entry.customerId)) : undefined;
  return lower(byId?.name || entry.customerName);
}
export function displayCustomerName(entry: Pick<FinanceEntry, "customerId" | "customerName">, customersById: Map<string, CustomerLike>) {
  const byId = entry.customerId ? customersById.get(String(entry.customerId)) : undefined;
  return byId?.name || entry.customerName || "";
}
function jobMatcher(jobs: JobLike[]) {
  const byId = new Map(jobs.map((job) => [String(job.id), job]));
  const byCode = new Map(jobs.filter((job) => job.orderCode).map((job) => [lower(job.orderCode), job]));
  return (entry: Pick<FinanceEntry, "quoteId" | "quoteCode">) => (entry.quoteId && byId.get(String(entry.quoteId))) || (entry.quoteCode ? byCode.get(lower(entry.quoteCode)) : undefined);
}

export type JobStatus = { job: JobLike; customerKey: string; total: number; collected: number; remaining: number; done: boolean; cost: number; profit: number; directPayments: FinanceEntry[]; lastPaymentDate: string };
export type CustomerBalance = { key: string; name: string; work: number; collected: number; remaining: number; advance: number; jobCount: number; openJobCount: number };

/** Tahsilat bekleyen işler + müşteri bakiyeleri (tek kaynak). */
export function computeReceivables(jobs: JobLike[], entries: FinanceEntry[], customers: CustomerLike[]) {
  const customersById = new Map(customers.map((c) => [String(c.id), c]));
  const match = jobMatcher(jobs);
  const status = new Map<string, JobStatus>();
  for (const job of jobs) status.set(job.id, { job, customerKey: lower(job.customerName), total: round2(job.total), collected: 0, remaining: 0, done: false, cost: 0, profit: 0, directPayments: [], lastPaymentDate: "" });
  const pool = new Map<string, number>();
  const names = new Map<string, string>();
  jobs.forEach((job) => names.set(lower(job.customerName), job.customerName));
  for (const entry of entries) {
    if (!isRealized(entry)) continue;
    const kind = String(entry.kind);
    const job = match(entry);
    if (kind === "expense") { if (job) status.get(job.id)!.cost += Number(entry.amount) || 0; continue; }
    if (!isCustomerMoneyKind(kind)) continue;
    if (job) {
      const s = status.get(job.id)!;
      s.collected += signedAmount(entry);
      s.directPayments.push(entry);
      if (entry.date > s.lastPaymentDate) s.lastPaymentDate = entry.date;
      continue;
    }
    const key = customerKeyOf(entry, customersById);
    if (!key) continue;
    if (!names.has(key)) names.set(key, displayCustomerName(entry, customersById));
    pool.set(key, (pool.get(key) || 0) + signedAmount(entry));
  }
  // Fazla doğrudan ödemeyi müşterinin havuzuna aktar, sonra FIFO dağıt.
  const byCustomer = new Map<string, JobStatus[]>();
  for (const s of status.values()) {
    if (!byCustomer.has(s.customerKey)) byCustomer.set(s.customerKey, []);
    byCustomer.get(s.customerKey)!.push(s);
    if (s.collected > s.total) { pool.set(s.customerKey, (pool.get(s.customerKey) || 0) + (s.collected - s.total)); s.collected = s.total; }
  }
  for (const [key, list] of byCustomer) {
    list.sort((x, y) => String(isoDate(x.job.date) || "").localeCompare(String(isoDate(y.job.date) || "")) || x.job.orderCode.localeCompare(y.job.orderCode, "tr", { numeric: true }));
    let available = pool.get(key) || 0;
    if (available < 0) {
      // Bağlanmamış iade: en yeni işten düşülür.
      for (const s of [...list].reverse()) { if (available >= 0) break; const take = Math.min(s.collected, -available); s.collected -= take; available += take; }
    }
    for (const s of list) {
      if (available <= 0) break;
      const need = Math.max(0, s.total - s.collected);
      const take = Math.min(need, available);
      s.collected += take; available -= take;
    }
    pool.set(key, available);
  }
  for (const s of status.values()) {
    s.collected = round2(s.collected); s.cost = round2(s.cost);
    s.remaining = round2(Math.max(0, s.total - s.collected));
    s.done = s.remaining <= 0.009;
    s.profit = round2(s.total - s.cost);
  }
  const balances = new Map<string, CustomerBalance>();
  const keys = new Set<string>([...byCustomer.keys(), ...pool.keys()]);
  for (const key of keys) {
    const list = byCustomer.get(key) || [];
    const advance = round2(Math.max(0, pool.get(key) || 0));
    const debt = round2(Math.min(0, pool.get(key) || 0));
    balances.set(key, {
      key, name: names.get(key) || key,
      work: round2(list.reduce((t, s) => t + s.total, 0)),
      collected: round2(list.reduce((t, s) => t + s.collected, 0) + advance + debt),
      remaining: round2(list.reduce((t, s) => t + s.remaining, 0) - debt),
      advance, jobCount: list.length, openJobCount: list.filter((s) => !s.done).length,
    });
  }
  const jobsList = [...status.values()];
  return {
    jobs: jobsList,
    open: jobsList.filter((s) => !s.done).sort((x, y) => y.remaining - x.remaining),
    done: jobsList.filter((s) => s.done),
    balances,
    totalRemaining: round2(jobsList.reduce((t, s) => t + s.remaining, 0)),
    totalAdvance: round2([...balances.values()].reduce((t, b) => t + b.advance, 0)),
  };
}

// ------------------------------ Kasa & banka ------------------------------
export function activeAccounts(extras: FinanceExtras) { return extras.accounts.filter((a) => !a.isDeleted).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "tr")); }
export function resolveAccountId(entry: Pick<FinanceEntry, "accountId">, accounts: FinanceAccount[], fallbackId: string) {
  const id = entry.accountId && accounts.some((a) => a.id === entry.accountId) ? entry.accountId : "";
  return id || fallbackId;
}
export function accountBalances(accounts: FinanceAccount[], entries: FinanceEntry[], transfers: FinanceTransfer[], fallbackId: string) {
  const map = new Map<string, number>(accounts.map((a) => [a.id, Number(a.openingBalance) || 0]));
  let unassigned = 0;
  for (const entry of entries) {
    if (!isRealized(entry)) continue;
    const id = resolveAccountId(entry, accounts, fallbackId);
    if (map.has(id)) map.set(id, map.get(id)! + signedAmount(entry)); else unassigned += signedAmount(entry);
  }
  for (const t of transfers) {
    if (t.isDeleted) continue;
    const amt = Number(t.amount) || 0;
    if (map.has(t.fromAccountId)) map.set(t.fromAccountId, map.get(t.fromAccountId)! - amt);
    if (map.has(t.toAccountId)) map.set(t.toAccountId, map.get(t.toAccountId)! + amt);
  }
  const rows = accounts.map((a) => ({ account: a, balance: round2(map.get(a.id) || 0) }));
  return { rows, unassigned: round2(unassigned), total: round2(rows.reduce((t, r) => t + r.balance, 0) + unassigned) };
}

// ------------------------------ Dönem özetleri ------------------------------
export type PeriodTotals = { income: number; expense: number; refund: number; adjIn: number; adjOut: number; revenue: number; net: number; inflow: number; outflow: number };
export function periodTotals(entries: FinanceEntry[], from = "", to = "9999-12-31"): PeriodTotals {
  const t = { income: 0, expense: 0, refund: 0, adjIn: 0, adjOut: 0 };
  for (const e of entries) {
    if (!isRealized(e)) continue;
    if (from && e.date < from) continue;
    if (to && e.date > to) continue;
    const a = Number(e.amount) || 0;
    if (e.kind === "income") t.income += a; else if (e.kind === "expense") t.expense += a; else if (e.kind === "refund") t.refund += a; else if (e.kind === "adjustment_in") t.adjIn += a; else if (e.kind === "adjustment_out") t.adjOut += a;
  }
  const revenue = t.income + t.adjIn - t.refund - t.adjOut;
  return { income: round2(t.income), expense: round2(t.expense), refund: round2(t.refund), adjIn: round2(t.adjIn), adjOut: round2(t.adjOut), revenue: round2(revenue), net: round2(revenue - t.expense), inflow: round2(t.income + t.adjIn), outflow: round2(t.expense + t.refund + t.adjOut) };
}
export function monthBounds(month: string) { return { from: month + "-01", to: addMonths(month + "-01", 1).slice(0, 7) + "-00" }; }
export function monthlySeries(entries: FinanceEntry[], endMonth: string, count = 12) {
  return monthRange(endMonth, count).map((month) => { const b = monthBounds(month); const t = periodTotals(entries, b.from, b.to); return { month, inflow: t.inflow, outflow: t.outflow, net: round2(t.inflow - t.outflow), profit: t.net }; });
}
export function expenseByCategory(entries: FinanceEntry[], from = "", to = "9999-12-31") {
  const map = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== "expense" || !isRealized(e) || (from && e.date < from) || (to && e.date > to)) continue;
    const key = e.category || "Kategorisiz";
    map.set(key, (map.get(key) || 0) + (Number(e.amount) || 0));
  }
  return [...map.entries()].map(([category, amount]) => ({ category, amount: round2(amount) })).sort((a, b) => b.amount - a.amount);
}
/** Nakit akışı: geçmiş aylar gerçekleşen, gelecek aylar açık vade/taksitlerden beklenen. */
export function cashFlow(entries: FinanceEntry[], installments: FinanceInstallment[], today: string, pastMonths = 6, futureMonths = 3) {
  const current = monthOf(today);
  const past = monthlySeries(entries, current, pastMonths).map((m) => ({ ...m, expectedIn: 0, expectedOut: 0, projected: false }));
  const future = [] as Array<{ month: string; inflow: number; outflow: number; net: number; profit: number; expectedIn: number; expectedOut: number; projected: boolean }>;
  for (let i = 0; i <= futureMonths; i += 1) {
    const month = addMonths(current + "-01", i).slice(0, 7);
    let expectedIn = 0; let expectedOut = 0;
    for (const inst of installments) {
      if (inst.isDeleted || inst.status !== "open" || monthOf(inst.dueDate) !== month) continue;
      if (inst.direction === "in") expectedIn += inst.amount; else expectedOut += inst.amount;
    }
    for (const e of entries) {
      if (isRealized(e) || monthOf(e.dueDate || "") !== month) continue;
      if (isIncomingKind(String(e.kind))) expectedIn += e.amount; else expectedOut += e.amount;
    }
    if (i === 0) { const p = past[past.length - 1]; p.expectedIn = round2(expectedIn); p.expectedOut = round2(expectedOut); }
    else future.push({ month, inflow: 0, outflow: 0, net: round2(expectedIn - expectedOut), profit: 0, expectedIn: round2(expectedIn), expectedOut: round2(expectedOut), projected: true });
  }
  return [...past, ...future];
}
export function vatSummary(entries: FinanceEntry[], months: string[]) {
  return months.map((month) => {
    let output = 0; let input = 0;
    for (const e of entries) {
      if (!isRealized(e) || monthOf(e.date) !== month || e.vatRate == null) continue;
      const v = vatPart(e.amount, e.vatRate);
      if (e.kind === "income" || e.kind === "adjustment_in") output += v;
      else if (e.kind === "refund") output -= v;
      else if (e.kind === "expense") input += v;
    }
    return { month, output: round2(output), input: round2(input), payable: round2(output - input) };
  });
}

// ------------------------------ Cari ekstre ------------------------------
export type StatementRow = { date: string; description: string; ref: string; debit: number; credit: number; balance: number; method: string };
export function customerStatement(customerKey: string, jobs: JobLike[], entries: FinanceEntry[], customers: CustomerLike[], from = "", to = "9999-12-31") {
  const customersById = new Map(customers.map((c) => [String(c.id), c]));
  const match = jobMatcher(jobs);
  const raw: Array<Omit<StatementRow, "balance">> = [];
  for (const job of jobs) if (lower(job.customerName) === customerKey) raw.push({ date: isoDate(job.date) || "", description: "Onaylanan iş: " + (job.projectTitle || job.orderCode), ref: job.orderCode, debit: round2(job.total), credit: 0, method: "" });
  for (const e of entries) {
    if (!isRealized(e) || !isCustomerMoneyKind(String(e.kind))) continue;
    const job = match(e);
    const key = job ? lower(job.customerName) : customerKeyOf(e, customersById);
    if (key !== customerKey) continue;
    const s = signedAmount(e);
    raw.push({ date: e.date, description: (e.description && e.description !== "Açıklama eklenmedi" ? e.description : KIND_LABELS[String(e.kind)] || "Hareket"), ref: job?.orderCode || e.quoteCode || "", debit: s < 0 ? -s : 0, credit: s > 0 ? s : 0, method: methodLabel(e.paymentMethod) });
  }
  raw.sort((a, b) => (a.date || "").localeCompare(b.date || "") || b.debit - a.debit);
  let balance = 0; let opening = 0;
  const rows: StatementRow[] = [];
  for (const r of raw) {
    balance = round2(balance + r.debit - r.credit);
    if (from && r.date && r.date < from) { opening = balance; continue; }
    if (to && r.date > to) continue;
    rows.push({ ...r, balance });
  }
  const debit = round2(rows.reduce((t, r) => t + r.debit, 0));
  const credit = round2(rows.reduce((t, r) => t + r.credit, 0));
  return { opening: round2(opening), rows, debit, credit, closing: round2(opening + debit - credit) };
}

// ------------------------------ Vadeler ------------------------------
export type DueItem = { id: string; source: "installment" | "entry" | "cheque" | "bill"; date: string; amount: number; direction: "in" | "out"; title: string; detail: string; overdue: boolean; installment?: FinanceInstallment; entry?: FinanceEntry; cheque?: FinanceCheque; bill?: FinanceBill };
export function dueItems(installments: FinanceInstallment[], entries: FinanceEntry[], today: string, customers: CustomerLike[] = [], more: { cheques?: FinanceCheque[]; bills?: FinanceBill[]; parties?: FinanceParty[] } = {}) {
  const customersById = new Map(customers.map((c) => [String(c.id), c]));
  const items: DueItem[] = [];
  for (const inst of installments) {
    if (inst.isDeleted || inst.status !== "open") continue;
    items.push({ id: inst.id, source: "installment", date: inst.dueDate, amount: round2(inst.amount), direction: inst.direction, title: inst.customerName || (inst.direction === "in" ? "Tahsilat" : "Ödeme"), detail: [inst.quoteCode, inst.description].filter(Boolean).join(" • "), overdue: inst.dueDate < today, installment: inst });
  }
  for (const e of entries) {
    if (isRealized(e)) continue;
    if (e.chequeId && (more.cheques || []).some((c) => c.id === e.chequeId && !c.isDeleted)) continue; // çek satırı ayrıca listelenir
    items.push({ id: e.id, source: "entry", date: e.dueDate || "", amount: round2(e.amount), direction: isIncomingKind(String(e.kind)) ? "in" : "out", title: displayCustomerName(e, customersById) || e.description || "Vadeli hareket", detail: [e.quoteCode, e.description].filter(Boolean).join(" • "), overdue: (e.dueDate || "") < today, entry: e });
  }
  const partyName = (id?: string) => (more.parties || []).find((p) => p.id === id)?.name || "";
  for (const c of more.cheques || []) {
    if (c.isDeleted || c.status !== "portfolio") continue;
    const label = (c.kind === "senet" ? "Senet" : "Çek") + (c.serialNo ? " No " + c.serialNo : "");
    items.push({ id: "chq-" + c.id, source: "cheque", date: c.dueDate, amount: round2(c.amount), direction: c.direction, title: c.direction === "in" ? (c.customerName || c.drawerName || "Alınan " + label) : (partyName(c.partyId) || "Verilen " + label), detail: [label, c.bankName, c.quoteCode].filter(Boolean).join(" • "), overdue: c.dueDate < today, cheque: c });
  }
  const paidByBill = billPayments(more.bills || [], entries, more.parties || []);
  for (const b of more.bills || []) {
    if (b.isDeleted || !b.dueDate) continue;
    const open = round2(b.amount - (paidByBill.get(b.id) || 0));
    if (open <= 0) continue;
    items.push({ id: "bill-" + b.id, source: "bill", date: b.dueDate, amount: open, direction: "out", title: partyName(b.partyId) || "Tedarikçi borcu", detail: [docLabel(b.documentType, b.documentNo), b.description].filter(Boolean).join(" • "), overdue: b.dueDate < today, bill: b });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
export function splitInstallments(total: number, count: number, firstDate: string) {
  const n = Math.max(1, Math.min(60, Math.floor(count)));
  const base = Math.floor((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => ({ amount: i === n - 1 ? round2(total - base * (n - 1)) : base, dueDate: addMonths(firstDate, i) }));
}

// ------------------------------ Tekrarlayan giderler ------------------------------
/** Bugüne kadar oluşması gereken ama henüz olmayan tekrarlayan gider kayıtları (en fazla 12 ay geriye). */
export function recurringToGenerate(templates: FinanceRecurring[], today: string, existingIds: Set<string>, deletedIds: Set<string>, nowIso = new Date().toISOString()): FinanceEntry[] {
  const out: FinanceEntry[] = [];
  const current = monthOf(today);
  for (const t of templates) {
    if (t.isDeleted || !t.isActive || !(t.amount > 0) || !/^\d{4}-\d{2}$/.test(t.startPeriod)) continue;
    const day = Math.min(28, Math.max(1, Math.floor(t.dayOfMonth) || 1));
    for (let i = 11; i >= 0; i -= 1) {
      const period = addMonths(current + "-01", -i).slice(0, 7);
      if (period < t.startPeriod) continue;
      const date = period + "-" + String(day).padStart(2, "0");
      if (date > today) continue;
      const id = recurringEntryId(t.id, period);
      if (existingIds.has(id) || deletedIds.has(id)) continue;
      out.push({ id, kind: "expense", amount: round2(t.amount), date, category: t.category || "Diğer gider", description: t.name + " (otomatik, " + monthLabel(period, true) + ")", paymentMethod: t.paymentMethod || "", accountId: t.accountId || "", recurringId: t.id, customerName: "", updatedAt: nowIso });
    }
  }
  return out;
}

// ------------------------------ Eski kapora kayıtları ------------------------------
export type QuoteDepositLike = { id: string; orderCode?: string; customerName?: string; deposit?: unknown; date?: string; status?: string };
/** Cihazda kalan eski "kapora" alanlarını gerçek tahsilat kaydına çevirir (deterministik kimlik). */
export function depositEntriesToCreate(quotes: QuoteDepositLike[], existingIds: Set<string>, deletedIds: Set<string>, today: string, nowIso = new Date().toISOString()): FinanceEntry[] {
  const out: FinanceEntry[] = [];
  for (const q of quotes) {
    const amount = Number(q.deposit || 0);
    if (!(amount > 0) || !q.id) continue;
    const id = depositEntryId(String(q.id));
    if (existingIds.has(id) || deletedIds.has(id)) continue;
    out.push({ id, kind: "income", amount: round2(amount), date: isoDate(q.date) || today, customerName: q.customerName || "", quoteCode: q.orderCode || "", quoteId: String(q.id), category: "Kapora", paymentMethod: "", description: "Kapora (eski kayıttan aktarıldı)", updatedAt: nowIso });
  }
  return out;
}

// ------------------------------ Filtre ------------------------------
export type EntryFilter = { search?: string; from?: string; to?: string; kind?: string; category?: string; accountId?: string; customerKey?: string; method?: string };
export function filterEntries(entries: FinanceEntry[], filter: EntryFilter, customers: CustomerLike[] = [], accounts: FinanceAccount[] = [], fallbackAccountId = "") {
  const customersById = new Map(customers.map((c) => [String(c.id), c]));
  const q = lower(filter.search);
  return entries.filter((e) => {
    if (filter.kind && filter.kind !== "all") {
      if (filter.kind === "in" ? !isIncomingKind(String(e.kind)) : filter.kind === "out" ? isIncomingKind(String(e.kind)) : e.kind !== filter.kind) return false;
    }
    if (filter.from && e.date < filter.from) return false;
    if (filter.to && e.date > filter.to) return false;
    if (filter.category && filter.category !== "all" && (e.category || "Kategorisiz") !== filter.category) return false;
    if (filter.method && filter.method !== "all" && methodLabel(e.paymentMethod) !== filter.method) return false;
    if (filter.accountId && filter.accountId !== "all" && resolveAccountId(e, accounts, fallbackAccountId) !== filter.accountId) return false;
    if (filter.customerKey && filter.customerKey !== "all" && customerKeyOf(e, customersById) !== filter.customerKey) return false;
    if (q) {
      const hay = lower([displayCustomerName(e, customersById), e.description, e.category, e.quoteCode, methodLabel(e.paymentMethod), String(e.amount)].join(" "));
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}


// ------------------------------ Belge (fatura / irsaliye / makbuz) ------------------------------
export const DOCUMENT_TYPES = [
  { value: "fatura", label: "Fatura" },
  { value: "e-arsiv", label: "e-Arşiv fatura" },
  { value: "irsaliye", label: "İrsaliye" },
  { value: "fis", label: "Fiş" },
  { value: "makbuz", label: "Tahsilat makbuzu" },
  { value: "dekont", label: "Banka dekontu" },
  { value: "diger", label: "Diğer belge" },
];
export function docLabel(type?: string, no?: string) {
  const label = DOCUMENT_TYPES.find((d) => d.value === type)?.label || "";
  return [label, no].filter(Boolean).join(" ");
}
/** "MKB-2026-0007" biçiminde, aynı yıl ve önekteki en büyük numaranın bir fazlası. */
export function nextDocumentNo(existing: Array<string | undefined>, prefix = "MKB", year = new Date().getFullYear()) {
  const clean = String(prefix || "MKB").toLocaleUpperCase("tr").replace(/[^A-Z0-9ĞÜŞİÖÇ]/g, "").slice(0, 8) || "MKB";
  const head = clean + "-" + year + "-";
  let max = 0;
  for (const value of existing) { const v = String(value || ""); if (v.startsWith(head)) { const n = Number(v.slice(head.length)); if (Number.isFinite(n) && n > max) max = n; } }
  return head + String(max + 1).padStart(4, "0");
}

// ------------------------------ Dönem kapama ------------------------------
/** Kapanmış döneme (lockedUntil dahil) ait tarih mi? */
export function isLocked(date: string | undefined, lockedUntil: string | null | undefined) {
  return Boolean(lockedUntil && date && String(date).slice(0, 10) <= String(lockedUntil).slice(0, 10));
}

// ------------------------------ Cariler (tedarikçi / usta) ------------------------------
export const PARTY_KIND_LABELS: Record<PartyKind, string> = { supplier: "Tedarikçi", subcontractor: "Usta / Taşeron", other: "Diğer cari" };
/** Alışların ödenen kısmı: cariye yapılan ödemeler önce açılış borcunu, sonra en eski alıştan başlayarak (FIFO) kapatır. */
export function billPayments(bills: FinanceBill[], entries: FinanceEntry[], parties: FinanceParty[] = []) {
  const map = new Map<string, number>();
  const pool = new Map<string, number>();
  for (const e of entries) {
    if (!e.partyId) continue; const k = String(e.kind); const a = Number(e.amount) || 0;
    const sign = k === "expense" || k === "adjustment_out" ? 1 : k === "income" || k === "adjustment_in" || k === "refund" ? -1 : 0;
    pool.set(e.partyId, (pool.get(e.partyId) || 0) + sign * a);
  }
  for (const p of parties) if (pool.has(p.id) && Number(p.openingBalance) > 0) pool.set(p.id, pool.get(p.id)! - Number(p.openingBalance));
  const sorted = bills.filter((b) => !b.isDeleted).sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
  for (const b of sorted) {
    const avail = Math.max(0, pool.get(b.partyId) || 0);
    const used = Math.min(avail, Number(b.amount) || 0);
    map.set(b.id, round2(used));
    pool.set(b.partyId, avail - used);
  }
  return map;
}
export type PartyBalance = { party: FinanceParty; billed: number; paid: number; balance: number; lastDate: string; openBills: number };
/** Bakiye = açılış + alışlar − ödemeler (+ tedarikçiden gelen iade). Pozitif: biz borçluyuz. Vadeli ödemeler (verilen çek) de ödemeden sayılır. */
export function partyBalances(parties: FinanceParty[], bills: FinanceBill[], entries: FinanceEntry[]): PartyBalance[] {
  const map = new Map<string, PartyBalance>();
  for (const p of parties) if (!p.isDeleted) map.set(p.id, { party: p, billed: 0, paid: 0, balance: round2(Number(p.openingBalance) || 0), lastDate: "", openBills: 0 });
  for (const b of bills) {
    if (b.isDeleted) continue; const row = map.get(b.partyId); if (!row) continue;
    row.billed += Number(b.amount) || 0; if (b.date > row.lastDate) row.lastDate = b.date;
  }
  for (const e of entries) {
    if (!e.partyId) continue; const row = map.get(e.partyId); if (!row) continue;
    const k = String(e.kind); const a = Number(e.amount) || 0;
    if (k === "expense" || k === "adjustment_out") row.paid += a; else if (k === "income" || k === "adjustment_in" || k === "refund") row.paid -= a;
    if (e.date > row.lastDate) row.lastDate = e.date;
  }
  const paidByBill = billPayments(bills, entries, parties);
  for (const b of bills) { if (b.isDeleted) continue; const row = map.get(b.partyId); if (row && round2(b.amount - (paidByBill.get(b.id) || 0)) > 0) row.openBills += 1; }
  return [...map.values()].map((r) => ({ ...r, billed: round2(r.billed), paid: round2(r.paid), balance: round2(r.balance + r.billed - r.paid) }))
    .sort((a, b) => b.balance - a.balance || a.party.name.localeCompare(b.party.name, "tr"));
}
export type PartyStatementRow = { date: string; description: string; ref: string; debit: number; credit: number; balance: number };
/** Tedarikçi ekstresi: Alış = alacak (bizim borcumuz artar), ödeme = borç. */
export function partyStatement(party: FinanceParty, bills: FinanceBill[], entries: FinanceEntry[], from = "", to = "9999-12-31") {
  type Ev = { date: string; description: string; ref: string; debit: number; credit: number; order: number };
  const evs: Ev[] = [];
  for (const b of bills) if (!b.isDeleted && b.partyId === party.id) evs.push({ date: b.date, description: b.description || (b.category ? b.category + " alışı" : "Alış"), ref: docLabel(b.documentType, b.documentNo), debit: 0, credit: round2(b.amount), order: 0 });
  for (const e of entries) {
    if (e.partyId !== party.id) continue; const k = String(e.kind); const a = round2(e.amount);
    const out = k === "expense" || k === "adjustment_out";
    evs.push({ date: e.date, description: e.description || (out ? "Ödeme" : "İade / tahsilat"), ref: [methodLabel(e.paymentMethod), docLabel(e.documentType, e.documentNo), e.dueDate && !e.isClosed ? "vade " + e.dueDate : ""].filter(Boolean).join(" • "), debit: out ? a : 0, credit: out ? 0 : a, order: 1 });
  }
  evs.sort((x, y) => x.date.localeCompare(y.date) || x.order - y.order);
  let balance = round2(Number(party.openingBalance) || 0);
  let opening = balance; const rows: PartyStatementRow[] = []; let debit = 0; let credit = 0;
  for (const ev of evs) {
    if (ev.date < from) { balance = round2(balance + ev.credit - ev.debit); opening = balance; continue; }
    if (ev.date > to) continue;
    balance = round2(balance + ev.credit - ev.debit); debit += ev.debit; credit += ev.credit;
    rows.push({ date: ev.date, description: ev.description, ref: ev.ref, debit: ev.debit, credit: ev.credit, balance });
  }
  return { opening, rows, debit: round2(debit), credit: round2(credit), closing: balance };
}

// ------------------------------ Çek / senet ------------------------------
export const CHEQUE_STATUS_LABELS: Record<ChequeStatus, string> = { portfolio: "Portföyde", collected: "Tahsil edildi", endorsed: "Ciro edildi", paid: "Ödendi", bounced: "Karşılıksız", returned: "İade edildi", cancelled: "İptal" };
export const chequePortfolioId = (username: string) => stableUuid("cheque-portfolio:" + lower(username));
export function chequeSummary(cheques: FinanceCheque[], today: string) {
  const live = cheques.filter((c) => !c.isDeleted);
  const week = addDays(today, 7);
  const sum = (list: FinanceCheque[]) => round2(list.reduce((s, c) => s + (Number(c.amount) || 0), 0));
  const inPortfolio = live.filter((c) => c.direction === "in" && c.status === "portfolio");
  const outOpen = live.filter((c) => c.direction === "out" && c.status === "portfolio");
  return {
    inPortfolio: sum(inPortfolio), inCount: inPortfolio.length,
    outOpen: sum(outOpen), outCount: outOpen.length,
    dueThisWeek: sum([...inPortfolio, ...outOpen].filter((c) => c.dueDate >= today && c.dueDate <= week)),
    overdue: sum([...inPortfolio, ...outOpen].filter((c) => c.dueDate < today)),
    bounced: sum(live.filter((c) => c.status === "bounced")),
  };
}
export function addDays(date: string, days: number) {
  const d = new Date(String(date).slice(0, 10) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}

// ------------------------------ Gün sonu ------------------------------
export const TRY_DENOMINATIONS = [200, 100, 50, 20, 10, 5, 1, 0.5, 0.25, 0.1];
export function countFromBreakdown(breakdown: Record<string, number>) {
  return round2(Object.entries(breakdown || {}).reduce((s, [k, v]) => s + Number(k) * (Math.max(0, Math.floor(Number(v) || 0))), 0));
}

// ------------------------------ Gider kategorileri (ay × kategori) ------------------------------
export function categoryMatrix(entries: FinanceEntry[], months: string[]) {
  const cats = new Map<string, number[]>();
  for (const e of entries) {
    if (!isRealized(e) || String(e.kind) !== "expense") continue;
    const i = months.indexOf(monthOf(e.date)); if (i < 0) continue;
    const key = e.category || "Kategorisiz";
    if (!cats.has(key)) cats.set(key, months.map(() => 0));
    cats.get(key)![i] += Number(e.amount) || 0;
  }
  return [...cats.entries()].map(([category, values]) => ({ category, values: values.map(round2), total: round2(values.reduce((s, v) => s + v, 0)) })).sort((a, b) => b.total - a.total);
}

// ------------------------------ Toplu içe aktarma (CSV) ------------------------------
/** Excel'in ";" veya "," ayraçlı CSV çıktısını okur (tırnak, satır sonu, BOM destekli). */
export function parseCsv(text: string): string[][] {
  const src = String(text || "").replace(/^\ufeff/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] || "";
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ";" : ",";
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) { if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += ch; continue; }
    if (ch === '"') { quoted = true; continue; }
    if (ch === sep) { row.push(cell); cell = ""; continue; }
    if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i += 1; row.push(cell); rows.push(row); row = []; cell = ""; continue; }
    cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}
/** "1.250,50" / "1250.5" / "₺1.250" → 1250.5 */
export function parseTrNumber(value: string) {
  let v = String(value || "").replace(/[₺\s]|TL/gi, "").trim();
  if (!v) return NaN;
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, "");
  else v = v.replace(/,/g, "");
  return Number(v);
}
/** "31.12.2026" / "2026-12-31" / "31/12/2026" → "2026-12-31" */
export function parseTrDate(value: string) {
  const v = String(value || "").trim();
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + "-" + m[2] + "-" + m[3];
  m = v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return "";
}
export const IMPORT_TEMPLATE_HEADER = ["Tarih", "Tür (Gelir/Gider)", "Tutar", "Kişi / Firma", "Açıklama", "Kategori", "Ödeme şekli", "Belge no"];
export type ImportResult = { entries: FinanceEntry[]; errors: Array<{ line: number; message: string }> };
export function importEntriesFromCsv(text: string, makeId: (line: number) => string): ImportResult {
  const rows = parseCsv(text);
  const out: ImportResult = { entries: [], errors: [] };
  if (!rows.length) { out.errors.push({ line: 0, message: "Dosya boş." }); return out; }
  const header = rows[0].map((h) => lower(h));
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h.startsWith(n)));
  const ci = { date: col("tarih", "date"), kind: col("tür", "tur", "type"), amount: col("tutar", "amount"), who: col("kişi", "kisi", "müşteri", "musteri", "firma"), desc: col("açıklama", "aciklama", "description"), cat: col("kategori", "category"), method: col("ödeme", "odeme", "method"), doc: col("belge", "document") };
  if (ci.date < 0 || ci.amount < 0) { out.errors.push({ line: 1, message: "Başlık satırında en az \"Tarih\" ve \"Tutar\" sütunları olmalı." }); return out; }
  rows.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const date = parseTrDate(r[ci.date] || "");
    let amount = parseTrNumber(r[ci.amount] || "");
    const kindText = lower(ci.kind >= 0 ? r[ci.kind] : "");
    let kind: FinanceKind = /gider|çık|cik|expense|ödeme|odeme/.test(kindText) ? "expense" : "income";
    if (Number.isFinite(amount) && amount < 0) { kind = "expense"; amount = -amount; }
    if (!date) { out.errors.push({ line, message: "Tarih okunamadı (gg.aa.yyyy)." }); return; }
    if (!Number.isFinite(amount) || amount <= 0) { out.errors.push({ line, message: "Tutar okunamadı." }); return; }
    const method = ci.method >= 0 ? String(r[ci.method] || "").trim() : "";
    out.entries.push({ id: makeId(line), kind, amount: round2(amount), date, customerName: ci.who >= 0 ? String(r[ci.who] || "").trim() : "", description: ci.desc >= 0 ? String(r[ci.desc] || "").trim() : "", category: ci.cat >= 0 ? String(r[ci.cat] || "").trim() : "", paymentMethod: PAYMENT_METHODS.find((m) => lower(m) === lower(method)) || method, documentNo: ci.doc >= 0 ? String(r[ci.doc] || "").trim() : "", documentType: ci.doc >= 0 && String(r[ci.doc] || "").trim() ? "diger" : "" });
  });
  return out;
}

/** Liabilities are separate ledger groups: a glass invoice may also be entered as a cari bill.
 * Never sum these groups automatically without an explicit link/deduplication. */
export function liabilityOverview(parties: FinanceParty[], bills: FinanceBill[], entries: FinanceEntry[], dues: DueItem[], glassDebt: number) {
  const balances = partyBalances(parties, bills, entries);
  return {
    partyDebt: round2(balances.reduce((sum, row) => sum + Math.max(0, row.balance), 0)),
    glassDebt: round2(Math.max(0, Number(glassDebt) || 0)),
    otherDue: round2(dues.filter(d => d.direction === "out" && d.source !== "bill").reduce((sum, d) => sum + d.amount, 0)),
  };
}
/** Salary accruals use ordinary cari debts; payments are matched by the existing FIFO, including committed cheques. */
export function salaryOverview(parties: FinanceParty[], bills: FinanceBill[], entries: FinanceEntry[], month: string) {
  const paid = billPayments(bills, entries, parties);
  const rows = bills.filter(b => !b.isDeleted && b.category === "Maaş").map(bill => ({
    bill, name: parties.find(p => p.id === bill.partyId)?.name || "Silinmiş cari",
    remaining: round2(Math.max(0, bill.amount - (paid.get(bill.id) || 0))),
  })).sort((a,b) => b.bill.date.localeCompare(a.bill.date));
  return {
    rows, outstanding: round2(rows.reduce((sum, row) => sum + row.remaining, 0)),
    accruedThisMonth: round2(rows.filter(r => monthOf(r.bill.date) === month).reduce((sum,r) => sum + r.bill.amount,0)),
    paidThisMonth: round2(entries.filter(e => e.category === "Maaş" && e.kind === "expense" && isRealized(e) && monthOf(e.date) === month).reduce((sum,e) => sum + e.amount,0)),
  };
}
