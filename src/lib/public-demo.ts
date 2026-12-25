/** Bounds and geometry for the public, illustrative calculator only. */
export function demoNumber(value: string, min: number, max: number, integer = false): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : null;
}

export function demoFrame(width: number, height: number) {
  const scale = Math.min(270 / width, 145 / height);
  const w = width * scale, h = height * scale;
  return { x: 174 - w / 2, y: 121 - h / 2, w, h };
}
