// Atölye / fiyatlandırma ayarları: KDV, kademeli kâr, işçilik, fire ve proje kodu.
// Saf fonksiyonlar; tarayıcı ve Supabase bağımlılığı yok.
import { persistPhone } from "./phone";

export type ProfitTier = "dealer" | "knockdown" | "retail";

export type WorkshopSettings = {
  vatRate: number;
  vatOnProjects: boolean;
  vatOnAluminum: boolean;
  vatOnGlass: boolean;
  vatOnAccessory: boolean;
  dealerProfitPct: number;
  knockdownProfitPct: number;
  retailProfitPct: number;
  defaultProfitTier: ProfitTier;
  installLaborPerM2: number;
  installLaborPerMtul: number;
  knockdownLaborPerM2: number;
  knockdownLaborPerMtul: number;
  scrapRatePct: number;
  maxScrapLengthMm: number;
  sawKerfMm: number;
  cutAllowanceMm: number;
  projectCodePrefix: string;
  projectCodeNext: number;
  projectCodePadded: boolean;
  pdfGlassWhite: boolean;
  pdfShowProjectFeatures: boolean;
  supplierWhatsapp: string;
};

export const DEFAULT_WORKSHOP_SETTINGS: WorkshopSettings = {
  vatRate: 20,
  vatOnProjects: false,
  vatOnAluminum: false,
  vatOnGlass: false,
  vatOnAccessory: false,
  dealerProfitPct: 35,
  knockdownProfitPct: 55,
  retailProfitPct: 84.24,
  defaultProfitTier: "retail",
  installLaborPerM2: 0,
  installLaborPerMtul: 0,
  knockdownLaborPerM2: 0,
  knockdownLaborPerMtul: 0,
  scrapRatePct: 8,
  maxScrapLengthMm: 300,
  sawKerfMm: 3,
  cutAllowanceMm: 20,
  projectCodePrefix: "PRJ",
  projectCodeNext: 797,
  projectCodePadded: false,
  pdfGlassWhite: false,
  pdfShowProjectFeatures: true,
  supplierWhatsapp: "",
};

export const PROFIT_TIER_LABELS: Record<ProfitTier, string> = {
  dealer: "Bayi",
  knockdown: "Demonte",
  retail: "Perakende",
};

const num = (value: unknown, fallback: number) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const phoneText = (value: unknown, fallback: string) => {
  const raw = String(value ?? fallback ?? "").trim().slice(0, 32);
  return persistPhone(raw) || raw;
};

export function normalizeWorkshopSettings(value: unknown, fallback: WorkshopSettings = DEFAULT_WORKSHOP_SETTINGS): WorkshopSettings {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const tier = src.defaultProfitTier === "dealer" || src.defaultProfitTier === "knockdown" || src.defaultProfitTier === "retail"
    ? src.defaultProfitTier
    : fallback.defaultProfitTier;
  const prefix = String(src.projectCodePrefix ?? fallback.projectCodePrefix).trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "PRJ";
  return {
    vatRate: clamp(num(src.vatRate, fallback.vatRate), 0, 100),
    vatOnProjects: bool(src.vatOnProjects, fallback.vatOnProjects),
    vatOnAluminum: bool(src.vatOnAluminum, fallback.vatOnAluminum),
    vatOnGlass: bool(src.vatOnGlass, fallback.vatOnGlass),
    vatOnAccessory: bool(src.vatOnAccessory, fallback.vatOnAccessory),
    dealerProfitPct: clamp(num(src.dealerProfitPct, fallback.dealerProfitPct), 0, 500),
    knockdownProfitPct: clamp(num(src.knockdownProfitPct, fallback.knockdownProfitPct), 0, 500),
    retailProfitPct: clamp(num(src.retailProfitPct, fallback.retailProfitPct), 0, 500),
    defaultProfitTier: tier,
    installLaborPerM2: Math.max(0, num(src.installLaborPerM2, fallback.installLaborPerM2)),
    installLaborPerMtul: Math.max(0, num(src.installLaborPerMtul, fallback.installLaborPerMtul)),
    knockdownLaborPerM2: Math.max(0, num(src.knockdownLaborPerM2, fallback.knockdownLaborPerM2)),
    knockdownLaborPerMtul: Math.max(0, num(src.knockdownLaborPerMtul, fallback.knockdownLaborPerMtul)),
    scrapRatePct: clamp(num(src.scrapRatePct, fallback.scrapRatePct), 0, 80),
    maxScrapLengthMm: clamp(Math.round(num(src.maxScrapLengthMm, fallback.maxScrapLengthMm)), 0, 2000),
    sawKerfMm: clamp(num(src.sawKerfMm, fallback.sawKerfMm), 0, 20),
    cutAllowanceMm: clamp(num(src.cutAllowanceMm, fallback.cutAllowanceMm), 0, 80),
    projectCodePrefix: prefix,
    projectCodeNext: Math.max(1, Math.trunc(num(src.projectCodeNext, fallback.projectCodeNext))),
    projectCodePadded: bool(src.projectCodePadded, fallback.projectCodePadded),
    pdfGlassWhite: bool(src.pdfGlassWhite, fallback.pdfGlassWhite),
    pdfShowProjectFeatures: bool(src.pdfShowProjectFeatures, fallback.pdfShowProjectFeatures),
    supplierWhatsapp: phoneText(src.supplierWhatsapp, fallback.supplierWhatsapp),
  };
}

