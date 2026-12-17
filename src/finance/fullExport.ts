import { buildXlsx, downloadBytes, XLSX_MIME, type Cell, type Sheet } from "../lib/xlsx";
import { ACCOUNT_TYPE_LABELS, CHEQUE_STATUS_LABELS, KIND_LABELS, PARTY_KIND_LABELS, accountBalances, docLabel, dueItems, partyBalances, type CustomerLike, type FinanceEntry, type FinanceExtras, type computeReceivables } from "./model";
import { safeName } from "./exports";

/** yyyy-MM-dd → dd.MM.yyyy (Türkiye biçimi). Başka biçimdeki metinler olduğu gibi döner. */
export function trDate(value: unknown) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + "." + m[2] + "." + m[1] : String(value || "");
}
const money = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;

export type FullExportInput = {
  username: string;
  companyName: string;
  customers: any[];
  quotes: any[];
  quoteTotal: (q: any) => number;
  entries: FinanceEntry[];
  extras: FinanceExtras;
  receivables: ReturnType<typeof computeReceivables>;
  customersList: CustomerLike[];
  defaultAccountId: string;
  today: string;
  backup?: unknown;
  includeFinance?: boolean;
};

const QUOTE_STATUS: Record<string, string> = { pending: "Onay bekliyor", approved: "Onaylandı", archived: "Arşiv", rejected: "Reddedildi" };

