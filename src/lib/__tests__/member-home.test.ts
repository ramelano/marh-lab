import { describe, expect, it } from "vitest";
import { HOME_KPIS, HOME_MODULES } from "../member-home";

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
