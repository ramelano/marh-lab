// Üye ana ekranı: KPI şeridi ve birincil 6 modül sırası. Görsel katman App + CSS’tedir.

export const HOME_KPIS = [
  { id: "pending", label: "Bekleyen Teklif" },
  { id: "month-income", label: "Bu Ay Tahsilat" },
  { id: "receivable", label: "Açık Alacak" },
  { id: "glass-debt", label: "Camcı Borcu" },
] as const;

export const HOME_PRIMARY_MODULES = [
  { id: "new-quote", title: "Yeni Teklif", tab: "studio" },
  { id: "quotes", title: "Teklifler", tab: "pending" },
  { id: "glass", title: "Cam Siparişi", tab: "glass" },
  { id: "accounting", title: "Ön Muhasebe", tab: "accounting" },
  { id: "archive", title: "Müşteri Arşivi", tab: "archive" },
  { id: "settings", title: "Ayarlar", tab: "settings" },
] as const;

export const HOME_SECONDARY_MODULES = [
  { id: "stats", title: "İstatistikler", tab: "stats" },
  { id: "calendar", title: "Takvim", tab: "calendar" },
  { id: "pending", title: "Bekleyenler", tab: "pending" },
  { id: "approved", title: "Onaylananlar", tab: "approved" },
] as const;

export const HOME_MODULES = [...HOME_PRIMARY_MODULES, ...HOME_SECONDARY_MODULES] as const;

export type HomeKpiId = (typeof HOME_KPIS)[number]["id"];
export type HomePrimaryModuleId = (typeof HOME_PRIMARY_MODULES)[number]["id"];
export type HomeModuleId = (typeof HOME_MODULES)[number]["id"];
