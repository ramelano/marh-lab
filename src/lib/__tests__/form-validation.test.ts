import { describe, expect, it } from "vitest";
import { quoteItemFieldErrors, glassLineFieldErrors } from "../form-validation";
import { validQuoteItems } from "../quote-workflow";
import { resolveQuoteCustomer } from "../customer-identity";

const valid = {widthCm: 300, heightCm: 250, panels: 5, quantity: 2, unitPrice: 5000};
describe("field-level quote validation", () => {
  it("identifies each missing or invalid field separately", () => {
    const item = { ...valid, widthCm: 0, heightCm: "", panels: 2.5, quantity: -1, unitPrice: null };
    expect(quoteItemFieldErrors(item).map(e => e.field)).toEqual(["widthCm", "heightCm", "panels", "quantity", "unitPrice"]);
    expect(validQuoteItems([valid,item])).toBe(false);
  });
  it("clears an error independently and permits valid zero price", () => {
    expect(quoteItemFieldErrors({...valid, heightCm:0, unitPrice:0}).map(e=>e.field)).toEqual(["heightCm"]);
    expect(validQuoteItems([{...valid, unitPrice:0}])).toBe(true);
    expect(validQuoteItems([{...valid,unitPrice:""}])).toBe(false);
  });
  it("identifies required name and optional but invalid phone", () => {
    expect(resolveQuoteCustomer([], {name:" ",phone:""})).toMatchObject({field:"customerName"});
    expect(resolveQuoteCustomer([], {name:"Reyyan",phone:"abc"})).toMatchObject({field:"customerPhone"});
    expect(resolveQuoteCustomer([], {name:"Reyyan",phone:""})).not.toHaveProperty("error");
  });
  it("marks the specific invalid glass dimension, without rejecting fractional millimeters", () => {
    expect(glassLineFieldErrors({widthMm:0,heightMm:900.5,quantity:1.5})).toMatchObject({widthMm:expect.any(String),heightMm:"",quantity:expect.any(String)});
    expect(Object.values(glassLineFieldErrors({widthMm:480,heightMm:900.5,quantity:2}))).toEqual(["","",""]);
  });
});
