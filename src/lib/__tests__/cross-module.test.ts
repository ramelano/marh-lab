import { describe, expect, it } from "vitest";
import { persistPhone, whatsappDigits } from "../phone";
import { buildGlassOrderFromQuote } from "../glass-order";
import { computeWorkshopStats } from "../workshop-stats";
import { collectCalendarJobs } from "../workshop-calendar";
import { DEFAULT_WORKSHOP_SETTINGS } from "../workshop-settings";
import { pendingQuoteBadgeCount } from "../quote-badge";

const katlanir = {
  id: "q-demo-1",
  orderCode: "PRJ-101",
  date: "25.12.2026",
  customerName: "Demo Müşteri 1",
  customerPhone: persistPhone("0500 000 00 00"),
  customerAddress: "Örnek Mah. Demo Cad. No:1",
  projectTitle: "Katlanır Cam Balkon",
  status: "approved",
  deliveryDate: "2026-12-28",
  discountPercent: 0,
  vatIncluded: false,
  items: [{ widthCm: 400, heightCm: 220, panels: 6, quantity: 1, unitPrice: 5000, glassColor: "Füme", glassType: "8mm", seriesName: "Alya Katlanır", mechType: "katlanir", facadeName: "1. Ön Balkon" }],
};

const giyotin = {
  id: "q-demo-2",
  orderCode: "PRJ-102",
  date: "25.12.2026",
  customerName: "Demo Müşteri 2",
  customerPhone: persistPhone("5000000001"),
  projectTitle: "Motorlu Giyotin",
  status: "pending",
  discountPercent: 0,
  vatIncluded: false,
  items: [{ widthCm: 280, heightCm: 240, panels: 3, quantity: 1, unitPrice: 8000, glassColor: "Şeffaf", glassType: "8mm", seriesName: "Giosafe Giyotin", mechType: "giyotin", facadeName: "1. Salon" }],
};

describe("cross-module quote consistency", () => {
  it("normalizes archive phones and keeps the pending badge in sync", () => {
    expect(katlanir.customerPhone).toBe("+90 500 000 00 00");
    expect(whatsappDigits(giyotin.customerPhone)).toBe("905000000001");
    expect(pendingQuoteBadgeCount([katlanir, giyotin])).toBe(1);
  });

  it("auto-fills the glass order from the approved quote measurements", () => {
    const order = buildGlassOrderFromQuote(katlanir, [], DEFAULT_WORKSHOP_SETTINGS, { salePrice: 44000 });
    expect(order.customerName).toBe("Demo Müşteri 1");
    expect(order.quoteCode).toBe("PRJ-101");
    expect(order.lines[0].quantity).toBe(6);
    expect(order.lines[0].glassColor).toBe("Füme");
    expect(order.lines[0].widthMm).toBeGreaterThan(0);
  });

  it("places the delivery date on the calendar and matches stats revenue", () => {
    const jobs = collectCalendarJobs([katlanir, giyotin], [], new Date("2026-12-25T09:00:00"));
    expect(jobs.some((job) => job.orderCode === "PRJ-101" && job.date === "2026-12-28")).toBe(true);
    const stats = computeWorkshopStats({
      quotes: [katlanir, giyotin],
      entries: [{ kind: "income", amount: 10000, date: "2026-12-25" }],
      glassOrders: [],
      glassPrices: [],
      glassPayments: [],
      period: "all",
      now: new Date("2026-12-25T09:00:00"),
      vatRate: 20,
    });
    expect(stats.given).toBe(2);
    expect(stats.approvedCount).toBe(1);
    expect(stats.pendingCount).toBe(1);
    expect(stats.collected).toBe(10000);
    expect(stats.topCustomers[0]?.name).toBe("Demo Müşteri 1");
  });
});
