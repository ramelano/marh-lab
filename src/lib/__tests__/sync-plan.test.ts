import { describe, expect, it } from "vitest";
import { changedRows, indexCloudRows, rememberRows, resolveCloudId, rowFingerprint, stampUpdatedAt } from "../sync-plan";
import { emailToUsername, routeAllowed, usernameToEmail } from "../auth";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

describe("rowFingerprint / changedRows", () => {
  it("ignores updated_at, deleted_at and key order", () => {
    expect(rowFingerprint({ id: "a", name: "X", updated_at: "1" })).toBe(rowFingerprint({ name: "X", updated_at: "2", id: "a" }));
    expect(rowFingerprint({ id: "a", name: "X" })).not.toBe(rowFingerprint({ id: "a", name: "Y" }));
  });
  it("returns only changed rows and remembers them", () => {
    const rows = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
    const fps = rememberRows([rows[0]], {});
    expect(changedRows(rows, fps).map((row) => row.id)).toEqual(["b"]);
    rememberRows(rows, fps);
    expect(changedRows(rows, fps)).toEqual([]);
    expect(changedRows([{ id: "a", name: "A2" }], fps).length).toBe(1);
  });
});

describe("resolveCloudId", () => {
  const { ids, byKey } = indexCloudRows([{ id: U1, name: "Ahmet Yılmaz" }], "name");
  it("keeps a known uuid", () => { expect(resolveCloudId(U1, "Başka", ids, byKey, () => "f")).toBe(U1); });
  it("maps legacy ids by natural key (case-insensitive, Turkish)", () => { expect(resolveCloudId("c-17", "AHMET YILMAZ", ids, byKey, () => "f")).toBe(U1); });
  it("keeps a new uuid", () => { expect(resolveCloudId(U2, "Yeni", ids, byKey, () => "f")).toBe(U2); });
  it("falls back deterministically", () => { expect(resolveCloudId("c-1", "Yeni", ids, byKey, () => "fallback")).toBe("fallback"); });
});

describe("stampUpdatedAt", () => {
  it("stamps only when enabled", () => {
    expect(stampUpdatedAt([{ id: "a" }], "T")[0]).toEqual({ id: "a", updated_at: "T" });
    expect(stampUpdatedAt([{ id: "a" }], "T", false)[0]).toEqual({ id: "a" });
  });
});

describe("auth helpers", () => {
  it("maps usernames to login emails and back", () => {
    expect(usernameToEmail(" KonDes_Metal ", "t.example")).toBe("kondes_metal@t.example");
    expect(emailToUsername("kondes_metal@t.example", "t.example")).toBe("kondes_metal");
    expect(emailToUsername("someone@else.com", "t.example")).toBeNull();
  });
  it("route gate", () => {
    const tenant = { kind: "tenant" as const, username: "a", via: "legacy" as const, at: "" };
    expect(routeAllowed("landing", { tenantSession: null, adminSession: false, supportSession: false })).toBe(true);
    expect(routeAllowed("member", { tenantSession: null, adminSession: false, supportSession: false })).toBe(false);
    expect(routeAllowed("member", { tenantSession: tenant, adminSession: false, supportSession: false, mode: "hybrid" })).toBe(true);
    expect(routeAllowed("member", { tenantSession: tenant, adminSession: false, supportSession: false, mode: "strict" })).toBe(false);
    expect(routeAllowed("member", { tenantSession: { ...tenant, via: "auth" }, adminSession: false, supportSession: false, mode: "strict" })).toBe(true);
    expect(routeAllowed("member", { tenantSession: null, adminSession: true, supportSession: true })).toBe(true);
    expect(routeAllowed("admin", { tenantSession: tenant, adminSession: false, supportSession: false })).toBe(false);
    expect(routeAllowed("admin", { tenantSession: null, adminSession: true, supportSession: false })).toBe(true);
  });
});
