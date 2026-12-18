import { describe, expect, it } from "vitest";
import { channelScales, displacementAt, refractionScale, rimBezel, supportsBackdropSvgFilter } from "../liquid-refraction";

describe("liquid refraction", () => {
  it("is neutral in the flat middle and bends toward the center at the rim", () => {
    expect(displacementAt(100, 40, 200, 80, 40)).toEqual([128, 128]);
    const [leftX] = displacementAt(2, 40, 200, 80, 40);
    const [rightX] = displacementAt(198, 40, 200, 80, 40);
    expect(leftX).toBeGreaterThan(128);
    expect(rightX).toBeLessThan(128);
  });

  it("keeps the middle flat and bends only the outer water rim", () => {
    expect(rimBezel(200, 80)).toBeCloseTo(14.4, 5);
    expect(displacementAt(100, 40, 200, 80, 40)).toEqual([128, 128]);
    const [rim] = displacementAt(2, 40, 200, 80, 40);
    const [inner] = displacementAt(24, 40, 200, 80, 40);
    expect(rim).toBeGreaterThan(128);
    expect(inner).toBe(128);
  });

  it("pushes the dense lens and splits a little color at the rim", () => {
    expect(refractionScale(80, "yogun")).toBeGreaterThan(refractionScale(80, "orta"));
    expect(refractionScale(80, "orta")).toBeGreaterThan(refractionScale(80, "az"));
    expect(refractionScale(80, "yogun")).toBeLessThanOrEqual(38);
    const scales = channelScales(20);
    expect(scales.r).toBeGreaterThan(scales.g);
    expect(scales.g).toBeGreaterThan(scales.b);
    expect(scales.r - scales.b).toBeLessThan(6);
  });

  it("keeps the edge lens soft so it does not slam into a hard stroke", () => {
    const [edge] = displacementAt(2, 40, 200, 80, 40);
    expect(edge).toBeGreaterThan(128);
    expect(edge).toBeLessThan(230);
  });

  it("only enables the SVG backdrop filter on Chromium outside iOS", () => {
    expect(supportsBackdropSvgFilter("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")).toBe(true);
    expect(supportsBackdropSvgFilter("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(supportsBackdropSvgFilter("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15")).toBe(false);
    expect(supportsBackdropSvgFilter("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe(false);
  });
});
