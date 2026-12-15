export type PricedItem = { widthCm?: number | string; heightCm?: number | string; quantity?: number | string; unitPrice?: number | string };

/** Quote totals (area in m², amounts in TL, each line rounded). Extracted unchanged from App.tsx. */
export function calcQuoteTotals(items: PricedItem[], discount: number | string = 0, vat = false, vatRate: number | string = 20) {
  const totalArea = items.reduce((a, it) => a + (Number(it.widthCm) * Number(it.heightCm) * Number(it.quantity || 1)) / 10000, 0);
  const subtotal = items.reduce((a, it) => a + Math.round(((Number(it.widthCm) * Number(it.heightCm) * Number(it.quantity || 1)) / 10000) * Number(it.unitPrice || 0)), 0);
  const discountAmount = Math.round(subtotal * Number(discount || 0) / 100);
  const taxable = Math.max(0, subtotal - discountAmount);
  const vatAmount = vat ? Math.round(taxable * Number(vatRate || 20) / 100) : 0;
  return { totalArea, subtotal, discountAmount, vatAmount, grandTotal: taxable + vatAmount };
}
