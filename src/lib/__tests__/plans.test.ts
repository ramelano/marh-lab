import { describe, expect, it } from "vitest";
import { DEFAULT_PACKAGES, FEATURE_KEYS, addMonthsIso, daysUntil, effectiveFinance, extendExpiry, planIdFromName, priceText, toIsoDate, todayIstanbul, trDateLabel } from "../plans";
import { buildXlsx } from "../xlsx";

describe("abonelik paketleri", () => {
  it("Pro tüm özellikleri (muhasebe dahil) içerir; alt paketler kademeli", () => {
    const pro = DEFAULT_PACKAGES.find((p) => p.id === "pro")!;
    expect(FEATURE_KEYS.every((k) => pro.features[k] === true)).toBe(true);
    const std = DEFAULT_PACKAGES.find((p) => p.id === "standart")!;
    expect(std.features.finance).toBe(false); expect(std.features.cut_list).toBe(true);
    const base = DEFAULT_PACKAGES.find((p) => p.id === "baslangic")!;
    expect(base.features.data_export).toBe(false); expect(base.features.quotes).toBe(true);
    expect(DEFAULT_PACKAGES.find((p) => p.id === "kurumsal")!.is_custom).toBe(true);
  });
  it("fiyat uydurulmaz: boşsa yer tutucu", () => {
    expect(priceText({ price_label: null, monthly_price: null, yearly_price: null })).toBe("Fiyat belirlenecek");
    expect(priceText({ is_custom: true })).toBe("Firmaya özel fiyat");
    expect(priceText({ monthly_price: 1500 })).toBe("1.500 ₺ / ay");
    expect(priceText({ monthly_price: 1500, price_label: "Kampanya" })).toBe("Kampanya");
  });
  it("eski plan metinleri paket koduna eşlenir", () => {
    expect(planIdFromName("Enterprise (12 Ay)")).toBe("kurumsal");
    expect(planIdFromName("Pro")).toBe("pro");
    expect(planIdFromName("Standart")).toBe("standart");
    expect(planIdFromName("7 Günlük Demo")).toBe("baslangic");
    expect(planIdFromName("")).toBe("");
  });
  it("muhasebe: istisna > paket > varsayılan açık", () => {
    expect(effectiveFinance(null, { finance: false })).toBe(false);
    expect(effectiveFinance(true, { finance: false })).toBe(true);
    expect(effectiveFinance(false, { finance: true })).toBe(false);
    expect(effectiveFinance(undefined, null)).toBe(true);
  });
});

describe("üyelik uzatma (tek kaynak, saat dilimi kayması yok)", () => {
  it("mevcut bitişten uzatır, süresi dolmuşsa bugünden", () => {
    expect(extendExpiry("2027-06-01", 1, "2026-12-17")).toBe("2027-07-01");
    expect(extendExpiry("2027-06-01", 12, "2026-12-17")).toBe("2028-06-01");
    expect(extendExpiry("2026-01-01", 6, "2026-12-17")).toBe("2027-06-17");
    expect(extendExpiry(null, 1, "2026-12-17")).toBe("2027-01-17");
    expect(extendExpiry("2026-12-17", 1, "2026-12-17")).toBe("2027-01-17");
  });
  it("ay sonu taşmaz (31 Ocak + 1 ay = 29 Şubat 2028)", () => {
    expect(addMonthsIso("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsIso("2027-08-31", 6)).toBe("2028-02-29");
    expect(addMonthsIso("2026-12-31", 2)).toBe("2027-02-28");
  });
  it("tarih biçimleri ve kalan gün", () => {
    expect(toIsoDate("2030-03-03T00:00:00+03:00")).toBe("2030-03-03");
    expect(toIsoDate("31.07.2028")).toBe("2028-07-31");
    expect(toIsoDate("")).toBe("");
    expect(trDateLabel("2028-07-31")).toBe("31.07.2028");
    expect(daysUntil("2026-12-20", "2026-12-17")).toBe(3);
    expect(daysUntil("2026-12-10", "2026-12-17")).toBe(-7);
    expect(todayIstanbul(new Date("2026-12-16T22:30:00Z"))).toBe("2026-12-17");
  });
});

describe("Excel para biçimi", () => {
  it("para sütunları ₺ sayı biçimiyle, başlık satırı dondurulmuş", () => {
    const body = new TextDecoder().decode(buildXlsx([{ name: "Hareketler", rows: [["Tarih", "Tutar"], ["05.12.2026", 1250.5]], moneyCols: [1] }]));
    expect(body).toContain('numFmtId="164"');
    expect(body).toMatch(/<c r="B2"[^>]*s="2"[^>]*><v>1250.5<\/v>/);
    expect(body).toContain("ySplit");
  });
});
