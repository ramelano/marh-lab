import { glassPaymentAccountId } from "./glass-finance";
// Atölye istatistikleri: teklif, tahsilat, gider ve cam siparişinden saf hesaplar.

import { parseLooseDate } from "./home-summary";
import { calcQuoteTotals } from "./pricing";
import { calcGlassOrderCost, lineM2, orderBalance, type GlassOrder, type GlassOrderPayment, type GlassSupplierPrice } from "./glass-order";

export type StatsPeriod = "month" | "quarter" | "year" | "all";

export const STATS_PERIODS: Array<{ id: StatsPeriod; label: string }> = [
  { id: "month", label: "Bu Ay" },
  { id: "quarter", label: "Son 3 Ay" },
  { id: "year", label: "Bu Yıl" },
  { id: "all", label: "Tümü" },
];

export type StatsQuote = {
  id?: unknown;
  orderCode?: unknown;
  customerName?: unknown;
  status?: unknown;
  date?: unknown;
  projectTitle?: unknown;
  discountPercent?: unknown;
  vatIncluded?: unknown;
  items?: Array<{ seriesName?: unknown; seriesId?: unknown; mechType?: unknown; widthCm?: unknown; heightCm?: unknown; quantity?: unknown; unitPrice?: unknown }>;
};

export type StatsEntry = {
  id?: unknown;
  kind?: unknown;
  amount?: unknown;
  date?: unknown;
  dueDate?: unknown;
  isClosed?: unknown;
  customerName?: unknown;
  quoteCode?: unknown;
};

export type MonthPoint = { key: string; label: string; revenue: number; collected: number };
export type NamedCount = { name: string; count: number; amount: number };
export type GlassSpecRow = { name: string; m2: number };
export type CustomerRevenueRow = { name: string; revenue: number; jobs: number };
export type OverdueRow = { id: string; customerName: string; quoteCode: string; amount: number; dueDate: string; reason: string };

const INCOME = new Set(["income", "adjustment_in"]);
const OUTGO = new Set(["expense", "refund", "adjustment_out"]);
const MONTHS_TR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function periodRange(period: StatsPeriod, now = new Date()): { start: Date | null; end: Date } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  if (period === "all") return { start: null, end };
  if (period === "month") return { start: new Date(now.getFullYear(), now.getMonth(), 1), end };
  if (period === "year") return { start: new Date(now.getFullYear(), 0, 1), end };
  return { start: new Date(now.getFullYear(), now.getMonth() - 2, 1), end };
}

export function inPeriod(value: unknown, period: StatsPeriod, now = new Date()): boolean {
  const date = parseLooseDate(value);
  if (!date) return period === "all";
  const { start, end } = periodRange(period, now);
  const t = startOfDay(date).getTime();
  if (t > end.getTime()) return false;
  if (start && t < start.getTime()) return false;
  return true;
}

export function quoteSaleTotal(quote: StatsQuote, vatRate = 20): number {
  const items = (Array.isArray(quote.items) ? quote.items : []).map((item) => ({
    widthCm: Number(item.widthCm) || 0,
    heightCm: Number(item.heightCm) || 0,
    quantity: Number(item.quantity) || 1,
    unitPrice: Number(item.unitPrice) || 0,
  }));
  return calcQuoteTotals(items, Number(quote.discountPercent) || 0, Boolean(quote.vatIncluded), vatRate).grandTotal;
}

export function systemTypeOf(quote: StatsQuote): string {
  const hay = [quote.projectTitle, ...(Array.isArray(quote.items) ? quote.items.flatMap((item) => [item.seriesName, item.mechType, item.seriesId]) : [])]
    .map((part) => String(part || "").toLocaleLowerCase("tr"))
    .join(" ");
  if (hay.includes("giyotin")) return "Giyotin";
  if (hay.includes("katlan")) return "Katlanır";
  if (hay.includes("sürme") || hay.includes("surme")) return "Sürme";
  if (hay.includes("ısıcam") || hay.includes("isicam") || hay.includes("xena")) return "Isıcamlı";
  if (hay.includes("köşe") || hay.includes("kose")) return "Köşe";
  return "Diğer";
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return `${MONTHS_TR[(month || 1) - 1]} ${String(year).slice(2)}`;
}

