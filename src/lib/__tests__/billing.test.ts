import { describe, expect, it } from "vitest";
import { nextPaymentDraft, paymentStatus, reminderMessage, summarizeBilling, todayIso, whatsappUrl, type Payment, type Subscription } from "../billing";

const subs: Subscription[] = [
  { tenant_id: "a", package: "Pro", monthly_fee: 1500, billing_day: 5 },
  { tenant_id: "b", package: "Başlangıç", monthly_fee: 900, billing_day: 20 },
  { tenant_id: "c", package: "Demo", monthly_fee: 0, billing_day: 1 },
  { tenant_id: "x", package: "Pro", monthly_fee: 1500, billing_day: 1 },
];
const payments: Payment[] = [
  { tenant_id: "a", period: "2026-12-01", amount: 1500, due_date: "2026-12-05", paid_at: "2026-12-04" },
  { tenant_id: "b", period: "2026-11-01", amount: 900, due_date: "2026-11-20", paid_at: null },
  { tenant_id: "b", period: "2026-12-01", amount: 900, due_date: "2026-12-20", paid_at: null },
];

describe("billing", () => {
  it("uses the Istanbul calendar day", () => {
    expect(todayIso(new Date("2026-12-17T22:30:00Z"))).toBe("2026-12-18");
    expect(todayIso(new Date("2026-12-17T20:59:00Z"))).toBe("2026-12-17");
  });
  it("classifies payment status", () => {
    expect(paymentStatus(payments[0], "2026-12-17")).toBe("paid");
    expect(paymentStatus(payments[1], "2026-12-17")).toBe("overdue");
    expect(paymentStatus(payments[2], "2026-12-17")).toBe("due_soon");
    expect(paymentStatus(payments[2], "2026-12-01")).toBe("upcoming");
  });
  it("summarizes MRR, paid, overdue and missing rows for active firms only", () => {
    const s = summarizeBilling(subs, payments, ["a", "b", "c"], "2026-12-17");
    expect(s.mrr).toBe(2400);
    expect(s.payingFirms).toBe(2);
    expect(s.paidThisMonth).toEqual({ count: 1, amount: 1500 });
    expect(s.overdue.count).toBe(1);
    expect(s.overdue.tenantIds).toEqual(["b"]);
    expect(s.dueThisMonth.amount).toBe(900);
    expect(s.missingThisMonth).toEqual([]);
    expect(summarizeBilling(subs, [], ["a"], "2026-12-17").missingThisMonth).toEqual(["a"]);
  });
  it("drafts the next payment and rolls over the year", () => {
    expect(nextPaymentDraft(subs[1], [], "2026-12-17")).toMatchObject({ period: "2026-12-01", due_date: "2026-12-20", amount: 900 });
    expect(nextPaymentDraft(subs[0], payments, "2026-12-17")).toMatchObject({ period: "2027-01-01", due_date: "2027-01-05" });
    expect(nextPaymentDraft({ ...subs[0], billing_day: 31 }, [], "2026-02-10").due_date).toBe("2026-02-28");
  });
  it("writes Turkish reminder texts and WhatsApp links", () => {
    const text = reminderMessage({ kind: "overdue", companyName: "Örnek Cam", amount: 900, dueDate: "2026-11-20", serviceName: "MARH-LAB Software" });
    expect(text).toContain("Merhaba Örnek Cam");
    expect(text).toContain("MARH-LAB Software");
    expect(text).toContain("20.11.2026");
    expect(reminderMessage({ kind: "expiring", companyName: "X", expiresAt: "2026-12-31" })).toContain("sona eriyor");
    expect(whatsappUrl("0555 111 22 33", "selam")).toBe("https://wa.me/905551112233?text=selam");
    expect(whatsappUrl("5551112233", "a b")).toBe("https://wa.me/905551112233?text=a%20b");
    expect(whatsappUrl("", "x")).toBe("https://wa.me/?text=x");
  });
});