export function profitPctForTier(settings: WorkshopSettings, tier: ProfitTier = settings.defaultProfitTier): number {
  if (tier === "dealer") return settings.dealerProfitPct;
  if (tier === "knockdown") return settings.knockdownProfitPct;
  return settings.retailProfitPct;
}

export function applyProfitMargin(cost: number, profitPct: number): number {
  const base = Math.max(0, Number(cost) || 0);
  return Math.round(base * (1 + Math.max(0, Number(profitPct) || 0) / 100));
}

export function applyVat(amount: number, enabled: boolean, vatRate: number): { net: number; vat: number; gross: number } {
  const net = Math.max(0, Number(amount) || 0);
  const vat = enabled ? Math.round(net * clamp(Number(vatRate) || 0, 0, 100) / 100) : 0;
  return { net, vat, gross: net + vat };
}

export type LaborKind = "install" | "knockdown";

export function calcLaborCost(settings: WorkshopSettings, kind: LaborKind, areaM2: number, lengthMtul: number): number {
  const m2 = Math.max(0, Number(areaM2) || 0);
  const mtul = Math.max(0, Number(lengthMtul) || 0);
  const perM2 = kind === "knockdown" ? settings.knockdownLaborPerM2 : settings.installLaborPerM2;
  const perMtul = kind === "knockdown" ? settings.knockdownLaborPerMtul : settings.installLaborPerMtul;
  return Math.round(m2 * perM2 + mtul * perMtul);
}

export function applyScrapRate(amount: number, scrapRatePct: number): number {
  const base = Math.max(0, Number(amount) || 0);
  return Math.round(base * (1 + clamp(Number(scrapRatePct) || 0, 0, 80) / 100));
}

export function formatProjectCode(prefix: string, next: number, padded = false): string {
  const safePrefix = String(prefix || "PRJ").trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "PRJ";
  const n = Math.max(1, Math.trunc(Number(next) || 1));
  return padded ? `${safePrefix}${String(n).padStart(5, "0")}` : `${safePrefix}-${n}`;
}

export function parseProjectCodeNumber(code: unknown): number | null {
  const match = String(code || "").match(/(\d+)\s*$/);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

export function nextProjectCode(settings: WorkshopSettings, usedCodes: Iterable<string>): { code: string; next: number } {
  const used = new Set([...usedCodes].map((code) => String(code || "").trim().toLocaleLowerCase("tr")));
  let next = Math.max(1, Math.trunc(settings.projectCodeNext || 1));
  for (const code of usedCodes) {
    const n = parseProjectCodeNumber(code);
    if (n != null) next = Math.max(next, n + 1);
  }
  let code = formatProjectCode(settings.projectCodePrefix, next, settings.projectCodePadded);
  while (used.has(code.toLocaleLowerCase("tr"))) {
    next += 1;
    code = formatProjectCode(settings.projectCodePrefix, next, settings.projectCodePadded);
  }
  return { code, next };
}

export function workshopStorageKey(username: string) {
  return `marhlab.tenant.${String(username || "").toLowerCase()}.workshop-settings`;
}

export function readWorkshopSettings(username: string, firm?: { orderPrefix?: string; nextOrderNumber?: number; vatRate?: number; defaultProfitMargin?: number }): WorkshopSettings {
  try {
    const raw = localStorage.getItem(workshopStorageKey(username));
    if (!raw) {
      return normalizeWorkshopSettings({
        ...DEFAULT_WORKSHOP_SETTINGS,
        projectCodePrefix: firm?.orderPrefix || DEFAULT_WORKSHOP_SETTINGS.projectCodePrefix,
        projectCodeNext: firm?.nextOrderNumber || DEFAULT_WORKSHOP_SETTINGS.projectCodeNext,
        vatRate: firm?.vatRate ?? DEFAULT_WORKSHOP_SETTINGS.vatRate,
        retailProfitPct: firm?.defaultProfitMargin ?? DEFAULT_WORKSHOP_SETTINGS.retailProfitPct,
      });
    }
    return normalizeWorkshopSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WORKSHOP_SETTINGS };
  }
}

export function writeWorkshopSettings(username: string, settings: WorkshopSettings) {
  try { localStorage.setItem(workshopStorageKey(username), JSON.stringify(normalizeWorkshopSettings(settings))); } catch { /* yerel depolama kapalı */ }
}
