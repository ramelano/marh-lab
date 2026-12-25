import { selectedGioSafeReference, gioSafeReferenceRows } from "./giosafe-reference";
import { glassLineFieldErrors } from "./form-validation";
// Cam siparişi: ölçü, m², camcı alış maliyeti, borç bakiyesi ve paylaşım metni.
// Saf hesaplar; tarayıcı/Supabase bağımlılığı yok.

import { explainGlassCut } from "./cutting";
import { persistPhone, whatsappDigits } from "./phone";
import type { WorkshopSettings } from "./workshop-settings";

export type GlassOrderStatus = "draft" | "ordered" | "received";
export type GlassPaymentStatus = "unpaid" | "partial" | "paid";

export type GlassSupplierPrice = {
  id: string;
  specKey: string;
  label: string;
  glassColor: string;
  glassFeature: string;
  pricePerM2: number;
  isDeleted?: boolean;
  updatedAt?: string;
};

export type GlassOrderLine = {
  id: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  glassColor: string;
  glassFeature: string;
  holeNote: string;
  note: string;
};

export type QuoteGlassItem = {
  widthCm?: number | string;
  heightCm?: number | string;
  panels?: number | string;
  quantity?: number | string;
  glassColor?: string;
  glassType?: string;
  glassFeature?: string;
  glassShortLabel?: string;
  facadeName?: string;
  hole?: string;
  holeNote?: string;
  mechType?: string;
  seriesName?: string;
  seriesId?: string;
  glassReferenceId?: string;
  aluminumColor?: string;
  motorized?: boolean;
  openingDirection?: string;
  angleDeg?: number;
};

export type QuoteGlassSource = {
  id?: string;
  orderCode?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  projectTitle?: string;
  items?: QuoteGlassItem[];
  salePrice?: number;
};

export type GlassLineDefaultSpec = {
  glassColor?: string;
  glassFeature?: string;
  prices?: GlassSupplierPrice[];
};

export type GlassOrderPayment = {
  id: string;
  orderId: string;
  amount: number;
  paidAt: string;
  method: string;
  note: string;
  isDeleted?: boolean;
  updatedAt?: string;
};