function eachMonth(start: Date, end: Date): string[] {
  const keys: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  const last = new Date(end.getFullYear(), end.getMonth(), 1);
  while (cursor.getTime() <= last.getTime()) {
    keys.push(monthKey(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return keys;
}

export function computeWorkshopStats(input: {
  quotes: StatsQuote[];
  entries: StatsEntry[];
  glassOrders: GlassOrder[];
  glassPrices: GlassSupplierPrice[];
  glassPayments: GlassOrderPayment[];
  period: StatsPeriod;
  now?: Date;
  vatRate?: number;
  receivables?: Array<{ customerName?: string; quoteCode?: string; remaining?: number; date?: unknown; deliveryDate?: unknown }>;
  installments?: Array<{ id?: string; customerName?: string; quoteCode?: string; amount?: number; dueDate?: string; status?: string; direction?: string; isDeleted?: boolean }>;
}) {
  const now = input.now || new Date();
  const vatRate = Number(input.vatRate ?? 20);
  const quotes = (input.quotes || []).filter((quote) => inPeriod(quote.date, input.period, now) || (input.period === "all" && !parseLooseDate(quote.date)));
  const approved = quotes.filter((quote) => quote.status === "approved");
  const pending = quotes.filter((quote) => quote.status === "pending");
  const revenue = round2(approved.reduce((sum, quote) => sum + quoteSaleTotal(quote, vatRate), 0));
  const collected = round2((input.entries || []).reduce((sum, entry) => {
    if (!INCOME.has(String(entry.kind))) return sum;
    if (entry.dueDate && !entry.isClosed) return sum;
    if (!inPeriod(entry.date, input.period, now) && !(input.period === "all" && !parseLooseDate(entry.date))) return sum;
    return sum + (Number(entry.amount) || 0);
  }, 0));
  const linkedPaymentIds = new Set((input.glassPayments || []).filter(p=>!p.isDeleted&&glassPaymentAccountId(p)).map(p=>p.id));
  const expenses = round2((input.entries || []).reduce((sum, entry) => {
    if (!OUTGO.has(String(entry.kind)) || linkedPaymentIds.has(String(entry.id))) return sum;
    if (entry.dueDate && !entry.isClosed) return sum;
    if (!inPeriod(entry.date, input.period, now) && !(input.period === "all" && !parseLooseDate(entry.date))) return sum;
    return sum + (Number(entry.amount) || 0);
  }, 0));

  const liveOrders = (input.glassOrders || []).filter((order) => order && !order.isDeleted && order.orderStatus !== "draft");
  const periodOrders = liveOrders.filter((order) => inPeriod(order.createdAt || order.deliveryDate || order.updatedAt, input.period, now) || (input.period === "all"));
  const glassCost = round2(periodOrders.reduce((sum, order) => sum + calcGlassOrderCost(order, input.glassPrices || []).payable, 0));
  const glassPaid = round2(periodOrders.reduce((sum, order) => sum + orderBalance(order, input.glassPrices || [], input.glassPayments || []).paid, 0));
  const glassDebt = round2(periodOrders.reduce((sum, order) => sum + orderBalance(order, input.glassPrices || [], input.glassPayments || []).remaining, 0));
  const glassM2 = round2(periodOrders.reduce((sum, order) => sum + (order.lines || []).reduce((lineSum, line) => lineSum + lineM2(line), 0), 0));

  const specMap = new Map<string, number>();
  for (const order of periodOrders) {
    for (const line of order.lines || []) {
      const name = `${line.glassColor || "Cam"} ${line.glassFeature || ""}`.trim();
      specMap.set(name, round2((specMap.get(name) || 0) + lineM2(line)));
    }
  }
  const glassSpecs: GlassSpecRow[] = [...specMap.entries()].map(([name, m2]) => ({ name, m2 })).sort((a, b) => b.m2 - a.m2).slice(0, 6);

  const given = quotes.length;
  const approvedCount = approved.length;
  const pendingCount = pending.length;
  const conversionPct = given > 0 ? round2((approvedCount / given) * 100) : 0;
  const avgJob = approvedCount > 0 ? round2(revenue / approvedCount) : 0;

  const systemMap = new Map<string, NamedCount>();
  for (const quote of quotes) {
    const name = systemTypeOf(quote);
    const row = systemMap.get(name) || { name, count: 0, amount: 0 };
    row.count += 1;
    row.amount = round2(row.amount + quoteSaleTotal(quote, vatRate));
    systemMap.set(name, row);
  }
  const systems = [...systemMap.values()].sort((a, b) => b.count - a.count);

  const customerMap = new Map<string, CustomerRevenueRow>();
  for (const quote of approved) {
    const name = String(quote.customerName || "Müşteri");
    const row = customerMap.get(name) || { name, revenue: 0, jobs: 0 };
    row.revenue = round2(row.revenue + quoteSaleTotal(quote, vatRate));
    row.jobs += 1;
    customerMap.set(name, row);
  }
  const topCustomers = [...customerMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  const { start, end } = periodRange(input.period, now);
  const chartStart = start || (() => {
    const dates = [
      ...approved.map((quote) => parseLooseDate(quote.date)).filter(Boolean),
      ...(input.entries || []).map((entry) => parseLooseDate(entry.date)).filter(Boolean),
    ] as Date[];
    if (!dates.length) return new Date(now.getFullYear(), now.getMonth() - 5, 1);
    dates.sort((a, b) => a.getTime() - b.getTime());
    const first = dates[0];
    const minStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    return first < minStart ? minStart : new Date(first.getFullYear(), first.getMonth(), 1);
  })();
  const months = eachMonth(chartStart, end).slice(-12);
  const monthly: MonthPoint[] = months.map((key) => ({ key, label: monthLabel(key), revenue: 0, collected: 0 }));
  const monthIndex = new Map(monthly.map((row, index) => [row.key, index]));
  for (const quote of (input.quotes || []).filter((row) => row.status === "approved")) {
    const date = parseLooseDate(quote.date);
    if (!date) continue;
    const idx = monthIndex.get(monthKey(date));
    if (idx == null) continue;
    monthly[idx].revenue = round2(monthly[idx].revenue + quoteSaleTotal(quote, vatRate));
  }
  for (const entry of input.entries || []) {
    if (!INCOME.has(String(entry.kind)) || (entry.dueDate && !entry.isClosed)) continue;
    const date = parseLooseDate(entry.date);
    if (!date) continue;
    const idx = monthIndex.get(monthKey(date));
    if (idx == null) continue;
    monthly[idx].collected = round2(monthly[idx].collected + (Number(entry.amount) || 0));
  }

  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const overdue: OverdueRow[] = [];
  for (const inst of input.installments || []) {
    if (inst.isDeleted || inst.status !== "open" || inst.direction === "out") continue;
    const due = String(inst.dueDate || "").slice(0, 10);
    if (!due || due >= todayIso) continue;
    overdue.push({
      id: String(inst.id || due + inst.customerName),
      customerName: String(inst.customerName || "Müşteri"),
      quoteCode: String(inst.quoteCode || ""),
      amount: round2(Number(inst.amount) || 0),
      dueDate: due,
      reason: "Taksit vadesi geçti",
    });
  }
  for (const entry of input.entries || []) {
    if (!INCOME.has(String(entry.kind)) || !entry.dueDate || entry.isClosed) continue;
    const due = String(entry.dueDate).slice(0, 10);
    if (!due || due >= todayIso) continue;
    overdue.push({
      id: "e-" + String(entry.id || due),
      customerName: String(entry.customerName || "Müşteri"),
      quoteCode: String(entry.quoteCode || ""),
      amount: round2(Number(entry.amount) || 0),
      dueDate: due,
      reason: "Vadeli tahsilat gecikti",
    });
  }
  for (const job of input.receivables || []) {
    const remaining = round2(Number(job.remaining) || 0);
    if (remaining <= 0) continue;
    const delivery = String(job.deliveryDate || "").slice(0, 10);
    const jobDate = parseLooseDate(job.date);
    const aged = jobDate ? (now.getTime() - jobDate.getTime()) / 86400000 > 30 : false;
    if (!(delivery && delivery < todayIso) && !aged) continue;
    overdue.push({
      id: "j-" + String(job.quoteCode || job.customerName),
      customerName: String(job.customerName || "Müşteri"),
      quoteCode: String(job.quoteCode || ""),
      amount: remaining,
      dueDate: delivery || (jobDate ? `${jobDate.getFullYear()}-${String(jobDate.getMonth() + 1).padStart(2, "0")}-${String(jobDate.getDate()).padStart(2, "0")}` : todayIso),
      reason: delivery && delivery < todayIso ? "Teslim tarihi geçti, tahsilat açık" : "30 günden eski açık alacak",
    });
  }
  overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.amount - a.amount);

  return {
    revenue,
    collected,
    glassCost,
    expenses,
    netProfit: round2(revenue - glassCost - expenses),
    given,
    approvedCount,
    pendingCount,
    conversionPct,
    avgJob,
    systems,
    glassM2,
    glassSpecs,
    glassPaid,
    glassDebt,
    topCustomers,
    overdue: overdue.slice(0, 8),
    monthly,
  };
}
