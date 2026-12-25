// Profil kesim yerleşimi: testere payı, başlangıç/bitiş payı ve fire eşiği.

export type CutPlan = {
  bars: Array<{ remaining: number; pieces: number[] }>;
  used: number;
  purchased: number;
  waste: number;
  wastePct: number;
  unplaced: number[];
};

export type CutOptions = {
  stockLength?: number;
  kerfMm?: number;
  cutAllowanceMm?: number;
  maxScrapLengthMm?: number;
};

export function optimizeProfileCuts(lengths: number[], options: CutOptions | number = {}, kerfLegacy = 3): CutPlan {
  const opts: CutOptions = typeof options === "number" ? { stockLength: options, kerfMm: kerfLegacy } : options;
  const stockLength = Math.max(1, Number(opts.stockLength) || 6000);
  const kerf = Math.max(0, Number(opts.kerfMm ?? 3) || 0);
  const allowance = Math.max(0, Number(opts.cutAllowanceMm) || 0);
  const usable = Math.max(1, stockLength - allowance * 2);
  const pieces = (lengths || []).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => b - a);
  const bars: Array<{ remaining: number; pieces: number[] }> = [];
  const unplaced: number[] = [];
  pieces.forEach((length) => {
    if (length + kerf > usable) { unplaced.push(length); return; }
    let bin = bars.find((b) => b.remaining >= length + kerf);
    if (!bin) { bin = { remaining: usable, pieces: [] }; bars.push(bin); }
    bin.pieces.push(length);
    bin.remaining -= length + kerf;
  });
  const used = bars.reduce((sum, bar) => sum + bar.pieces.reduce((a,b) => a+b,0), 0);
  const purchased = bars.length * stockLength;
  const maxScrap = Math.max(0, Number(opts.maxScrapLengthMm) || 0);
  const reusable = bars.reduce((sum, bar) => sum + (bar.remaining > maxScrap ? bar.remaining : 0), 0);
  const waste = Math.max(0, purchased - used - reusable);
  return { bars, used, purchased, waste, unplaced, wastePct: purchased ? Math.max(0, (waste / purchased) * 100) : 0 };
}

/** Existing generic estimate, not a manufacturer's cutting schedule. Inputs are stored in cm. */
export function explainGlassCut(widthCm: unknown, heightCm: unknown, panels: unknown, allowanceMm: unknown, mechType?: unknown) {
  const width = Number(widthCm) * 10;
  const height = Number(heightCm) * 10;
  const n = Number(panels);
  const allowance = Number(allowanceMm);
  const type = String(mechType || "");
  const horizontal = type === "giyotin";
  const widthBase = horizontal ? width : width / n;
  const heightBase = horizontal ? height / n : height;
  const widthDeduction = allowance * (horizontal ? 2 : 1);
  const heightDeduction = allowance * (horizontal ? 1 : 2);
  const widthMm = Math.round(widthBase - widthDeduction);
  const heightMm = Math.round(heightBase - heightDeduction);
  const reason = !["", "katlanir", "giyotin", "surme", "isicamli"].includes(type)
    ? "Sistem türü tanınmıyor; cam ölçülerini elle doğrulayın."
    : !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0
    ? "Genişlik ve yükseklik pozitif olmalıdır."
    : !Number.isSafeInteger(n) || n < 1
    ? "Kanat/cam sayısı pozitif tam sayı olmalıdır."
    : allowanceMm == null || !Number.isFinite(allowance) || allowance < 0
    ? "Genel kesim payı geçersiz; atölye ayarlarını kontrol edin."
    : !Number.isSafeInteger(widthMm) || !Number.isSafeInteger(heightMm) || widthMm <= 0 || heightMm <= 0
    ? "Genel kesim payı sonrası pozitif cam ölçüsü kalmıyor."
    : "";
  return { valid: !reason, reason, type, horizontal, width, height, panels: n, allowance,
    widthBase, heightBase, widthDeduction, heightDeduction, widthMm, heightMm };
}

export function glassCutSizeMm(widthCm: number, heightCm: number, panels: number, allowanceMm: number, mechType?: string) {
  const cut = explainGlassCut(widthCm, heightCm, panels, allowanceMm, mechType);
  return cut.valid ? { widthMm: cut.widthMm, heightMm: cut.heightMm, quantity: cut.panels }
    : { widthMm: 0, heightMm: 0, quantity: 0 };
}
