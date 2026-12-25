// Montaj ve teslim takvimi: teklif + cam siparişi teslim tarihlerini birleştirir.

import { parseLooseDate } from "./home-summary";
import { readQuoteDeliveryDate } from "./quote-schedule";
import type { GlassOrder } from "./glass-order";

export type CalendarFilter = "week" | "waiting-glass" | "overdue" | "all";

export const CALENDAR_FILTERS: Array<{ id: CalendarFilter; label: string }> = [
  { id: "week", label: "Bu Hafta" },
  { id: "waiting-glass", label: "Camı Bekleyenler" },
  { id: "overdue", label: "Gecikenler" },
  { id: "all", label: "Tümü" },
];

export type CalendarQuote = {
  id?: unknown;
  orderCode?: unknown;
  customerName?: unknown;
  projectTitle?: unknown;
  status?: unknown;
  date?: unknown;
  deliveryDate?: unknown;
  items?: unknown;
};

export type CalendarJob = {
  id: string;
  kind: "quote" | "glass";
  date: string;
  customerName: string;
  projectTitle: string;
  orderCode: string;
  quoteId: string;
  glassOrderId: string;
  glassStatus: "none" | "draft" | "ordered" | "received";
  glassLabel: string;
  overdue: boolean;
  waitingGlass: boolean;
};

const GLASS_LABEL: Record<CalendarJob["glassStatus"], string> = {
  none: "Cam siparişi yok",
  draft: "Cam taslak",
  ordered: "Cam sipariş edildi",
  received: "Cam teslim alındı",
};

function isoFromUnknown(value: unknown): string {
  const parsed = parseLooseDate(value);
  if (!parsed) {
    const text = String(value || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
  }
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
}

function startOfWeek(now: Date) {
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
}

function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function iso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function glassStatusForQuote(quote: CalendarQuote, orders: GlassOrder[]): CalendarJob["glassStatus"] {
  const live = (orders || []).filter((order) => order && !order.isDeleted);
  const match = live.find((order) => String(order.quoteId || "") === String(quote.id || "") || String(order.quoteCode || "") === String(quote.orderCode || ""));
  if (!match) return "none";
  return match.orderStatus === "received" || match.orderStatus === "ordered" || match.orderStatus === "draft" ? match.orderStatus : "draft";
}

export function collectCalendarJobs(quotes: CalendarQuote[], orders: GlassOrder[], now = new Date()): CalendarJob[] {
  const today = iso(now);
  const liveOrders = (orders || []).filter((order) => order && !order.isDeleted);
  const jobs: CalendarJob[] = [];
  const usedOrders = new Set<string>();

  for (const quote of quotes || []) {
    const glass = liveOrders.find((order) => String(order.quoteId || "") === String(quote.id || "") || String(order.quoteCode || "") === String(quote.orderCode || ""));
    const date = readQuoteDeliveryDate(quote) || isoFromUnknown(glass?.deliveryDate);
    if (!date) continue;
    if (glass) usedOrders.add(glass.id);
    const glassStatus = glass ? (glass.orderStatus as CalendarJob["glassStatus"]) : "none";
    jobs.push({
      id: "q-" + String(quote.id || quote.orderCode),
      kind: "quote",
      date,
      customerName: String(quote.customerName || "Müşteri"),
      projectTitle: String(quote.projectTitle || "Proje"),
      orderCode: String(quote.orderCode || ""),
      quoteId: String(quote.id || ""),
      glassOrderId: glass?.id || "",
      glassStatus,
      glassLabel: GLASS_LABEL[glassStatus] || GLASS_LABEL.none,
      overdue: date < today,
      waitingGlass: glassStatus !== "received",
    });
  }

  for (const order of liveOrders) {
    if (usedOrders.has(order.id)) continue;
    const date = isoFromUnknown(order.deliveryDate);
    if (!date) continue;
    const glassStatus = (order.orderStatus || "draft") as CalendarJob["glassStatus"];
    jobs.push({
      id: "g-" + order.id,
      kind: "glass",
      date,
      customerName: String(order.customerName || order.jobName || "Cam siparişi"),
      projectTitle: String(order.projectTitle || order.jobName || "Cam"),
      orderCode: String(order.orderCode || ""),
      quoteId: String(order.quoteId || ""),
      glassOrderId: order.id,
      glassStatus,
      glassLabel: GLASS_LABEL[glassStatus] || GLASS_LABEL.draft,
      overdue: date < today && glassStatus !== "received",
      waitingGlass: glassStatus !== "received",
    });
  }

  return jobs.sort((a, b) => a.date.localeCompare(b.date) || a.orderCode.localeCompare(b.orderCode, "tr"));
}

export function filterCalendarJobs(jobs: CalendarJob[], filter: CalendarFilter, now = new Date(), day?: string | null): CalendarJob[] {
  const today = iso(now);
  const weekStart = iso(startOfWeek(now));
  const weekEnd = iso(addDays(startOfWeek(now), 6));
  return jobs.filter((job) => {
    if (day && job.date !== day) return false;
    if (filter === "week") return job.date >= weekStart && job.date <= weekEnd;
    if (filter === "waiting-glass") return job.waitingGlass;
    if (filter === "overdue") return job.overdue && job.date < today;
    return true;
  });
}

export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < startOffset; i += 1) {
    const date = new Date(year, month, 1 - (startOffset - i));
    cells.push({ iso: iso(date), day: date.getDate(), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ iso: iso(new Date(year, month, day)), day, inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const date = new Date(year, month, daysInMonth + (cells.length % 7) - startOffset + 1);
    cells.push({ iso: iso(date), day: date.getDate(), inMonth: false });
  }
  return cells;
}

export function datesWithJobs(jobs: CalendarJob[]): Set<string> {
  return new Set(jobs.map((job) => job.date));
}
