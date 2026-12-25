import { quoteItemFieldErrors } from "./form-validation";
import { normalizeIsoDate, readQuoteDeliveryDate } from "./quote-schedule";
import { toIsoDate } from "./plans";
export type QuoteItem = Record<string, any>;
export type QuoteRecord = Record<string, any>;
export const PRODUCTION_STAGES = ["Ölçü / Keşif", "Cam Siparişi", "Üretimde", "Montajda", "Teslim Edildi"] as const;
export function quoteItemsForSave(basket: QuoteItem[], current: QuoteItem, editingItemId?: string | null): QuoteItem[] {
  if (!basket.length) return [{ ...current }];
  return basket.map(item => editingItemId && item.id === editingItemId ? { ...current, id: item.id } : { ...item });
}
export function validQuoteItems(items: QuoteItem[]) {
  return items.length > 0 && items.every(item => quoteItemFieldErrors(item).length === 0);
}
export function preserveQuoteState(existing: QuoteRecord | undefined, fields: QuoteRecord, status: string): QuoteRecord {
  return {
    ...existing, ...fields, status,
    date: existing?.date || fields.date,
    productionStage: existing?.productionStage || "Üretimde",
    deliveryDate: existing ? readQuoteDeliveryDate(existing) : normalizeIsoDate(fields.deliveryDate),
  };
}
const REVISION_LIMIT = 12;
const REVISION_FIELDS = ["orderCode","projectTitle","customerName","customerPhone","customerAddress","vatIncluded","vatRate","showValidity","validityDays","discountPercent","terms","items","siteCity","travelCost","teamSize","workDays"] as const;
export function quoteContent(q: QuoteRecord) {
  return Object.fromEntries(REVISION_FIELDS.map(k => [k, q[k]]));
}
export function withQuoteRevision(existing: QuoteRecord | undefined, next: QuoteRecord, now = new Date().toISOString()): QuoteRecord {
  if (!existing) return { ...next, revision: 1, revisions: [] };
  const previous = Array.isArray(existing.revisions) ? existing.revisions.slice(0, REVISION_LIMIT - 1) : [];
  if (JSON.stringify(quoteContent(existing)) === JSON.stringify(quoteContent(next))) return { ...next, revision: Number(existing.revision) || 1, revisions: previous };
  const revision = Number(existing.revision) || 1;
  return { ...next, revision: revision + 1, revisions: [{ number: revision, at: now, snapshot: quoteContent(existing) }, ...previous] };
}
// Quote metadata is stored alongside existing item JSON, not an extra item/column.
const META = "_marhlabQuoteMeta";
export function packWorkflowMeta(items: unknown[], q: QuoteRecord) {
  const copy = items.map(i => i && typeof i === "object" ? { ...i } as QuoteItem : i);
  if (copy.length && typeof copy[0] === "object" && copy[0]) {
    (copy[0] as QuoteItem)[META] = {
      revision: Number(q.revision) || 1,
      revisions: Array.isArray(q.revisions) ? q.revisions.slice(0, REVISION_LIMIT) : [],
      customerName: q.customerName, customerPhone: q.customerPhone, customerAddress: q.customerAddress,
      vatRate: q.vatRate, showValidity: q.showValidity, date: q.date,
    };
  }
  return copy;
}
export function unpackWorkflowMeta<T extends QuoteRecord>(quote: T): T {
  const items = Array.isArray(quote.items) ? quote.items : [];
  const meta = items[0]?.[META];
  if (!meta || typeof meta !== "object") return quote;
  const clean = items.map((i: QuoteItem) => { const copy = { ...i }; delete copy[META]; return copy; });
  return { ...quote, ...Object.fromEntries(["revision","revisions","customerName","customerPhone","customerAddress","vatRate","showValidity","date"].filter(k => meta[k] !== undefined).map(k => [k, meta[k]])), items: clean } as T;
}
export function quoteExpiry(q: QuoteRecord) {
  const iso = toIsoDate(q.date);
  if (!iso || q.showValidity === false || Number(q.validityDays) <= 0) return "";
  const date = new Date(iso + "T12:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + (Number(q.validityDays) || 7));
  return date.toISOString().slice(0,10);
}
export function projectActions(quotes: QuoteRecord[], today: string, soon: string) {
  return quotes.flatMap(q => {
    const due = readQuoteDeliveryDate(q), expiry = quoteExpiry(q);
    if (q.status === "approved" && q.productionStage !== "Teslim Edildi" && due && due <= soon)
      return [{ quote: q, date: due, title: due < today ? "Geciken montaj / teslim" : "Yaklaşan montaj / teslim", urgent: due < today, tab: "calendar" }];
    if (q.status === "pending" && expiry && expiry <= soon)
      return [{ quote: q, date: expiry, title: expiry < today ? "Geçerlilik süresi doldu" : "Teklif süresi yaklaşıyor", urgent: expiry < today, tab: "pending" }];
    return [];
  }).sort((a,b) => a.date.localeCompare(b.date));
}

// Studio never grants approval; editing an existing approved job retains its status.
export function quoteStatusOnSave(existing?: QuoteRecord): "pending" | "approved" {
  return existing?.status === "approved" ? "approved" : "pending";
}
export function quoteInFormsFilter(quote: QuoteRecord, status: "all" | "pending" | "approved"): boolean {
  return (quote.status === "pending" || quote.status === "approved") && (status === "all" || quote.status === status);
}
export function formsDocumentAccess(quote: QuoteRecord, hasGlassOrder: boolean, manufacturingEnabled: boolean) {
  const approved = quote.status === "approved";
  return { customer: true, glass: approved || hasGlassOrder, manufacturing: approved && manufacturingEnabled };
}
