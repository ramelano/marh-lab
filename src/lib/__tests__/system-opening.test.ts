import { describe, expect, it } from "vitest";
import { glassCutSizeMm } from "../cutting";
import { buildGlassLinesFromQuoteItems } from "../glass-order";
import { DEFAULT_WORKSHOP_SETTINGS } from "../workshop-settings";
import {
  defaultOpeningDirection,
  glassCutForSystem,
  normalizeOpeningDirection,
  openingFieldLabel,
  openingOptions,
  openingSummary,
  panelFieldLabel,
} from "../system-opening";

describe("system-specific opening logic", () => {
  it("hides horizontal folding directions for giyotin and uses vertical travel", () => {
    expect(openingFieldLabel("giyotin")).toBe("Hareket Yönü");
    expect(openingOptions("giyotin")).toEqual(["Yukarı Açılır", "Aşağı Toplanır"]);
    expect(openingOptions("giyotin").join(" ")).not.toMatch(/Sağa|Sola|Ortadan/);
    expect(normalizeOpeningDirection("giyotin", "Sola Toplanır")).toBe("Yukarı Açılır");
    expect(defaultOpeningDirection("giyotin")).toBe("Yukarı Açılır");
    expect(panelFieldLabel("giyotin")).toBe("Yatay Cam Adedi");
    expect(openingSummary("giyotin", "Yukarı Açılır", true)).toContain("dikey hareket");
  });

  it("keeps folding and sliding directions on the matching systems", () => {
    expect(openingOptions("katlanir")).toContain("Sola Toplanır");
    expect(openingOptions("isicamli")).toContain("Ortadan İki Yana");
    expect(openingOptions("surme")).toEqual(["Sola Kayar", "Sağa Kayar", "Ortadan Açılır"]);
    expect(normalizeOpeningDirection("surme", "Sola Toplanır")).toBe("Sola Kayar");
  });

  it("cuts giyotin glass by height, not by width", () => {
    const folding = glassCutForSystem(300, 240, 3, 0, "katlanir");
    const giyotin = glassCutForSystem(300, 240, 3, 0, "giyotin");
    expect(folding).toEqual({ widthMm: 1000, heightMm: 2400, quantity: 3 });
    expect(giyotin).toEqual({ widthMm: 3000, heightMm: 800, quantity: 3 });
    expect(glassCutSizeMm(300, 240, 3, 0, "giyotin")).toEqual(giyotin);
  });

  it("carries giyotin panel count and vertical cut into the glass order", () => {
    const lines = buildGlassLinesFromQuoteItems([
      { widthCm: 300, heightCm: 240, panels: 3, quantity: 1, glassColor: "Şeffaf", glassType: "8mm", facadeName: "1. Salon", mechType: "giyotin" },
    ], { cutAllowanceMm: DEFAULT_WORKSHOP_SETTINGS.cutAllowanceMm });
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(3);
    expect(lines[0].widthMm).toBeGreaterThan(lines[0].heightMm);
  });
});
