// İlk giriş kurulumu ("Kurum Profilini Tamamla") ve başlıktaki firma adı.
// onboardingCompleted yalnızca cihazda saklanıyordu; yeni cihazda kurulum yeniden çıkıyor ve
// uygulama açılışta varsayılan (boş adlı) ayarları bu firmanın yerel anahtarına yazdığı için
// başlık "Firma" görünüyordu. Buluttaki firma kaydı (tenants.company_name) kaynak kabul edilir.

type AnySettings = Record<string, any> | null | undefined;

/** Yerel ayarları firma kaydıyla birleştirir; boş yerel firma adı buluttaki/firma kaydındaki adı ezmez. */
export function mergeStoredSettings<T extends Record<string, any>>(base: T, stored: AnySettings): T & Record<string, any> {
  const s = stored && typeof stored === "object" && !Array.isArray(stored) ? { ...stored } : {};
  if (typeof s.companyName !== "string" || !s.companyName.trim()) delete s.companyName;
  return { ...base, ...s };
}

/** Kurulum tamamlanmış sayılır: bu cihazda tamamlandıysa VEYA buluttaki firma profilinde firma adı doluysa. */
export function isOnboardingDone(settings: AnySettings, firm: { companyName?: string } | null | undefined): boolean {
  if (settings && settings.onboardingCompleted === true) return true;
  const cloudName = String(firm?.companyName || "").trim();
  return cloudName.length > 0;
}

/** Başlıkta gösterilecek firma adı. */
export function headerCompanyName(settings: AnySettings, firm: { companyName?: string } | null | undefined): string {
  const local = String(settings?.companyName || "").trim();
  if (local) return local;
  const cloud = String(firm?.companyName || "").trim();
  return cloud || "Firma";
}
