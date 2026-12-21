// White-label branding helpers (pure, unit tested).
// The product brand is shown when no firm is signed in; a signed-in firm sees its own
// name, logo and accent color. Nothing here touches auth, sync or the database.

const env = (import.meta as any).env || {};

/** Neutral product brand used on the landing and login screens. */
export const PRODUCT_BRAND = {
  name: String(env.VITE_PRODUCT_NAME || "MARH-LAB").trim() || "MARH-LAB",
  tagline: "Cam balkon firmaları için teklif, CAD ve muhasebe",
  accent: "#0a84ff",
  /** Sales / onboarding WhatsApp number (international format, digits only). */
  salesWhatsApp: String(env.VITE_SALES_WHATSAPP || "905052766969").replace(/\D/g, ""),
};

export function salesWhatsAppUrl(message: string) {
  return `https://wa.me/${PRODUCT_BRAND.salesWhatsApp}?text=${encodeURIComponent(message)}`;
}

/** Accent presets selectable in member settings (ids are stored in firm settings). */
export const ACCENT_PRESETS: Record<string, { label: string; color: string }> = {
  "purple-orange": { label: "Kehribar", color: "#f59e0b" },
  purple: { label: "Mor", color: "#8b5cf6" },
  orange: { label: "Turuncu", color: "#f97316" },
  emerald: { label: "Zümrüt Yeşili", color: "#10b981" },
  blue: { label: "Mavi", color: "#0a84ff" },
};
/** Default member accent matches the admin / product brand (blue glass). */
export const DEFAULT_ACCENT_ID = "blue";

export function normalizeHexColor(value: unknown): string | null {
  const raw = String(value ?? "").trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(raw);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  return /^#[0-9a-f]{6}$/.test(raw) ? raw : null;
}

function channel(value: number) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance of a #rrggbb color. */
export function relativeLuminance(hex: string) {
  const color = normalizeHexColor(hex) || "#000000";
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string) {
  const la = relativeLuminance(a), lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export const ON_DARK_TEXT = "#ffffff";
export const ON_LIGHT_TEXT = "#0b1020";

/** Text color for content placed on the accent (whichever has the higher contrast). */
export function readableTextOn(hex: string) {
  return contrastRatio(hex, ON_DARK_TEXT) >= contrastRatio(hex, ON_LIGHT_TEXT) ? ON_DARK_TEXT : ON_LIGHT_TEXT;
}

/** Resolves a firm's accent: custom brandColor first, then the preset, then the default. */
export function resolveFirmAccent(settings: { brandColor?: unknown; memberAccentTheme?: unknown } | null | undefined) {
  const custom = normalizeHexColor(settings?.brandColor);
  if (custom) return custom;
  const preset = ACCENT_PRESETS[String(settings?.memberAccentTheme || "")] || ACCENT_PRESETS[DEFAULT_ACCENT_ID];
  return preset.color;
}

/** Linear sRGB mix of two #rrggbb colors (t = share of b). */
export function mixHex(a: string, b: string, t: number) {
  const ca = normalizeHexColor(a) || "#000000", cb = normalizeHexColor(b) || "#000000";
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(part(ca, i) * (1 - t) + part(cb, i) * t).toString(16).padStart(2, "0"));
  return "#" + out.join("");
}

/** Shifts an accent toward white/black until it reaches the target contrast on the background. */
export function ensureContrast(color: string, background: string, target = 4.5) {
  const base = normalizeHexColor(color) || PRODUCT_BRAND.accent;
  const toward = relativeLuminance(background) < 0.5 ? "#ffffff" : "#000000";
  for (let step = 0; step <= 20; step++) {
    const candidate = mixHex(base, toward, step / 20);
    if (contrastRatio(candidate, background) >= target) return candidate;
  }
  return toward;
}

/**
 * Accent used as a button/badge fill: nudged (lighter or darker) just enough that its
 * readable text color reaches 4.5:1. Most accents are returned unchanged.
 */
export function accessibleFill(color: string, target = 4.5) {
  const base = normalizeHexColor(color) || PRODUCT_BRAND.accent;
  const on = readableTextOn(base);
  if (contrastRatio(base, on) >= target) return base;
  const away = on === ON_DARK_TEXT ? "#000000" : "#ffffff";
  for (let step = 1; step <= 20; step++) {
    const candidate = mixHex(base, away, step / 40);
    if (contrastRatio(candidate, on) >= target) return candidate;
  }
  return away;
}

export const GLASS_TINT_ALPHA = 0.8;
export const DARK_UNDER = "#0b1022";
export const LIGHT_UNDER = "#e8eef8";

/**
 * Tinted-glass primary buttons: the accent is drawn at GLASS_TINT_ALPHA over the glass.
 * The label always uses the same `--brand-on` tone as the solid accent fill; the glass
 * tint is nudged only when that shared tone would otherwise drop below 4.5:1.
 */
export function glassTint(color: string, under: string, alpha = GLASS_TINT_ALPHA) {
  const solid = accessibleFill(normalizeHexColor(color) || PRODUCT_BRAND.accent);
  const on = readableTextOn(solid);
  const toward = on === ON_LIGHT_TEXT ? "#ffffff" : "#000000";
  const blendOf = (fill: string) => mixHex(under, fill, alpha);
  for (let step = 0; step <= 40; step++) {
    const fill = mixHex(solid, toward, step / 40);
    const blended = blendOf(fill);
    if (contrastRatio(blended, on) >= 4.5 && contrastRatio(fill, on) >= 4.5) return { fill, on, blended };
  }
  return { fill: toward, on, blended: blendOf(toward) };
}

function rgbTriple(hex: string) {
  const c = normalizeHexColor(hex) || "#000000";
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(" ");
}

/** Reference backgrounds the glass surfaces resolve to (used for accent text contrast). */
export const DARK_SURFACE = "#161c2b";
export const LIGHT_SURFACE = "#f4f6fa";

/** CSS custom properties for the liquid glass theme layer. */
export function brandCssVars(accent: string) {
  const color = accessibleFill(normalizeHexColor(accent) || PRODUCT_BRAND.accent);
  const darkTint = glassTint(color, DARK_UNDER);
  const lightTint = glassTint(color, LIGHT_UNDER);
  return {
    "--brand": color,
    "--brand-on": readableTextOn(color),
    "--brand-text-dark": ensureContrast(color, DARK_SURFACE),
    "--brand-text-light": ensureContrast(color, LIGHT_SURFACE),
    "--brand-rgb": rgbTriple(color),
    "--brand-glass-dark": rgbTriple(darkTint.fill),
    "--brand-glass-on-dark": darkTint.on,
    "--brand-glass-light": rgbTriple(lightTint.fill),
    "--brand-glass-on-light": lightTint.on,
  } as Record<string, string>;
}

/** Up to two initials for a firm monogram ("Örnek Cam Balkon" -> "ÖC"). */
export function firmInitials(name: unknown) {
  const words = String(name || "").replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "•";
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0];
  return letters.toLocaleUpperCase("tr-TR");
}
