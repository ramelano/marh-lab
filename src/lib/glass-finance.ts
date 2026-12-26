// A new payment may explicitly opt into the cash ledger. Keep the source in the
// existing synced glass payment record rather than writing two independent rows.
import type { FinanceEntry } from "../finance/model";
import type { GlassOrder, GlassOrderPayment } from "./glass-order";
const PREFIX = "marhlab:cash-account:v1:";
export function glassPaymentAccountNote(accountId: string) {
  return accountId ? PREFIX + accountId : "";
}
export function glassPaymentAccountId(payment: GlassOrderPayment) {
  return payment.note.startsWith(PREFIX) ? payment.note.slice(PREFIX.length) : "";
}
export function linkedGlassFinanceEntries(orders: GlassOrder[], payments: GlassOrderPayment[], entries: FinanceEntry[]): FinanceEntry[] {
  const seen = new Set(entries.map(e => e.id));
  const projected: FinanceEntry[] = [];
  for (const p of payments) {
    const accountId = glassPaymentAccountId(p);
    if (!accountId || p.isDeleted || !(p.amount > 0) || seen.has(p.id)) continue;
    seen.add(p.id);
    const order = orders.find(o => o.id === p.orderId);
    projected.push({ id: p.id, kind: "expense", amount: p.amount, date: p.paidAt,
      accountId, paymentMethod: p.method, category: "Camcı ödemesi", customerName: "Camcı",
      description: (order?.orderCode || "Cam siparişi") + " · Camcı ödemesi", updatedAt: p.updatedAt });
  }
  return projected;
}
