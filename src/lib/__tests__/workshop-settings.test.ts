import { describe, expect, it } from "vitest";
import {
  applyProfitMargin,
  applyScrapRate,
  applyVat,
  calcLaborCost,
  DEFAULT_WORKSHOP_SETTINGS,
  formatProjectCode,
  nextProjectCode,
  normalizeWorkshopSettings,
  profitPctForTier,
} from "../workshop-settings";
import { estimateQuoteProfit, quoteMatchesSearch, quoteMatchesSystem } from "../quote-profit";
import { glassCutSizeMm, optimizeProfileCuts } from "../cutting";

describe("atölye ayarları", () => {
  it("eksik alanları varsayılanlarla doldurur", () => {
    const settings = normalizeWorkshopSettings({ vatRate: 18, dealerProfitPct: 30 });
    expect(settings.vatRate).toBe(18);
    expect(settings.dealerProfitPct).toBe(30);
    expect(settings.sawKerfMm).toBe(3);
    expect(settings.maxScrapLengthMm).toBe(300);
    expect(settings.cutAllowanceMm).toBe(20);
    expect(settings.projectCodePrefix).toBe("PRJ");
    expect(settings.supplierWhatsapp).toBe("");
  });

  it("camcı WhatsApp numarasını isteğe bağlı saklar", () => {
    expect(DEFAULT_WORKSHOP_SETTINGS.supplierWhatsapp).toBe("");
    expect(normalizeWorkshopSettings({ supplierWhatsapp: "  0555 111 22 33  " }).supplierWhatsapp).toBe("+90 555 111 22 33");
    expect(normalizeWorkshopSettings({}).supplierWhatsapp).toBe("");
  });

  it("kalem bazlı KDV yalnızca açık kalemde tutar ekler", () => {
    expect(applyVat(1000, false, 20)).toEqual({ net: 1000, vat: 0, gross: 1000 });
    expect(applyVat(1000, true, 20)).toEqual({ net: 1000, vat: 200, gross: 1200 });
  });

  it("üç kademeli kâr oranını uygular", () => {
    const settings = normalizeWorkshopSettings({ dealerProfitPct: 20, knockdownProfitPct: 40, retailProfitPct: 80 });
    expect(profitPctForTier(settings, "dealer")).toBe(20);
    expect(applyProfitMargin(1000, profitPctForTier(settings, "dealer"))).toBe(1200);
    expect(applyProfitMargin(1000, profitPctForTier(settings, "knockdown"))).toBe(1400);
    expect(applyProfitMargin(1000, profitPctForTier(settings, "retail"))).toBe(1800);
  });

  it("işçilik m² ve mtül ücretlerini toplar", () => {
    const settings = normalizeWorkshopSettings({ installLaborPerM2: 100, installLaborPerMtul: 50, knockdownLaborPerM2: 40, knockdownLaborPerMtul: 20 });
    expect(calcLaborCost(settings, "install", 10, 8)).toBe(1400);
    expect(calcLaborCost(settings, "knockdown", 10, 8)).toBe(560);
  });

  it("fire oranını maliyete ekler", () => {
    expect(applyScrapRate(1000, 8)).toBe(1080);
  });

  it("kayıt yoksa firma sayacını kullanır", () => {
    const settings = normalizeWorkshopSettings({ projectCodePrefix: "PRJ", projectCodeNext: 101 });
    expect(settings.projectCodeNext).toBe(101);
  });

  it("proje kodunu PRJ01001 biçiminde üretir ve çakışmayı atlar", () => {
    expect(formatProjectCode("PRJ", 1001, true)).toBe("PRJ01001");
    expect(formatProjectCode("PRJ", 797, false)).toBe("PRJ-797");
    const next = nextProjectCode({ ...DEFAULT_WORKSHOP_SETTINGS, projectCodePadded: true, projectCodeNext: 101 }, ["PRJ00101", "PRJ-99"]);
    expect(next.code).toBe("PRJ00102");
  });
});

describe("kesim ve tahmini kâr", () => {
  it("testere payı ve fire eşiğiyle boy hesabı yapar", () => {
    const plan = optimizeProfileCuts([2000, 2000, 1500], { stockLength: 6000, kerfMm: 3, cutAllowanceMm: 20, maxScrapLengthMm: 300 });
    expect(plan.bars.length).toBeGreaterThan(0);
    expect(plan.waste).toBeGreaterThanOrEqual(0);
  });

  it("marks a piece too long for the stock instead of allocating a negative remainder", () => {
    const plan = optimizeProfileCuts([6000,1000], {stockLength:6000,kerfMm:3,cutAllowanceMm:20});
    expect(plan.unplaced).toEqual([6000]);
    expect(plan.bars.every(bar => bar.remaining >= 0)).toBe(true);
  });

  it("cam kesim ölçüsünden başlangıç/bitiş payını düşer", () => {
    expect(glassCutSizeMm(200, 140, 4, 20)).toEqual({ widthMm: 480, heightMm: 1360, quantity: 4 });
  });

  it("satış tutarından tahmini net kazanç çıkarır", () => {
    const profit = estimateQuoteProfit(20000, [{ widthCm: 200, heightCm: 140, quantity: 1, seriesId: "alya-katlanir", glassType: "8mm", glassColor: "Şeffaf" }], [{ id: "alya-katlanir", baseCostPerM2: 2730, weightPerM2: 3.4, mechType: "katlanir" }], {
      aluminumKgPrice: 450,
      glassPricePerM2: 850,
      workshop: DEFAULT_WORKSHOP_SETTINGS,
    });
    expect(profit.sale).toBe(20000);
    expect(profit.totalCost).toBeGreaterThan(0);
    expect(profit.net).toBe(20000 - profit.totalCost);
  });

  it("müşteri, proje kodu ve sistem tipiyle arar", () => {
    const quote = { customerName: "Demo Müşteri", orderCode: "PRJ00101", projectTitle: "Giyotin Balkon", items: [{ seriesName: "Giosafe Giyotin" }] };
    expect(quoteMatchesSearch(quote, "prj00101")).toBe(true);
    expect(quoteMatchesSearch(quote, "giyotin")).toBe(true);
    expect(quoteMatchesSystem(quote, "Giyotin")).toBe(true);
    expect(quoteMatchesSystem(quote, "Sürme")).toBe(false);
  });
});
