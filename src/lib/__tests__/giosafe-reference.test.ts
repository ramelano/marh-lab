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

describe("three-facade WinNice document fixture",()=>{
  const items=[
    {...sample,widthCm:300,heightCm:250,quantity:1,glassReferenceId:"giosafe-3000x2500-3-4+12+4-v1",facadeName:"P1"},
    {...sample,widthCm:325,heightCm:220,quantity:1,glassReferenceId:"giosafe-3250x2200-3-4+12+4-v1",facadeName:"P2"},
    {...sample,widthCm:280,heightCm:230,quantity:1,glassReferenceId:"giosafe-2800x2300-3-4+12+4-v1",facadeName:"P3"},
  ];
  it("preserves all seven glass rows, asymmetric third facade, area and quantity",()=>{
    const lines=buildGlassLinesFromQuoteItems(items,{cutAllowanceMm:20});
    expect(lines.map(l=>[l.widthMm,l.heightMm,l.quantity])).toEqual([[2844,752,2],[2850,754,1],[3094,652,2],[3100,654,1],[2644,686,1],[2644,685,1],[2650,687,1]]);
    expect(summarizeGlassLines(lines)).toMatchObject({totalQty:9,totalM2:17.93});
    expect(items.reduce((a,i)=>a+i.widthCm*i.heightCm/10000,0)).toBeCloseTo(21.09);
    expect(21.09*13500).toBeCloseTo(284715);
    expect(lines.every(l=>l.glassFeature==="4+12+4 Isıcam Temper+Rodaj")).toBe(true);
  });
  it("reproduces every profile length and per-system count for all three facades",()=>{
    const expected=[
      [2978,2970,2327,2326,1514,1514,1514,772,798,792,756,2811,2816,2816,2822,2822,2939],
      [3228,3220,2027,2026,1314,1314,1314,672,698,692,656,3061,3066,3066,3072,3072,3189],
      [2778,2770,2127,2126,1381,1381,1381,706,732,725,689,2611,2616,2616,2622,2622,2739],
    ];
    items.forEach((item,i)=>{
      const plans=profileCutPlans(item);
      expect(plans.map(p=>p.lengths[0])).toEqual(expected[i]);
      expect(plans.map(p=>p.lengths.length)).toEqual([1,2,2,2,2,2,2,2,2,2,2,1,1,3,1,1,1]);
      expect(profileCutPlans({...item,quantity:2}).map(p=>p.lengths.length)).toEqual(plans.map(p=>2*p.lengths.length));
    });
  });
  it("rejects cross-selected and unobserved configurations",()=>{
    expect(buildGlassLinesFromQuoteItems([{...items[0],glassReferenceId:items[1].glassReferenceId}],{cutAllowanceMm:20})).toEqual([]);
    expect(buildGlassLinesFromQuoteItems([{...items[2],heightCm:231}],{cutAllowanceMm:20})).toEqual([]);
    expect(quoteGlassEstimates([{...items[2],heightCm:231,glassReferenceId:undefined}],20)[0].reference).toBe(false);
  });
});
