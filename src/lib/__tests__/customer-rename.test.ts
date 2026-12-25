import { describe, expect, it } from "vitest";
import { renameCustomerRecords } from "../customer-rename";
import { shareResultFromError } from "../quote-pdf";

describe("customer rename propagation", () => {
  it("updates quotes, finance entries, and glass orders together", () => {
    const result = renameCustomerRecords({
      customerId: "c-1",
      oldName: "Demo Müşteri 1",
      nextName: "Demo Müşteri 1 Güncel",
      nextPhone: "+90 500 000 00 00",
      quotes: [{ customerName: "Demo Müşteri 1", customerPhone: "0500 000 00 00" }, { customerName: "Demo Müşteri 2" }],
      financeEntries: [{ customerId: "c-1", customerName: "Demo Müşteri 1" }, { customerName: "Demo Müşteri 2" }],
      glassOrders: [{ customerId: "c-1", customerName: "Demo Müşteri 1", customerPhone: "" }, { customerName: "Demo Müşteri 2" }],
    });
    expect(result.quotes[0].customerName).toBe("Demo Müşteri 1 Güncel");
    expect(result.quotes[1].customerName).toBe("Demo Müşteri 2");
    expect(result.financeEntries[0].customerName).toBe("Demo Müşteri 1 Güncel");
    expect(result.glassOrders[0].customerName).toBe("Demo Müşteri 1 Güncel");
    expect(result.glassOrders[0].customerPhone).toBe("+90 500 000 00 00");
  });
});

describe("pdf share cancellation", () => {
  it("treats AbortError as cancelled rather than shared", () => {
    expect(shareResultFromError({ name: "AbortError" })).toBe("cancelled");
    expect(shareResultFromError({ name: "NotAllowedError" })).toBe("failed");
  });
});
