import { describe, expect, it } from "vitest";
import {
  accountBalances, addMonths, cashFlow, computeReceivables, customerStatement, depositEntriesToCreate, depositEntryId, dueItems, expenseByCategory,
  filterEntries, isoDate, methodLabel, monthlySeries, periodTotals, recurringEntryId, recurringToGenerate, splitInstallments, stableUuid, todayTR, vatPart, vatSummary,
  type FinanceEntry, type JobLike,
} from "../model";

const customers = [{ id: "c-ali", name: "Ali Yılmaz" }, { id: "c-ayse", name: "Ayşe Kaya" }];
const jobs: JobLike[] = [
  { id: "q1", orderCode: "PRJ-1", customerName: "Ali Yılmaz", total: 100000, date: "01.11.2026" },
  { id: "q2", orderCode: "PRJ-2", customerName: "Ali Yılmaz", total: 50000, date: "2026-12-01" },
  { id: "q3", orderCode: "PRJ-3", customerName: "Ayşe Kaya", total: 30000, date: "2026-12-05" },
];
const e = (over: Partial<FinanceEntry>): FinanceEntry => ({ id: Math.random().toString(36).slice(2), kind: "income", amount: 0, date: "2026-12-10", customerName: "", ...over });

describe("computeReceivables", () => {
  it("lists approved jobs with collected / remaining and marks fully paid jobs done", () => {
    const r = computeReceivables(jobs, [e({ amount: 30000, quoteId: "q3", customerName: "Ayşe Kaya" })], customers);
    const q3 = r.jobs.find((s) => s.job.id === "q3")!;
    expect(q3.collected).toBe(30000);
    expect(q3.remaining).toBe(0);
    expect(q3.done).toBe(true);
    expect(r.open.map((s) => s.job.id).sort()).toEqual(["q1", "q2"]);
    expect(r.totalRemaining).toBe(150000);
  });
  it("links by quote code and decreases the remaining amount with each payment", () => {
    const r = computeReceivables(jobs, [e({ amount: 20000, quoteCode: "prj-1" }), e({ amount: 5000, quoteCode: "PRJ-1" })], customers);
    expect(r.jobs.find((s) => s.job.id === "q1")!.remaining).toBe(75000);
  });
  it("allocates unlinked customer payments FIFO (oldest job first) and keeps the excess as advance", () => {
    const r = computeReceivables(jobs, [e({ amount: 160000, customerId: "c-ali", customerName: "eski ad" })], customers);
    expect(r.jobs.find((s) => s.job.id === "q1")!.done).toBe(true);
    expect(r.jobs.find((s) => s.job.id === "q2")!.done).toBe(true);
    expect(r.balances.get("ali yılmaz")!.advance).toBe(10000);
    expect(r.totalAdvance).toBe(10000);
  });
  it("expenses never change customer receivables (issue 3) but count as job cost", () => {
    const r = computeReceivables(jobs, [e({ kind: "expense", amount: 40000, customerName: "Ali Yılmaz", quoteId: "q1" })], customers);
    const q1 = r.jobs.find((s) => s.job.id === "q1")!;
    expect(q1.remaining).toBe(100000);
    expect(q1.cost).toBe(40000);
    expect(q1.profit).toBe(60000);
    expect(r.balances.get("ali yılmaz")!.remaining).toBe(150000);
  });
  it("shows advances for customers without approved jobs instead of hiding them (issue 4)", () => {
    const r = computeReceivables(jobs, [e({ amount: 5000, customerName: "Yeni Müşteri" })], customers);
    expect(r.balances.get("yeni müşteri")!.advance).toBe(5000);
  });
  it("keeps payments when a quote leaves approved status (becomes advance)", () => {
    const entries = [e({ amount: 10000, quoteId: "q3", customerName: "Ayşe Kaya" })];
    const r = computeReceivables(jobs.filter((j) => j.id !== "q3"), entries, customers);
    expect(r.balances.get("ayşe kaya")!.advance).toBe(10000);
  });
  it("refunds reduce collected money; open due-dated legacy entries are not counted", () => {
    const r = computeReceivables(jobs, [e({ amount: 30000, quoteId: "q3" }), e({ kind: "refund", amount: 5000, quoteId: "q3" }), e({ amount: 999, quoteId: "q3", dueDate: "2027-01-01" })], customers);
    expect(r.jobs.find((s) => s.job.id === "q3")!.remaining).toBe(5000);
  });
});

