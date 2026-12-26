import { describe, expect, it } from "vitest";
import { salaryOverview, liabilityOverview, dueItems, type FinanceParty, type FinanceBill, type FinanceEntry } from "../model";
const party:FinanceParty={id:"p",name:"Test personel",kind:"other",openingBalance:0};
const bills:FinanceBill[]=[{id:"b1",partyId:"p",date:"2026-11-30",amount:10000,category:"Maaş"},{id:"b2",partyId:"p",date:"2026-12-01",amount:12000,category:"Maaş",dueDate:"2026-12-31"},{id:"b3",partyId:"p",date:"2026-12-02",amount:999,category:"Maaş",isDeleted:true}];
const entries:FinanceEntry[]=[{id:"e1",kind:"expense",date:"2026-12-02",partyId:"p",amount:13000,category:"Maaş"},{id:"e2",kind:"expense",date:"2026-12-03",partyId:"p",amount:1000,category:"Maaş",dueDate:"2027-01-01",isClosed:false}];
describe("salary and liability visibility",()=>{
 it("tracks partial salaries FIFO and separates pledged from actual payment",()=>{
   const s=salaryOverview([party],bills,entries,"2026-12");
   expect(s.accruedThisMonth).toBe(12000);expect(s.paidThisMonth).toBe(13000);expect(s.outstanding).toBe(8000);expect(s.rows.map(r=>r.remaining)).toEqual([8000,0]);
 });
 it("does not mix glass/cari totals or count bill due twice",()=>{
   const dues=dueItems([],entries,"2026-12-26",[],{parties:[party],bills});
   expect(liabilityOverview([party],bills,entries,dues,20000)).toEqual({partyDebt:8000,glassDebt:20000,otherDue:1000});
 });
});
