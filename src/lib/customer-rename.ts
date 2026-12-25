// Müşteri adı değişince teklif, tahsilat ve cam siparişi aynı cariye bağlı kalsın.

const fold = (value: unknown) => String(value || "").trim().toLocaleLowerCase("tr");

export function renameCustomerRecords<
  Q extends { customerName?: unknown; customerPhone?: unknown },
  F extends { customerId?: unknown; customerName?: unknown },
  G extends { customerId?: unknown; customerName?: unknown; customerPhone?: unknown },
>(input: {
  customerId?: unknown;
  oldName: unknown;
  nextName: unknown;
  nextPhone?: unknown;
  quotes: Q[];
  financeEntries: F[];
  glassOrders: G[];
}) {
  const oldKey = fold(input.oldName);
  const nextName = String(input.nextName || "").trim();
  const customerId = String(input.customerId || "");
  const nextPhone = input.nextPhone == null ? undefined : String(input.nextPhone);
  const matchesName = (value: unknown) => fold(value) === oldKey;
  const matchesId = (value: unknown) => Boolean(customerId) && String(value || "") === customerId;

  return {
    quotes: (input.quotes || []).map((quote) => matchesName(quote.customerName)
      ? { ...quote, customerName: nextName, customerPhone: nextPhone || quote.customerPhone }
      : quote),
    financeEntries: (input.financeEntries || []).map((entry) => (matchesId(entry.customerId) || matchesName(entry.customerName))
      ? { ...entry, customerName: nextName, customerId: customerId || entry.customerId }
      : entry),
    glassOrders: (input.glassOrders || []).map((order) => (matchesId(order.customerId) || matchesName(order.customerName))
      ? { ...order, customerName: nextName, customerPhone: nextPhone || order.customerPhone, customerId: customerId || order.customerId }
      : order),
  };
}
