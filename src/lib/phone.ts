// Türkiye telefon normalizasyonu: kayıt, gösterim, arama ve WhatsApp aynı kaynaktan gider.

export type PhoneKind = "empty" | "tr" | "international" | "unknown";

export type NormalizedPhone = {
  raw: string;
  digits: string;
  kind: PhoneKind;
  display: string;
  whatsapp: string;
  tel: string;
};

const TR_MOBILE = /^5\d{9}$/;
const TR_LANDLINE = /^[2-4]\d{9}$/;

export function digitsOnly(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

function stripTrunk(digits: string): string {
  let next = digits;
  if (next.startsWith("00")) next = next.slice(2);
  return next;
}

function turkishNational(digits: string): string {
  let next = stripTrunk(digits);
  if (next.startsWith("90") && next.length >= 12) next = next.slice(2);
  if (next.startsWith("0") && next.length === 11) next = next.slice(1);
  return next;
}

function isTurkishNational(national: string): boolean {
  return TR_MOBILE.test(national) || TR_LANDLINE.test(national);
}

function formatTurkishDisplay(national: string): string {
  return `+90 ${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6, 8)} ${national.slice(8, 10)}`;
}

function formatInternationalDisplay(digits: string): string {
  return digits ? `+${digits}` : "";
}

function looksInternational(raw: string, digits: string): boolean {
  const trimmed = String(raw || "").trim();
  if (trimmed.startsWith("+") && !trimmed.startsWith("+90") && !trimmed.startsWith("+ 90")) return true;
  if (digits.startsWith("00") && !digits.startsWith("0090")) return true;
  if (digits.startsWith("90")) return false;
  if (digits.startsWith("0") && digits.length === 11) return false;
  if (digits.length === 10 && (digits.startsWith("5") || /^[2-4]/.test(digits))) return false;
  return digits.length >= 11 && digits.length <= 15;
}

export function normalizePhone(value: unknown): NormalizedPhone {
  const raw = String(value ?? "").trim();
  const digits = digitsOnly(raw);
  if (!digits) {
    return { raw, digits: "", kind: "empty", display: "", whatsapp: "", tel: "" };
  }

  const national = turkishNational(digits);
  if (isTurkishNational(national) && !looksInternational(raw, digits)) {
    const whatsapp = `90${national}`;
    return {
      raw,
      digits: whatsapp,
      kind: "tr",
      display: formatTurkishDisplay(national),
      whatsapp,
      tel: `+${whatsapp}`,
    };
  }

  if (looksInternational(raw, digits) || (digits.length >= 11 && digits.length <= 15 && !digits.startsWith("0") && !digits.startsWith("90"))) {
    const intl = stripTrunk(digits);
    return {
      raw,
      digits: intl,
      kind: "international",
      display: formatInternationalDisplay(intl),
      whatsapp: intl,
      tel: `+${intl}`,
    };
  }

  return {
    raw,
    digits,
    kind: "unknown",
    display: raw,
    whatsapp: digits.length >= 11 ? digits : "",
    tel: digits ? `+${digits}` : "",
  };
}

export function formatPhoneDisplay(value: unknown): string {
  const normalized = normalizePhone(value);
  return normalized.display || String(value ?? "").trim();
}

export function persistPhone(value: unknown): string {
  const normalized = normalizePhone(value);
  if (normalized.kind === "empty") return "";
  if (normalized.kind === "tr" || normalized.kind === "international") return normalized.display;
  return String(value ?? "").trim();
}

export function whatsappDigits(value: unknown): string {
  return normalizePhone(value).whatsapp;
}

export function whatsappHref(phone: unknown, text = ""): string {
  const digits = whatsappDigits(phone);
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return digits ? `https://wa.me/${digits}${query}` : `https://wa.me/${query}`;
}

export function telHref(phone: unknown): string {
  const tel = normalizePhone(phone).tel;
  return tel ? `tel:${tel}` : "";
}

export function phonesMatch(a: unknown, b: unknown): boolean {
  const left = normalizePhone(a);
  const right = normalizePhone(b);
  if (left.whatsapp && right.whatsapp) return left.whatsapp === right.whatsapp;
  return digitsOnly(a) === digitsOnly(b);
}
