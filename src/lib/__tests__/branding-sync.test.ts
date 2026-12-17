import { describe, expect, it } from "vitest";
import { settingsFromCloud, settingsToCloud } from "../cloud-sync";

describe("per-firm branding sync", () => {
  it("sends a valid brand colour and accent preset to the cloud", () => {
    const row = settingsToCloud("t1", { brandColor: "#0A84FF", memberAccentTheme: "blue" });
    expect(row.brand_color?.toLowerCase()).toBe("#0a84ff");
    expect(row.accent_preset).toBe("blue");
  });
  it("drops invalid colours", () => {
    const row = settingsToCloud("t1", { brandColor: "red; background:url(x)", memberAccentTheme: "" });
    expect(row.brand_color || "").toBe("");
  });
  it("maps the cloud columns back onto firm settings", () => {
    const settings = settingsFromCloud({ tenant_id: "t1", brand_color: "#ff9f0a", accent_preset: "orange" }, {});
    expect(settings.brandColor).toBe("#ff9f0a");
    expect(settings.memberAccentTheme).toBe("orange");
  });
});
