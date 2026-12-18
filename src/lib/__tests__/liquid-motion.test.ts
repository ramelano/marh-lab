import { describe, expect, it } from "vitest";
import { lensBox, tiltAxes } from "../liquid-motion";

describe("liquid motion", () => {
  it("places the sliding lens on the active item and hides it when nothing is active", () => {
    const host = { left: 10, top: 20 };
    expect(lensBox(host, { left: 70, top: 26, width: 80, height: 48 }, { inset: 3, borderLeft: 1, borderTop: 1 })).toEqual({
      x: 62,
      y: 8,
      w: 74,
      h: 42,
      visible: true,
    });
    expect(lensBox(host, null).visible).toBe(false);
    expect(lensBox(host, { left: 0, top: 0, width: 2, height: 40 }).visible).toBe(false);
  });

  it("includes scroll offset so a scrolled segment keeps the lens on the active chip", () => {
    const box = lensBox({ left: 0, top: 0 }, { left: 20, top: 4, width: 60, height: 32 }, { scrollLeft: 40 });
    expect(box.x).toBe(60);
    expect(box.visible).toBe(true);
  });

  it("clamps pointer tilt to a few degrees and reverses the vertical axis", () => {
    const rect = { left: 0, top: 0, width: 200, height: 100 };
    expect(tiltAxes(200, 0, rect, 2.5)).toEqual({ rx: 2.5, ry: 2.5, nx: 1, ny: -1 });
    expect(tiltAxes(0, 100, rect, 2.5)).toEqual({ rx: -2.5, ry: -2.5, nx: -1, ny: 1 });
    const center = tiltAxes(100, 50, rect, 3);
    expect(center.rx).toBe(0);
    expect(center.ry).toBe(0);
    expect(Math.abs(tiltAxes(1000, 1000, rect, 9).rx)).toBeLessThanOrEqual(3);
  });
});
