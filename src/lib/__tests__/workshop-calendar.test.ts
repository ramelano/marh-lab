import { describe, expect, it } from "vitest";
import { collectCalendarJobs, datesWithJobs, filterCalendarJobs, monthGrid } from "../workshop-calendar";
import type { GlassOrder } from "../glass-order";

const now = new Date(2026, 11, 25, 12); // Friday

const quotes = [
  { id: "q1", orderCode: "PRJ-101", customerName: "Demo Müşteri", projectTitle: "Katlanır", status: "approved", deliveryDate: "2026-12-26" },
  { id: "q2", orderCode: "PRJ-102", customerName: "Örnek Yapı", projectTitle: "Giyotin", status: "approved", items: [{ _deliveryDate: "2026-12-20" }] },
];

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
  deliveryDate: "2026-12-26",
  orderStatus: "ordered",
  unitPriceOverride: null,
  vatEnabled: false,
  vatRate: 20,
  salePrice: 0,
  lines: [],
  notes: "",
  createdAt: "2026-12-11T10:00:00.000Z",
  updatedAt: "2026-12-11T10:00:00.000Z",
}];

describe("workshop calendar", () => {
  it("aggregates quote and packed delivery dates", () => {
    const jobs = collectCalendarJobs(quotes, orders, now);
    expect(jobs).toHaveLength(2);
    expect(jobs[0].orderCode).toBe("PRJ-102");
    expect(jobs[0].overdue).toBe(true);
    expect(jobs[1].glassStatus).toBe("ordered");
    expect(jobs[1].waitingGlass).toBe(true);
  });

  it("filters week, waiting glass and overdue jobs", () => {
    const jobs = collectCalendarJobs(quotes, orders, now);
    expect(filterCalendarJobs(jobs, "week", now).map((job) => job.orderCode)).toEqual(["PRJ-101"]);
    expect(filterCalendarJobs(jobs, "overdue", now).map((job) => job.orderCode)).toEqual(["PRJ-102"]);
    expect(filterCalendarJobs(jobs, "waiting-glass", now)).toHaveLength(2);
    expect(filterCalendarJobs(jobs, "all", now, "2026-12-26")).toHaveLength(1);
  });

  it("builds a Monday-first month grid and marks scheduled days", () => {
    const cells = monthGrid(2026, 11);
    expect(cells[0].inMonth).toBe(false);
    expect(cells.some((cell) => cell.iso === "2026-12-01" && cell.inMonth)).toBe(true);
    expect(datesWithJobs(collectCalendarJobs(quotes, orders, now)).has("2026-12-26")).toBe(true);
  });
});
