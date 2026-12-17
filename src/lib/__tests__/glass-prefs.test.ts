import { describe, expect, it } from "vitest";
import { applyGlassPrefs, effectiveReduced, normalizeGlassPrefs, memberGlassKey, adminGlassKey } from "../glass-prefs";
import { mergeStoredSettings, isOnboardingDone, headerCompanyName } from "../onboarding";

describe("glass prefs", () => {
  it("normalizes invalid values to defaults", () => {
    expect(normalizeGlassPrefs(null)).toEqual({ reduce: "auto", density: "orta" });
    expect(normalizeGlassPrefs({ reduce: "x", density: "zzz" })).toEqual({ reduce: "auto", density: "orta" });
    expect(normalizeGlassPrefs({ reduce: "on", density: "yogun" })).toEqual({ reduce: "on", density: "yogun" });
  });
  it("follows system when auto, user choice wins", () => {
    const none = { reducedTransparency: false, contrastMore: false };
    expect(effectiveReduced({ reduce: "auto", density: "orta" }, none)).toBe(false);
    expect(effectiveReduced({ reduce: "auto", density: "orta" }, { reducedTransparency: true, contrastMore: false })).toBe(true);
    expect(effectiveReduced({ reduce: "auto", density: "orta" }, { reducedTransparency: false, contrastMore: true })).toBe(true);
    expect(effectiveReduced({ reduce: "off", density: "orta" }, { reducedTransparency: true, contrastMore: true })).toBe(false);
    expect(effectiveReduced({ reduce: "on", density: "orta" }, none)).toBe(true);
  });
  it("writes data attributes without reload", () => {
    const attrs: Record<string, string> = {};
    const root = { setAttribute: (k: string, v: string) => { attrs[k] = v; } } as unknown as HTMLElement;
    applyGlassPrefs({ reduce: "on", density: "az" }, { reducedTransparency: false, contrastMore: false }, root);
    expect(attrs).toEqual({ "data-lg-transparency": "reduced", "data-lg-density": "az", "data-lg-reduce-source": "user" });
    applyGlassPrefs({ reduce: "auto", density: "yogun" }, { reducedTransparency: false, contrastMore: false }, root);
    expect(attrs["data-lg-transparency"]).toBe("full");
    expect(attrs["data-lg-density"]).toBe("yogun");
  });
  it("keys are per user", () => {
    expect(memberGlassKey("Kondes_Metal")).toBe("marhlab.glass.v1.member.kondes_metal");
    expect(adminGlassKey()).not.toBe(memberGlassKey("admin"));
  });
});

describe("onboarding / header name", () => {
  it("empty stored company name does not override firm name", () => {
    expect(mergeStoredSettings({ companyName: "KON-DES METAL" }, { companyName: "", onboardingCompleted: false }).companyName).toBe("KON-DES METAL");
    expect(mergeStoredSettings({ companyName: "KON-DES METAL" }, { companyName: "Yerel Ad" }).companyName).toBe("Yerel Ad");
    expect(mergeStoredSettings({ companyName: "X" }, null).companyName).toBe("X");
  });
  it("treats onboarding done when cloud profile has a company name", () => {
    expect(isOnboardingDone({ onboardingCompleted: false }, { companyName: "KON-DES METAL" })).toBe(true);
    expect(isOnboardingDone({ onboardingCompleted: true }, { companyName: "" })).toBe(true);
    expect(isOnboardingDone({ onboardingCompleted: false }, { companyName: "" })).toBe(false);
    expect(isOnboardingDone(null, null)).toBe(false);
  });
  it("header shows real company name", () => {
    expect(headerCompanyName({ companyName: "" }, { companyName: "KON-DES METAL" })).toBe("KON-DES METAL");
    expect(headerCompanyName({ companyName: "Yerel" }, { companyName: "Bulut" })).toBe("Yerel");
    expect(headerCompanyName({}, null)).toBe("Firma");
  });
});