describe("accounts, periods and reports", () => {
  const accounts = [{ id: "cash", name: "Kasa", type: "cash" as const, openingBalance: 1000, sortOrder: 0 }, { id: "bank", name: "Banka", type: "bank" as const, openingBalance: 0, sortOrder: 1 }];
  const entries = [
    e({ amount: 5000, accountId: "bank", date: "2026-12-02" }),
    e({ amount: 2000, date: "2026-12-03" }), // hesapsız eski kayıt → varsayılan kasa
    e({ kind: "expense", amount: 1500, accountId: "cash", category: "Malzeme", date: "2026-12-04", vatRate: 20 }),
    e({ kind: "expense", amount: 500, category: "Yakıt / Ulaşım", date: "2026-11-20" }),
    e({ kind: "income", amount: 1200, date: "2026-12-05", vatRate: 20 }),
  ];
  it("computes balances with transfers and unassigned entries in the default account", () => {
    const b = accountBalances(accounts, entries, [{ id: "t1", fromAccountId: "bank", toAccountId: "cash", amount: 1000, date: "2026-12-06" }], "cash");
    expect(b.rows.find((r) => r.account.id === "bank")!.balance).toBe(4000);
    expect(b.rows.find((r) => r.account.id === "cash")!.balance).toBe(1000 + 2000 + 1200 - 1500 - 500 + 1000);
    expect(b.total).toBe(1000 + 5000 + 2000 + 1200 - 1500 - 500);
  });
  it("period totals and P&L", () => {
    const t = periodTotals(entries, "2026-12-01", "2026-12-31");
    expect(t.revenue).toBe(8200);
    expect(t.expense).toBe(1500);
    expect(t.net).toBe(6700);
    expect(expenseByCategory(entries)[0]).toEqual({ category: "Malzeme", amount: 1500 });
  });
  it("monthly series and cash flow with projected installments", () => {
    const s = monthlySeries(entries, "2026-12", 2);
    expect(s.map((m) => m.month)).toEqual(["2026-11", "2026-12"]);
    expect(s[0].outflow).toBe(500);
    const flow = cashFlow(entries, [{ id: "i1", customerName: "Ali", direction: "in", amount: 3000, dueDate: "2027-01-15", status: "open" }], "2026-12-17", 2, 2);
    const jan = flow.find((f) => f.month === "2027-01")!;
    expect(jan.projected).toBe(true);
    expect(jan.expectedIn).toBe(3000);
  });
  it("VAT is extracted from VAT-inclusive amounts", () => {
    expect(vatPart(1200, 20)).toBe(200);
    expect(vatPart(1000, null)).toBe(0);
    const v = vatSummary(entries, ["2026-12"])[0];
    expect(v.output).toBe(200);
    expect(v.input).toBe(250);
    expect(v.payable).toBe(-50);
  });
});

