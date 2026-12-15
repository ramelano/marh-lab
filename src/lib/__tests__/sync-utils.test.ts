import { describe, expect, it } from "vitest";
import {
  MAX_PERMANENT_ATTEMPTS, backoffMs, changedFinanceRows, enqueueJob, financeFingerprint, isDue, isPermanentError,
  isStaleAuditJob, pendingTombstones, recordFailure, removeRowFromUpsertJobs, type QueueJob,
} from "../sync-utils";

const upsert = (id: string, rows: string[], table = "financial_transactions"): QueueJob => ({ id, table, rows: rows.map((r) => ({ id: r })), conflict: "id" });

describe("tombstones", () => {
  it("sends each tombstone once with its original deleted_at", () => {
    const sent = new Set(["a"]);
    const rows = pendingTombstones(["a", "b", "b", "c"], sent, { b: "2026-11-01T00:00:00.000Z" }, "t1", "2026-12-15T00:00:00.000Z");
    expect(rows).toEqual([
      { id: "b", tenant_id: "t1", deleted_at: "2026-11-01T00:00:00.000Z" },
      { id: "c", tenant_id: "t1", deleted_at: "2026-12-15T00:00:00.000Z" },
    ]);
    rows.forEach((row) => sent.add(row.id));
    expect(pendingTombstones(["a", "b", "c"], sent, {}, "t1")).toEqual([]);
  });

  it("a delete removes only that row from pending upsert batches", () => {
    const queue = [upsert("j1", ["x", "y"]), upsert("j2", ["x"]), upsert("j3", ["x"], "customers")];
    const next = removeRowFromUpsertJobs(queue, "financial_transactions", "x");
    expect(next.map((j) => [j.id, j.rows.map((r) => r.id)])).toEqual([["j1", ["y"]], ["j3", ["x"]]]);
  });

  it("enqueueing a delete keeps the delete and drops the superseded row", () => {
    const queue = enqueueJob([upsert("j1", ["x", "y"])], { id: "d1", table: "financial_transactions", rows: [], conflict: "id", operation: "delete", filterId: "x" });
    expect(queue.map((j) => j.id)).toEqual(["j1", "d1"]);
    expect(queue[0].rows).toEqual([{ id: "y" }]);
  });
});

describe("finance change detection", () => {
  const row = { id: "f1", customer_id: null, customer_name: "Ali", quote_code: null, kind: "income", amount: 100, transaction_date: "2026-12-01", due_date: null, is_closed: false, description: "", updated_at: "2026-12-01T00:00:00Z" };
  it("ignores updated_at", () => {
    expect(financeFingerprint(row)).toBe(financeFingerprint({ ...row, updated_at: "2027-01-01T00:00:00Z" }));
  });
  it("uploads only changed rows", () => {
    const synced = { f1: financeFingerprint(row) };
    expect(changedFinanceRows([row], synced)).toEqual([]);
    const changed = { ...row, amount: 120 };
    expect(changedFinanceRows([changed, { ...row, id: "f2" }], synced).map((r) => r.id)).toEqual(["f1", "f2"]);
  });
});

describe("queue retry policy", () => {
  it("backs off exponentially with a cap", () => {
    expect(backoffMs(1)).toBe(15_000);
    expect(backoffMs(2)).toBe(30_000);
    expect(backoffMs(50)).toBe(30 * 60 * 1000);
  });
  it("classifies errors", () => {
    expect(isPermanentError({ code: "42501" })).toBe(true);
    expect(isPermanentError({ status: 400 })).toBe(true);
    expect(isPermanentError(new TypeError("Failed to fetch"))).toBe(false);
  });
  it("moves a data job to the failed list after N permanent failures, never network ones", () => {
    let job: QueueJob = upsert("j", ["x"]);
    let moved = false;
    for (let i = 0; i < MAX_PERMANENT_ATTEMPTS; i += 1) ({ job, moveToFailed: moved } = recordFailure(job, { code: "42501" }, 1_000));
    expect(moved).toBe(true);
    expect(job.failedAt).toBeTruthy();
    let net: QueueJob = upsert("n", ["x"]);
    for (let i = 0; i < 20; i += 1) ({ job: net, moveToFailed: moved } = recordFailure(net, new TypeError("Failed to fetch"), 1_000));
    expect(moved).toBe(false);
    expect(isDue(net, 1_000)).toBe(false);
    expect(isDue(net, 1_000 + 31 * 60 * 1000)).toBe(true);
  });
  it("audit jobs are never moved to the failed list and expire after 7 days", () => {
    const audit: QueueJob = { id: "a", table: "audit_logs", rows: [{}], conflict: "idempotency_key", operation: "audit", updatedAt: "2026-12-01T00:00:00.000Z" };
    let job = audit; let moved = false;
    for (let i = 0; i < 10; i += 1) ({ job, moveToFailed: moved } = recordFailure(job, { code: "42501" }));
    expect(moved).toBe(false);
    expect(isStaleAuditJob(audit, Date.parse("2026-12-09T00:00:00.000Z"))).toBe(true);
    expect(isStaleAuditJob(audit, Date.parse("2026-12-03T00:00:00.000Z"))).toBe(false);
  });
});

describe("best-effort jobs", () => {
  it("are dropped on a permanent error and hidden from the banner", async () => {
    const { recordFailure, isUserVisibleJob } = await import("../sync-utils");
    const job = { id: "t", table: "financial_transaction_tombstones", rows: [{ id: "x" }], conflict: "id", bestEffort: true };
    const r = recordFailure(job, { code: "42501", message: "new row violates row-level security policy" });
    expect(r.drop).toBe(true);
    expect(r.moveToFailed).toBe(false);
    expect(isUserVisibleJob(job)).toBe(false);
    const net = recordFailure(job, new TypeError("Failed to fetch"));
    expect(net.drop).toBe(false);
    expect(isUserVisibleJob({ id: "c", table: "customers", rows: [], conflict: "id" })).toBe(true);
    expect(isUserVisibleJob({ id: "old", table: "financial_transaction_tombstones", rows: [], conflict: "id" })).toBe(false);
  });
});

