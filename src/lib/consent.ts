// Cookie / storage consent (pure parts unit tested).
// Essential storage (auth session, firm data and offline queue, preferences) is always on.
// Site analytics (anonymous visitor id + visit counter) runs only after "Kabul et".
export const COOKIE_CONSENT_KEY = "marhlab.cookie-consent.v1";
export const VISITOR_SESSION_KEYS = ["marhlab.site-visit.session.v1", "marhlab.site-visit.sent.v1"];
export const CONSENT_EVENT = "marhlab:cookie-consent";
export const OPEN_SETTINGS_EVENT = "marhlab:cookie-settings";
export type CookieConsent = { analytics: boolean; decidedAt: string; version: 1 };

export function parseConsent(raw: string | null | undefined): CookieConsent | null {
  try {
    const value = JSON.parse(raw || "null");
    return value && value.version === 1 && typeof value.analytics === "boolean" && typeof value.decidedAt === "string" ? value : null;
  } catch { return null; }
}
export function readCookieConsent(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage) {
  try { return storage ? parseConsent(storage.getItem(COOKIE_CONSENT_KEY)) : null; } catch { return null; }
}
export function analyticsAllowed(consent = readCookieConsent()) { return consent?.analytics === true; }
export function writeCookieConsent(analytics: boolean, now = new Date()): CookieConsent {
  const consent: CookieConsent = { analytics, decidedAt: now.toISOString(), version: 1 };
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(consent));
    if (!analytics) VISITOR_SESSION_KEYS.forEach((key) => sessionStorage.removeItem(key));
  } catch { /* storage kapalı */ }
  try { window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: consent })); } catch { /* SSR */ }
  return consent;
}
export function openCookieSettings() { try { window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT)); } catch { /* SSR */ } }

/** What the app actually stores in the browser (shown in the banner and the privacy policy). */
export const STORAGE_INVENTORY = [
  { group: "essential", name: "Oturum (Supabase Auth)", where: "localStorage · sb-…-auth-token", purpose: "Firma girişinin açık kalması ve güvenli API erişimi." },
  { group: "essential", name: "Oturum işareti", where: "localStorage · marhlab.session.v1", purpose: "Hangi firmanın bu cihazda giriş yaptığını hatırlar." },
  { group: "essential", name: "Yönetici oturumu", where: "sessionStorage · marhlab.audit.session", purpose: "Yalnız yönetici girişinde; sekme kapanınca silinir." },
  { group: "essential", name: "Firma verisi ve çevrimdışı kuyruk", where: "localStorage · marhlab.tenant.*, marhlab.supabase.pending.v1 / failed.v1", purpose: "Teklif, müşteri ve muhasebe kayıtlarının çevrimdışı çalışması ve buluta güvenli aktarımı." },
  { group: "essential", name: "Tercihler", where: "localStorage · marhlab.remember.login, marhlab.admin.ui.v1, marhlab.cookie-consent.v1", purpose: "Beni hatırla (yalnız kullanıcı adı), arayüz tercihleri ve bu çerez kararı." },
  { group: "analytics", name: "Site ziyaret ölçümü", where: "sessionStorage · marhlab.site-visit.* + sunucuda günlük özet", purpose: "Ana sayfa ziyaretlerini anonim ve toplu sayar (cihaz türü, yaklaşık il/ülke). Reklam veya profil çıkarma yapılmaz." },
] as const;
