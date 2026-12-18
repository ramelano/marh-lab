// Liquid Glass görünüm tercihleri: "Şeffaflığı Azalt" + "Cam yoğunluğu" (kullanıcı başına, cihazda).
// Kullanıcı seçim yapmadıysa işletim sistemi tercihi (prefers-reduced-transparency, yedek olarak prefers-contrast: more) uygulanır.

export type GlassReduce = "auto" | "on" | "off";
export type GlassDensity = "az" | "orta" | "yogun";
export type GlassPrefs = { reduce: GlassReduce; density: GlassDensity };

export const DEFAULT_GLASS_PREFS: GlassPrefs = { reduce: "auto", density: "orta" };
export const GLASS_DENSITIES: Array<{ id: GlassDensity; label: string; hint: string }> = [
  { id: "az", label: "Az", hint: "Daha sade cam, yazılar daha rahat okunur" },
  { id: "orta", label: "Orta", hint: "Varsayılan su camı" },
  { id: "yogun", label: "Yoğun", hint: "En net su merceği" },
];

const ADMIN_KEY = "marhlab.glass.v1.admin";
const memberKey = (username: string) => "marhlab.glass.v1.member." + String(username || "").toLowerCase();

export function normalizeGlassPrefs(value: unknown): GlassPrefs {
  const src = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const reduce = src.reduce === "on" || src.reduce === "off" ? src.reduce : "auto";
  const density = src.density === "az" || src.density === "yogun" ? src.density : "orta";
  return { reduce, density };
}

export function readGlassPrefs(key: string): GlassPrefs {
  try { return normalizeGlassPrefs(JSON.parse(localStorage.getItem(key) || "null")); } catch { return { ...DEFAULT_GLASS_PREFS }; }
}
export function writeGlassPrefs(key: string, prefs: GlassPrefs) {
  try { localStorage.setItem(key, JSON.stringify(normalizeGlassPrefs(prefs))); } catch { /* depolama kapalı: yalnızca bu oturumda geçerli */ }
}

export const adminGlassKey = () => ADMIN_KEY;
export const memberGlassKey = memberKey;

export type SystemTransparency = { reducedTransparency: boolean; contrastMore: boolean };

export function readSystemTransparency(): SystemTransparency {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return { reducedTransparency: false, contrastMore: false };
  const q = (s: string) => { try { return window.matchMedia(s).matches; } catch { return false; } };
  return { reducedTransparency: q("(prefers-reduced-transparency: reduce)"), contrastMore: q("(prefers-contrast: more)") };
}

/** Etkin azaltılmış şeffaflık: kullanıcı seçimi her zaman kazanır; "auto" ise sistem tercihi. */
export function effectiveReduced(prefs: GlassPrefs, system: SystemTransparency): boolean {
  if (prefs.reduce === "on") return true;
  if (prefs.reduce === "off") return false;
  return system.reducedTransparency || system.contrastMore;
}

/** Kök öğeye uygular; CSS anında tepki verir, yeniden yükleme gerekmez. */
export function applyGlassPrefs(prefs: GlassPrefs, system: SystemTransparency, root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null) {
  if (!root) return;
  const reduced = effectiveReduced(prefs, system);
  root.setAttribute("data-lg-transparency", reduced ? "reduced" : "full");
  root.setAttribute("data-lg-density", prefs.density);
  root.setAttribute("data-lg-reduce-source", prefs.reduce === "auto" ? "system" : "user");
}
