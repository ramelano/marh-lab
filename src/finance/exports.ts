// Dışa aktarma: Excel (.xlsx), CSV ve yazdırılabilir belgeler (cari ekstre, tablo raporları, tahsilat makbuzu → PDF olarak kaydedilir).
import { buildXlsx, downloadBytes, toCsv, XLSX_MIME, type Cell } from "../lib/xlsx";
import type { StatementRow } from "./model";

export const safeName = (s: string) => String(s || "rapor").toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşöçı]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "rapor";
export function exportExcel(name: string, sheets: Array<{ name: string; rows: Cell[][]; moneyCols?: number[] }>) {
  downloadBytes(safeName(name) + ".xlsx", buildXlsx(sheets), XLSX_MIME);
}
export function exportCsv(name: string, rows: Cell[][]) {
  downloadBytes(safeName(name) + ".csv", toCsv(rows), "text/csv;charset=utf-8");
}
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const money = (n: number) => (Number(n) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";
const d = (iso: string) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "." + m[2] + "." + m[1] : ""; };

export type StatementDoc = { companyName: string; companyLine?: string; customerName: string; from?: string; to?: string; opening: number; rows: StatementRow[]; debit: number; credit: number; closing: number; printedAt: string };
export function statementHtml(doc: StatementDoc) {
  const period = doc.from || doc.to ? (doc.from ? d(doc.from) : "Başlangıç") + " – " + (doc.to ? d(doc.to) : "Bugün") : "Tüm hareketler";
  const rows = doc.rows.map((r) => "<tr><td>" + esc(d(r.date)) + "</td><td>" + esc(r.description) + (r.ref ? "<small>" + esc(r.ref) + "</small>" : "") + "</td><td>" + esc(r.method) + "</td><td class=n>" + (r.debit ? money(r.debit) : "") + "</td><td class=n>" + (r.credit ? money(r.credit) : "") + "</td><td class=n>" + money(r.balance) + "</td></tr>").join("");
  return "<!doctype html><html lang=tr><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Cari Ekstre - " + esc(doc.customerName) + "</title><style>" +
    "*{box-sizing:border-box}body{font:12px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;margin:24px}h1{font-size:18px;margin:0}header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px}.muted{color:#475569}table{width:100%;border-collapse:collapse}th,td{padding:6px 5px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}th{background:#f1f5f9;font-size:11px;text-transform:uppercase;letter-spacing:.03em}td small{display:block;color:#64748b}.n{text-align:right;white-space:nowrap}.sum{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}.sum div{border:1px solid #e2e8f0;border-radius:8px;padding:8px}.sum b{display:block;font-size:14px}.foot{margin-top:18px;font-size:10px;color:#64748b}.bar{margin:0 0 14px}.bar button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #0f172a;background:#0f172a;color:#fff}@media print{.bar{display:none}body{margin:12mm}}" +
    "</style></head><body><div class=bar><button onclick='window.print()'>Yazdır / PDF olarak kaydet</button></div><header><div><h1>" + esc(doc.companyName) + "</h1>" + (doc.companyLine ? "<div class=muted>" + esc(doc.companyLine) + "</div>" : "") + "</div><div style='text-align:right'><b>CARİ HESAP EKSTRESİ</b><div class=muted>" + esc(period) + "</div></div></header>" +
    "<div><b>Müşteri:</b> " + esc(doc.customerName) + "</div><div class=sum><div>Devreden<b>" + money(doc.opening) + "</b></div><div>Borç (iş tutarı)<b>" + money(doc.debit) + "</b></div><div>Alacak (ödeme)<b>" + money(doc.credit) + "</b></div><div>Kalan bakiye<b>" + money(doc.closing) + "</b></div></div>" +
    "<table><thead><tr><th>Tarih</th><th>Açıklama</th><th>Ödeme şekli</th><th class=n>Borç</th><th class=n>Alacak</th><th class=n>Bakiye</th></tr></thead><tbody>" + (rows || "<tr><td colspan=6 class=muted>Bu dönemde hareket yok.</td></tr>") + "</tbody></table>" +
    "<div class=foot>Pozitif bakiye müşterinin kalan borcunu gösterir. Tutarlar KDV dahildir. Düzenlenme: " + esc(doc.printedAt) + "</div></body></html>";
}
/** Yeni pencerede açar (iPhone'da Paylaş → Yazdır → PDF). Engellenirse HTML dosyası indirilir. */
export function openStatement(doc: StatementDoc) {
  const html = statementHtml(doc);
  const win = window.open("", "_blank");
  if (win && win.document) { win.document.open(); win.document.write(html); win.document.close(); return true; }
  downloadBytes(safeName("cari-ekstre-" + doc.customerName) + ".html", html, "text/html;charset=utf-8");
  return false;
}

