import { describe, expect, it } from "vitest";
import { computeWorkshopStats, inPeriod, systemTypeOf } from "../workshop-stats";
import type { GlassOrder, GlassOrderPayment, GlassSupplierPrice } from "../glass-order";

const now = new Date(2026, 11, 25, 12);

const quotes = [
  {
    id: "q1",
    orderCode: "PRJ-101",
    customerName: "Demo Müşteri",
    status: "approved",
    date: "10.12.2026",
    projectTitle: "Katlanır Cam Balkon",
    items: [{ seriesName: "Alya Katlanır", widthCm: 200, heightCm: 200, quantity: 1, unitPrice: 5000 }],
  },
  {
    id: "q2",
    orderCode: "PRJ-102",
    customerName: "Örnek Yapı",
    status: "pending",
    date: "20.12.2026",
    projectTitle: "Motorlu Giyotin",
    items: [{ seriesName: "Giyotin", widthCm: 100, heightCm: 100, quantity: 1, unitPrice: 4000 }],
  },
  {
    id: "q3",
    orderCode: "PRJ-090",
    customerName: "Demo Müşteri",
    status: "approved",
    date: "02.10.2026",
    projectTitle: "Sürme Cam",
    items: [{ seriesName: "Sürme", widthCm: 100, heightCm: 100, quantity: 1, unitPrice: 3000 }],
  },
];

const entries = [
  { id: "f1", kind: "income", amount: 8000, date: "2026-12-12", customerName: "Demo Müşteri" },
  { id: "f2", kind: "expense", amount: 1500, date: "2026-12-13" },
  { id: "f3", kind: "income", amount: 2000, date: "2026-10-05", customerName: "Demo Müşteri" },
];

const prices: GlassSupplierPrice[] = [{ id: "p1", specKey: "seffaf", label: "Şeffaf 8mm", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 1000 }];
const orders: GlassOrder[] = [{
  id: "g1",
  orderCode: "CAM-11",
  jobName: "Demo iş",
  customerId: "",
  customerName: "Demo Müşteri",
  customerPhone: "",
  customerAddress: "",
  projectTitle: "Katlanır",
  quoteId: "q1",
  quoteCode: "PRJ-101",
  deliveryDate: "2026-12-28",
  orderStatus: "ordered",
  unitPriceOverride: 1000,
  vatEnabled: false,
  vatRate: 20,
  salePrice: 20000,
  lines: [{ id: "l1", widthMm: 2000, heightMm: 2000, quantity: 1, glassColor: "Şeffaf", glassFeature: "8mm Temperli", holeNote: "", note: "" }],
  notes: "",
  createdAt: "2026-12-11T10:00:00.000Z",
  updatedAt: "2026-12-11T10:00:00.000Z",
}];
const payments: GlassOrderPayment[] = [{ id: "pay1", orderId: "g1", amount: 1000, paidAt: "2026-12-15", method: "Nakit", note: "" }];

describe("workshop stats", () => {
  it("filters the current month", () => {
    expect(inPeriod("10.12.2026", "month", now)).toBe(true);
    expect(inPeriod("02.10.2026", "month", now)).toBe(false);
    expect(inPeriod("02.10.2026", "quarter", now)).toBe(true);
  });

  it("computes revenue, collections, glass cost and estimated net profit for this month", () => {
    const stats = computeWorkshopStats({ quotes, entries, glassOrders: orders, glassPrices: prices, glassPayments: payments, period: "month", now });
    expect(stats.revenue).toBe(20000);
    expect(stats.collected).toBe(8000);
    expect(stats.glassCost).toBe(4000);
    expect(stats.expenses).toBe(1500);
    expect(stats.netProfit).toBe(14500);
    expect(stats.given).toBe(2);
    expect(stats.approvedCount).toBe(1);
    expect(stats.pendingCount).toBe(1);
    expect(stats.conversionPct).toBe(50);
    expect(stats.avgJob).toBe(20000);
    expect(stats.glassM2).toBe(4);
    expect(stats.glassPaid).toBe(1000);
    expect(stats.glassDebt).toBe(3000);
    expect(stats.topCustomers[0]).toMatchObject({ name: "Demo Müşteri", revenue: 20000 });
    expect(stats.systems.some((row) => row.name === "Katlanır")).toBe(true);
  });

  it("classifies system types from project titles", () => {
    expect(systemTypeOf({ projectTitle: "Motorlu Giyotin" })).toBe("Giyotin");
    expect(systemTypeOf({ projectTitle: "Sürme Cam Balkon" })).toBe("Sürme");
  });
});
