// Cam balkon sistemlerinin gerçek açılım mantığı: giyotin dikey, katlanır/sürme yatay.

export type MechType = "katlanir" | "giyotin" | "surme" | "isicamli" | string;

export const FOLDING_DIRECTIONS = ["Sola Toplanır", "Sağa Toplanır", "Ortadan İki Yana"] as const;
export const SLIDING_DIRECTIONS = ["Sola Kayar", "Sağa Kayar", "Ortadan Açılır"] as const;
export const GIYOTIN_DIRECTIONS = ["Yukarı Açılır", "Aşağı Toplanır"] as const;

export function isGiyotin(mechType: unknown): boolean {
  return String(mechType || "") === "giyotin";
}

export function isSliding(mechType: unknown): boolean {
  return String(mechType || "") === "surme";
}

export function openingFieldLabel(mechType: unknown): string {
  if (isGiyotin(mechType)) return "Hareket Yönü";
  if (isSliding(mechType)) return "Kanat Kayma Yönü";
  return "Kanat Toplanma Yönü";
}

export function openingOptions(mechType: unknown): readonly string[] {
  if (isGiyotin(mechType)) return GIYOTIN_DIRECTIONS;
  if (isSliding(mechType)) return SLIDING_DIRECTIONS;
  return FOLDING_DIRECTIONS;
}

export function defaultOpeningDirection(mechType: unknown): string {
  return openingOptions(mechType)[0];
}

export function normalizeOpeningDirection(mechType: unknown, value: unknown): string {
  const options = openingOptions(mechType);
  const current = String(value || "").trim();
  if (options.includes(current)) return current;
  if (isGiyotin(mechType)) {
    if (/aşağı|asagi|iner/i.test(current)) return "Aşağı Toplanır";
    return "Yukarı Açılır";
  }
  if (isSliding(mechType)) {
    if (/sağ|sag/i.test(current)) return "Sağa Kayar";
    if (/orta/i.test(current)) return "Ortadan Açılır";
    return "Sola Kayar";
  }
  if (/sağ|sag/i.test(current)) return "Sağa Toplanır";
  if (/orta/i.test(current)) return "Ortadan İki Yana";
  return "Sola Toplanır";
}

export function panelFieldLabel(mechType: unknown): string {
  return isGiyotin(mechType) ? "Yatay Cam Adedi" : "Kanat / Cam Adedi";
}

export function openingSummary(mechType: unknown, direction: unknown, motorized?: boolean): string {
  const dir = normalizeOpeningDirection(mechType, direction);
  if (isGiyotin(mechType)) {
    const drive = motorized ? "Motorlu & kumandalı" : "Zincirli / manuel";
    return `${dir} • dikey hareket • ${drive}`;
  }
  return dir;
}

export function glassCutForSystem(
  widthCm: number,
  heightCm: number,
  panels: number,
  allowanceMm: number,
  mechType?: unknown,
) {
  const n = Math.max(1, Number(panels) || 1);
  const allow = Math.max(0, Number(allowanceMm) || 0);
  if (isGiyotin(mechType)) {
    return {
      widthMm: Math.max(0, Math.round(Number(widthCm) * 10) - allow * 2),
      heightMm: Math.max(0, Math.round((Number(heightCm) * 10) / n) - allow),
      quantity: n,
    };
  }
  return {
    widthMm: Math.max(0, Math.round((Number(widthCm) * 10) / n) - allow),
    heightMm: Math.max(0, Math.round(Number(heightCm) * 10) - allow * 2),
    quantity: n,
  };
}
