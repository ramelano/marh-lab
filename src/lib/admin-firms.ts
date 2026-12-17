// Admin panel yardımcıları: firma doğrulama, şifre üretimi, üyelik süresi ve denetim etiketleri.
// Saf fonksiyonlar; ağ, auth veya veritabanı erişimi yok.

/** Edge function ile aynı kural: küçük harf, rakam, nokta, alt çizgi, tire; 3-40 karakter. */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;

export function normalizeUsernameInput(value: unknown) {
  return String(value ?? "").trim().toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/\s+/g, "_");
}

/** Firma adından kullanıcı adı önerisi: "Örnek Cam Balkon" -> "ornek_cam_balkon". */
export function suggestUsername(companyName: string) {
  const map: Record<string, string> = { "ç": "c", "Ç": "c", "ğ": "g", "Ğ": "g", "ı": "i", "I": "i", "İ": "i", "ö": "o", "Ö": "o", "ş": "s", "Ş": "s", "ü": "u", "Ü": "u" };
  const base = String(companyName || "").replace(/[çÇğĞıIİöÖşŞüÜ]/g, (c) => map[c] || c).toLocaleLowerCase("tr")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  return base.length >= 3 ? base : "";
}

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!#%*+-?";

function randomIndex(max: number) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

/** Okunması kolay, karışan karakterleri (0/O, 1/l/I) içermeyen güçlü geçici şifre. */
export function generatePassword(length = 12) {
  const size = Math.max(MIN_PASSWORD_LENGTH, Math.min(length, 32));
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const chars = [LOWER[randomIndex(LOWER.length)], UPPER[randomIndex(UPPER.length)], DIGITS[randomIndex(DIGITS.length)], SYMBOLS[randomIndex(SYMBOLS.length)]];
  while (chars.length < size) chars.push(all[randomIndex(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) { const j = randomIndex(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

export function passwordProblem(password: string, confirm?: string) {
  if (!password) return "Şifre girin.";
  if (password.length < MIN_PASSWORD_LENGTH) return "Şifre en az " + MIN_PASSWORD_LENGTH + " karakter olmalı.";
  if (password.length > MAX_PASSWORD_LENGTH) return "Şifre en fazla " + MAX_PASSWORD_LENGTH + " karakter olabilir.";
  if (confirm !== undefined && password !== confirm) return "Şifreler eşleşmiyor.";
  return "";
}

export type FirmFormInput = { companyName?: string; username?: string; password?: string; isNew: boolean; existingUsernames: string[] };

/** Firma formu doğrulaması. Hata yoksa boş nesne döner. */
export function validateFirmForm(input: FirmFormInput) {
  const errors: { companyName?: string; username?: string; password?: string } = {};
  if (!String(input.companyName ?? "").trim()) errors.companyName = "Firma adı zorunludur.";
  const username = normalizeUsernameInput(input.username);
  if (!username) errors.username = "Kullanıcı adı zorunludur.";
  else if (!USERNAME_PATTERN.test(username)) errors.username = "Kullanıcı adı 3-40 karakter olmalı; yalnız küçük harf, rakam, nokta, tire ve alt çizgi kullanılabilir.";
  else if (input.isNew && input.existingUsernames.map(normalizeUsernameInput).includes(username)) errors.username = "Bu kullanıcı adı zaten kayıtlı.";
  const password = String(input.password ?? "");
  if (input.isNew && !password) errors.password = "Yeni firma için giriş şifresi zorunludur (en az 8 karakter).";
  else if (password) { const problem = passwordProblem(password); if (problem) errors.password = problem; }
  return errors;
}

const TR_MONTHS = ["oca", "şub", "mar", "nis", "may", "haz", "tem", "ağu", "eyl", "eki", "kas", "ara"];

/** "01 Haz 2027", "2027-06-01" veya "01.06.2027" biçimini yerel tarihe çevirir. */
export function parseExpiry(value: unknown): Date | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  let m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = text.match(/^(\d{1,2})\s+([^\s.]+)\.?\s+(\d{4})$/);
  if (m) {
    const idx = TR_MONTHS.indexOf(m[2].toLocaleLowerCase("tr").slice(0, 3));
    if (idx >= 0) return new Date(Number(m[3]), idx, Number(m[1]));
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export type ExpiryStatus = { state: "none" | "expired" | "soon" | "ok"; days: number | null; label: string };

/** Üyelik bitişine kalan gün. 30 gün ve altı "soon", geçmiş "expired". */
export function expiryStatus(value: unknown, now = new Date(), soonDays = 30): ExpiryStatus {
  const date = parseExpiry(value);
  if (!date) return { state: "none", days: null, label: "Süre belirtilmedi" };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.round((date.getTime() - today) / 86400000);
  if (days < 0) return { state: "expired", days, label: Math.abs(days) + " gün önce doldu" };
  if (days === 0) return { state: "soon", days, label: "Bugün doluyor" };
  if (days <= soonDays) return { state: "soon", days, label: days + " gün kaldı" };
  return { state: "ok", days, label: days + " gün kaldı" };
}

export type FirmFilter = "all" | "active" | "inactive" | "expiring" | "expired" | "no-login";

export function matchesFirmFilter(firm: { isActive?: boolean; expiresAt?: string; hasLogin?: boolean }, filter: FirmFilter, now = new Date()) {
  const expiry = expiryStatus(firm.expiresAt, now);
  switch (filter) {
    case "active": return firm.isActive !== false;
    case "inactive": return firm.isActive === false;
    case "expiring": return firm.isActive !== false && expiry.state === "soon";
    case "expired": return expiry.state === "expired";
    case "no-login": return firm.hasLogin === false;
    default: return true;
  }
}

const MODULE_LABELS: Record<string, string> = {
  authentication: "Giriş / oturum",
  support_session: "Teknik destek oturumu",
  tenants: "Firmalar",
  audit_logs: "Denetim günlüğü",
  customers: "Müşteriler",
  quotes: "Teklifler",
  financial_transactions: "Muhasebe",
  tenant_settings: "Firma ayarları",
  backup: "Yedekleme",
};
export function moduleLabel(module?: string | null) { return module ? MODULE_LABELS[module] || module : "Modül belirtilmedi"; }

/** Denetim kaydının hangi firmaya ait olduğunu kullanıcı adıyla eşler. */
export function auditFirmName(item: { tenant_id?: string | null; record_id?: string | null; details?: string | null }, firms: Array<{ id: string; username: string; companyName: string }>) {
  const byId = firms.find((f) => item.tenant_id && f.id === item.tenant_id);
  if (byId) return byId.companyName;
  const byRecord = firms.find((f) => item.record_id && (f.id === item.record_id || f.username === String(item.record_id).toLowerCase()));
  if (byRecord) return byRecord.companyName;
  const details = String(item.details || "").toLocaleLowerCase("tr");
  const byName = firms.find((f) => f.companyName && details.includes(f.companyName.toLocaleLowerCase("tr")));
  return byName ? byName.companyName : "";
}

/** Yeni firma için WhatsApp ile gönderilebilecek giriş bilgisi mesajı. */
export function credentialsMessage(input: { companyName: string; username: string; password: string; appUrl: string }) {
  return "Merhaba " + input.companyName + ",\n\nMARH-LAB cam balkon teklif uygulaması hesabınız hazır.\n\nGiriş adresi: " + input.appUrl +
    "\nKullanıcı adı: " + input.username + "\nŞifre: " + input.password + "\n\nİlk girişte firma bilgilerinizi tamamlayabilirsiniz. İyi çalışmalar!";
}
