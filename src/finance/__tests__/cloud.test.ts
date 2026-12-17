import { describe, expect, it } from "vitest";
import { entryFromRow, entryToRow, mergeCloudWithLocal, rowPrint, accountToRow, accountFromRow, extrasFromSnapshot } from "../cloud";
import { parseAmount } from "../ui";
import { financeFingerprint } from "../../lib/sync-utils";
import { BACKUP_VERSION, buildBackup, mergeExtrasRestore, parseBackup } from "../../lib/backup";

const row = { id: "11111111-1111-4111-8111-111111111111", tenant_id: "t", customer_id: "22222222-2222-4222-8222-222222222222", customer_name: "Ali", quote_code: null, kind: "income", amount: 1500, transaction_date: "2026-12-01", due_date: null, is_closed: false, description: "x", updated_at: "2026-12-01T00:00:00Z", payment_method: null, category: null, quote_id: null, account_id: null, vat_rate: null, installment_id: null, attachment_path: null, recurring_id: null };

describe("finance cloud mapping", () => {
  it("keeps payment_method both ways (issue 1) and maps NULL to 'not specified'", () => {
    const entry = entryFromRow(row);
    expect(entry.paymentMethod).toBe("");
    const back = entryToRow("t", { ...entry, paymentMethod: "Havale/EFT", category: "Tahsilat" }, { customerId: row.customer_id, quoteId: null });
    expect(back.payment_method).toBe("Havale/EFT");
    expect(back.category).toBe("Tahsilat");
    expect(entryFromRow(back).paymentMethod).toBe("Havale/EFT");
  });
  it("an unchanged cloud row produces the same fingerprint (no re-upload loop)", () => {
    const entry = entryFromRow(row);
    const again = entryToRow("t", entry, { customerId: row.customer_id, quoteId: null });
    expect(financeFingerprint(again)).toBe(financeFingerprint(row));
    expect(financeFingerprint({ ...again, payment_method: "Nakit" })).not.toBe(financeFingerprint(row));
  });
  it("drops non-uuid reference ids instead of failing the upload", () => {
    const out = entryToRow("t", { ...entryFromRow(row), accountId: "local-1", installmentId: "x" }, { customerId: null, quoteId: null });
    expect(out.account_id).toBeNull();
    expect(out.installment_id).toBeNull();
  });
  it("account rows round-trip and soft delete keeps a deleted_at", () => {
    const a = { id: "33333333-3333-4333-8333-333333333333", name: "Banka", type: "bank" as const, openingBalance: 100, sortOrder: 1, isDeleted: true, updatedAt: "2026-12-02T00:00:00Z" };
    const r = accountToRow("t", a);
    expect(r.is_deleted).toBe(true);
    expect(r.deleted_at).toBeTruthy();
    expect(accountFromRow(r)).toMatchObject({ id: a.id, name: "Banka", type: "bank", openingBalance: 100, isDeleted: true });
    expect(rowPrint(r)).toBe(rowPrint({ ...r, updated_at: "other" }));
    expect(extrasFromSnapshot({ financeAccounts: [r] }).accounts).toHaveLength(1);
  });
});

describe("mergeCloudWithLocal (issue 2: queue protection)", () => {
  const remote = [{ id: "a", v: "cloud" }, { id: "b", v: "cloud" }];
  it("keeps unsynced local rows and queued local edits; drops rows deleted elsewhere", () => {
    const local = [{ id: "a", v: "local-edit" }, { id: "b", v: "local" }, { id: "new", v: "offline" }, { id: "gone", v: "old" }, { id: "del", v: "x" }];
    const merged = mergeCloudWithLocal(remote, local, { syncedIds: new Set(["a", "b", "gone"]), queuedIds: new Set(["a"]), deletedIds: new Set(["del"]) });
    expect(merged).toEqual([{ id: "a", v: "local-edit" }, { id: "b", v: "cloud" }, { id: "new", v: "offline" }]);
  });
});

describe("parseAmount", () => {
  it("understands Turkish number formats", () => {
    expect(parseAmount("1.250,50")).toBe(1250.5);
    expect(parseAmount("1.250")).toBe(1250);
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount("₺ 15 000")).toBe(15000);
    expect(parseAmount("1.000.000")).toBe(1000000);
    expect(Number.isNaN(parseAmount("abc"))).toBe(true);
  });
});

describe("backup (finans ekleri)", () => {
  it("includes finance extras and merges them on restore (newer wins)", () => {
    const backup = JSON.parse(JSON.stringify(buildBackup({ firmSettings: {}, customers: [], quotes: [], trash: [], financeEntries: [], deletedFinanceIds: [], financeExtras: { accounts: [{ id: "a1", name: "Banka", updatedAt: "2026-12-02" }], transfers: [], installments: [{ id: "i1", updatedAt: "2026-12-01" }], recurring: [] } })));
    expect(backup.version).toBe(BACKUP_VERSION);
    const parsed = parseBackup(backup);
    expect(parsed.financeExtras!.accounts).toHaveLength(1);
    const merged = mergeExtrasRestore({ accounts: [{ id: "a1", name: "Eski", updatedAt: "2026-12-01" }], transfers: [], installments: [{ id: "i1", name: "yeni", updatedAt: "2026-12-05" }], recurring: [] }, parsed.financeExtras);
    expect(merged.accounts[0].name).toBe("Banka");
    expect(merged.installments[0].name).toBe("yeni");
    expect(parseBackup({ version: 2, financeEntries: [] }).financeExtras).toBeUndefined();
  });
});
