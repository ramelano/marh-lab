import { describe, expect, it } from "vitest";
import { GIOSAFE_REFERENCE_ID, GIOSAFE_REFERENCE_PROFILES, gioSafeReferenceMatches, gioSafeReferenceRows } from "../giosafe-reference";
import { buildGlassLinesFromQuoteItems, quoteGlassEstimates, summarizeGlassLines, applyQuoteToGlassOrder, normalizeGlassOrder, starterSupplierPrices } from "../glass-order";
import { profileCutPlans } from "../system-opening";
const sample = { seriesId:"giosafe-giyotin", mechType:"giyotin", widthCm:325, heightCm:250, panels:3, quantity:4,
  glassType:"4+12+4", glassColor:"Şeffaf+Füme", aluminumColor:"Antrasit Gri", angleDeg:0, motorized:true, openingDirection:"Yukarı Açılır",
  glassReferenceId:GIOSAFE_REFERENCE_ID };
describe("Gio-Safe document-specific reference", ()=>{
  it("reproduces the actual two glass rows, 12 panes and 27.96 m²", ()=>{
    expect(gioSafeReferenceMatches(sample)).toBe(true);
    const lines=buildGlassLinesFromQuoteItems([sample],{cutAllowanceMm:20},{prices:starterSupplierPrices()});
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({widthMm:3094,heightMm:752,quantity:8,note:"Üst ve orta kanat",glassFeature:"4+12+4 Isıcam Temper+Rodaj"});
    expect(lines[1]).toMatchObject({widthMm:3100,heightMm:754,quantity:4,note:"Alt açılır kanat"});
    expect(summarizeGlassLines(lines)).toMatchObject({totalQty:12,totalM2:27.96});
    expect(3250*2500*4/1e6).toBe(32.5);
  });
  it("scales only identical copies, never dimension offsets; ignores generic allowance",()=>{
    expect(gioSafeReferenceRows({...sample,quantity:1})).toMatchObject([{quantity:2},{quantity:1}]);
    expect(quoteGlassEstimates([sample],70)[0].rows).toEqual(quoteGlassEstimates([sample],20)[0].rows);
    for(const change of [{widthCm:326},{heightCm:251},{panels:4},{glassType:"8mm"},{motorized:false},{angleDeg:90},{openingDirection:"Aşağı Toplanır"},{seriesId:"vela-giyotin"}]) {
      expect(buildGlassLinesFromQuoteItems([{...sample,...change}],{cutAllowanceMm:20})).toEqual([]);
      expect(profileCutPlans({...sample,...change})).toEqual([]);
    }
    expect(quoteGlassEstimates([{...sample,glassReferenceId:undefined}],20)[0].reference).toBe(false);
    expect(buildGlassLinesFromQuoteItems([{...sample,glassReferenceId:undefined}],{cutAllowanceMm:20})).toHaveLength(1);
  });
  it("reproduces every profile dimension and quantity without the generic 80 mm deduction",()=>{
    const rows=profileCutPlans(sample);
    expect(rows).toHaveLength(17);
    expect(rows.map(r=>[r.lengths[0],r.lengths.length])).toEqual(GIOSAFE_REFERENCE_PROFILES.map(([, ,length,perSystem])=>[length,perSystem*4]));
    expect(rows[0]).toMatchObject({lengths:[3228,3228,3228,3228]});
  });
  it("preserves existing manual glass rows until explicit refill",()=>{
    const manual=normalizeGlassOrder({lines:[{widthMm:111,heightMm:222,quantity:3}]});
    expect(applyQuoteToGlassOrder(manual,{items:[sample]},{cutAllowanceMm:20}).lines).toEqual(manual.lines);
    expect(applyQuoteToGlassOrder(manual,{items:[sample]},{cutAllowanceMm:20},{fillLines:true}).lines).toHaveLength(2);
  });
});
