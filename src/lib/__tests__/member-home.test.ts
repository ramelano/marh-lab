import { describe, expect, it } from "vitest";
import { HOME_KPIS, HOME_MODULES, HOME_PRIMARY_MODULES, HOME_SECONDARY_MODULES } from "../member-home";

describe("member home layout order", () => {
  it("shows the four KPI labels in the required 2×2 order", () => {
    expect(HOME_KPIS.map((item) => item.label)).toEqual([
      "Bekleyen Teklif",
      "Bu Ay Tahsilat",
      "Açık Alacak",
      "Camcı Borcu",
    ]);
  });

  it("keeps the six primary modules in the required 2-column order", () => {
    expect(HOME_PRIMARY_MODULES.map((item) => item.title)).toEqual([
      "Yeni Teklif",
      "Teklifler",
      "Cam Siparişi",
      "Ön Muhasebe",
      "Müşteri Arşivi",
      "Ayarlar",
    ]);
  });

  it("places extra quote lists under the primary grid", () => {
    expect(HOME_SECONDARY_MODULES.map((item) => item.title)).toEqual(["İstatistikler", "Takvim", "Bekleyenler", "Onaylananlar"]);
  });

  it("keeps the full square-tile order including secondary quote lists", () => {
    expect(HOME_MODULES.map((item) => item.title)).toEqual([
      "Yeni Teklif",
      "Teklifler",
      "Cam Siparişi",
      "Ön Muhasebe",
      "Müşteri Arşivi",
      "Ayarlar",
      "İstatistikler",
      "Takvim",
      "Bekleyenler",
      "Onaylananlar",
    ]);
  });
});
