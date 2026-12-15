import { describe, expect, it } from "vitest";
import { calcQuoteTotals } from "../pricing";

describe("calcQuoteTotals", () => {
  it("computes area, discount and VAT", () => {
    const items = [{ widthCm: 560, heightCm: 240, quantity: 1, unitPrice: 13300 }];
    const t = calcQuoteTotals(items, 10, true, 20);
    expect(t.totalArea).toBeCloseTo(13.44);
    expect(t.subtotal).toBe(178752);
    expect(t.discountAmount).toBe(17875);
    expect(t.vatAmount).toBe(Math.round((178752 - 17875) * 0.2));
    expect(t.grandTotal).toBe(178752 - 17875 + t.vatAmount);
  });
  it("multiplies quantity and handles empty quotes", () => {
    expect(calcQuoteTotals([{ widthCm: 100, heightCm: 100, quantity: 3, unitPrice: 1000 }]).grandTotal).toBe(3000);
    expect(calcQuoteTotals([]).grandTotal).toBe(0);
  });
  it("defaults VAT rate to 20 when missing", () => {
    expect(calcQuoteTotals([{ widthCm: 100, heightCm: 100, unitPrice: 1000 }], 0, true, 0).vatAmount).toBe(200);
  });
});
