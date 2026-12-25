import {describe,it,expect,vi} from "vitest";
import {matchingDocumentReference,documentReferenceProfiles,documentPanelDetails,documentAccessoryRows} from "../document-reference";
import {buildGlassLinesFromQuoteItems,summarizeGlassLines} from "../glass-order";
import {referenceMaterialPlan,materialPreviewCost} from "../giosafe-materials";
import {manufacturingPages,renderManufacturingJpegPages} from "../manufacturing-form";
import {profileCutPlans,surmePanelRole} from "../system-opening";
const dimensions=[[300,250],[325,220],[280,230]];
const shared={quantity:1,angleDeg:0,glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",motorized:false};
const alya=dimensions.map(([widthCm,heightCm])=>({...shared,widthCm,heightCm,seriesId:"alya-katlanir",mechType:"katlanir",panels:5,glassType:"4+22+4",openingDirection:"Sola Toplanır",glassReferenceId:`alya-${widthCm*10}x${heightCm*10}-5-4+22+4-v1`}));
const slide=dimensions.map(([widthCm,heightCm])=>({...shared,widthCm,heightCm,seriesId:"slide-leon-surme",mechType:"surme",panels:3,glassType:"4+12+4",openingDirection:"Çift Yönlü Kayar",glassReferenceId:`slide-leon-${widthCm*10}x${heightCm*10}-3-4+12+4-v1`}));
describe("Alya and Slide Leon exact references",()=>{
 it("matches glass orders and raw-area material costs, not the discrepant printed rounded area",()=>{
  const a=buildGlassLinesFromQuoteItems(alya,{cutAllowanceMm:20});
  const s=buildGlassLinesFromQuoteItems(slide,{cutAllowanceMm:20});
  expect(a.map(x=>[x.widthMm,x.heightMm,x.quantity])).toEqual([[566,2325,5],[616,2025,5],[526,2125,5]]);
  expect(s.map(x=>[x.widthMm,x.heightMm,x.quantity])).toEqual([[938,2387,3],[1021,2087,3],[871,2187,3]]);
  expect(a.every(x=>x.glassFeature==="4+22+4 Isıcam Temper+Rodaj")).toBe(true);
  expect(summarizeGlassLines(a)).toMatchObject({totalQty:15,totalM2:18.41});
  expect(summarizeGlassLines(s)).toMatchObject({totalQty:9,totalM2:18.82});
  const ap=referenceMaterialPlan(alya,{kerfMm:3,cutAllowanceMm:20})!;
  const sp=referenceMaterialPlan(slide,{kerfMm:3,cutAllowanceMm:20})!;
  expect(ap.glassM2).toBeCloseTo(18.4055,6);expect(sp.glassM2).toBeCloseTo(18.82413,6);
  expect(materialPreviewCost(ap,2100,450).glass).toBe(38651.55);
  expect(materialPreviewCost(sp,1950,450).glass).toBe(36707.05);
  expect(ap.exteriorM2).toBeCloseTo(21.09);expect(sp.exteriorM2).toBeCloseTo(21.09);
  expect(ap.bars).toBe(23);expect(sp.bars).toBe(22);
  expect(Math.abs(ap.purchaseKg-98.42)).toBeLessThan(.03);
  expect(Math.abs(sp.purchaseKg-150.25)).toBeLessThan(.03);
 });
 it("preserves decimal profiles, separate bases, A/B caps and accessory counts",()=>{
  expect(alya.map(x=>documentReferenceProfiles(x).map(p=>p[2]))).toEqual([[545.2,3000,2386,2370,2370,2370],[595.2,3250,2086,2070,2070,2070],[505.2,2800,2186,2170,2170,2170]]);
  expect(documentPanelDetails(alya[0]).map(p=>[p.left,p.right])).toEqual([["B","A"],["A","A"],["A","A"],["A","A"],["A","B"]]);
  expect(slide.map(x=>documentReferenceProfiles(x).map(p=>p[2]))).toEqual([[2970,2970,2466,2381,914.5,914.5,2381,2415],[3220,3220,2166,2081,997.9,997.9,2081,2115],[2770,2770,2266,2181,847.9,847.9,2181,2215]]);
  expect(documentAccessoryRows(slide[0])[0]).toMatchObject({mm:914,quantity:6});
  expect(documentAccessoryRows(alya[0]).find(a=>a.name==="Düz teker")?.quantity).toBe(8);
  expect(profileCutPlans(slide[1]).find(p=>p.name.includes("alt baza"))?.lengths).toEqual([997.9,997.9,997.9]);
  expect(surmePanelRole("Çift Yönlü Kayar",1,3)).toEqual({fixed:false,slide:"both"});
 });
 it("does not transfer mismatched geometry/configuration or reuse another series reference",()=>{
  for(const bad of [{...alya[0],panels:4},{...alya[0],openingDirection:"Sağa Toplanır"},{...slide[0],angleDeg:90},{...slide[0],widthCm:301},{...slide[0],glassType:"4+22+4"}]){
    expect(matchingDocumentReference(bad)).toBeUndefined();expect(buildGlassLinesFromQuoteItems([bad],{cutAllowanceMm:20})).toEqual([]);
  }
  expect(buildGlassLinesFromQuoteItems([{...alya[0],glassReferenceId:slide[0].glassReferenceId}],{cutAllowanceMm:20})).toEqual([]);
 });
 it("renders accessory and cap details without exceeding A4",async()=>{
  const labels:Array<{value:string;x:number;y:number}>=[];
  const ctx={fillRect:vi.fn(),fillText:(value:string,x:number,y:number)=>labels.push({value,x,y})};
  const canvas={width:0,height:0,getContext:()=>ctx,toBlob:(cb:(blob:Blob)=>void)=>cb(new Blob([new Uint8Array([255,216,255,217])]))};
  vi.stubGlobal("document",{createElement:()=>canvas});
  try{
   expect(manufacturingPages({items:[alya[0],slide[0]]},20).map(p=>p.profiles.length)).toEqual([6,8]);
   await renderManufacturingJpegPages({items:[alya[0],slide[0]]},"Test",20);
   expect(labels.some(l=>l.value.includes("Sol: B"))).toBe(true);
   expect(labels.some(l=>l.value.includes("545,2"))).toBe(true);
   expect(labels.some(l=>l.value.includes("Air Stop"))).toBe(true);
   expect(labels.every(l=>l.x>=0&&l.x<=1654&&l.y>=0&&l.y<=2339)).toBe(true);
  }finally{vi.unstubAllGlobals();}
 });
});
