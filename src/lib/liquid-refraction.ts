// Liquid glass edge lensing.
// Chromium can run an SVG filter inside backdrop-filter, so each ".lg-refract" element gets
// its own displacement map (neutral grey in the middle, bending toward the center at the
// rim). Safari / iOS and Firefox do not support url() in backdrop-filter; they keep the CSS
// rim highlights from liquid-glass.css. Purely visual: no data, auth or sync involvement.

const SVG_NS = "http://www.w3.org/2000/svg";
const SELECTOR = ".lg-refract";

/** Outer band, about 18% of the short side, where the water lens bends. The middle stays flat. */
export function rimBezel(w: number, h: number) {
  const short = Math.min(Math.max(w, 1), Math.max(h, 1));
  return Math.max(6, Math.min(short * 0.18, short / 2 - 1));
}

/** Pixel shift at the rim. Yoğun pushes the lens; az keeps a lighter bend. Capped so the warp stays a volume, not a hard outline. */
export function refractionScale(minSide: number, density = "orta") {
  const base = Math.max(10, Math.min(28, minSide * 0.14));
  const factor = density === "yogun" ? 1.35 : density === "az" ? 0.45 : 1;
  return Math.round(base * factor);
}

/** Red / green / blue displacement scales. A short fringe only — a wide split reads as a colored stroke. */
export function channelScales(scale: number) {
  const fringe = Math.max(0.6, scale * 0.06);
  return { r: +(scale + fringe).toFixed(2), g: scale, b: +Math.max(0, scale - fringe).toFixed(2) };
}

/** The displacement map eases off before 0/255 so the rim does not slam into a bright edge. */
const EDGE_GAIN = 0.68;

export function supportsBackdropSvgFilter(ua = typeof navigator === "undefined" ? "" : navigator.userAgent) {
  if (/iPhone|iPad|iPod/i.test(ua)) return false; // every iOS browser is WebKit
  return /(Chrome|Chromium|Edg)\//.test(ua) && !/Firefox\//.test(ua);
}

/** Displacement value pair (0..255) for one pixel of a rounded rectangle map (pure, tested). */
export function displacementAt(x: number, y: number, w: number, h: number, r: number, bezel = rimBezel(w, h)) {
  const sdf = (px: number, py: number) => {
    const qx = Math.abs(px - w / 2) - (w / 2 - r);
    const qy = Math.abs(py - h / 2) - (h / 2 - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  const inset = -sdf(x, y);
  let dx = 0, dy = 0;
  if (inset > 0 && inset < bezel) {
    const nx = sdf(x + 1, y) - sdf(x - 1, y);
    const ny = sdf(x, y + 1) - sdf(x, y - 1);
    const len = Math.hypot(nx, ny) || 1;
    const t = 1 - inset / bezel;
    const strength = t * t * (3 - 2 * t) * EDGE_GAIN;
    dx = (-nx / len) * strength;
    dy = (-ny / len) * strength;
  }
  return [Math.round(128 + dx * 127), Math.round(128 + dy * 127)] as const;
}

function makeMap(w: number, h: number, r: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [dx, dy] = displacementAt(x + 0.5, y + 0.5, w, h, r);
      const i = (y * w + x) * 4;
      img.data[i] = dx;
      img.data[i + 1] = dy;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

function svgEl(name: string, attrs: Record<string, string>) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

/** One warped plate per channel, recombined so only the curved rim shows a prism fringe. */
function fillWaterLens(filter: SVGFilterElement, href: string, w: number, h: number, scale: number) {
  const { r, g, b } = channelScales(scale);
  filter.replaceChildren(
    svgEl("feImage", { href, x: "0", y: "0", width: String(w), height: String(h), preserveAspectRatio: "none", result: "map" }),
    svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(r), xChannelSelector: "R", yChannelSelector: "G", result: "rDisp" }),
    svgEl("feColorMatrix", { in: "rDisp", type: "matrix", values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1", result: "rIso" }),
    svgEl("feOffset", { in: "rIso", dx: "0.8", dy: "0.2", result: "r" }),
    svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(g), xChannelSelector: "R", yChannelSelector: "G", result: "gDisp" }),
    svgEl("feColorMatrix", { in: "gDisp", type: "matrix", values: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1", result: "g" }),
    svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(b), xChannelSelector: "R", yChannelSelector: "G", result: "bDisp" }),
    svgEl("feColorMatrix", { in: "bDisp", type: "matrix", values: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 0 1", result: "bIso" }),
    svgEl("feOffset", { in: "bIso", dx: "-0.8", dy: "-0.2", result: "b" }),
    svgEl("feBlend", { in: "r", in2: "g", mode: "screen", result: "rg" }),
    svgEl("feBlend", { in: "rg", in2: "b", mode: "screen" }),
  );
}

function refractionWanted() {
  const mode = document.documentElement.getAttribute("data-lg-transparency");
  if (mode === "reduced") return false;
  if (mode === "full") return true;
  return !window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches;
}

let started = false;

export function startLiquidRefraction() {
  if (started || typeof window === "undefined" || typeof document === "undefined") return;
  if (!supportsBackdropSvgFilter()) return;
  started = true;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  const defs = document.createElementNS(SVG_NS, "defs");
  svg.appendChild(defs);
  document.body.appendChild(svg);

  let counter = 0;
  const tracked = new Map<Element, { id: string; filter: SVGFilterElement; key: string }>();

  const update = (el: HTMLElement) => {
    if (!refractionWanted()) {
      el.style.removeProperty("--lg-refract");
      return;
    }
    const rect = el.getBoundingClientRect();
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (w < 8 || h < 8 || w * h > 900_000) return;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    const density = document.documentElement.getAttribute("data-lg-density") || "orta";
    const scale = refractionScale(Math.min(w, h), density);
    const key = w + "x" + h + "r" + Math.round(radius) + "s" + scale;
    let entry = tracked.get(el);
    if (entry && entry.key === key) return;
    if (!entry) {
      const id = "lg-refract-" + ++counter;
      const filter = document.createElementNS(SVG_NS, "filter") as SVGFilterElement;
      filter.setAttribute("id", id);
      filter.setAttribute("x", "-5%");
      filter.setAttribute("y", "-5%");
      filter.setAttribute("width", "110%");
      filter.setAttribute("height", "110%");
      filter.setAttribute("color-interpolation-filters", "sRGB");
      defs.appendChild(filter);
      entry = { id, filter, key: "" };
      tracked.set(el, entry);
    }
    entry.key = key;
    fillWaterLens(entry.filter, makeMap(w, h, radius), w, h, scale);
    el.style.setProperty("--lg-refract", "url(#" + entry.id + ")");
  };

  const applyMode = () => {
    const on = refractionWanted();
    document.documentElement.classList.toggle("lg-svg-refraction", on);
    if (!on) tracked.forEach((_, el) => (el as HTMLElement).style.removeProperty("--lg-refract"));
  };

  const resize = new ResizeObserver((entries) => entries.forEach((e) => update(e.target as HTMLElement)));
  const scan = () => {
    document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
      if (!tracked.has(el)) { resize.observe(el); update(el); }
    });
    tracked.forEach((entry, el) => {
      if (!el.isConnected) { resize.unobserve(el); entry.filter.remove(); tracked.delete(el); }
    });
  };
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  }).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(() => { applyMode(); scan(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-lg-transparency", "data-lg-density"] });
  applyMode();
  scan();
}
