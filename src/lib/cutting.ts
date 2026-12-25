// Profil kesim yerleşimi: testere payı, başlangıç/bitiş payı ve fire eşiği.

export type CutPlan = {
  bars: Array<{ remaining: number; pieces: number[] }>;
  used: number;
  purchased: number;
  waste: number;
  wastePct: number;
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
  pieces.forEach((length) => {
    let bin = bars.find((b) => b.remaining >= length + kerf);
    if (!bin) { bin = { remaining: usable, pieces: [] }; bars.push(bin); }
    bin.pieces.push(length);
    bin.remaining -= length + kerf;
  });
  const used = pieces.reduce((a, b) => a + b, 0);
  const purchased = bars.length * stockLength;
  const maxScrap = Math.max(0, Number(opts.maxScrapLengthMm) || 0);
  const reusable = bars.reduce((sum, bar) => sum + (bar.remaining > maxScrap ? bar.remaining : 0), 0);
  const waste = Math.max(0, purchased - used - reusable);
  return { bars, used, purchased, waste, wastePct: purchased ? Math.max(0, (waste / purchased) * 100) : 0 };
}

export function glassCutSizeMm(widthCm: number, heightCm: number, panels: number, allowanceMm: number, mechType?: string) {
  const n = Math.max(1, Number(panels) || 1);
  const allow = Math.max(0, Number(allowanceMm) || 0);
  if (String(mechType || "") === "giyotin") {
    return {
      widthMm: Math.max(0, Math.round(Number(widthCm) * 10) - allow * 2),
      heightMm: Math.max(0, Math.round((Number(heightCm) * 10) / n) - allow),
      quantity: n,
    };
  }
  return {
    widthMm: Math.max(0, Math.round(Number(widthCm) * 10 / n) - allow),
    heightMm: Math.max(0, Number(heightCm) * 10 - allow * 2),
    quantity: n,
  };
}
