import { describe, expect, it } from "vitest";
import { authSessionMatches, type AppSession } from "../auth";
import { isAuthRejection, queuedRowsFor, type QueueJob } from "../sync-utils";
import { overlayQueuedRecords } from "../sync-plan";
import { shouldReloadForBuild } from "../version-check";

const session: AppSession = { kind: "tenant", username: "kondes_metal", via: "auth", at: "2026-12-16T00:00:00.000Z" };

describe("authSessionMatches (strict route gate)", () => {
  it("needs a Supabase session of the same firm", () => {
    expect(authSessionMatches(session, { status: "present", username: "kondes_metal" })).toBe(true);
    expect(authSessionMatches(session, { status: "present", username: "baska_firma" })).toBe(false);
    expect(authSessionMatches(session, { status: "present", username: null })).toBe(false);
    expect(authSessionMatches(session, { status: "missing" })).toBe(false);
    expect(authSessionMatches(null, { status: "present", username: "kondes_metal" })).toBe(false);
  });
  it("never logs out an offline device", () => {
    expect(authSessionMatches(session, { status: "unknown" })).toBe(true);
  });
  it("treats a legacy marker like any other: the Supabase session decides", () => {
    expect(authSessionMatches({ ...session, via: "legacy" }, { status: "missing" })).toBe(false);
  });
});

describe("isAuthRejection", () => {
  it("detects 401/403/42501/JWT errors", () => {
    expect(isAuthRejection({ code: "42501", message: "permission denied for table customers" })).toBe(true);
    expect(isAuthRejection({ status: 401 })).toBe(true);
    expect(isAuthRejection({ status: 403 })).toBe(true);
    expect(isAuthRejection({ code: "PGRST301", message: "JWT expired" })).toBe(true);
  });
  it("ignores network and validation errors", () => {
    expect(isAuthRejection(new TypeError("Failed to fetch"))).toBe(false);
    expect(isAuthRejection({ code: "23505", message: "duplicate key" })).toBe(false);
    expect(isAuthRejection(null)).toBe(false);
  });
});

describe("queuedRowsFor", () => {
  const job = (id: string, table: string, rows: Record<string, unknown>[], extra: Partial<QueueJob> = {}): QueueJob => ({ id, table, rows, conflict: "id", ...extra });
  it("collects upsert rows of one tenant, later jobs winning", () => {
    const jobs = [
      job("1", "customers", [{ id: "a", tenant_id: "t1", name: "Eski" }]),
      job("2", "customers", [{ id: "a", tenant_id: "t1", name: "Yeni" }, { id: "b", tenant_id: "t2", name: "Başka" }]),
      job("3", "quotes", [{ id: "q", tenant_id: "t1" }]),
      job("4", "customers", [], { operation: "delete", filterId: "c" }),
      job("5", "customers", [{ id: "d", tenant_id: "t1" }], { bestEffort: true }),
    ];
    expect(queuedRowsFor(jobs, "customers", "t1")).toEqual([{ id: "a", tenant_id: "t1", name: "Yeni" }]);
  });
});

describe("overlayQueuedRecords", () => {
  type C = { id: string; name: string; phone?: string };
  const opts = { recordKey: (c: C) => c.name, rowKey: "name", fromRow: (row: Record<string, unknown>) => ({ id: String(row.id), name: String(row.name) }) };
  const remote: C[] = [{ id: "a", name: "Ali", phone: "1" }, { id: "b", name: "Veli", phone: "2" }];
  it("returns the cloud list unchanged when nothing is queued", () => {
    expect(overlayQueuedRecords(remote, [], [], opts)).toBe(remote);
  });
  it("keeps the local version of a queued edit", () => {
    const local: C[] = [{ id: "a", name: "Ali", phone: "99" }];
    expect(overlayQueuedRecords(remote, local, [{ id: "a", name: "Ali", tenant_id: "t" }], opts)).toEqual([{ id: "a", name: "Ali", phone: "99" }, remote[1]]);
  });
  it("keeps a renamed record (matched by id)", () => {
    const local: C[] = [{ id: "b", name: "Veli Usta", phone: "2" }];
    expect(overlayQueuedRecords(remote, local, [{ id: "b", name: "Veli Usta" }], opts)).toEqual([remote[0], local[0]]);
  });
  it("adds queued new records and hides queued deletions", () => {
    const local: C[] = [{ id: "n", name: "Yeni Müşteri" }];
    const out = overlayQueuedRecords(remote, local, [{ id: "n", name: "Yeni Müşteri" }, { id: "a", name: "Ali", is_deleted: true }], opts);
    expect(out).toEqual([remote[1], local[0]]);
    const front = overlayQueuedRecords(remote, local, [{ id: "n", name: "Yeni Müşteri" }], { ...opts, prependNew: true });
    expect(front[0]).toEqual(local[0]);
  });
  it("matches legacy local ids by natural key and falls back to the queued row", () => {
    const local: C[] = [{ id: "c-17", name: "VELİ", phone: "5" }];
    expect(overlayQueuedRecords(remote, local, [{ id: "b", name: "Veli" }], opts)).toEqual([remote[0], local[0]]);
    expect(overlayQueuedRecords(remote, [], [{ id: "z", name: "Zeki" }], opts)).toEqual([...remote, { id: "z", name: "Zeki" }]);
  });
});

describe("shouldReloadForBuild", () => {
  const now = 1_000_000_000;
  it("reloads once when a different build is live", () => {
    expect(shouldReloadForBuild("abc-1-1", "abc-2-1", null, now)).toBe(true);
    expect(shouldReloadForBuild("abc-1-1", "abc-1-1", null, now)).toBe(false);
    expect(shouldReloadForBuild("abc-1-1", undefined, null, now)).toBe(false);
    expect(shouldReloadForBuild("abc-1-1", "abc-2-1", { build: "abc-2-1", at: now - 60_000 }, now)).toBe(false);
    expect(shouldReloadForBuild("abc-1-1", "abc-2-1", { build: "abc-2-1", at: now - 11 * 60_000 }, now)).toBe(true);
  });
  it("never reloads in dev", () => {
    expect(shouldReloadForBuild("dev", "abc", null, now)).toBe(false);
  });
});
