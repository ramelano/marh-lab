// Teklif teslim/montaj tarihi: mevcut quotes.items JSON alanında saklanır; yeni kolon gerekmez.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PACK_KEY = "_deliveryDate";

export function normalizeIsoDate(value: unknown): string {
  const text = String(value ?? "").trim();
  if (ISO_DATE.test(text)) return text;
  const dotted = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (dotted) {
    const day = dotted[1].padStart(2, "0");
    const month = dotted[2].padStart(2, "0");
    return `${dotted[3]}-${month}-${day}`;
  }
  return "";
}

export function readQuoteDeliveryDate(quote: { deliveryDate?: unknown; items?: unknown } | null | undefined): string {
  const direct = normalizeIsoDate(quote?.deliveryDate);
  if (direct) return direct;
  const items = Array.isArray(quote?.items) ? quote.items : [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const packed = normalizeIsoDate((item as Record<string, unknown>)[PACK_KEY] || (item as Record<string, unknown>).deliveryDate);
    if (packed) return packed;
  }
  return "";
}

export function stripPackedDeliveryDate<T>(items: T[]): T[] {
  return (Array.isArray(items) ? items : []).map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const copy = { ...(item as Record<string, unknown>) };
    delete copy[PACK_KEY];
    return copy as T;
  });
}

export function packQuoteItemsForCloud(items: unknown, deliveryDate: unknown): unknown[] {
  const list = Array.isArray(items) ? items.map((item) => (item && typeof item === "object" && !Array.isArray(item) ? { ...(item as Record<string, unknown>) } : item)) : [];
  const date = normalizeIsoDate(deliveryDate);
  if (!date) {
    return list.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return item;
      const copy = { ...(item as Record<string, unknown>) };
      delete copy[PACK_KEY];
      return copy;
    });
  }
  if (!list.length) return [{ [PACK_KEY]: date }];
  const first = list[0] && typeof list[0] === "object" && !Array.isArray(list[0]) ? { ...(list[0] as Record<string, unknown>) } : {};
  first[PACK_KEY] = date;
  return [first, ...list.slice(1)];
}

export function unpackQuoteDeliveryDate<T extends { items?: unknown; deliveryDate?: unknown }>(quote: T): T & { deliveryDate: string; items: unknown[] } {
  const items = stripPackedDeliveryDate(Array.isArray(quote.items) ? quote.items : []);
  return { ...quote, items, deliveryDate: readQuoteDeliveryDate({ ...quote, items: quote.items }) };
}

export function withQuoteDeliveryDate<T extends { items?: unknown; deliveryDate?: unknown }>(quote: T, deliveryDate: unknown): T & { deliveryDate: string } {
  return { ...quote, deliveryDate: normalizeIsoDate(deliveryDate) };
}
