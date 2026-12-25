import { describe, expect, it } from "vitest";
import { HOME_KPIS, HOME_MODULES } from "../member-home";
// App tsconfig is DOM-only; Vitest still runs these files in Node.
// @ts-expect-error Node fs types are intentionally omitted from the app tsconfig.
import { readFileSync } from "node:fs";
// @ts-expect-error Node path types are intentionally omitted from the app tsconfig.
import { dirname, join } from "node:path";
// @ts-expect-error Node url types are intentionally omitted from the app tsconfig.
import { fileURLToPath } from "node:url";

const memberHomeCss = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../member-home.css"), "utf8");

describe("member home layout order", () => {
  it("shows the four KPI labels in the required 2×2 order", () => {
    expect(HOME_KPIS.map((item) => item.label)).toEqual([
      "Bekleyen Teklif",
      "Bu Ay Tahsilat",
      "Açık Alacak",
      "Camcı Borcu",
    ]);
  });

  it("keeps the 3-column square-tile order with quote tiles grouped and Ayarlar last", () => {
    expect(HOME_MODULES.map((item) => item.title)).toEqual([
      "Yeni Teklif",
      "Teklifler",
      "Bekleyenler",
      "Onaylananlar",
      "Cam Siparişi",
      "Takvim",
      "Ön Muhasebe",
      "Müşteri Arşivi",
      "İstatistikler",
      "Ayarlar",
    ]);
    expect(HOME_MODULES.at(-1)?.title).toBe("Ayarlar");
  });
});

describe("member home CSS breakpoints", () => {
  it("keeps the compact mobile home layout as the default rules", () => {
    expect(memberHomeCss).toMatch(/\.member-home \{\s*max-width: 720px;/);
    expect(memberHomeCss).toMatch(/\.member-home-kpis \{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(memberHomeCss).toMatch(/\.member-home-grid \{\s*display: grid;\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
    expect(memberHomeCss).toMatch(/\.member-home-tile \{\s*aspect-ratio: 1 \/ 1;/);
    expect(memberHomeCss).toContain("@media (max-width: 768px)");
    expect(memberHomeCss).toContain("padding-bottom: calc(132px + env(safe-area-inset-bottom, 0px));");
  });

  it("expands the home screen and uses horizontal module cards from 769px", () => {
    const desktop = memberHomeCss.slice(memberHomeCss.indexOf("@media (min-width: 769px)"));
    expect(desktop).toContain("max-width: 1440px;");
    expect(desktop).toContain("padding: 20px 24px 48px;");
    expect(desktop).toContain("gap: 18px;");
    expect(desktop).toContain("padding: 14px 20px;");
    expect(desktop).toContain("font-size: 22px;");
    expect(desktop).toContain("grid-template-columns: repeat(4, minmax(0, 1fr));");
    expect(desktop).toContain("height: 92px;");
    expect(desktop).toContain("padding: 14px 18px 12px;");
    expect(desktop).toContain("aspect-ratio: auto;");
    expect(desktop).toContain("min-height: 76px;");
    expect(desktop).toContain("grid-template-columns: 40px minmax(0, 1fr);");
    expect(desktop).toContain("grid-row: 1 / 3;");
    expect(desktop).toContain(".member-home-tile:hover");
  });

  it("uses five module columns from 1200px so ten tiles form two even rows", () => {
    expect(HOME_MODULES).toHaveLength(10);
    const wide = memberHomeCss.slice(memberHomeCss.indexOf("@media (min-width: 1200px)"));
    expect(wide).toContain("grid-template-columns: repeat(5, minmax(0, 1fr));");
    expect(wide).toContain("gap: 12px;");
  });
});