export type GlassOrder = {
  id: string;
  orderCode: string;
  jobName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  projectTitle: string;
  quoteId: string;
  quoteCode: string;
  deliveryDate: string;
  orderStatus: GlassOrderStatus;
  unitPriceOverride: number | null;
  vatEnabled: boolean;
  vatRate: number;
  salePrice: number;
  lines: GlassOrderLine[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
};

export const GLASS_ORDER_STATUS_LABELS: Record<GlassOrderStatus, string> = {
  draft: "Taslak",
  ordered: "Sipariş Verildi",
  received: "Teslim Alındı",
};

export const GLASS_PAYMENT_STATUS_LABELS: Record<GlassPaymentStatus, string> = {
  unpaid: "Ödenmedi",
  partial: "Kısmi Ödendi",
  paid: "Ödendi",
};

export const GLASS_COLORS = ["Şeffaf", "Füme", "Şeffaf+Füme", "Füme+Füme", "Bronz", "Mavi", "Yeşil", "Buzlu"];
export const GLASS_FEATURES = [
  "8mm Temperli",
  "8mm Temperli + Rodaj",
  "10mm Temperli + Rodaj",
  "4+12+4 Isıcam",
  "4+12+4 Isıcam Temper+Rodaj",
  "4+16+4 Isıcam",
];

export const DEFAULT_GLASS_SUPPLIER_PRICES: Array<Omit<GlassSupplierPrice, "id">> = [
  { specKey: "seffaf-8mm-temperli", label: "Şeffaf 8mm Temperli", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 850 },
  { specKey: "fume-8mm-temperli", label: "Füme 8mm Temperli", glassColor: "Füme", glassFeature: "8mm Temperli", pricePerM2: 950 },
  { specKey: "bronz-8mm", label: "Bronz 8mm", glassColor: "Bronz", glassFeature: "8mm Temperli", pricePerM2: 980 },
  { specKey: "seffaf-10mm-rodaj", label: "Şeffaf 10mm Temperli + Rodaj", glassColor: "Şeffaf", glassFeature: "10mm Temperli + Rodaj", pricePerM2: 1100 },
  { specKey: "seffaf-fume-isicam", label: "Şeffaf+Füme 4+12+4 Isıcam", glassColor: "Şeffaf+Füme", glassFeature: "4+12+4 Isıcam", pricePerM2: 1750 },
  { specKey: "fume-fume-isicam-rodaj", label: "Füme+Füme 4+12+4 Isıcam Temper+Rodaj", glassColor: "Füme+Füme", glassFeature: "4+12+4 Isıcam Temper+Rodaj", pricePerM2: 1950 },
  { specKey: "seffaf-isicam-rodaj", label: "Şeffaf 4+12+4 Isıcam Temper+Rodaj", glassColor: "Şeffaf", glassFeature: "4+12+4 Isıcam Temper+Rodaj", pricePerM2: 1850 },
  { specKey: "seffaf-4164", label: "Şeffaf 4+16+4 Isıcam", glassColor: "Şeffaf", glassFeature: "4+16+4 Isıcam", pricePerM2: 2150 },
];

export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function calcGlassM2(widthMm: number, heightMm: number, quantity: number): number {
  const w = Math.max(0, Number(widthMm) || 0);
  const h = Math.max(0, Number(heightMm) || 0);
  const q = Math.max(0, Number(quantity) || 0);
  return round2((w / 1000) * (h / 1000) * q);
}

export function lineM2(line: Pick<GlassOrderLine, "widthMm" | "heightMm" | "quantity">): number {
  return calcGlassM2(line.widthMm, line.heightMm, line.quantity);
}

export function summarizeGlassLines(lines: GlassOrderLine[]) {
  const safe = Array.isArray(lines) ? lines : [];
  const totalQty = safe.reduce((sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0);
  const totalM2 = round2(safe.reduce((sum, line) => sum + lineM2(line), 0));
  return { totalQty, totalM2 };
}

const fold = (value: unknown) => String(value || "").trim().toLocaleLowerCase("tr");

export function specKeyOf(color: string, feature: string) {
  return `${fold(color)}|${fold(feature)}`;
}

export function matchSupplierPrice(prices: GlassSupplierPrice[], color: string, feature: string): GlassSupplierPrice | null {
  const live = (prices || []).filter((row) => row && !row.isDeleted);
  const key = specKeyOf(color, feature);
  const exact = live.find((row) => specKeyOf(row.glassColor, row.glassFeature) === key);
  if (exact) return exact;
  const byLabel = live.find((row) => fold(row.label) === fold(`${color} ${feature}`));
  if (byLabel) return byLabel;
  const colorOnly = live.find((row) => fold(row.glassColor) === fold(color) && fold(row.glassFeature).includes(fold(feature).slice(0, 4)));
  return colorOnly || live[0] || null;
}

export function resolveUnitPrice(order: Pick<GlassOrder, "unitPriceOverride" | "lines">, prices: GlassSupplierPrice[]): number {
  if (order.unitPriceOverride != null && Number.isFinite(Number(order.unitPriceOverride)) && Number(order.unitPriceOverride) >= 0) {
    return Number(order.unitPriceOverride);
  }
  const first = (order.lines || []).find((line) => lineM2(line) > 0) || (order.lines || [])[0];
  if (!first) return 0;
  return matchSupplierPrice(prices, first.glassColor, first.glassFeature)?.pricePerM2 || 0;
}

export function calcGlassOrderCost(order: Pick<GlassOrder, "lines" | "unitPriceOverride" | "vatEnabled" | "vatRate">, prices: GlassSupplierPrice[]) {
  const { totalQty, totalM2 } = summarizeGlassLines(order.lines || []);
  const unitPrice = resolveUnitPrice(order, prices);
  const subtotal = Math.round(totalM2 * unitPrice);
  const vatRate = Number.isFinite(Number(order.vatRate)) ? Number(order.vatRate) : 20;
  const vatAmount = order.vatEnabled ? Math.round(subtotal * vatRate / 100) : 0;
  return { totalQty, totalM2, unitPrice, subtotal, vatAmount, payable: subtotal + vatAmount };
}

export function paidAmount(payments: GlassOrderPayment[], orderId: string): number {
  return round2((payments || []).filter((row) => row && !row.isDeleted && row.orderId === orderId).reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0));
}

export function paymentStatusOf(payable: number, paid: number): GlassPaymentStatus {
  const due = Math.max(0, Number(payable) || 0);
  const got = Math.max(0, Number(paid) || 0);
  if (got <= 0) return "unpaid";
  if (got + 0.009 >= due) return "paid";
  return "partial";
}

export function orderBalance(order: GlassOrder, prices: GlassSupplierPrice[], payments: GlassOrderPayment[]) {
  const cost = calcGlassOrderCost(order, prices);
  const paid = paidAmount(payments, order.id);
  const remaining = round2(Math.max(0, cost.payable - paid));
  return { ...cost, paid, remaining, paymentStatus: paymentStatusOf(cost.payable, paid) };
}

export function supplierPayableTotal(orders: GlassOrder[], prices: GlassSupplierPrice[], payments: GlassOrderPayment[]) {
  return round2((orders || []).filter((order) => order && !order.isDeleted && order.orderStatus !== "draft").reduce((sum, order) => sum + orderBalance(order, prices, payments).remaining, 0));
}

export function jobGlassProfit(order: GlassOrder, prices: GlassSupplierPrice[]) {
  const cost = calcGlassOrderCost(order, prices);
  const sale = Math.max(0, Number(order.salePrice) || 0);
  const net = round2(sale - cost.payable);
  const marginPct = sale > 0 ? round2((net / sale) * 100) : 0;
  return { sale, cost: cost.payable, net, marginPct, totalM2: cost.totalM2 };
}

export type ParsedMeasure = { widthMm: number; heightMm: number; quantity: number };

export function parseBulkMeasures(text: string): ParsedMeasure[] {
  const rows: ParsedMeasure[] = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cleaned = line.replace(/[×xX*]/g, " ").replace(/[,;|]/g, " ").replace(/\s+/g, " ").trim();
    const nums = cleaned.split(" ").map((part) => Number(String(part).replace(",", "."))).filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length < 2) continue;
    const widthMm = Math.round(nums[0]);
    const heightMm = Math.round(nums[1]);
    const quantity = nums.length >= 3 ? Math.max(1, Math.round(nums[2])) : 1;
    if (widthMm <= 0 || heightMm <= 0) continue;
    rows.push({ widthMm, heightMm, quantity });
  }
  return rows;
}

