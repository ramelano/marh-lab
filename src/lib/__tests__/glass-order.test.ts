import { describe, expect, it } from "vitest";
import {
  calcGlassM2,
  calcGlassOrderCost,
  duplicateGlassOrder,
  emptyGlassLine,
  formatGlassWhatsApp,
  jobGlassProfit,
  matchSupplierPrice,
  nextGlassOrderCode,
  orderBalance,
  parseBulkMeasures,
  paymentStatusOf,
  starterSupplierPrices,
  summarizeGlassLines,
  supplierPayableTotal,
  type GlassOrder,
} from "../glass-order";

const prices = starterSupplierPrices("2026-12-24T00:00:00.000Z");

function sampleOrder(partial: Partial<GlassOrder> = {}): GlassOrder {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    orderCode: "CAM00001",
    jobName: "Demo iş",
    customerId: "",
    customerName: "Demo Müşteri",
    customerPhone: "",
    customerAddress: "",
    projectTitle: "Katlanır Cam Balkon",
    quoteId: "",
    quoteCode: "PRJ00101",
    deliveryDate: "2026-12-30",
    orderStatus: "ordered",
    unitPriceOverride: null,
    vatEnabled: false,
    vatRate: 20,
    salePrice: 25000,
    lines: [emptyGlassLine({ id: "l1", widthMm: 2794, heightMm: 822, quantity: 2, glassColor: "Şeffaf", glassFeature: "8mm Temperli" })],
    notes: "",
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    ...partial,
  };
}

describe("cam m²", () => {
  it("EN/BOY mm değerlerini 2 haneye yuvarlar", () => {
    expect(calcGlassM2(2794, 822, 2)).toBe(4.59);
    expect(calcGlassM2(1000, 1000, 1)).toBe(1);
    expect(calcGlassM2(0, 822, 2)).toBe(0);
  });

  it("satır toplam adet ve m² üretir", () => {
    const summary = summarizeGlassLines([
      emptyGlassLine({ widthMm: 1000, heightMm: 1000, quantity: 2 }),
      emptyGlassLine({ widthMm: 500, heightMm: 500, quantity: 1 }),
    ]);
    expect(summary.totalQty).toBe(3);
    expect(summary.totalM2).toBe(2.25);
  });
});

describe("toplu ölçü yapıştırma", () => {
  it("boşluk, x ve çarpı ayraçlarını okur", () => {
    expect(parseBulkMeasures("2794 822 2\n2794x822x2\n1500×900")).toEqual([
      { widthMm: 2794, heightMm: 822, quantity: 2 },
      { widthMm: 2794, heightMm: 822, quantity: 2 },
      { widthMm: 1500, heightMm: 900, quantity: 1 },
    ]);
  });

  it("geçersiz satırları atlar", () => {
    expect(parseBulkMeasures("merhaba\n12\n\n800 600 3")).toEqual([{ widthMm: 800, heightMm: 600, quantity: 3 }]);
  });
});

describe("camcı maliyet ve borç", () => {
  it("fiyat listesinden m² birim fiyat seçer ve KDV ekler", () => {
    const order = sampleOrder({ vatEnabled: true, vatRate: 20 });
    const cost = calcGlassOrderCost(order, prices);
    expect(cost.totalM2).toBe(4.59);
    expect(cost.unitPrice).toBe(850);
    expect(cost.subtotal).toBe(Math.round(4.59 * 850));
    expect(cost.vatAmount).toBe(Math.round(cost.subtotal * 0.2));
    expect(cost.payable).toBe(cost.subtotal + cost.vatAmount);
  });

  it("elle girilen birim fiyatı listedekinin yerine kullanır", () => {
    const cost = calcGlassOrderCost(sampleOrder({ unitPriceOverride: 900 }), prices);
    expect(cost.unitPrice).toBe(900);
    expect(cost.subtotal).toBe(Math.round(4.59 * 900));
  });

  it("kısmi ödemede bakiyeyi ve durumu hesaplar", () => {
    const order = sampleOrder();
    const payable = calcGlassOrderCost(order, prices).payable;
    const payments = [{ id: "p1", orderId: order.id, amount: 1000, paidAt: "2026-12-24", method: "Nakit", note: "" }];
    const balance = orderBalance(order, prices, payments);
    expect(balance.paid).toBe(1000);
    expect(balance.remaining).toBe(payable - 1000);
    expect(balance.paymentStatus).toBe("partial");
    expect(paymentStatusOf(payable, 0)).toBe("unpaid");
    expect(paymentStatusOf(payable, payable)).toBe("paid");
  });

  it("taslak siparişleri tedarikçi bakiyesine katmaz", () => {
    const ordered = sampleOrder();
    const draft = sampleOrder({ id: "22222222-2222-4222-8222-222222222222", orderStatus: "draft" });
    const total = supplierPayableTotal([ordered, draft], prices, []);
    expect(total).toBe(calcGlassOrderCost(ordered, prices).payable);
  });

  it("iş bazlı net kâr ve marj üretir", () => {
    const profit = jobGlassProfit(sampleOrder({ salePrice: 10000 }), prices);
    expect(profit.sale).toBe(10000);
    expect(profit.net).toBe(10000 - profit.cost);
    expect(profit.marginPct).toBeGreaterThan(0);
  });
});

describe("sipariş yardımcıları", () => {
  it("renk ve özelliğe göre fiyat eşler", () => {
    expect(matchSupplierPrice(prices, "Bronz", "8mm Temperli")?.pricePerM2).toBe(980);
  });

  it("siparişi yeni kodla çoğaltır", () => {
    const copy = duplicateGlassOrder(sampleOrder(), [sampleOrder()]);
    expect(copy.orderCode).toBe("CAM00002");
    expect(copy.orderStatus).toBe("draft");
    expect(copy.lines).toHaveLength(1);
    expect(copy.id).not.toBe(sampleOrder().id);
  });

  it("WhatsApp özetinde ölçü ve toplam m² bulunur", () => {
    const text = formatGlassWhatsApp(sampleOrder(), prices, "Örnek Yapı");
    expect(text).toContain("CAM SİPARİŞİ");
    expect(text).toContain("2794 × 822");
    expect(text).toContain("Demo Müşteri");
    expect(text).toContain("4.59 m²");
  });

  it("sonraki cam sipariş kodunu üretir", () => {
    expect(nextGlassOrderCode([{ orderCode: "CAM00007" }])).toBe("CAM00008");
  });
});
