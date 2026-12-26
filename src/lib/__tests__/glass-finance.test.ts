import {describe,it,expect} from "vitest";
import {glassPaymentAccountNote,linkedGlassFinanceEntries} from "../glass-finance";
import {normalizeGlassOrder,supplierPayableTotal,type GlassOrderPayment} from "../glass-order";
import {accountBalances} from "../../finance/model";
import {noticeTone} from "../notifications";
import {computeWorkshopStats} from "../workshop-stats";
const order=normalizeGlassOrder({id:"g",orderCode:"CAM1",orderStatus:"ordered",unitPriceOverride:1000,lines:[{id:"l",widthMm:2000,heightMm:2000,quantity:1}],createdAt:"2026-12-26"});
const pay:GlassOrderPayment={id:"p",orderId:"g",amount:1000,paidAt:"2026-12-26",method:"Nakit",note:glassPaymentAccountNote("cash")};
describe("single-source glass finance",()=>{
 it("draft has no debt; actual order and payment reduce debt and cash exactly once",()=>{
  expect(supplierPayableTotal([{...order,orderStatus:"draft"}],[],[])).toBe(0);
  expect(supplierPayableTotal([order],[],[])).toBe(4000);
  expect(supplierPayableTotal([order],[],[pay])).toBe(3000);
  const ledger=linkedGlassFinanceEntries([order],[pay,pay],[]);
  expect(ledger).toHaveLength(1);
  expect(accountBalances([{id:"cash",name:"Kasa",type:"cash",openingBalance:5000,sortOrder:0}],ledger,[],"cash").total).toBe(4000);
  expect(linkedGlassFinanceEntries([order],[pay],ledger)).toEqual([]);
 });
 it("does not backfill old payments or deleted payments",()=>{
  expect(linkedGlassFinanceEntries([order],[{...pay,note:""},{...pay,isDeleted:true}],[])).toEqual([]);
  expect(supplierPayableTotal([order],[],[{...pay,isDeleted:true}])).toBe(4000);
 });
 it("does not count linked cash payment as another workshop cost",()=>{
  const stats=computeWorkshopStats({quotes:[],entries:linkedGlassFinanceEntries([order],[pay],[]),glassOrders:[order],glassPrices:[],glassPayments:[pay],period:"all"});
  expect(stats.expenses).toBe(0);expect(stats.glassCost).toBe(4000);
 });
});
describe("notification tone",()=>{it("detects blocked actions and success",()=>{
 expect(noticeTone("Önce üretim ölçülerini onaylayın.")).toBe("warning");
 expect(noticeTone("Tarih seçin.")).toBe("warning");
 expect(noticeTone("Camcı ödemesi kaydedildi.")).toBe("success");
 expect(noticeTone("PDF hazır.")).toBe("info");
});});
