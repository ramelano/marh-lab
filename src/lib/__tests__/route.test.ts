import { describe, expect, it } from "vitest";
import { defaultMarhLabRoute, isBareSiteLocation, parseMarhLabRoute, resolveOpeningRoute, serializeMarhLabRoute } from "../route";

const loc = (hash: string, search = "") => ({ hash, search });

describe("parseMarhLabRoute", () => {
  it("opens the landing page on the bare URL without a login overlay", () => {
    expect(parseMarhLabRoute(loc(""))).toEqual(defaultMarhLabRoute());
    expect(parseMarhLabRoute(loc("#"))).toEqual(defaultMarhLabRoute());
    expect(parseMarhLabRoute(loc("#/"))).toEqual(defaultMarhLabRoute());
    expect(parseMarhLabRoute(loc("#/landing")).overlay).toBeNull();
    expect(parseMarhLabRoute(loc("#/landing")).viewMode).toBe("landing");
  });

  it("opens the login overlay only when the hash asks for it", () => {
    expect(parseMarhLabRoute(loc("#/landing?overlay=login")).overlay).toBe("login");
  });

  it("keeps member and admin deep links, including overlays and the admin drawer", () => {
    expect(parseMarhLabRoute(loc("#/member/studio"))).toMatchObject({ viewMode: "member", memberTab: "studio", overlay: null });
    expect(parseMarhLabRoute(loc("#/member/home?overlay=onboarding"))).toMatchObject({ viewMode: "member", memberTab: "home", overlay: "onboarding" });
    expect(parseMarhLabRoute(loc("#/member/accounting?overlay=finance"))).toMatchObject({ viewMode: "member", memberTab: "accounting", overlay: "finance" });
    expect(parseMarhLabRoute(loc("#/member/glass"))).toMatchObject({ viewMode: "member", memberTab: "glass", overlay: null });
    expect(parseMarhLabRoute(loc("#/member/stats"))).toMatchObject({ viewMode: "member", memberTab: "stats", overlay: null });
    expect(parseMarhLabRoute(loc("#/member/calendar"))).toMatchObject({ viewMode: "member", memberTab: "calendar", overlay: null });
    expect(parseMarhLabRoute(loc("#/admin/health"))).toMatchObject({ viewMode: "admin", adminSection: "health", adminDrawer: false });
    expect(parseMarhLabRoute(loc("#/admin/members-all?drawer=1"))).toMatchObject({ viewMode: "admin", adminSection: "members-all", adminDrawer: true });
  });

  it("treats unknown member tabs and admin sections as the home/overview defaults", () => {
    expect(parseMarhLabRoute(loc("#/member/unknown")).memberTab).toBe("home");
    expect(parseMarhLabRoute(loc("#/admin/unknown")).adminSection).toBe("overview");
  });

  it("leaves legal hashes on the landing view so the legal page can render", () => {
    expect(parseMarhLabRoute(loc("#/yasal/kvkk"))).toMatchObject({ viewMode: "landing", overlay: null });
    expect(parseMarhLabRoute(loc("#/yasal/gizlilik"))).toMatchObject({ viewMode: "landing", overlay: null });
  });
});

describe("serializeMarhLabRoute", () => {
  it("round-trips landing, login, member and admin routes", () => {
    expect(serializeMarhLabRoute(defaultMarhLabRoute())).toBe("#/landing");
    expect(serializeMarhLabRoute({ ...defaultMarhLabRoute(), overlay: "login" })).toBe("#/landing?overlay=login");
    expect(serializeMarhLabRoute({ ...defaultMarhLabRoute(), viewMode: "member", memberTab: "studio" })).toBe("#/member/studio");
    expect(serializeMarhLabRoute({ ...defaultMarhLabRoute(), viewMode: "admin", adminSection: "audit", adminDrawer: true })).toBe("#/admin/audit?drawer=1");
  });
});

describe("resolveOpeningRoute", () => {
  const loggedOut = { tenantAllowed: false, adminAllowed: false };
  const firm = { tenantAllowed: true, adminAllowed: false };
  const admin = { tenantAllowed: false, adminAllowed: true };

  it("sends a logged-out visitor on the bare URL to the landing page", () => {
    expect(isBareSiteLocation(loc(""))).toBe(true);
    expect(resolveOpeningRoute(loc(""), loggedOut)).toEqual(defaultMarhLabRoute());
    expect(resolveOpeningRoute(loc("#/"), loggedOut).overlay).toBeNull();
  });

  it("sends a signed-in firm on the bare URL to member home", () => {
    expect(resolveOpeningRoute(loc(""), firm)).toMatchObject({ viewMode: "member", memberTab: "home", overlay: null });
  });

  it("sends a signed-in admin on the bare URL to the admin panel", () => {
    expect(resolveOpeningRoute(loc(""), admin)).toMatchObject({ viewMode: "admin", adminSection: "overview", overlay: null });
  });

  it("does not rewrite deep links, legal pages or an explicit landing hash", () => {
    expect(resolveOpeningRoute(loc("#/landing"), firm).viewMode).toBe("landing");
    expect(resolveOpeningRoute(loc("#/member/studio"), loggedOut)).toMatchObject({ viewMode: "member", memberTab: "studio" });
    expect(resolveOpeningRoute(loc("#/admin/health"), loggedOut)).toMatchObject({ viewMode: "admin", adminSection: "health" });
    expect(resolveOpeningRoute(loc("#/yasal/kvkk"), firm).viewMode).toBe("landing");
    expect(resolveOpeningRoute(loc("#/landing?overlay=login"), loggedOut).overlay).toBe("login");
    expect(resolveOpeningRoute(loc("#/member/home?overlay=onboarding"), firm).overlay).toBe("onboarding");
  });
});