// ------------------------------ Genel tablo PDF'i (yazdır → PDF olarak kaydet) ------------------------------
export type TableDoc = { title: string; companyName: string; companyLine?: string; subtitle?: string; header: string[]; rows: Cell[][]; moneyCols?: number[]; summary?: Array<[string, string]>; note?: string };
export function tableHtml(doc: TableDoc) {
  const money2 = new Set(doc.moneyCols || []);
  const cell = (v: Cell, i: number) => {
    if (typeof v === "number" && Number.isFinite(v)) return "<td class=n>" + (money2.has(i) ? money(v) : v.toLocaleString("tr-TR")) + "</td>";
    return "<td>" + esc(v ?? "") + "</td>";
  };
  const head = doc.header.map((h, i) => "<th" + (money2.has(i) ? " class=n" : "") + ">" + esc(h) + "</th>").join("");
  const body = doc.rows.map((r) => "<tr>" + doc.header.map((_, i) => cell(r[i], i)).join("") + "</tr>").join("");
  const summary = doc.summary && doc.summary.length ? "<div class=sum>" + doc.summary.map(([k, v]) => "<div>" + esc(k) + "<b>" + esc(v) + "</b></div>").join("") + "</div>" : "";
  return "<!doctype html><html lang=tr><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>" + esc(doc.title) + "</title><style>" +
    "*{box-sizing:border-box}body{font:11px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;margin:22px}h1{font-size:17px;margin:0}header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px}.muted{color:#475569}table{width:100%;border-collapse:collapse}th,td{padding:5px 5px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top;word-break:break-word}th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.03em}.n{text-align:right;white-space:nowrap}.sum{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.sum div{border:1px solid #e2e8f0;border-radius:8px;padding:6px 10px;min-width:120px;color:#475569}.sum b{display:block;color:#0f172a;font-size:13px}.foot{margin-top:14px;color:#64748b;font-size:10px}.bar{position:sticky;top:0;background:#fff;padding:0 0 10px;text-align:right}.bar button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #0f172a;background:#0f172a;color:#fff}@media print{.bar{display:none}body{margin:10mm}tr{page-break-inside:avoid}}" +
    "</style></head><body><div class=bar><button onclick='window.print()'>Yazdır / PDF olarak kaydet</button></div><header><div><h1>" + esc(doc.companyName) + "</h1>" + (doc.companyLine ? "<div class=muted>" + esc(doc.companyLine) + "</div>" : "") + "</div><div style='text-align:right'><b>" + esc(doc.title.toLocaleUpperCase("tr")) + "</b>" + (doc.subtitle ? "<div class=muted>" + esc(doc.subtitle) + "</div>" : "") + "</div></header>" + summary +
    "<table><thead><tr>" + head + "</tr></thead><tbody>" + (body || "<tr><td colspan=" + doc.header.length + " class=muted>Kayıt yok.</td></tr>") + "</tbody></table>" +
    "<div class=foot>" + (doc.note ? esc(doc.note) + " • " : "") + "Tutarlar KDV dahildir. Düzenlenme: " + esc(new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })) + "</div></body></html>";
}
export function openHtml(name: string, html: string) {
  const win = window.open("", "_blank");
  if (win && win.document) { win.document.open(); win.document.write(html); win.document.close(); return true; }
  downloadBytes(safeName(name) + ".html", html, "text/html;charset=utf-8");
  return false;
}
export function openTablePdf(name: string, doc: TableDoc) { return openHtml(name, tableHtml(doc)); }

