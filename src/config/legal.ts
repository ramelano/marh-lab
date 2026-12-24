// Legal identity and document versions.
// The identity fields are edited in the admin panel (Ayarlar → Yasal bilgiler) and stored in
// public.app_legal_settings; public pages read them through the edge function (legal_info).
// These defaults are used when the edge function is unreachable.

/** Bump this to make every firm user accept the terms again. Changing the identity fields does NOT. */
export const TERMS_VERSION = "2026-12-17";
export const KVKK_VERSION = TERMS_VERSION;

/** Login/IP history retention (days). Enforced by pg_cron and by the edge function. */
export const LOGIN_LOG_RETENTION_DAYS = 180;

export type LegalInfo = {
  service_name: string;
  controller_name: string;
  contact_email: string;
  address: string;
  phone: string;
  kep: string;
  mersis: string;
};

export const LEGAL_DEFAULTS: LegalInfo = {
  service_name: "MARH-LAB Software",
  controller_name: "",
  contact_email: "durmazdurmaz982@gmail.com",
  address: "",
  phone: "",
  kep: "",
  mersis: "",
};

export const LEGAL_PLACEHOLDERS: Record<keyof LegalInfo, string> = {
  service_name: "MARH-LAB Software",
  controller_name: "[Veri sorumlusu bilgisi eklenecek]",
  contact_email: "[E-posta adresi eklenecek]",
  address: "[Adres bilgisi eklenecek]",
  phone: "",
  kep: "",
  mersis: "",
};

/** Field value or its visible placeholder (empty fields are shown as placeholders in the texts). */
export function legalValue(info: Partial<LegalInfo> | null | undefined, key: keyof LegalInfo) {
  const value = String(info?.[key] ?? "").trim();
  return value || LEGAL_PLACEHOLDERS[key];
}

export function mergeLegalInfo(input: Partial<LegalInfo> | null | undefined): LegalInfo {
  const out = { ...LEGAL_DEFAULTS };
  if (input && typeof input === "object") {
    (Object.keys(LEGAL_DEFAULTS) as (keyof LegalInfo)[]).forEach((key) => {
      const value = input[key];
      if (typeof value === "string") out[key] = value.trim();
    });
  }
  if (!out.service_name) out.service_name = LEGAL_DEFAULTS.service_name;
  return out;
}

export type LegalDoc = "kullanici-sozlesmesi" | "kvkk" | "gizlilik";
export const LEGAL_DOCS: { id: LegalDoc; label: string }[] = [
  { id: "kullanici-sozlesmesi", label: "Kullanıcı Sözleşmesi" },
  { id: "kvkk", label: "KVKK Aydınlatma Metni" },
  { id: "gizlilik", label: "Gizlilik ve Çerez Politikası" },
];
export function legalHref(doc: LegalDoc) { return "#/yasal/" + doc; }
export function parseLegalHash(hash: string): LegalDoc | null {
  const match = /^#\/yasal\/([a-z-]+)/.exec(hash || "");
  const id = match?.[1];
  return id === "kullanici-sozlesmesi" || id === "kvkk" || id === "gizlilik" ? id : null;
}
