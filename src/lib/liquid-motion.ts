// Sliding glass lens and desktop-only pointer tilt.
// Visual only: transform + opacity. No data, auth, or sync.
// iOS / coarse pointers never attach the tilt listener (the tab lens is one
// CSS transform, measured when the active item changes).

export type LensRect = { left: number; top: number; width: number; height: number };
export type LensBox = { x: number; y: number; w: number; h: number; visible: boolean };

export function lensBox(
  host: { left: number; top: number },
  active: LensRect | null,
  opts?: { scrollLeft?: number; scrollTop?: number; borderLeft?: number; borderTop?: number; inset?: number },
): LensBox {
  const inset = opts?.inset ?? 0;
  if (!active || active.width < 4 || active.height < 4) return { x: 0, y: 0, w: 0, h: 0, visible: false };
  const w = Math.max(0, active.width - inset * 2);
  const h = Math.max(0, active.height - inset * 2);
  if (w < 2 || h < 2) return { x: 0, y: 0, w: 0, h: 0, visible: false };
  return {
    x: active.left - host.left + (opts?.scrollLeft ?? 0) - (opts?.borderLeft ?? 0) + inset,
    y: active.top - host.top + (opts?.scrollTop ?? 0) - (opts?.borderTop ?? 0) + inset,
    w,
    h,
    visible: true,
  };
}

/** Pointer offset inside a card, clamped to ±maxDeg. rx tilts left/right, ry tilts up/down. */
export function tiltAxes(px: number, py: number, rect: LensRect, maxDeg = 2.5) {
  const halfW = rect.width / 2 || 1;
  const halfH = rect.height / 2 || 1;
  const nx = Math.max(-1, Math.min(1, (px - (rect.left + halfW)) / halfW));
  const ny = Math.max(-1, Math.min(1, (py - (rect.top + halfH)) / halfH));
  const cap = Math.max(0, Math.min(3, maxDeg));
  const clean = (n: number) => (n === 0 ? 0 : n);
  return { rx: clean(nx * cap), ry: clean(-ny * cap), nx: clean(nx), ny: clean(ny) };
}

const LENS_SELECTOR = ".lg-tabbar, .fx-seg, .glass-seg, .ax-segment, .member-desktop-nav";
const TILT_SELECTOR = ".lg-stat, .fx-kpis > div, .kpi-card, .firm-summary-modal, .fx-sheet";

function activeLensTarget(bar: HTMLElement): HTMLElement | null {
  if (bar.classList.contains("lg-tabbar")) return bar.querySelector<HTMLElement>(":scope > .lg-tab.is-active");
  return bar.querySelector<HTMLElement>(":scope > .is-active, :scope > button.is-active, :scope > a.is-active");
}

function paintLens(bar: HTMLElement) {
  const active = activeLensTarget(bar);
  const host = bar.getBoundingClientRect();
  const style = getComputedStyle(bar);
  const box = lensBox(host, active ? active.getBoundingClientRect() : null, {
    scrollLeft: bar.scrollLeft,
    scrollTop: bar.scrollTop,
    borderLeft: parseFloat(style.borderLeftWidth) || 0,
    borderTop: parseFloat(style.borderTopWidth) || 0,
    inset: bar.classList.contains("lg-tabbar") ? 3 : 0,
  });
  bar.style.setProperty("--lg-lens-x", box.x.toFixed(1) + "px");
  bar.style.setProperty("--lg-lens-y", box.y.toFixed(1) + "px");
  bar.style.setProperty("--lg-lens-w", box.w.toFixed(1) + "px");
  bar.style.setProperty("--lg-lens-h", box.h.toFixed(1) + "px");
  bar.style.setProperty("--lg-lens-o", box.visible ? "1" : "0");
}

let lensStarted = false;
const lensSeen = new WeakSet<HTMLElement>();

export function startLiquidLens() {
  if (lensStarted || typeof window === "undefined" || typeof document === "undefined") return;
  lensStarted = true;

  const paintAll = () => {
    document.querySelectorAll<HTMLElement>(LENS_SELECTOR).forEach((bar) => {
      const first = !lensSeen.has(bar);
      if (first) {
        lensSeen.add(bar);
        bar.classList.add("lg-lens-instant");
      }
      paintLens(bar);
      if (first) requestAnimationFrame(() => bar.classList.remove("lg-lens-instant"));
    });
  };

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paintAll(); });
  };

  const resize = new ResizeObserver(() => schedule());
  const watch = (bar: HTMLElement) => {
    resize.observe(bar);
    bar.addEventListener("scroll", schedule, { passive: true });
  };

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-current", "aria-checked"] });
  const scan = () => {
    document.querySelectorAll<HTMLElement>(LENS_SELECTOR).forEach((bar) => {
      if (!bar.dataset.lgLens) { bar.dataset.lgLens = "1"; watch(bar); }
    });
    schedule();
  };
  scan();
  window.addEventListener("resize", schedule, { passive: true });
}

let tiltStarted = false;

export function startLiquidTilt() {
  if (tiltStarted || typeof window === "undefined" || typeof document === "undefined") return;
  const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (!fine?.matches || motion?.matches) return;
  tiltStarted = true;

  let current: HTMLElement | null = null;
  let frame = 0;
  let pending: PointerEvent | null = null;

  const clear = (el: HTMLElement | null) => {
    if (!el) return;
    el.style.removeProperty("--lg-rx");
    el.style.removeProperty("--lg-ry");
    el.style.removeProperty("--lg-sheen-x");
    el.style.removeProperty("--lg-sheen-y");
    el.style.removeProperty("--lg-sheen");
  };

  const reduced = () => document.documentElement.getAttribute("data-lg-transparency") === "reduced";

  const apply = (event: PointerEvent) => {
    if (event.pointerType === "touch" || reduced()) { clear(current); current = null; return; }
    const next = (event.target as Element | null)?.closest?.(TILT_SELECTOR) as HTMLElement | null;
    if (current && current !== next) clear(current);
    current = next;
    if (!next) return;
    const rect = next.getBoundingClientRect();
    const max = next.matches(".firm-summary-modal, .fx-sheet") ? 1.4 : 2.5;
    const tilt = tiltAxes(event.clientX, event.clientY, rect, max);
    next.style.setProperty("--lg-rx", tilt.rx.toFixed(2));
    next.style.setProperty("--lg-ry", tilt.ry.toFixed(2));
    next.style.setProperty("--lg-sheen-x", (tilt.nx * 36).toFixed(1) + "px");
    next.style.setProperty("--lg-sheen-y", (tilt.ny * 28).toFixed(1) + "px");
    next.style.setProperty("--lg-sheen", "1");
  };

  window.addEventListener("pointermove", (event) => {
    pending = event;
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; if (pending) apply(pending); });
  }, { passive: true });
  document.addEventListener("pointerleave", () => { clear(current); current = null; });
  new MutationObserver(() => { if (reduced()) { clear(current); current = null; } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-lg-transparency"] });
}
