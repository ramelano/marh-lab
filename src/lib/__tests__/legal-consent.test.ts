import { describe, expect, it } from "vitest";
import { LEGAL_DEFAULTS, LEGAL_PLACEHOLDERS, LOGIN_LOG_RETENTION_DAYS, TERMS_VERSION, legalHref, legalValue, mergeLegalInfo, parseLegalHash } from "../../config/legal";
import { kvkkDocument, legalDocument, privacyDocument, termsDocument } from "../../legal/texts";
import { COOKIE_CONSENT_KEY, STORAGE_INVENTORY, analyticsAllowed, parseConsent, readCookieConsent } from "../consent";
import { DEMO_STATUS_LABELS, demoWhatsappText, validateDemoRequest } from "../demo-request";

const flat = (doc: ReturnType<typeof termsDocument>) => [doc.title, doc.intro, ...doc.sections.flatMap((s) => [s.heading, ...(s.paragraphs || []), ...(s.items || [])])].join("\n");

describe("legal config", () => {
  it("has neutral defaults and placeholders", () => {
    expect(LEGAL_DEFAULTS.service_name).toBe("MARH-LAB Software");
    expect(LEGAL_DEFAULTS.controller_name).toBe("");
    expect(LEGAL_DEFAULTS.address).toBe("");
    expect(legalValue(LEGAL_DEFAULTS, "controller_name")).toBe("[Veri sorumlusu bilgisi eklenecek]");
    expect(legalValue({ controller_name: "  Örnek Ltd. " }, "controller_name")).toBe("Örnek Ltd.");
    expect(LOGIN_LOG_RETENTION_DAYS).toBe(180);
    expect(LEGAL_PLACEHOLDERS.address).toContain("eklenecek");
  });
  it("merges only known string fields and keeps the service name", () => {
    const merged = mergeLegalInfo({ service_name: " ", contact_email: " a@b.co ", evil: "x" } as never);
    expect(merged.service_name).toBe("MARH-LAB Software");
    expect(merged.contact_email).toBe("a@b.co");
    expect("evil" in merged).toBe(false);
    expect(mergeLegalInfo(null)).toEqual(LEGAL_DEFAULTS);
  });
  it("parses legal hashes", () => {
    expect(parseLegalHash(legalHref("kvkk"))).toBe("kvkk");
    expect(parseLegalHash("#/yasal/kullanici-sozlesmesi")).toBe("kullanici-sozlesmesi");
    expect(parseLegalHash("#/yasal/bilinmeyen")).toBeNull();
    expect(parseLegalHash("#/landing")).toBeNull();
  });
});

describe("legal texts", () => {
  const info = mergeLegalInfo(null);
  it("covers the required terms topics", () => {
    const t = flat(termsDocument(info));
    for (const word of ["Abonelik", "ödeme", "askıya", "sona er", "Veri", "dışa aktar", "sorumluluk", "Türkiye Cumhuriyeti", "Konya"]) expect(t.toLowerCase()).toContain(word.toLowerCase());
    expect(termsDocument(info).version).toBe(TERMS_VERSION);
  });
  it("KVKK text lists login logs with 180-day retention, transfers and md. 11 rights", () => {
    const k = flat(kvkkDocument(info));
    expect(k).toContain("180 gün");
    expect(k).toContain("IP");
    expect(k).toMatch(/demo/i);
    expect(k).toContain("Supabase");
    expect(k).toContain("GitHub Pages");
    expect(k).toContain("md. 11");
    expect(k).toContain("[Veri sorumlusu bilgisi eklenecek]");
    expect(k).toContain("durmazdurmaz982@gmail.com");
  });
  it("privacy text lists the actual storage keys", () => {
    const p = flat(privacyDocument(info));
    expect(p).toContain(COOKIE_CONSENT_KEY);
    for (const item of STORAGE_INVENTORY) expect(p).toContain(item.name);
  });
  it("uses filled-in values when provided and shows placeholders by default", () => {
    const filled = flat(legalDocument("kvkk", { ...info, controller_name: "Örnek Yazılım Ltd. Şti.", address: "Selçuklu / Konya" }));
    expect(filled).toContain("Örnek Yazılım Ltd. Şti.");
    expect(filled).not.toContain("[Veri sorumlusu bilgisi eklenecek]");
    const all = ["kullanici-sozlesmesi", "kvkk", "gizlilik"].map((d) => flat(legalDocument(d as never, info))).join("\n");
    // With the default (empty) controller every document shows the placeholder instead of a person.
    expect(all.split("[Veri sorumlusu bilgisi eklenecek]").length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe("cookie consent", () => {
  it("parses stored consent strictly", () => {
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent("{bad")).toBeNull();
    expect(parseConsent(JSON.stringify({ analytics: "yes", decidedAt: "x", version: 1 }))).toBeNull();
    const ok = parseConsent(JSON.stringify({ analytics: true, decidedAt: "2026-12-17T00:00:00Z", version: 1 }));
    expect(ok?.analytics).toBe(true);
    expect(analyticsAllowed(ok)).toBe(true);
    expect(analyticsAllowed(null)).toBe(false);
    expect(readCookieConsent({ getItem: () => JSON.stringify({ analytics: false, decidedAt: "d", version: 1 }) })?.analytics).toBe(false);
  });
  it("classifies essential vs analytics storage", () => {
    expect(STORAGE_INVENTORY.some((i) => i.group === "essential")).toBe(true);
    expect(STORAGE_INVENTORY.filter((i) => i.group === "analytics").map((i) => i.where).join(" ")).toContain("marhlab.site-visit");
  });
});

describe("demo request", () => {
  it("validates fields and KVKK consent", () => {
    expect(validateDemoRequest({ name: "Ali Veli", phone: "0555 123 45 67", company: "Örnek Cam", kvkk: true })).toEqual({});
    const errors = validateDemoRequest({ name: "A", phone: "12", company: "", kvkk: false });
    expect(Object.keys(errors).sort()).toEqual(["company", "kvkk", "name", "phone"]);
    expect(validateDemoRequest({ name: "Ali", phone: "+90 (555) 123-4567", company: "Cam", kvkk: true }).phone).toBeUndefined();
  });
  it("builds the WhatsApp follow-up and status labels", () => {
    expect(demoWhatsappText({ name: " Ali ", company: "Cam", note: "" })).toBe("Merhaba, MARH-LAB için demo talebi gönderdim.\nAd soyad: Ali\nFirma: Cam");
    expect(DEMO_STATUS_LABELS).toMatchObject({ new: "Yeni", contacted: "Görüşüldü", converted: "Firma açıldı", dropped: "Vazgeçti" });
  });
});
