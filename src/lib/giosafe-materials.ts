import { documentReferenceProfiles, documentReferenceRows, documentStockMm, selectedDocumentReference, type ReferenceItem } from "./document-reference";
import { optimizeProfileCuts, type CutOptions } from "./cutting";

// Approximate densities inferred from the rounded weights of the supplied full-stock order.
// These are NOT manufacturer-certified catalogue weights.
const stockWeight: Record<string, readonly [bars:number, kg:number]> = {
  "153-15-03-03":[2,21.70], "153-15-03-04":[2,29.12], "153-15-03-05":[2,9.94],
  "153-15-03-06":[4,20.72], "153-15-03-07":[1,7.08], "153-15-03-08":[2,10.22],
  "153-15-03-09":[5,34.65], "153-15-03-10":[3,16.80], "153-15-03-11":[3,4.14],
  "153-15-03-12":[2,5.50], "153-15-03-13":[2,15.26], "153-15-03-14":[3,48.11],
  "153-15-04-29":[2,14.63],
  "153-11-03-01":[3,20.09],"153-11-03-07":[3,26.52],"153-14-03-01":[3,10.76],"153-14-03-02":[10,26.65],"153-14-03-05":[2,8.65],"153-14-03-06":[2,5.76],
  "153-17-03-01":[5,13.59],"153-17-03-03":[2,13.43],"153-17-03-04":[2,8.14],"153-17-03-05":[2,25.03],"153-17-03-06":[2,32.01],"153-17-03-07":[3,27.63],"153-17-03-08":[3,21.57],"153-17-03-09":[3,8.87],
};

/** Reference-only physical material preview; never modifies an order, cost ledger or stock. */
export function referenceMaterialPlan(items:ReferenceItem[], options:CutOptions={}) {
  if (!items.length || items.some(item=>!selectedDocumentReference(item) || !Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity)<1 || Number(item.quantity)>1000)) return null;
  const grouped=new Map<string,{code:string;stockMm:number;kgPerMm:number;pieces:number[]}>();
  let glassM2=0, glassQty=0, exteriorM2=0;
  for (const item of items) {
    const copies=Number(item.quantity);
    exteriorM2+=Number(item.widthCm)*Number(item.heightCm)*copies/10000;
    for (const row of documentReferenceRows(item)) {
      glassM2+=row.widthMm*row.heightMm*row.quantity/1e6;
      glassQty+=row.quantity;
    }
    for (const [code,,mm,perSystem] of documentReferenceProfiles(item)) {
      const stockMm=documentStockMm(code);
      const spec=stockWeight[code];
      if(!stockMm || !spec) return null;
      if(!grouped.has(code))grouped.set(code,{code,stockMm,kgPerMm:spec[1]/(spec[0]*stockMm),pieces:[]});
      const group=grouped.get(code)!;
      for(let n=0;n<perSystem*copies;n++)group.pieces.push(mm);
    }
  }
  const profiles=Array.from(grouped.values()).sort((a,b)=>a.code.localeCompare(b.code)).map(g=>{
    const plan=optimizeProfileCuts(g.pieces,{...options,stockLength:g.stockMm});
    return { code:g.code,stockMm:g.stockMm,parts:g.pieces.length,netKg:g.pieces.reduce((sum,mm)=>sum+mm,0)*g.kgPerMm,
      purchaseKg:plan.purchased*g.kgPerMm,bars:plan.bars.length,unplaced:plan.unplaced.length };
  });
  if(profiles.some(p=>p.unplaced))return null;
  return {glassM2,glassQty,exteriorM2,profiles,netKg:profiles.reduce((n,p)=>n+p.netKg,0),purchaseKg:profiles.reduce((n,p)=>n+p.purchaseKg,0),bars:profiles.reduce((n,p)=>n+p.bars,0)};
}

export function materialPreviewCost(plan:NonNullable<ReturnType<typeof referenceMaterialPlan>>, glassPrice:unknown, aluminumPrice:unknown) {
  const valid=(price:unknown)=>price!==null && price!==undefined && price!=="" && Number.isFinite(Number(price)) && Number(price)>=0;
  const money=(x:number)=>Math.round((x+Number.EPSILON)*100)/100;
  return {
    glass:valid(glassPrice)?money(plan.glassM2*Number(glassPrice)):null,
    netAluminum:valid(aluminumPrice)?money(plan.netKg*Number(aluminumPrice)):null,
    purchaseAluminum:valid(aluminumPrice)?money(plan.purchaseKg*Number(aluminumPrice)):null,
  };
}