/** "Tüm verilerimi indir" çalışma kitabının sayfaları (saf fonksiyon; testlenebilir). */
export function fullExportSheets(input: FullExportInput): Sheet[] {
  const { extras } = input;
  const accountName = new Map(extras.accounts.map((a) => [a.id, a.name]));
  const partyName = new Map(extras.parties.map((p) => [p.id, p.name]));
  const sheets: Sheet[] = [
    { name: "Müşteriler", rows: [["Müşteri", "Telefon", "Adres", "Not"], ...input.customers.map((c): Cell[] => [c.name || "", c.phone || "", Array.isArray(c.addresses) ? c.addresses.join(" | ") : c.address || "", c.notes || ""])] },
    { name: "Teklifler", moneyCols: [6], rows: [["Teklif no", "Tarih", "Müşteri", "Telefon", "Proje", "Durum", "Tutar", "Aşama", "Kalem sayısı"], ...input.quotes.map((q): Cell[] => [q.orderCode || "", trDate(q.date || q.createdAt), q.customerName || "", q.customerPhone || "", q.projectTitle || "", QUOTE_STATUS[q.status] || q.status || "", money(input.quoteTotal(q)), q.productionStage || "", Array.isArray(q.items) ? q.items.length : 0])] },
  ];
  if (input.includeFinance === false) return sheets;
  const live = <T extends { isDeleted?: boolean }>(list: T[]) => list.filter((x) => !x.isDeleted);
  const entries = [...input.entries].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  sheets.push({ name: "Hareketler", moneyCols: [3], rows: [["Tarih", "Tür", "Açıklama", "Tutar", "Kategori", "Müşteri / Cari", "İş", "Hesap", "Ödeme yöntemi", "Belge", "Vade", "KDV %"], ...entries.map((e): Cell[] => [trDate(e.date), KIND_LABELS[String(e.kind)] || String(e.kind), e.description || "", money(e.amount), e.category || "", e.customerName || (e.partyId ? partyName.get(e.partyId) || "" : ""), e.quoteCode || "", accountName.get(e.accountId || input.defaultAccountId) || "", e.paymentMethod || "", docLabel(e.documentType, e.documentNo), trDate(e.dueDate), e.vatRate ?? ""])] });
  sheets.push({ name: "Alacaklar", moneyCols: [3, 4, 5], rows: [["İş", "Müşteri", "Proje", "Tutar", "Tahsil edilen", "Kalan", "Son tahsilat"], ...input.receivables.open.map((s): Cell[] => [s.job.orderCode, s.job.customerName, s.job.projectTitle || "", money(s.total), money(s.collected), money(s.remaining), trDate(s.lastPaymentDate)])] });
  sheets.push({ name: "Müşteri bakiyeleri", moneyCols: [1, 2, 3, 4], rows: [["Müşteri", "İş tutarı", "Tahsil edilen", "Kalan", "Avans", "İş sayısı"], ...[...input.receivables.balances.values()].map((b): Cell[] => [b.name, money(b.work), money(b.collected), money(b.remaining), money(b.advance), b.jobCount])] });
  const dues = dueItems(extras.installments, input.entries, input.today, input.customersList, { cheques: extras.cheques, bills: extras.bills, parties: extras.parties });
  sheets.push({ name: "Vadeler", moneyCols: [3], rows: [["Vade", "Yön", "Başlık", "Tutar", "Detay", "Durum"], ...dues.map((d): Cell[] => [trDate(d.date), d.direction === "in" ? "Tahsilat" : "Ödeme", d.title, money(d.amount), d.detail, d.overdue ? "Gecikmiş" : "Bekliyor"])] });
  const balances = accountBalances(live(extras.accounts), input.entries, live(extras.transfers), input.defaultAccountId);
  sheets.push({ name: "Hesaplar", moneyCols: [2, 3], rows: [["Hesap", "Tür", "Açılış", "Bakiye"], ...balances.rows.map((r: any): Cell[] => [r.account?.name ?? accountName.get(r.id) ?? "", ACCOUNT_TYPE_LABELS[r.account?.type as keyof typeof ACCOUNT_TYPE_LABELS] || "", money(r.account?.openingBalance), money(r.balance)])] });
  sheets.push({ name: "Virmanlar", moneyCols: [3], rows: [["Tarih", "Çıkan hesap", "Giren hesap", "Tutar", "Açıklama"], ...live(extras.transfers).map((t): Cell[] => [trDate(t.date), accountName.get(t.fromAccountId) || "", accountName.get(t.toAccountId) || "", money(t.amount), t.description || ""])] });
  const pb = partyBalances(extras.parties, live(extras.bills), input.entries);
  sheets.push({ name: "Cariler", moneyCols: [3, 4, 5, 6], rows: [["Cari", "Tür", "Telefon", "Açılış", "Alışlar", "Ödenen", "Bakiye (borcumuz)", "Vergi no", "IBAN"], ...pb.map((b): Cell[] => [b.party.name, PARTY_KIND_LABELS[b.party.kind] || "", b.party.phone || "", money(b.party.openingBalance), money(b.billed), money(b.paid), money(b.balance), b.party.taxNo || "", b.party.iban || ""])] });
  sheets.push({ name: "Alışlar", moneyCols: [3], rows: [["Tarih", "Cari", "Belge", "Tutar", "Vade", "Kategori", "İş", "Açıklama"], ...live(extras.bills).map((b): Cell[] => [trDate(b.date), partyName.get(b.partyId) || "", docLabel(b.documentType, b.documentNo), money(b.amount), trDate(b.dueDate), b.category || "", b.quoteCode || "", b.description || ""])] });
  sheets.push({ name: "Çek-Senet", moneyCols: [5], rows: [["Vade", "Tür", "Yön", "Seri no", "Banka", "Tutar", "Keşideci / Cari", "Durum", "Not"], ...live(extras.cheques).map((c): Cell[] => [trDate(c.dueDate), c.kind === "senet" ? "Senet" : "Çek", c.direction === "in" ? "Alınan" : "Verilen", c.serialNo || "", c.bankName || "", money(c.amount), c.drawerName || c.customerName || (c.partyId ? partyName.get(c.partyId) || "" : ""), CHEQUE_STATUS_LABELS[c.status] || c.status, c.note || ""])] });
  sheets.push({ name: "Kasa sayımları", moneyCols: [2, 3, 4], rows: [["Tarih", "Hesap", "Beklenen", "Sayılan", "Fark", "Not"], ...live(extras.cashCounts).map((c): Cell[] => [trDate(c.date), accountName.get(c.accountId) || "", money(c.expected), money(c.counted), money(c.difference), c.note || ""])] });
  return sheets;
}

/** Excel çalışma kitabı + tam JSON yedeğini indirir. */
export function buildFullExport(input: FullExportInput) {
  const stamp = input.today || new Date().toISOString().slice(0, 10);
  const base = safeName(input.username || input.companyName) + "-tum-veriler-" + stamp;
  downloadBytes(base + ".xlsx", buildXlsx(fullExportSheets(input)), XLSX_MIME);
  if (input.backup) {
    const json = JSON.stringify(input.backup, null, 2);
    setTimeout(() => downloadBytes(base + "-yedek.json", json, "application/json"), 400);
  }
}
