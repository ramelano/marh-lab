import {describe,it,expect,vi} from "vitest";
import {manufacturingPages,manufacturingFilename,renderManufacturingJpegPages,generateManufacturingPdf} from "../manufacturing-form";
import {GIOSAFE_REFERENCE_ID} from "../giosafe-reference";
const item={ seriesId:"giosafe-giyotin",mechType:"giyotin",widthCm:325,heightCm:250,panels:3,quantity:4,glassType:"4+12+4",
 glassColor:"Şeffaf+Füme",aluminumColor:"Antrasit Gri",angleDeg:0,motorized:true,openingDirection:"Yukarı Açılır",glassReferenceId:GIOSAFE_REFERENCE_ID};
const quote={orderCode:"QA-001",projectTitle:"Örnek proje",items:[item]};
describe("manufacturing form",()=>{
 it("keeps reference measurements, positions, and the full 17-profile list on one A4 page",()=>{
   const [page]=manufacturingPages(quote,20);
   expect(page.reference).toBe(true);
   expect(page.profiles).toHaveLength(17);
   expect(page.profiles[0]).toEqual({code:"153-15-03-03",name:"Eğimli alt kasa",mm:3228,quantity:4});
   expect(page.rows.map(r=>[r.widthMm,r.heightMm,r.quantity])).toEqual([[3094,752,8],[3100,754,4]]);
   expect(manufacturingPages({...quote,items:[item,item]},20)).toHaveLength(2);
 });
 it("labels other geometry as unverified and blocks a stale selected reference",()=>{
   const [invalid]=manufacturingPages({...quote,items:[{...item,widthCm:326}]},20);
   expect(invalid.valid).toBe(false);
   expect(invalid.profiles).toEqual([]);
   expect(invalid.rows).toEqual([]);
   const [generic]=manufacturingPages({...quote,items:[{...item,widthCm:326,glassReferenceId:undefined}]},20);
   expect(generic.reference).toBe(false);
   expect(generic.profiles.every(r=>r.code==="—")).toBe(true);
   expect(manufacturingFilename("PRJ/42")).toBe("IMALAT_FORMU_PRJ_42.pdf");
 });
 it("keeps PRJ-817-style dimensions as estimates, never a manufacturer's profile code",()=>{
   const [page]=manufacturingPages({items:[{...item,widthCm:100,heightCm:200,quantity:1,glassReferenceId:undefined}]},20);
   expect(page.reference).toBe(false);
   expect(page.rows).toMatchObject([{widthMm:960,heightMm:647,quantity:3}]);
   expect(page.profiles.map(p=>[p.mm,p.quantity])).toEqual([[1000,2],[2000,2],[920,4],[1000,1]]);
   expect(page.profiles.every(p=>p.code==="—")).toBe(true);
 });
 it("runs the canvas document path with all labels inside the A4 page and no customer prices",async()=>{
   const labels:Array<{value:string,x:number,y:number}>=[];
   const ctx={fillRect:vi.fn(),fillText:(value:string,x:number,y:number)=>labels.push({value,x,y})};
   const canvas={width:0,height:0,getContext:()=>ctx,toBlob:(cb:(blob:Blob)=>void)=>cb(new Blob([new Uint8Array([255,216,255,217])]))};
   vi.stubGlobal("document",{createElement:()=>canvas});
   try {
     const fixture={...quote,customerName:"PRIVATE-TEST-CUSTOMER",salePrice:999999};
     const pages=await renderManufacturingJpegPages(fixture,"Örnek Firma",20);
     expect(pages).toHaveLength(1);
     expect(pages[0]).toMatchObject({width:1654,height:2339});
     expect(labels.some(label=>label.value==="153-15-04-29")).toBe(true);
     expect(labels.some(label=>label.value.includes("SOL / SAĞ"))).toBe(true);
     expect(labels.some(label=>label.value.includes("Onay")||label.value.includes("ONAY"))).toBe(true);
     expect(labels.every(label=>label.x>=0&&label.x<=1654&&label.y>=0&&label.y<=2339)).toBe(true);
     expect(labels.some(label=>label.value.includes("PRIVATE-TEST-CUSTOMER")||label.value.includes("999999"))).toBe(false);
     const third={...item,widthCm:280,heightCm:230,quantity:1,glassReferenceId:"giosafe-2800x2300-3-4+12+4-v1"};
     const [thirdPage]=manufacturingPages({items:[third]},20);
     expect(thirdPage.rows.map(r=>r.heightMm)).toEqual([686,685,687]);
     expect(thirdPage.profiles.map(p=>p.mm)).toEqual([2778,2770,2127,2126,1381,1381,1381,706,732,725,689,2611,2616,2616,2622,2622,2739]);
     labels.length=0;
     await renderManufacturingJpegPages({items:[third]},"Örnek Firma",20);
     expect(labels.every(label=>label.x>=0&&label.x<=1654&&label.y>=0&&label.y<=2339)).toBe(true);
     const file=await generateManufacturingPdf(fixture,"Örnek Firma",20);
     expect(file.name).toBe("IMALAT_FORMU_QA-001.pdf");
     expect((await file.text()).startsWith("%PDF-1.4")).toBe(true);
   } finally {vi.unstubAllGlobals();}
 });
});
