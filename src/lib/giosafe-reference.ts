// Technical values transcribed from the three matching user-supplied WinNice forms.
// No customer/order identifiers; no extrapolation from a single observation.
export const GIOSAFE_REFERENCE_ID = "giosafe-3250x2500-3-4+12+4-v1";
export type GioSafeReferenceItem = {
  seriesId?: unknown; mechType?: unknown; widthCm?: unknown; heightCm?: unknown; panels?: unknown;
  quantity?: unknown; glassType?: unknown; glassColor?: unknown; aluminumColor?: unknown;
  angleDeg?: unknown; motorized?: unknown; openingDirection?: unknown; glassReferenceId?: unknown;
  hole?: unknown; holeNote?: unknown;
};
export const GIOSAFE_REFERENCE_GLASS = [
  { position: "Üst ve orta kanat", widthMm: 3094, heightMm: 752, perSystem: 2 },
  { position: "Alt açılır kanat", widthMm: 3100, heightMm: 754, perSystem: 1 },
] as const;
export const GIOSAFE_REFERENCE_PROFILES = [
  ["153-15-03-03", "Eğimli alt kasa", 3228, 1],
  ["153-15-03-14", "Motor L tip alt ve üst şase", 3220, 2],
  ["153-15-03-04", "Tek parça yan dikme", 2327, 2],
  ["153-15-03-06", "Yan dikme dış ara çıtası (Dış-1)", 2326, 2],
  ["153-15-03-06", "Yan dikme orta ara çıtası (Orta-2)", 1514, 2],
  ["153-15-03-05", "Yan dikme ön kapak", 1514, 2],
  ["153-15-03-11", "Yan dikme kapakları (uzun)", 1514, 2],
  ["153-15-03-11", "Yan dikme kapakları (kısa)", 772, 2],
  ["153-15-03-08", "Üst kanat yan baza", 798, 2],
  ["153-15-03-08", "Orta kanat yan baza", 792, 2],
  ["153-15-03-07", "Alt açılır kanat yan baza", 756, 2],
  ["153-15-03-12", "Hareketli trabzan", 3061, 1],
  ["153-15-03-10", "Üst trabzan bazası", 3066, 1],
  ["153-15-03-09", "Çekme profili", 3066, 3],
  ["153-15-03-13", "İlk açılır kanat tutma kol profili", 3072, 1],
  ["153-15-03-10", "Alt menteşe yatak profili", 3072, 1],
  ["153-15-04-29", "Pres alüminyum sekizgen 70'lik boru", 3189, 1],
] as const;

/** Only a same-configuration reference, explicitly selected by the user. */
export function gioSafeReferenceMatches(item: GioSafeReferenceItem) {
  return item.seriesId === "giosafe-giyotin" && item.mechType === "giyotin" &&
    Number(item.widthCm) === 325 && Number(item.heightCm) === 250 && Number(item.panels) === 3 &&
    item.glassType === "4+12+4" && item.glassColor === "Şeffaf+Füme" && item.aluminumColor === "Antrasit Gri" &&
    Number(item.angleDeg) === 0 && item.motorized === true && item.openingDirection === "Yukarı Açılır" &&
    !String(item.holeNote || item.hole || "").trim();
}
export function selectedGioSafeReference(item: GioSafeReferenceItem) {
  return item.glassReferenceId === GIOSAFE_REFERENCE_ID && gioSafeReferenceMatches(item);
}
export function gioSafeReferenceRows(item: GioSafeReferenceItem) {
  const copies = Number(item.quantity);
  if (!selectedGioSafeReference(item) || !Number.isSafeInteger(copies) || copies < 1 || !Number.isSafeInteger(copies * 3)) return [];
  return GIOSAFE_REFERENCE_GLASS.map(row => ({...row, quantity:row.perSystem * copies}));
}