export function emptyGlassLine(partial: Partial<GlassOrderLine> = {}): GlassOrderLine {
  return {
    id: partial.id || `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    widthMm: Number(partial.widthMm) || 0,
    heightMm: Number(partial.heightMm) || 0,
    quantity: partial.quantity == null ? 1 : Number(partial.quantity) || 0,
    glassColor: partial.glassColor || "Şeffaf",
    glassFeature: partial.glassFeature || "8mm Temperli",
    holeNote: partial.holeNote || "",
    note: partial.note || "",
  };
}

const QUOTE_GLASS_FEATURE: Record<string, string> = {
  "8mm": "8mm Temperli + Rodaj",
  "10mm": "10mm Temperli + Rodaj",
  "4+12+4": "4+12+4 Isıcam Temper+Rodaj",
  "4+16+4": "4+16+4 Isıcam",
};

function glassTypeToken(value: unknown) {
  const text = fold(value);
  if (text.includes("4+16+4") || text.includes("4 + 16 + 4")) return "4+16+4";
  if (text.includes("4+12+4") || text.includes("4 + 12 + 4")) return "4+12+4";
  if (text.includes("10mm") || text.includes("10 mm")) return "10mm";
  if (text.includes("8mm") || text.includes("8 mm")) return "8mm";
  return "";
}

export function mapQuoteGlassFeature(item: QuoteGlassItem | null | undefined, fallback = "8mm Temperli"): string {
  const explicit = String(item?.glassFeature || "").trim();
  if (explicit && GLASS_FEATURES.includes(explicit)) return explicit;
  const fromType = QUOTE_GLASS_FEATURE[String(item?.glassType || "").trim()];
  if (fromType) return fromType;
  const token = glassTypeToken(item?.glassType) || glassTypeToken(item?.glassShortLabel) || glassTypeToken(explicit);
  if (token && QUOTE_GLASS_FEATURE[token]) return QUOTE_GLASS_FEATURE[token];
  if (explicit) return explicit;
  return fallback;
}

export function mapQuoteGlassColor(item: QuoteGlassItem | null | undefined, fallback = "Şeffaf"): string {
  const color = String(item?.glassColor || "").trim();
  if (color && GLASS_COLORS.includes(color)) return color;
  if (color) return color;
  return fallback;
}

export function matchQuoteSupplierSpec(prices: GlassSupplierPrice[] | undefined, color: string, feature: string): { glassColor: string; glassFeature: string } {
  const live = (prices || []).filter((row) => row && !row.isDeleted);
  if (!live.length) return { glassColor: color, glassFeature: feature };
  const key = specKeyOf(color, feature);
  const exact = live.find((row) => specKeyOf(row.glassColor, row.glassFeature) === key);
  if (exact) return { glassColor: exact.glassColor, glassFeature: exact.glassFeature };
  const token = glassTypeToken(feature);
  const sameColor = live.filter((row) => fold(row.glassColor) === fold(color));
  const byToken = token ? sameColor.find((row) => glassTypeToken(row.glassFeature) === token || glassTypeToken(row.label) === token) : undefined;
  if (byToken) return { glassColor: byToken.glassColor, glassFeature: byToken.glassFeature };
  return { glassColor: color, glassFeature: feature };
}

export function resolveQuoteGlassSpec(item: QuoteGlassItem | null | undefined, defaultSpec?: GlassLineDefaultSpec) {
  const glassColor = mapQuoteGlassColor(item, defaultSpec?.glassColor || "Şeffaf");
  const glassFeature = mapQuoteGlassFeature(item, defaultSpec?.glassFeature || "8mm Temperli");
  return matchQuoteSupplierSpec(defaultSpec?.prices, glassColor, glassFeature);
}

export function glassLinesAreBlank(lines: Array<Pick<GlassOrderLine, "widthMm" | "heightMm">> | null | undefined): boolean {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return true;
  return list.every((line) => !(Number(line?.widthMm) > 0) && !(Number(line?.heightMm) > 0));
}

export function quoteGlassEstimates(items: unknown, allowanceMm: unknown) {
  return (Array.isArray(items) ? items : []).map(raw => {
    const item: QuoteGlassItem = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const cut = explainGlassCut(item.widthCm, item.heightCm, item.panels, allowanceMm, item.mechType);
    const copies = item.quantity == null ? 1 : Number(item.quantity);
    const reference = selectedGioSafeReference(item);
    const reason = item.glassReferenceId && !reference
      ? "Seçilen Gio-Safe referansı bu yapılandırmayla eşleşmiyor. Referansı kaldırın veya ölçüleri elle doğrulayın."
      : (!reference ? cut.reason : "") || (!Number.isSafeInteger(copies) || copies < 1 || !Number.isSafeInteger(copies * cut.panels)
      ? "Cephe adedi ve toplam cam adedi pozitif tam sayı olmalıdır." : "");
    const rows: Array<{position:string; widthMm:number; heightMm:number; quantity:number}> = reason ? [] : reference
      ? gioSafeReferenceRows(item)
      : [{position:"", widthMm:cut.widthMm, heightMm:cut.heightMm, quantity:cut.panels * copies}];
    return { item, cut, copies, reference, rows, valid: !reason && rows.length > 0, reason: reason || (!rows.length ? "Referans için cephe adedi girin." : "") };
  });
}

export function buildGlassLinesFromQuoteItems(
  items: unknown,
  workshop?: Pick<WorkshopSettings, "cutAllowanceMm"> | null,
  defaultSpec?: GlassLineDefaultSpec,
): GlassOrderLine[] {
  const estimates = quoteGlassEstimates(items, workshop?.cutAllowanceMm ?? 0);
  // Never issue a partial set of facades when a source row is invalid.
  if (estimates.some(row => !row.valid)) return [];
  const lines: GlassOrderLine[] = [];
  for (const { item, rows, reference } of estimates) {
    // Never downgrade the document's Temper+Rodaj requirement to a merely similar price-list row.
    const spec = reference ? {glassColor: "Şeffaf+Füme", glassFeature: "4+12+4 Isıcam Temper+Rodaj"} : resolveQuoteGlassSpec(item, defaultSpec);
    const facade = String(item.facadeName || "").trim();
    for (const row of rows) lines.push(emptyGlassLine({
      id: crypto.randomUUID(),
      widthMm: row.widthMm,
      heightMm: row.heightMm,
      quantity: row.quantity,
      glassColor: spec.glassColor,
      glassFeature: spec.glassFeature,
      holeNote: String(item.holeNote || item.hole || "").trim(),
      note: [facade, row.position].filter(Boolean).join(" · "),
    }));
  }
  return lines;
}

export function findLiveGlassOrderForQuote(orders: GlassOrder[] | null | undefined, quoteId: unknown): GlassOrder | null {
  const id = String(quoteId || "").trim();
  if (!id) return null;
  return (orders || []).find((row) => row && !row.isDeleted && String(row.quoteId || "") === id) || null;
}

export function applyQuoteToGlassOrder(
  order: GlassOrder,
  quote: QuoteGlassSource | null | undefined,
  workshop?: Pick<WorkshopSettings, "cutAllowanceMm"> | null,
  options: { fillLines?: boolean; prices?: GlassSupplierPrice[]; salePrice?: number } = {},
): GlassOrder {
  if (!quote) return order;
  const next: GlassOrder = {
    ...order,
    quoteId: String(quote.id || order.quoteId || ""),
    quoteCode: String(quote.orderCode || order.quoteCode || ""),
    customerName: String(quote.customerName || order.customerName || ""),
    customerPhone: persistPhone(quote.customerPhone || order.customerPhone || ""),
    customerAddress: String(quote.customerAddress || order.customerAddress || ""),
    projectTitle: String(quote.projectTitle || order.projectTitle || ""),
    jobName: String(quote.projectTitle || quote.orderCode || order.jobName || ""),
  };
  const sale = options.salePrice ?? quote.salePrice;
  if (sale != null && Number.isFinite(Number(sale))) next.salePrice = Math.max(0, Number(sale));
  const shouldFill = options.fillLines ?? glassLinesAreBlank(order.lines);
  if (shouldFill) {
    const lines = buildGlassLinesFromQuoteItems(quote.items, workshop, { prices: options.prices });
    if (lines.length) next.lines = lines; // Invalid estimates never erase existing measurements.
  }
  return next;
}

export function buildGlassOrderFromQuote(
  quote: QuoteGlassSource,
  existing: Array<{ orderCode?: string }>,
  workshop: Pick<WorkshopSettings, "cutAllowanceMm" | "vatOnGlass" | "vatRate">,
  extras: { customerId?: string; salePrice?: number; prices?: GlassSupplierPrice[]; now?: string } = {},
): GlassOrder {
  const now = extras.now || new Date().toISOString();
  const draft = normalizeGlassOrder({
    id: crypto.randomUUID(),
    orderCode: nextGlassOrderCode(existing),
    vatEnabled: Boolean(workshop?.vatOnGlass),
    vatRate: Number.isFinite(Number(workshop?.vatRate)) ? Number(workshop.vatRate) : 20,
    createdAt: now,
    updatedAt: now,
    customerId: extras.customerId || "",
    lines: [emptyGlassLine({ id: crypto.randomUUID() })],
  });
  return applyQuoteToGlassOrder(draft, quote, workshop, { fillLines: true, prices: extras.prices, salePrice: extras.salePrice ?? quote.salePrice });
}

export function starterSupplierPrices(now = new Date().toISOString()): GlassSupplierPrice[] {
  return DEFAULT_GLASS_SUPPLIER_PRICES.map((row) => ({
    ...row,
    id: crypto.randomUUID(),
    updatedAt: now,
  }));
}

export function nextGlassOrderCode(existing: Array<{ orderCode?: string }>, floor = 1): string {
  let max = Math.max(0, floor - 1);
  for (const row of existing || []) {
    const n = Number(String(row.orderCode || "").match(/(\d+)\s*$/)?.[1] || 0);
    if (n > max) max = n;
  }
  return `CAM${String(max + 1).padStart(5, "0")}`;
}

export function duplicateGlassOrder(order: GlassOrder, existing: GlassOrder[], now = new Date().toISOString()): GlassOrder {
  return {
    ...order,
    id: crypto.randomUUID(),
    orderCode: nextGlassOrderCode(existing),
    orderStatus: "draft",
    createdAt: now,
    updatedAt: now,
    lines: (order.lines || []).map((line) => ({ ...line, id: crypto.randomUUID() })),
    isDeleted: false,
  };
}

/** A supplier document must not turn unfinished draft measurements into an order. */
export function glassSupplierOrderReady(order: Pick<GlassOrder, "lines">) {
  return order.lines.length > 0 && order.lines.every(line => Object.values(glassLineFieldErrors(line)).every(message => !message));
}

/** Session-only production review. No cloud schema or historical status changes. */
export function glassOrderReviewFingerprint(order: GlassOrder) {
  return JSON.stringify([order.id, order.orderCode, order.quoteId, order.quoteCode, order.projectTitle,
    order.jobName, order.deliveryDate, order.notes, order.lines.map(line => [line.id, line.widthMm,
      line.heightMm, line.quantity, line.glassColor, line.glassFeature, line.note, line.holeNote])]);
}

export function glassOrderCanIssue(order: GlassOrder, approved: string | null) {
  return glassSupplierOrderReady(order) && approved === glassOrderReviewFingerprint(order);
}

export function formatGlassWhatsApp(order: GlassOrder, prices: GlassSupplierPrice[], companyName = ""): string {
  const cost = calcGlassOrderCost(order, prices);
  const lines = [
    companyName ? `*${companyName}*` : "*MARH-LAB Software*",
    "*CAM SİPARİŞİ*",
    `Sipariş: ${order.orderCode}`,
    order.quoteCode ? `İş referansı: ${order.quoteCode}` : "",
    order.projectTitle || order.jobName ? `Proje: ${order.projectTitle || order.jobName}` : "",
    order.deliveryDate ? `Teslim: ${order.deliveryDate}` : "",
    "",
    "*CAM ÖLÇÜLERİ*",
    ...(order.lines || []).map((line, i) => `${i + 1}) ${line.widthMm} × ${line.heightMm} mm × ${line.quantity} ad • ${line.glassColor} ${line.glassFeature}${line.note ? " • " + line.note : ""}${line.holeNote ? " • Delik: " + line.holeNote : ""} • ${lineM2(line).toFixed(2)} m²`),
    "",
    `Toplam: ${cost.totalQty} adet • ${cost.totalM2.toFixed(2)} m²`,
    order.notes ? `Sipariş notu: ${order.notes}` : "",
  ];
  return lines.filter((line, index, arr) => line !== "" || arr[index - 1] !== "").join("\n");
}

export function normalizeWhatsAppDigits(phone: string | null | undefined): string {
  return whatsappDigits(phone);
}

export function glassWhatsAppUrl(order: GlassOrder, prices: GlassSupplierPrice[], companyName = "", supplierWhatsapp = "") {
  const digits = normalizeWhatsAppDigits(supplierWhatsapp);
  return `https://wa.me/${digits}?text=${encodeURIComponent(formatGlassWhatsApp(order, prices, companyName))}`;
}

