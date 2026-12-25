import { describe, expect, it } from "vitest";
import { containsPriceLeak, formatCustomerQuoteWhatsApp, formatSiteQuoteWhatsApp } from "../site-output";
import { packQuoteItemsForCloud, readQuoteDeliveryDate, unpackQuoteDeliveryDate } from "../quote-schedule";

const quote = {
  orderCode: "PRJ-101",
  customerName: "Demo Müşteri",
  customerPhone: "05550001122",
  customerAddress: "Örnek Mah. Demo Cad. No:1",
  projectTitle: "Katlanır Cam Balkon",
  deliveryDate: "2026-12-28",
  items: [{ facadeName: "1. Ön Balkon", seriesName: "Alya Katlanır", widthCm: 200, heightCm: 180, quantity: 1, panels: 4, glassColor: "Füme", glassType: "8mm", holeNote: "Menfez" }],
};

describe("site output", () => {
  it("keeps technical data and strips every price from the workshop WhatsApp text", () => {
    const text = formatSiteQuoteWhatsApp(quote, "Örnek Yapı");
    expect(text).toContain("ŞANTİYE / ÜRETİM ÇIKTISI");
    expect(text).toContain("Demo Müşteri");
    expect(text).toContain("2000×1800 mm");
    expect(text).toContain("Füme 8mm");
    expect(text).toContain("Menfez");
    expect(containsPriceLeak(text)).toBe(false);
    expect(text).not.toMatch(/₺/);
  });

  it("keeps the priced customer summary for the sales flow", () => {
    const text = formatCustomerQuoteWhatsApp(quote, "Örnek Yapı", 18500, false, 3.6);
    expect(text).toContain("FİYAT TEKLİFİ");
    expect(text).toContain("₺");
  });
});

describe("quote delivery packing", () => {
  it("stores the date inside existing items JSON and reads it back", () => {
    const packed = packQuoteItemsForCloud(quote.items, "2026-12-28");
    expect(readQuoteDeliveryDate({ items: packed })).toBe("2026-12-28");
    const unpacked = unpackQuoteDeliveryDate({ items: packed });
    expect(unpacked.deliveryDate).toBe("2026-12-28");
    expect((unpacked.items[0] as { _deliveryDate?: string })._deliveryDate).toBeUndefined();
  });
});
