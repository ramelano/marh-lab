import { describe, it, expect } from "vitest";
import { fitFacadeDimensions } from "../document-layout";
describe("document geometry",()=>{
 it("portrait 1000×2000 remains twice as tall as wide",()=>{
  const f=fitFacadeDimensions([1000],[2000],790,235);
  expect(f.widths[0]).toBeCloseTo(117.5);
  expect(f.heights[0]).toBeCloseTo(235);
 });
 it("mixed facades share a single scale and stay within the diagram",()=>{
  const f=fitFacadeDimensions([3000,1000],[2500,2000],790,235,18);
  expect(f.width).toBeLessThanOrEqual(790.00001);
  expect(f.height).toBeLessThanOrEqual(235.00001);
  expect(f.widths[0]/f.widths[1]).toBeCloseTo(3);
  expect(f.heights[0]/f.heights[1]).toBeCloseTo(1.25);
 });
});
