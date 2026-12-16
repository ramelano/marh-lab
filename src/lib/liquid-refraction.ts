// Liquid glass edge lensing.
// Chromium can run an SVG filter inside backdrop-filter, so each ".lg-refract" element gets
// its own displacement map (neutral grey in the middle, bending toward the center at the
// rim). Safari / iOS and Firefox do not support url() in backdrop-filter; they keep the CSS
// rim highlights from liquid-glass.css. Purely visual: no data, auth or sync involvement.

const SVG_NS = "http://www.w3.org/2000/svg";
const SELECTOR = ".lg-refract";
const BEZEL = 18; // px from the edge where the glass bends
const SCALE = 46; // strongest shift in px at the rim

export function supportsBackdropSvgFilter(ua = typeof navigator === "undefined" ? "" : navigator.userAgent) {
  if (/iPhone|iPad|iPod/i.test(ua)) return false; // every iOS browser is WebKit
  return /(Chrome|Chromium|Edg)\//.test(ua) && !/Firefox\//.test(ua);
}

/** Displacement value pair (0..255) for one pixel of a rounded rectangle map (pure, tested). */
export function displacementAt(x: number, y: number, w: number, h: number, r: number, bezel = BEZEL) {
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
    const strength = t * t;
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

let started = false;

export function startLiquidRefraction() {
  if (started || typeof window === "undefined" || typeof document === "undefined") return;
  if (!supportsBackdropSvgFilter()) return;
  if (window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches) return;
  started = true;
  document.documentElement.classList.add("lg-svg-refraction");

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
    const rect = el.getBoundingClientRect();
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (w < 8 || h < 8 || w * h > 900_000) return;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    const key = w + "x" + h + "r" + Math.round(radius);
    let entry = tracked.get(el);
    if (entry && entry.key === key) return;
    if (!entry) {
      const id = "lg-refract-" + ++counter;
      const filter = document.createElementNS(SVG_NS, "filter") as SVGFilterElement;
      filter.setAttribute("id", id);
      filter.setAttribute("x", "0");
      filter.setAttribute("y", "0");
      filter.setAttribute("width", "100%");
      filter.setAttribute("height", "100%");
      filter.setAttribute("color-interpolation-filters", "sRGB");
      defs.appendChild(filter);
      entry = { id, filter, key: "" };
      tracked.set(el, entry);
    }
    entry.key = key;
    entry.filter.innerHTML = "";
    const image = document.createElementNS(SVG_NS, "feImage");
    image.setAttribute("href", makeMap(w, h, radius));
    image.setAttribute("x", "0");
    image.setAttribute("y", "0");
    image.setAttribute("width", String(w));
    image.setAttribute("height", String(h));
    image.setAttribute("preserveAspectRatio", "none");
    image.setAttribute("result", "map");
    const disp = document.createElementNS(SVG_NS, "feDisplacementMap");
    disp.setAttribute("in", "SourceGraphic");
    disp.setAttribute("in2", "map");
    disp.setAttribute("scale", String(SCALE));
    disp.setAttribute("xChannelSelector", "R");
    disp.setAttribute("yChannelSelector", "G");
    entry.filter.append(image, disp);
    el.style.setProperty("--lg-refract", "url(#" + entry.id + ")");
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
  scan();
}
