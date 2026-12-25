// Müşteri fiyatlı çıktı ile usta/şantiye fiyatsız çıktı metinleri.

export type OutputMode = "customer" | "site";

export const OUTPUT_MODES: Array<{ id: OutputMode; label: string }> = [
  { id: "customer", label: "Müşteri (Fiyatlı)" },
  { id: "site", label: "Usta / Şantiye (Fiyatsız)" },
];

export type SiteQuoteItem = {
  facadeName?: unknown;
  seriesName?: unknown;
  widthCm?: unknown;
  heightCm?: unknown;
  quantity?: unknown;
  panels?: unknown;
  glassColor?: unknown;
  glassType?: unknown;
  glassShortLabel?: unknown;
  glassFeature?: unknown;
  hole?: unknown;
  holeNote?: unknown;
  aluminumColor?: unknown;
  motorized?: unknown;
};

export type SiteQuote = {
  orderCode?: unknown;
  customerName?: unknown;
  customerPhone?: unknown;
  customerAddress?: unknown;
  projectTitle?: unknown;
  date?: unknown;
  deliveryDate?: unknown;
  terms?: unknown;
  items?: SiteQuoteItem[];
};

const moneyLike = /₺|\b\d{1,3}(?:\.\d{3})+(?:,\d{2})?\b|\b\d+,\d{2}\s*(?:TL|₺)?\b|Birim Fiyat|Ara Toplam|Genel Toplam|İskonto|KDV \(/i;

export function containsPriceLeak(text: string): boolean {
  return moneyLike.test(String(text || ""));
}

export function formatSiteQuoteWhatsApp(quote: SiteQuote, companyName: string): string {
  const items = Array.isArray(quote.items) ? quote.items : [];
  const lines = [
    `*${companyName || "MARH-LAB"} — ŞANTİYE / ÜRETİM ÇIKTISI (${String(quote.orderCode || "")})*`,
    `Müşteri: ${String(quote.customerName || "-")}`,
    `Telefon: ${String(quote.customerPhone || "-")}`,
    `Adres: ${String(quote.customerAddress || "-")}`,
    `Proje: ${String(quote.projectTitle || "-")}`,
    quote.deliveryDate ? `Teslim / Montaj: ${String(quote.deliveryDate)}` : "",
    "",
    "*ÖLÇÜLER*",
    ...items.map((item, index) => {
      const w = Math.round(Number(item.widthCm) * 10) || 0;
      const h = Math.round(Number(item.heightCm) * 10) || 0;
      const glass = [item.glassColor, item.glassShortLabel || item.glassType || item.glassFeature].filter(Boolean).join(" ");
      const hole = item.holeNote || item.hole ? ` • Delik: ${item.holeNote || item.hole}` : "";
      return `${index + 1}. ${item.facadeName || item.seriesName || "Cephe"}: ${w}×${h} mm × ${item.quantity || 1} adet • ${item.panels || 1} cam • ${glass}${hole}`;
    }),
    "",
    "Bu çıktı üretim ve montaj içindir. Fiyat bilgisi içermez.",
  ];
  return lines.filter((line, index, arr) => line !== "" || arr[index - 1] !== "").join("\n");
}

export function formatCustomerQuoteWhatsApp(quote: SiteQuote, companyName: string, grandTotal: number, vatIncluded: boolean, totalArea: number): string {
  const items = Array.isArray(quote.items) ? quote.items : [];
  return [
    `*${companyName} — FİYAT TEKLİFİ (${String(quote.orderCode || "")})*`,
    `Sayın *${String(quote.customerName || "Müşteri")}*,`,
    `Proje: ${String(quote.projectTitle || "")}`,
    ...items.map((item, index) => `${index + 1}. ${item.facadeName}: ${Number(item.widthCm) * 10}×${Number(item.heightCm) * 10} mm, ${item.panels} Cam, ${item.quantity} Adet)`),
    `Toplam Alan: *${Number(totalArea || 0).toFixed(2)} m²*`,
    `Genel Toplam (${vatIncluded ? "KDV Dahil" : "KDV Hariç"}): *₺${Number(grandTotal || 0).toLocaleString("tr-TR")}*`,
  ].join("\n");
}

export function customerWhatsAppHref(phone: unknown, text: string): string {
  const digits = String(phone || "").replace(/\D/g, "").replace(/^0/, "90");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function siteWhatsAppHref(quote: SiteQuote, companyName: string): string {
  return customerWhatsAppHref(quote.customerPhone, formatSiteQuoteWhatsApp(quote, companyName));
}