// ------------------------------ Tahsilat makbuzu ------------------------------
export type ReceiptDoc = { companyName: string; companyLine?: string; documentNo: string; date: string; payer: string; amount: number; method: string; description: string; jobRef?: string };
const ONES = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TENS = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];
function under1000(n: number) { const h = Math.floor(n / 100); const t = Math.floor((n % 100) / 10); const o = n % 10; return (h ? (h > 1 ? ONES[h] : "") + "yüz" : "") + TENS[t] + ONES[o]; }
/** 1250.5 → "Yalnız Binikiyüzelli TL elli Kr" (makbuzlarda yazıyla tutar; rakamlar bitişik yazılır). */
export function amountInWords(value: number) {
  const n = Math.round((Number(value) || 0) * 100); const lira = Math.floor(n / 100); const kurus = n % 100;
  const groups = [["", 1], ["bin", 1e3], ["milyon", 1e6], ["milyar", 1e9]] as const;
  let rest = lira; let words = "";
  for (let i = groups.length - 1; i >= 0; i -= 1) { const size = groups[i][1]; const part = Math.floor(rest / size); rest %= size; if (!part) continue; words += (i === 1 && part === 1 ? "" : under1000(part)) + groups[i][0]; }
  const main = words || "sıfır";
  return "Yalnız " + main.charAt(0).toLocaleUpperCase("tr") + main.slice(1) + " TL" + (kurus ? " " + under1000(kurus) + " Kr" : "");
}
export function receiptHtml(doc: ReceiptDoc) {
  return "<!doctype html><html lang=tr><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Tahsilat Makbuzu " + esc(doc.documentNo) + "</title><style>" +
    "*{box-sizing:border-box}body{font:13px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;margin:24px}.box{max-width:720px;margin:0 auto;border:2px solid #0f172a;border-radius:12px;padding:22px}header{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #cbd5e1;padding-bottom:12px;margin-bottom:14px}h1{font-size:18px;margin:0}.muted{color:#475569}dl{display:grid;grid-template-columns:170px 1fr;gap:8px 12px;margin:0}dt{color:#475569}dd{margin:0;font-weight:600}.amt{font-size:22px}.sign{display:flex;justify-content:space-between;margin-top:46px;gap:24px}.sign div{flex:1;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;color:#475569}.bar{text-align:right;margin-bottom:10px}.bar button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #0f172a;background:#0f172a;color:#fff}@media print{.bar{display:none}body{margin:12mm}}" +
    "</style></head><body><div class=bar><button onclick='window.print()'>Yazdır / PDF olarak kaydet</button></div><div class=box><header><div><h1>" + esc(doc.companyName) + "</h1>" + (doc.companyLine ? "<div class=muted>" + esc(doc.companyLine) + "</div>" : "") + "</div><div style='text-align:right'><b>TAHSİLAT MAKBUZU</b><div class=muted>No: " + esc(doc.documentNo || "—") + "</div><div class=muted>Tarih: " + esc(d(doc.date)) + "</div></div></header>" +
    "<dl><dt>Ödemeyi yapan</dt><dd>" + esc(doc.payer || "—") + "</dd><dt>Tutar</dt><dd class=amt>" + money(doc.amount) + "</dd><dt>Yazıyla</dt><dd>" + esc(amountInWords(doc.amount)) + "</dd><dt>Ödeme şekli</dt><dd>" + esc(doc.method) + "</dd>" + (doc.jobRef ? "<dt>İş / teklif</dt><dd>" + esc(doc.jobRef) + "</dd>" : "") + "<dt>Açıklama</dt><dd>" + esc(doc.description || "—") + "</dd></dl>" +
    "<div class=sign><div>Teslim eden</div><div>Teslim alan (kaşe / imza)</div></div></div><p class=muted style='text-align:center;font-size:11px'>Bu belge mali değeri olan fatura yerine geçmez; tahsilatın alındığını gösterir.</p></body></html>";
}