export function normalizeGlassLine(value: unknown): GlassOrderLine {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return emptyGlassLine({
    id: typeof src.id === "string" ? src.id : undefined,
    widthMm: Number(src.widthMm) || 0,
    heightMm: Number(src.heightMm) || 0,
    quantity: src.quantity == null ? 1 : Number(src.quantity) || 0,
    glassColor: typeof src.glassColor === "string" ? src.glassColor : "Şeffaf",
    glassFeature: typeof src.glassFeature === "string" ? src.glassFeature : "8mm Temperli",
    holeNote: typeof src.holeNote === "string" ? src.holeNote : "",
    note: typeof src.note === "string" ? src.note : "",
  });
}

export function normalizeGlassOrder(value: unknown): GlassOrder {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const status = src.orderStatus === "ordered" || src.orderStatus === "received" ? src.orderStatus : "draft";
  const override = src.unitPriceOverride == null || src.unitPriceOverride === "" ? null : Number(src.unitPriceOverride);
  return {
    id: String(src.id || crypto.randomUUID()),
    orderCode: String(src.orderCode || "CAM00000"),
    jobName: String(src.jobName || ""),
    customerId: String(src.customerId || ""),
    customerName: String(src.customerName || ""),
    customerPhone: persistPhone(src.customerPhone || "") || String(src.customerPhone || ""),
    customerAddress: String(src.customerAddress || ""),
    projectTitle: String(src.projectTitle || ""),
    quoteId: String(src.quoteId || ""),
    quoteCode: String(src.quoteCode || ""),
    deliveryDate: String(src.deliveryDate || "").slice(0, 10),
    orderStatus: status,
    unitPriceOverride: override != null && Number.isFinite(override) ? override : null,
    vatEnabled: Boolean(src.vatEnabled),
    vatRate: Number.isFinite(Number(src.vatRate)) ? Number(src.vatRate) : 20,
    salePrice: Number.isFinite(Number(src.salePrice)) ? Number(src.salePrice) : 0,
    lines: Array.isArray(src.lines) ? src.lines.map(normalizeGlassLine) : [emptyGlassLine()],
    notes: String(src.notes || ""),
    createdAt: String(src.createdAt || new Date().toISOString()),
    updatedAt: String(src.updatedAt || new Date().toISOString()),
    isDeleted: Boolean(src.isDeleted),
  };
}

