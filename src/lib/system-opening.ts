import { documentReferenceProfiles, selectedDocumentReference, type ReferenceItem } from "./document-reference";
// Cam balkon sistemlerinin gerçek açılım mantığı: giyotin dikey, katlanır/sürme yatay.

import { glassCutSizeMm } from "./cutting";

export type MechType = "katlanir" | "giyotin" | "surme" | "isicamli" | string;

export const FOLDING_DIRECTIONS = ["Sola Toplanır", "Sağa Toplanır", "Ortadan İki Yana"] as const;
export const SLIDING_DIRECTIONS = ["Sola Kayar", "Sağa Kayar", "Ortadan Açılır", "Çift Yönlü Kayar"] as const;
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
  return glassCutSizeMm(widthCm, heightCm, panels, allowanceMm, String(mechType || ""));
}

export type CadPanelRole = {
  fixed: boolean;
  slide: "left" | "right" | "both" | "up" | "down" | "none";
};

export function surmePanelRole(direction: unknown, index: number, count: number): CadPanelRole {
  const dir = normalizeOpeningDirection("surme", direction);
  const last = Math.max(0, count - 1);
  if (dir === "Sağa Kayar") {
    return index === 0 ? { fixed: true, slide: "none" } : { fixed: false, slide: "right" };
  }
  if (dir === "Çift Yönlü Kayar") return {fixed:false,slide:"both"};
  if (dir === "Ortadan Açılır") {
    const mid = (count - 1) / 2;
    if (count % 2 === 1 && index === Math.floor(mid)) return { fixed: true, slide: "none" };
    return { fixed: false, slide: index < mid ? "left" : "right" };
  }
  return index === last ? { fixed: true, slide: "none" } : { fixed: false, slide: "left" };
}

export function giyotinPanelRole(direction: unknown, index: number, count: number): CadPanelRole {
  const dir = normalizeOpeningDirection("giyotin", direction);
  if (dir === "Aşağı Toplanır") {
    return index === 0 ? { fixed: true, slide: "none" } : { fixed: false, slide: "down" };
  }
  return index === count - 1 ? { fixed: true, slide: "none" } : { fixed: false, slide: "up" };
}

export function profileCutPlans(item: ReferenceItem) {
  const w = Math.round(Number(item.widthCm) * 10);
  const h = Math.round(Number(item.heightCm) * 10);
  const n = Number(item.panels);
  const copies = item.quantity == null ? 1 : Number(item.quantity);
  if (![w,h].every(v => Number.isSafeInteger(v) && v > 80) || !Number.isSafeInteger(n) || n < 1 ||
      !Number.isSafeInteger(copies) || copies < 1 || n * copies > 10000 ||
      !["", "giyotin", "katlanir", "surme", "isicamli"].includes(String(item.mechType || ""))) return [];
  const repeat = (values: number[]) => Array.from({length: copies}, () => values).flat();
  if (item.glassReferenceId) {
    if (!selectedDocumentReference(item)) return [];
    return documentReferenceProfiles(item).map(([code,name,length,perSystem]) => ({name:`${code} · ${name}`, lengths:repeat(Array(perSystem).fill(length))}));
  }
  if (isGiyotin(item.mechType)) {
    return [
      { name: "Kasa üst / alt ray", lengths: repeat([w, w]) },
      { name: "Yan kılavuz ray", lengths: repeat([h, h]) },
      { name: "Yatay kayıt / travers", lengths: repeat(Array(n + 1).fill(w - 80)) },
      { name: "Alt baza", lengths: repeat([w]) },
    ];
  }
  return [
    { name: "Kasa üst / alt", lengths: repeat([w, w]) },
    { name: "Kasa yan dikme", lengths: repeat([h, h]) },
    { name: "Kanat dikey kayıt", lengths: repeat(Array(n * 2).fill(h - 80)) },
    { name: "Baza", lengths: repeat([w]) },
  ];
}
