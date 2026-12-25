import { describe, expect, it } from "vitest";
import { demoFrame, demoNumber } from "../public-demo";
describe("Public demo inputs and proportions", () => {
  it("accepts valid values, including decimals and limits", () => {
    expect(demoNumber("50",50,1500)).toBe(50);
    expect(demoNumber("1500",50,1500)).toBe(1500);
    expect(demoNumber("420.5",50,1500)).toBe(420.5);
  });
  it("does not silently convert an empty or invalid field into a quote", () => {
    for(const v of ["", " ", "49", "1501", "NaN", "Infinity"]) expect(demoNumber(v,50,1500)).toBeNull();
    expect(demoNumber("2.5",2,12,true)).toBeNull();
  });
  it("preserves the real aspect ratio for wide and narrow openings", () => {
    for(const [w,h] of [[1500,50],[50,400],[420,220]]) {
      const f=demoFrame(w,h);
      expect(f.w/f.h).toBeCloseTo(w/h);
      expect(f.w).toBeLessThanOrEqual(270);
      expect(f.h).toBeLessThanOrEqual(145);
    }
  });
});