export function normalizeSupplierPrice(value: unknown): GlassSupplierPrice {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    id: String(src.id || crypto.randomUUID()),
    specKey: String(src.specKey || specKeyOf(String(src.glassColor || ""), String(src.glassFeature || ""))),
    label: String(src.label || `${src.glassColor || ""} ${src.glassFeature || ""}`.trim() || "Cam"),
    glassColor: String(src.glassColor || "Şeffaf"),
    glassFeature: String(src.glassFeature || "8mm Temperli"),
    pricePerM2: Math.max(0, Number(src.pricePerM2) || 0),
    isDeleted: Boolean(src.isDeleted),
    updatedAt: String(src.updatedAt || new Date().toISOString()),
  };
}

export function normalizeGlassPayment(value: unknown): GlassOrderPayment {
  const src = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    id: String(src.id || crypto.randomUUID()),
    orderId: String(src.orderId || ""),
    amount: Math.max(0, Number(src.amount) || 0),
    paidAt: String(src.paidAt || "").slice(0, 10),
    method: String(src.method || "Nakit"),
    note: String(src.note || ""),
    isDeleted: Boolean(src.isDeleted),
    updatedAt: String(src.updatedAt || new Date().toISOString()),
  };
}

export function formatTl(value: number, digits = 2) {
  return `${Number(value || 0).toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits })} ₺`;
}

export function compactTl(value: number) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} mn ₺`;
  return formatTl(n, n % 1 === 0 ? 0 : 2);
}
