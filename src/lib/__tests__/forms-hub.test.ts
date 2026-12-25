import { describe, expect, it } from "vitest";
import { quoteStatusOnSave, quoteInFormsFilter, formsDocumentAccess, preserveQuoteState } from "../quote-workflow";

describe("forms hub workflow", () => {
  it("saves new and pending quotes without automatic commercial approval", () => {
    expect(quoteStatusOnSave()).toBe("pending");
    expect(quoteStatusOnSave({status:"pending"})).toBe("pending");
    expect(preserveQuoteState(undefined, {orderCode:"QA-01", items:[]}, quoteStatusOnSave()).status).toBe("pending");
  });
  it("does not revoke existing approval, production stage or quote identity on save", () => {
    const existing = {id:"q1",status:"approved",productionStage:"Montajda",date:"25.12.2026"};
    const saved = preserveQuoteState(existing, {items:[],date:"26.12.2026"}, quoteStatusOnSave(existing));
    expect(saved).toMatchObject(existing);
  });
  it("separates real pending and approved records and excludes previews", () => {
    const records = [{status:"pending"},{status:"approved"},{status:"preview"}];
    expect(records.filter(q => quoteInFormsFilter(q,"all"))).toEqual(records.slice(0,2));
    expect(records.filter(q => quoteInFormsFilter(q,"pending"))).toEqual([records[0]]);
    expect(records.filter(q => quoteInFormsFilter(q,"approved"))).toEqual([records[1]]);
  });
  it("offers customer documents before approval, prevents new production documents, preserves access to existing glass orders", () => {
    expect(formsDocumentAccess({status:"pending"},false,true)).toEqual({customer:true,glass:false,manufacturing:false});
    expect(formsDocumentAccess({status:"pending"},true,true)).toEqual({customer:true,glass:true,manufacturing:false});
    expect(formsDocumentAccess({status:"approved"},false,true)).toEqual({customer:true,glass:true,manufacturing:true});
    expect(formsDocumentAccess({status:"approved"},true,false).manufacturing).toBe(false);
  });
});