describe("statement, dues, installments", () => {
  it("builds a running-balance customer statement", () => {
    const st = customerStatement("ali yılmaz", jobs, [e({ amount: 40000, quoteId: "q1", date: "2026-11-15", paymentMethod: "Havale/EFT" })], customers);
    expect(st.rows[0]).toMatchObject({ date: "2026-11-01", debit: 100000, balance: 100000 });
    expect(st.rows[1]).toMatchObject({ credit: 40000, balance: 60000, method: "Havale/EFT" });
    expect(st.closing).toBe(110000);
    const filtered = customerStatement("ali yılmaz", jobs, [e({ amount: 40000, quoteId: "q1", date: "2026-11-15" })], customers, "2026-12-01");
    expect(filtered.opening).toBe(60000);
    expect(filtered.rows.length).toBe(1);
  });
  it("lists open installments and legacy due entries, flagging overdue ones", () => {
    const items = dueItems([{ id: "i1", customerName: "Ali", direction: "in", amount: 100, dueDate: "2026-12-01", status: "open" }, { id: "i2", customerName: "X", direction: "out", amount: 50, dueDate: "2026-12-30", status: "paid" }], [e({ amount: 70, dueDate: "2026-12-20" })], "2026-12-17");
    expect(items.map((i) => i.id)).toEqual(["i1", items[1].id]);
    expect(items[0].overdue).toBe(true);
    expect(items[1].overdue).toBe(false);
  });
  it("splits installments with the remainder on the last one and month-end safe dates", () => {
    const parts = splitInstallments(1000, 3, "2027-01-31");
    expect(parts.map((p) => p.amount)).toEqual([333.33, 333.33, 333.34]);
    expect(parts.map((p) => p.dueDate)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
  });
});

describe("recurring, deposits, ids, filters", () => {
  it("generates recurring expenses idempotently and never resurrects deleted months", () => {
    const tpl = [{ id: "r1", name: "Kira", category: "Kira", amount: 10000, dayOfMonth: 5, startPeriod: "2026-10", isActive: true }];
    const first = recurringToGenerate(tpl, "2026-12-17", new Set(), new Set());
    expect(first.map((x) => x.date)).toEqual(["2026-10-05", "2026-11-05", "2026-12-05"]);
    expect(first[0].id).toBe(recurringEntryId("r1", "2026-10"));
    const again = recurringToGenerate(tpl, "2026-12-17", new Set(first.map((x) => x.id)), new Set());
    expect(again).toEqual([]);
    const afterDelete = recurringToGenerate(tpl, "2026-12-17", new Set([first[0].id, first[2].id]), new Set([first[1].id]));
    expect(afterDelete).toEqual([]);
    expect(recurringToGenerate(tpl, "2026-12-04", new Set(first.slice(0, 2).map((x) => x.id)), new Set())).toEqual([]);
  });
  it("converts legacy device-only deposits once, with a deterministic id", () => {
    const out = depositEntriesToCreate([{ id: "q1", orderCode: "PRJ-1", customerName: "Ali", deposit: "2500", date: "03.12.2026" }, { id: "q2", deposit: 0 }], new Set(), new Set(), "2026-12-17");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: depositEntryId("q1"), amount: 2500, date: "2026-12-03", quoteId: "q1", paymentMethod: "", kind: "income" });
    expect(depositEntriesToCreate([{ id: "q1", deposit: 2500 }], new Set([depositEntryId("q1")]), new Set(), "2026-12-17")).toEqual([]);
    expect(depositEntriesToCreate([{ id: "q1", deposit: 2500 }], new Set(), new Set([depositEntryId("q1")]), "2026-12-17")).toEqual([]);
  });
  it("stableUuid is a valid, deterministic UUID", () => {
    const a = stableUuid("deposit:abc");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(stableUuid("deposit:abc")).toBe(a);
    expect(stableUuid("deposit:abd")).not.toBe(a);
  });
  it("filters by search, date range, kind and method; unknown method is 'Belirtilmemiş'", () => {
    const list = [e({ id: "a", amount: 100, description: "Profil alımı", kind: "expense", date: "2026-12-01" }), e({ id: "b", amount: 200, customerName: "Ali Yılmaz", date: "2026-11-01", paymentMethod: "Nakit" }), e({ id: "c", amount: 300, date: "2026-12-10" })];
    expect(filterEntries(list, { search: "profil" }).map((x) => x.id)).toEqual(["a"]);
    expect(filterEntries(list, { from: "2026-12-01", to: "2026-12-31" }).map((x) => x.id)).toEqual(["c", "a"]);
    expect(filterEntries(list, { kind: "in" }).map((x) => x.id)).toEqual(["c", "b"]);
    expect(filterEntries(list, { method: "Belirtilmemiş" }).map((x) => x.id)).toEqual(["c", "a"]);
    expect(methodLabel("")).toBe("Belirtilmemiş");
  });
  it("todayTR uses Istanbul time and isoDate understands Turkish dates", () => {
    expect(todayTR(new Date("2026-12-16T22:30:00Z"))).toBe("2026-12-17");
    expect(isoDate("7.1.2027")).toBe("2027-01-07");
    expect(isoDate("2026-12-01T10:00:00Z")).toBe("2026-12-01");
  });
});
