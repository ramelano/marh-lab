import { describe, expect, it } from "vitest";
import { BACKUP_VERSION, buildBackup, mergeFinanceRestore, parseBackup } from "../backup";

const sample = {
  firmSettings: { username: "firma", companyName: "Örnek Firma", password: "gizli", phone: "0500" },
  customers: [{ id: "c1", name: "Ali" }],
  quotes: [{ id: "q1", orderCode: "PRJ-1" }],
  trash: [],
  financeEntries: [{ id: "f1", amount: 100 }, { id: "f2", amount: 50 }],
  deletedFinanceIds: ["f9", "f9"],
  deletedFinanceAt: { f9: "2026-11-01T10:00:00.000Z" },
};

describe("backup", () => {
  it("round-trips finance data and drops secrets", () => {
    const json = JSON.parse(JSON.stringify(buildBackup(sample, new Date("2026-12-15T00:00:00Z"))));
    expect(json.version).toBe(BACKUP_VERSION);
    expect(json.firmSettings.password).toBeUndefined();
    const parsed = parseBackup(json);
    expect(parsed.version).toBe(BACKUP_VERSION);
    expect(parsed.customers).toEqual(sample.customers);
    expect(parsed.quotes).toEqual(sample.quotes);
    expect(parsed.financeEntries).toEqual(sample.financeEntries);
    expect(parsed.deletedFinanceIds).toEqual(["f9"]);
    expect(parsed.deletedFinanceAt).toEqual({ f9: "2026-11-01T10:00:00.000Z" });
    expect(parsed.warnings).toEqual([]);
  });

  it("accepts old (v1) backups without finance fields", () => {
    const parsed = parseBackup({ firmSettings: { companyName: "X", password: "p" }, customers: [], quotes: [{ id: "q" }], trash: [] });
    expect(parsed.version).toBe(1);
    expect(parsed.financeEntries).toBeUndefined();
    expect(parsed.deletedFinanceIds).toBeUndefined();
    expect(parsed.firmSettings?.password).toBeUndefined();
    const merged = mergeFinanceRestore(["a"], parsed);
    expect(merged.financeEntries).toBeUndefined(); // current finance list is left untouched
    expect(merged.deletedFinanceIds).toEqual(["a"]);
  });

  it("warns instead of failing on wrong list types", () => {
    const parsed = parseBackup({ customers: "nope" });
    expect(parsed.customers).toBeUndefined();
    expect(parsed.warnings.length).toBe(1);
  });

  it("rejects non-object backups", () => {
    expect(() => parseBackup([])).toThrow();
    expect(() => parseBackup(null)).toThrow();
  });

  it("does not revive tombstoned finance rows on restore", () => {
    const parsed = parseBackup(buildBackup({ ...sample, deletedFinanceIds: [] }));
    const merged = mergeFinanceRestore(["f2"], parsed);
    expect(merged.financeEntries?.map((e) => e.id)).toEqual(["f1"]);
    expect(merged.skipped).toBe(1);
    expect(merged.deletedFinanceIds).toEqual(["f2"]);
  });
});
