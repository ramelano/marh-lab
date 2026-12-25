// Teklif kartları için tahmini maliyet / net kazanç. Satış tutarı mevcut teklif toplamıdır.

import { applyScrapRate, calcLaborCost, type WorkshopSettings } from "./workshop-settings";

export type QuoteCostItem = {
  widthCm?: number | string;
  heightCm?: number | string;
  quantity?: number | string;
  unitPrice?: number | string;
  seriesId?: string;
  glassType?: string;
  glassColor?: string;
  motorized?: boolean;
};

export type SeriesCost = { id: string; baseCostPerM2: number; weightPerM2: number; mechType?: string };

const GLASS_BASE: Record<string, number> = { "8mm": 850, "10mm": 1100, "4+12+4": 1850, "4+22+4": 2000, "4+16+4": 2150 };
const GLASS_EXTRA: Record<string, number> = { "Şeffaf": 0, "Füme": 100, "Şeffaf+Füme": 100, "Bronz": 100, "Mavi": 150, "Yeşil": 150, "Buzlu": 120 };

export function estimateItemCostPerM2(item: QuoteCostItem, series: SeriesCost[], aluminumKgPrice: number, glassPricePerM2: number) {
  const found = series.find((row) => row.id === item.seriesId) || series[0];
  if (!found) return 0;
  const glassBase = GLASS_BASE[String(item.glassType || "")] || 850;
  const glassExtra = GLASS_EXTRA[String(item.glassColor || "")] || 0;
  const motorExtra = item.motorized ? (found.mechType === "giyotin" ? 900 : 450) : 0;
  const aluminumCost = found.weightPerM2 * Number(aluminumKgPrice || 0);
  const glassPriceAdjustment = Number(glassPricePerM2 ?? 850) - 850;
  return found.baseCostPerM2 + glassBase + glassExtra + motorExtra + aluminumCost * 0.15 + glassPriceAdjustment;
}

export function estimateQuoteCost(items: QuoteCostItem[], series: SeriesCost[], opts: { aluminumKgPrice: number; glassPricePerM2: number; workshop: WorkshopSettings }) {
  const list = Array.isArray(items) ? items : [];
  let area = 0;
  let material = 0;
  let mtul = 0;
  for (const item of list) {
    const w = Number(item.widthCm) || 0;
    const h = Number(item.heightCm) || 0;
    const q = Number(item.quantity) || 1;
    const m2 = (w * h * q) / 10000;
    area += m2;
    material += m2 * estimateItemCostPerM2(item, series, opts.aluminumKgPrice, opts.glassPricePerM2);
    mtul += ((w + h) * 2 * q) / 100;
  }
  const withScrap = applyScrapRate(material, opts.workshop.scrapRatePct);
  const labor = calcLaborCost(opts.workshop, "install", area, mtul);
  return { areaM2: Math.round(area * 100) / 100, material: Math.round(material), scrap: withScrap - Math.round(material), labor, totalCost: withScrap + labor };
}

export function estimateQuoteProfit(saleTotal: number, items: QuoteCostItem[], series: SeriesCost[], opts: { aluminumKgPrice: number; glassPricePerM2: number; workshop: WorkshopSettings }) {
  const cost = estimateQuoteCost(items, series, opts);
  const sale = Math.max(0, Number(saleTotal) || 0);
  const net = Math.round(sale - cost.totalCost);
  const marginPct = sale > 0 ? Math.round((net / sale) * 1000) / 10 : 0;
  return { ...cost, sale, net, marginPct };
}

export function quoteMatchesSearch(quote: { customerName?: string; orderCode?: string; projectTitle?: string; items?: Array<{ seriesName?: string; facadeName?: string }> }, query: string) {
  const q = String(query || "").trim().toLocaleLowerCase("tr");
  if (!q) return true;
  const hay = [
    quote.customerName,
    quote.orderCode,
    quote.projectTitle,
    ...(Array.isArray(quote.items) ? quote.items.flatMap((item) => [item.seriesName, item.facadeName]) : []),
  ].join(" ").toLocaleLowerCase("tr");
  return hay.includes(q);
}

export function quoteMatchesSystem(quote: { projectTitle?: string; items?: Array<{ seriesName?: string }> }, system: string) {
  if (!system || system === "Tümü") return true;
  const needle = system.toLocaleLowerCase("tr");
  const hay = [quote.projectTitle, ...(Array.isArray(quote.items) ? quote.items.map((item) => item.seriesName) : [])].join(" ").toLocaleLowerCase("tr");
  return hay.includes(needle);
}
