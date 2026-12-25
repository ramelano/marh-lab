import {describe,it,expect} from "vitest";
import {referenceMaterialPlan,materialPreviewCost} from "../giosafe-materials";

const common={seriesId:"giosafe-giyotin",mechType:"giyotin",panels:3,quantity:1,glassType:"4+12+4",glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır"};
const items=[
  {...common,widthCm:300,heightCm:250,glassReferenceId:"giosafe-3000x2500-3-4+12+4-v1"},
  {...common,widthCm:325,heightCm:220,glassReferenceId:"giosafe-3250x2200-3-4+12+4-v1"},
  {...common,widthCm:280,heightCm:230,glassReferenceId:"giosafe-2800x2300-3-4+12+4-v1"},
];
describe("Gio-Safe document material preview",()=>{
  it("matches the supplied net glass cost and aggregates matching profile codes across facades",()=>{
    const plan=referenceMaterialPlan(items,{kerfMm:3,cutAllowanceMm:20})!;
    expect(plan.glassM2).toBeCloseTo(17.933726,6);
    expect(plan.glassQty).toBe(9);
    expect(plan.exteriorM2).toBeCloseTo(21.09);
    expect(plan.bars).toBe(33);
    expect(plan.profiles.map(p=>[p.code.slice(-2),p.stockMm,p.bars])).toEqual([["03",7000,2],["04",7000,2],["05",7000,2],["06",7000,4],["07",7000,1],["08",7000,2],["09",7000,5],["10",7000,3],["11",6000,3],["12",7000,2],["13",7000,2],["14",7000,3],["29",7000,2]]);
    // Printed individual weights sum to 237.87 kg; printed aggregate rounds to 237.88 kg.
    expect(plan.purchaseKg).toBeCloseTo(237.87,2);
    expect(Math.abs(plan.purchaseKg-237.88)).toBeLessThan(0.02);
    expect(plan.netKg).toBeCloseTo(178.12,2);
    expect(materialPreviewCost(plan,1950,450)).toMatchObject({glass:34970.77,netAluminum:80153.13,purchaseAluminum:107041.50});
    expect(materialPreviewCost(plan,undefined,450).glass).toBe(null);
  });
  it("does not show partial or unsupported reference totals",()=>{
    expect(referenceMaterialPlan([])).toBeNull();
    expect(referenceMaterialPlan([...items,{...items[0],widthCm:301}])).toBeNull();
    expect(referenceMaterialPlan([{...items[0],quantity:1001}])).toBeNull();
  });
});
