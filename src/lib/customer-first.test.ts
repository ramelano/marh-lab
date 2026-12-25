import {describe,it,expect} from "vitest";
import {resolveQuoteCustomer, customerNameCollision,mergeContactAddress} from "./customer-identity";
import {quoteItemsForSave,validQuoteItems,withQuoteRevision,preserveQuoteState,packWorkflowMeta,unpackWorkflowMeta,projectActions,quoteExpiry} from "./quote-workflow";
import {readQuoteDraft,saveQuoteDraft,removeQuoteDraft} from "./quote-draft";
import {calcQuoteTotals} from "./pricing";

const customers=[{id:"a",name:"Ayşe Yılmaz",phone:"05321234567",addresses:["Meram"],address:"Meram"}];
const item={id:"i1",widthCm:420,heightCm:220,quantity:1,unitPrice:12000,panels:3};
describe("customer-first workflows",()=>{
  it("prevents same-name overwrite when the phone differs",()=>expect(resolveQuoteCustomer(customers,{name:" AYŞE  YILMAZ ",phone:"05329999999"})).toHaveProperty("error"));
  it("requires explicit selection when the identity is ambiguous",()=>expect(resolveQuoteCustomer(customers,{name:"Ayşe Yılmaz",phone:""})).toHaveProperty("error"));
  it("recognizes normalized phone and selected existing customer",()=>{
    expect(resolveQuoteCustomer(customers,{name:"ayşe yılmaz",phone:"+90 532 123 45 67"})).toMatchObject({match:{id:"a"},name:"Ayşe Yılmaz"});
    expect(resolveQuoteCustomer(customers,{name:"Ayşe Yılmaz",phone:"",selectedId:"a"})).toMatchObject({match:{id:"a"},phone:"05321234567"});
  });
  it("enforces unique names for legacy associations and preserves addresses",()=>{
    expect(customerNameCollision(customers,"AYŞE YILMAZ","b")?.id).toBe("a");
    expect(customerNameCollision(customers,"AYŞE YILMAZ","a")).toBeUndefined();
    expect(mergeContactAddress(customers[0],"05329999999","Selçuklu")).toMatchObject({phone:"05321234567",addresses:["Meram","Selçuklu"],address:"Meram"});
  });
  it("edits the selected line without adding a second copy or changing its identity",()=>{
    const changed={...item,id:"draft",widthCm:500};
    const items=quoteItemsForSave([item],changed,"i1");
    expect(items).toEqual([{...changed,id:"i1"}]);
    expect(calcQuoteTotals(items,10,true).grandTotal).toBe(142560);
    expect(quoteItemsForSave([item],changed,null)).toEqual([item]);
    expect(validQuoteItems(items)).toBe(true);
    expect(validQuoteItems([{...item,heightCm:0}])).toBe(false);
  });
  it("keeps production and delivery state when editing an approved quote",()=>{
    const q={id:"q1",date:"10.12.2026",status:"approved",productionStage:"Montajda",deliveryDate:"2026-12-30"};
    expect(preserveQuoteState(q,{date:"25.12.2026",items:[item]},"approved")).toMatchObject(q);
  });
  it("tracks real quote changes, retains original snapshot and round-trips item metadata",()=>{
    const first=withQuoteRevision(undefined,{date:"25.12.2026",customerName:"Ayşe",customerAddress:"Meram",vatRate:20,items:[item]});
    const updated=withQuoteRevision(first,{...first,customerAddress:"Selçuklu",items:[{...item,quantity:2}]},"2026-12-25T00:00:00Z");
    expect(updated.revision).toBe(2);
    expect(updated.revisions[0].snapshot).toMatchObject({customerAddress:"Meram",items:[item]});
    const roundTrip=unpackWorkflowMeta({...updated,items:packWorkflowMeta(updated.items,updated),customerAddress:"Başka"});
    expect(roundTrip).toEqual(updated);
    expect(withQuoteRevision(updated,updated).revision).toBe(2);
  });
  it("keeps local drafts separate per firm and handles disabled storage",()=>{
    const map=new Map<string,string>();
    const storage={getItem:(k:string)=>map.get(k)||null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k)}};
    expect(saveQuoteDraft(storage,"firma-a",{customerName:"Ayşe",basketItems:[item]})).toBe(true);
    expect(readQuoteDraft(storage,"firma-b")).toBeNull();
    expect(readQuoteDraft(storage,"FIRMA-A")?.values.basketItems).toEqual([item]);
    expect(removeQuoteDraft(storage,"firma-a")).toBe(true);
    expect(readQuoteDraft(storage,"firma-a")).toBeNull();
    expect(saveQuoteDraft({...storage,setItem:()=>{throw new Error("quota")}},"firma-a",{})).toBe(false);
  });
  it("highlights overdue delivery and expiring pending offers, not delivered work",()=>{
    const pending={id:"p",date:"10.12.2026",validityDays:7,status:"pending",showValidity:true};
    expect(quoteExpiry(pending)).toBe("2026-12-17");
    expect(projectActions([pending,{status:"approved",productionStage:"Montajda",deliveryDate:"2026-12-20"},{status:"approved",productionStage:"Teslim Edildi",deliveryDate:"2026-12-18"}],"2026-12-25","2027-01-01").map(a=>a.urgent)).toEqual([true,true]);
  });
});
