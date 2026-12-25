// "Bugün / Bu ay" özeti: üye ana sayfasındaki bakış kartı için saf hesaplar.
// Sadece cihazdaki mevcut teklif ve mali hareket listelerini okur; veri modeli değişmez.

const TR_MONTHS = ["oca", "şub", "mar", "nis", "may", "haz", "tem", "ağu", "eyl", "eki", "kas", "ara"];

/** "23.11.2026", "2026-11-23" veya "23 Kas 2026" biçimindeki tarihi yerel gün olarak çözer. */
export function parseLooseDate(value: unknown): Date | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  let m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = text.match(/^(\d{1,2})\s+([^\s.]+)\.?\s+(\d{4})$/);
  if (m) {
    const idx = TR_MONTHS.indexOf(m[2].toLocaleLowerCase("tr").slice(0, 3));
    if (idx >= 0) return new Date(Number(m[3]), idx, Number(m[1]));
  }
  return null;
}

const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const sameDay = (a: Date, b: Date) => sameMonth(a, b) && a.getDate() === b.getDate();

export type SummaryQuote = { id?: unknown; orderCode?: unknown; customerName?: unknown; status?: unknown; date?: unknown; total: number };
export type SummaryEntry = { id?: unknown; kind?: unknown; amount?: unknown; date?: unknown; customerName?: unknown; dueDate?: unknown; isClosed?: unknown };
export type SummaryGlassOrder = { id?: unknown; orderCode?: unknown; customerName?: unknown; jobName?: unknown; date?: unknown; amount?: unknown; isDeleted?: unknown };
export type ActivityItem = { id: string; kind: "quote-pending" | "quote-approved" | "income" | "expense" | "glass-order"; title: string; detail: string; amount: number; date: Date };

const INCOME = ["income", "adjustment_in"];
const OUTGO = ["expense", "refund", "adjustment_out"];

export function summarizeHome(quotes: SummaryQuote[], entries: SummaryEntry[], now = new Date(), glassOrders: SummaryGlassOrder[] = []) {
  const pending = quotes.filter((q) => q.status === "pending");
  const cash = entries.filter((e) => !e.dueDate || e.isClosed);
  let monthIncome = 0, todayIncome = 0, monthOutgo = 0;
  for (const e of cash) {
    const d = parseLooseDate(e.date);
    if (!d || !sameMonth(d, now)) continue;
    const amount = Number(e.amount) || 0;
    if (INCOME.includes(String(e.kind))) { monthIncome += amount; if (sameDay(d, now)) todayIncome += amount; }
    else if (OUTGO.includes(String(e.kind))) monthOutgo += amount;
  }
  const monthQuotes = quotes.filter((q) => { const d = parseLooseDate(q.date); return d ? sameMonth(d, now) : false; });
  const todayQuotes = monthQuotes.filter((q) => { const d = parseLooseDate(q.date); return d ? sameDay(d, now) : false; });
  const activity: ActivityItem[] = [];
  for (const q of quotes) {
    const d = parseLooseDate(q.date); if (!d) continue;
    const approved = q.status === "approved";
    activity.push({ id: "q-" + String(q.id ?? q.orderCode), kind: approved ? "quote-approved" : "quote-pending", title: String(q.customerName || "Müşteri"), detail: (approved ? "Onaylandı" : "Teklif verildi") + " • " + String(q.orderCode || ""), amount: q.total, date: d });
  }
  for (const e of entries) {
    const d = parseLooseDate(e.date); if (!d) continue;
    const income = INCOME.includes(String(e.kind));
    activity.push({ id: "f-" + String(e.id), kind: income ? "income" : "expense", title: String(e.customerName || (income ? "Tahsilat" : "Genel gider")), detail: income ? "Tahsilat" : "Gider / ödeme", amount: Number(e.amount) || 0, date: d });
  }
  for (const order of glassOrders) {
    if (order.isDeleted) continue;
    const d = parseLooseDate(order.date); if (!d) continue;
    activity.push({
      id: "g-" + String(order.id ?? order.orderCode),
      kind: "glass-order",
      title: String(order.customerName || order.jobName || "Cam siparişi"),
      detail: "Cam siparişi • " + String(order.orderCode || ""),
      amount: Number(order.amount) || 0,
      date: d,
    });
  }
  activity.sort((a, b) => b.date.getTime() - a.date.getTime());
  return {
    pendingCount: pending.length,
    pendingTotal: pending.reduce((s, q) => s + (q.total || 0), 0),
    monthQuoteCount: monthQuotes.length,
    todayQuoteCount: todayQuotes.length,
    monthIncome, todayIncome, monthOutgo,
    recent: activity.slice(0, 4),
  };
}

/** "Bugün", "Dün", "3 gün önce" veya "12 Ara" gibi kısa göreli tarih. */
export function relativeDayLabel(date: Date, now = new Date()) {
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.round((b - a) / 86400000);
  if (days === 0) return "Bugün";
  if (days === 1) return "Dün";
  if (days > 1 && days < 7) return days + " gün önce";
  return date.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}
