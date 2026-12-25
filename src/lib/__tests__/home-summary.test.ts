import { describe, expect, it } from "vitest";
import { parseLooseDate, relativeDayLabel, summarizeHome } from "../home-summary";

describe("parseLooseDate", () => {
  it("reads the app's date formats", () => {
    expect(parseLooseDate("17.12.2026")?.getDate()).toBe(17);
    expect(parseLooseDate("2026-12-03")?.getMonth()).toBe(11);
    expect(parseLooseDate("23 Kas 2026")?.getMonth()).toBe(10);
    expect(parseLooseDate("5 Ağustos 2026")?.getMonth()).toBe(7);
    expect(parseLooseDate("")).toBeNull();
    expect(parseLooseDate("yarın")).toBeNull();
  });
});

describe("summarizeHome", () => {
  const now = new Date(2026, 11, 17, 12);
  const quotes = [
    { id: 1, orderCode: "A", customerName: "Deniz", status: "pending", date: "17.12.2026", total: 1000 },
    { id: 2, orderCode: "B", customerName: "Ece", status: "pending", date: "10 Ara 2026", total: 500 },
    { id: 3, orderCode: "C", customerName: "Mert", status: "approved", date: "20 Kas 2026", total: 900 },
  ];
  const entries = [
    { id: "f1", kind: "income", amount: 300, date: "2026-12-17" },
    { id: "f2", kind: "income", amount: 200, date: "2026-12-02" },
    { id: "f3", kind: "income", amount: 999, date: "2026-11-30" },
    { id: "f4", kind: "income", amount: 50, date: "2026-12-05", dueDate: "2027-01-01", isClosed: false },
    { id: "f5", kind: "expense", amount: 80, date: "2026-12-04" },
  ];
  const s = summarizeHome(quotes, entries, now);
  it("counts pending quotes and month totals from realized cash only", () => {
    expect(s.pendingCount).toBe(2);
    expect(s.pendingTotal).toBe(1500);
    expect(s.monthIncome).toBe(500);
    expect(s.todayIncome).toBe(300);
    expect(s.monthOutgo).toBe(80);
    expect(s.monthQuoteCount).toBe(2);
    expect(s.todayQuoteCount).toBe(1);
  });
  it("lists the four most recent events, newest first", () => {
    expect(s.recent).toHaveLength(4);
    expect(s.recent[0].date.getDate()).toBe(17);
  });
  it("includes glass orders in the newest-first activity list", () => {
    const withGlass = summarizeHome(quotes, entries, now, [
      { id: "g1", orderCode: "CAM-11", customerName: "Demo Müşteri", date: "2026-12-18", amount: 3672 },
    ]);
    expect(withGlass.recent[0]).toMatchObject({ kind: "glass-order", title: "Demo Müşteri", amount: 3672 });
    expect(withGlass.recent).toHaveLength(4);
  });
  it("labels relative days in Turkish", () => {
    expect(relativeDayLabel(new Date(2026, 11, 17), now)).toBe("Bugün");
    expect(relativeDayLabel(new Date(2026, 11, 16), now)).toBe("Dün");
    expect(relativeDayLabel(new Date(2026, 11, 14), now)).toBe("3 gün önce");
  });
});
