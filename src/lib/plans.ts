// Abonelik paketleri ve özellik anahtarları (tek kaynak). Sunucudaki plan_packages tablosuyla aynı anahtarları kullanır.
export const FEATURE_KEYS = ["quotes", "customers", "pdf_share", "cut_list", "branding", "data_export", "finance", "priority_support"] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type PlanFeatures = Partial<Record<FeatureKey, boolean>>;

export const FEATURE_LABELS: Record<FeatureKey, { label: string; hint: string }> = {
  quotes: { label: "Teklif hazırlama", hint: "Cam balkon / giyotin teklif sihirbazı ve teklif listeleri" },
  customers: { label: "Müşteri arşivi", hint: "Müşteri kartları ve geçmiş teklifler" },
  pdf_share: { label: "PDF ve WhatsApp paylaşımı", hint: "Teklifi PDF olarak indirme ve paylaşma" },
  cut_list: { label: "Kesim listesi", hint: "Onaylanan işler için cam ve profil kesim listesi" },
  branding: { label: "Firma logosu ve filigran", hint: "PDF çıktılarında firma logosu / filigranı" },
  data_export: { label: "Excel / CSV dışa aktarma", hint: "Müşteri ve teklif listelerini Excel, CSV, PDF olarak indirme" },
  finance: { label: "Ön muhasebe", hint: "Kasa/banka, alacaklar, cariler, çek/senet, raporlar" },
  priority_support: { label: "Öncelikli destek", hint: "Aynı gün dönüş, kurulum ve veri aktarım desteği" },
};

export type PlanPackage = { id: string; name: string; description?: string | null; price_label?: string | null; monthly_price?: number | null; yearly_price?: number | null; currency?: string; features: PlanFeatures; sort_order?: number; is_active?: boolean; is_custom?: boolean; updated_at?: string };

const all = (on: FeatureKey[]): PlanFeatures => Object.fromEntries(FEATURE_KEYS.map((k) => [k, on.includes(k)])) as PlanFeatures;
/** Sunucu okunamazsa gösterilecek varsayılan paketler (migration ile aynı). Fiyatlar bilerek boş. */
export const DEFAULT_PACKAGES: PlanPackage[] = [
  { id: "baslangic", name: "Başlangıç", description: "Teklif hazırlayan küçük atölyeler için temel paket.", features: all(["quotes", "customers", "pdf_share"]), sort_order: 10, is_active: true },
  { id: "standart", name: "Standart", description: "Kesim listesi, firma logosu ve Excel dışa aktarma dahil.", features: all(["quotes", "customers", "pdf_share", "cut_list", "branding", "data_export"]), sort_order: 20, is_active: true },
  { id: "pro", name: "Pro", description: "Ön muhasebe dahil tüm özellikler.", features: all([...FEATURE_KEYS]), sort_order: 30, is_active: true },
  { id: "kurumsal", name: "Kurumsal", description: "Çok şubeli firmalar için özel teklif; tüm özellikler ve öncelikli destek.", features: all([...FEATURE_KEYS]), sort_order: 40, is_active: true, is_custom: true },
];

export function priceText(pkg: Pick<PlanPackage, "price_label" | "monthly_price" | "yearly_price" | "is_custom">) {
  const fmt = (n: number) => n.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " ₺";
  if (pkg.price_label && pkg.price_label.trim()) return pkg.price_label.trim();
  const parts: string[] = [];
  if (pkg.monthly_price != null && Number.isFinite(Number(pkg.monthly_price))) parts.push(fmt(Number(pkg.monthly_price)) + " / ay");
  if (pkg.yearly_price != null && Number.isFinite(Number(pkg.yearly_price))) parts.push(fmt(Number(pkg.yearly_price)) + " / yıl");
  if (parts.length) return parts.join(" · ");
  return pkg.is_custom ? "Firmaya özel fiyat" : "Fiyat belirlenecek";
}

/** Eski serbest metin plan adlarını (ör. "Enterprise (12 Ay)") paket koduna eşler. */
export function planIdFromName(name?: string | null, packages: PlanPackage[] = DEFAULT_PACKAGES): string {
  const v = String(name || "").toLocaleLowerCase("tr");
  const exact = packages.find((p) => p.name.toLocaleLowerCase("tr") === v.trim() || p.id === v.trim());
  if (exact) return exact.id;
  if (/kurumsal|enterprise/.test(v)) return "kurumsal";
  if (/\bpro\b/.test(v)) return "pro";
  if (/standart|standard/.test(v)) return "standart";
  if (/başlangıç|baslangic|starter|demo/.test(v)) return "baslangic";
  return "";
}

/** Muhasebe: yönetici istisnası (açık/kapalı) varsa o, yoksa paketin özelliği. Paket bilgisi hiç yoksa açık. */
export function effectiveFinance(override: boolean | null | undefined, features?: PlanFeatures | null) {
  if (typeof override === "boolean") return override;
  if (features && typeof features.finance === "boolean") return features.finance;
  return true;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** yyyy-MM-dd (yerel) — saat dilimi kayması olmadan. */
export function isoLocal(date: Date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
/** Herhangi bir tarih metnini yyyy-MM-dd'ye çevirir; ISO tarihlerde saat dilimine dokunmaz. */
export function toIsoDate(value?: string | null): string {
  const v = String(value || "").trim();
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  const tr = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (tr) return tr[3] + "-" + pad(Number(tr[2])) + "-" + pad(Number(tr[1]));
  return "";
}
/** Ay ekler; ay sonu taşmasını engeller (31 Ocak + 1 ay = 28/29 Şubat). */
export function addMonthsIso(iso: string, months: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return isoLocal(new Date(target.getFullYear(), target.getMonth(), Math.min(d, last)));
}
/** Üyelik uzatma: mevcut bitiş bugünden ileri ise ondan, değilse (süresi dolmuş/boş) bugünden itibaren. */
export function extendExpiry(current: string | null | undefined, months: number, today: string) {
  const base = toIsoDate(current);
  const from = base && base >= today ? base : today;
  return addMonthsIso(from, months);
}
export function daysUntil(iso: string, today: string) {
  const a = toIsoDate(iso); if (!a) return null;
  const [y1, m1, d1] = a.split("-").map(Number); const [y2, m2, d2] = today.split("-").map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}
export function trDateLabel(iso?: string | null) { const v = toIsoDate(iso); return v ? v.slice(8, 10) + "." + v.slice(5, 7) + "." + v.slice(0, 4) : ""; }
/** Europe/Istanbul bugünü. */
export function todayIstanbul(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
