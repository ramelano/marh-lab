import { describe, expect, it } from "vitest";
import { DARK_UNDER, LIGHT_UNDER, glassTint, ACCENT_PRESETS, accessibleFill, DARK_SURFACE, LIGHT_SURFACE, brandCssVars, contrastRatio, ensureContrast, mixHex, firmInitials, normalizeHexColor, readableTextOn, resolveFirmAccent, salesWhatsAppUrl } from "../brand";

describe("brand helpers", () => {
  it("normalizes hex colors", () => {
    expect(normalizeHexColor("#ABC")).toBe("#aabbcc");
    expect(normalizeHexColor(" #0A84FF ")).toBe("#0a84ff");
    expect(normalizeHexColor("red")).toBeNull();
    expect(normalizeHexColor("#12345")).toBeNull();
    expect(normalizeHexColor(undefined)).toBeNull();
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("picks the readable text color on an accent (>= 4.5:1 for presets)", () => {
    expect(readableTextOn("#ffffff")).toBe("#0b1020");
    expect(readableTextOn("#1e293b")).toBe("#ffffff");
    for (const preset of Object.values(ACCENT_PRESETS)) {
      const fill = accessibleFill(preset.color);
      expect(contrastRatio(fill, readableTextOn(fill))).toBeGreaterThanOrEqual(4.5);
    }
    expect(accessibleFill("#f59e0b")).toBe("#f59e0b");
  });

  it("resolves the firm accent (custom > preset > default)", () => {
    expect(resolveFirmAccent({ brandColor: "#123456", memberAccentTheme: "blue" })).toBe("#123456");
    expect(resolveFirmAccent({ brandColor: "nope", memberAccentTheme: "emerald" })).toBe(ACCENT_PRESETS.emerald.color);
    expect(resolveFirmAccent({})).toBe(ACCENT_PRESETS.blue.color);
    expect(resolveFirmAccent(null)).toBe(ACCENT_PRESETS.blue.color);
  });

  it("builds css vars with a safe fallback", () => {
    expect(brandCssVars("bad")["--brand"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(brandCssVars("#f59e0b")["--brand-on"]).toBe("#0b1020");
  });

  it("keeps accent text readable on dark and light glass (AA)", () => {
    for (const color of ["#123456", "#f5e50b", "#0a84ff", "#10b981", "#8b5cf6", "#7f7f7f", "#000000", "#ffffff"]) {
      const vars = brandCssVars(color);
      expect(contrastRatio(vars["--brand-text-dark"], DARK_SURFACE)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars["--brand-text-light"], LIGHT_SURFACE)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars["--brand"], vars["--brand-on"])).toBeGreaterThanOrEqual(4.5);
    }
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(ensureContrast("#ffffff", "#ffffff")).not.toBe("#ffffff");
  });

  it("keeps tinted-glass button text at AA on dark and light glass", () => {
    for (const color of ["#0a84ff", "#f59e0b", "#8b5cf6", "#10b981", "#f97316", "#123456", "#f5e50b", "#ffffff"]) {
      const on = brandCssVars(color)["--brand-on"];
      for (const under of [DARK_UNDER, LIGHT_UNDER]) {
        const tint = glassTint(color, under);
        expect(tint.on).toBe(on);
        expect(contrastRatio(tint.blended, tint.on)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(tint.fill, tint.on)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(brandCssVars("#0a84ff")["--brand-glass-dark"]).toMatch(/^\d+ \d+ \d+$/);
    expect(brandCssVars("#0a84ff")["--brand-glass-on-dark"]).toBe(brandCssVars("#0a84ff")["--brand-on"]);
    expect(brandCssVars("#8b5cf6")["--brand-glass-on-light"]).toBe(brandCssVars("#8b5cf6")["--brand-on"]);
  });

  it("builds firm initials", () => {
    expect(firmInitials("Örnek Cam Balkon")).toBe("ÖC");
    expect(firmInitials("istanbul")).toBe("İS");
    expect(firmInitials("")).toBe("•");
  });

  it("encodes the sales WhatsApp link", () => {
    expect(salesWhatsAppUrl("Merhaba dünya")).toMatch(/^https:\/\/wa\.me\/\d+\?text=Merhaba%20d%C3%BCnya$/);
  });
});
