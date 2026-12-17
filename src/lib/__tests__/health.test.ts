import { describe, expect, it } from "vitest";
import { countThisWeek, growthByMonth, healthScore, inactiveFirms, lastDays, weekStart } from "../health";

const now = new Date("2026-12-17T10:00:00Z");
describe("firm health", () => {
  it("scores an active firm as healthy", () => {
    const r = healthScore({ lastLoginAt: "2026-12-17T08:00:00Z", quotesThisWeek: 6, modules: ["quotes", "customers", "finance", "settings"] }, now);
    expect(r.score).toBe(100);
    expect(r.level).toBe("good");
    expect(r.reasons[0]).toBe("Bugün giriş yaptı");
  });
  it("scores a dormant firm as risky", () => {
    const r = healthScore({ lastLoginAt: "2026-11-01T08:00:00Z", quotesThisWeek: 0, modules: [] }, now);
    expect(r.score).toBe(0);
    expect(r.level).toBe("risk");
    expect(healthScore({ lastLoginAt: null, quotesThisWeek: 2, modules: ["quotes"] }, now).daysSinceLogin).toBeNull();
  });
  it("medium band", () => {
    const r = healthScore({ lastLoginAt: "2026-12-12T10:00:00Z", quotesThisWeek: 2, modules: ["quotes", "customers"] }, now);
    expect(r.score).toBe(20 + 14 + 13);
    expect(r.level).toBe("medium");
  });
  it("lists firms inactive for 7+ days, never-logged-in first", () => {
    const list = inactiveFirms([{ id: "a", lastLoginAt: "2026-12-16T10:00:00Z" }, { id: "b", lastLoginAt: "2026-12-01T10:00:00Z" }, { id: "c", lastLoginAt: null }, { id: "d", lastLoginAt: "2026-12-10T10:00:00Z" }], 7, now);
    expect(list.map((f) => f.id)).toEqual(["c", "b", "d"]);
  });
  it("buckets days and weeks", () => {
    expect(weekStart(new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-14");
    expect(countThisWeek({ "2026-12-14": 2, "2026-12-17": 3, "2026-12-13": 9 }, now)).toBe(5);
    const days = lastDays({ "2026-12-17": 4 }, 7, now);
    expect(days).toHaveLength(7);
    expect(days[days.length - 1]).toEqual({ date: "2026-12-17", count: 4 });
    const growth = growthByMonth(["2026-10-02", "2026-12-01", "2026-12-15", null], 3, now);
    expect(growth).toEqual([{ month: "2026-10", total: 1, added: 1 }, { month: "2026-11", total: 1, added: 0 }, { month: "2026-12", total: 3, added: 2 }]);
  });
});
