// Demo request form validation and WhatsApp follow-up text (pure, unit tested).
export type DemoRequestInput = { name: string; phone: string; company: string; note?: string; kvkk: boolean };
export type DemoRequestErrors = Partial<Record<"name" | "phone" | "company" | "kvkk", string>>;

export function validateDemoRequest(input: DemoRequestInput): DemoRequestErrors {
  const errors: DemoRequestErrors = {};
  const digits = String(input.phone || "").replace(/\D/g, "");
  if (String(input.name || "").trim().length < 2) errors.name = "Ad soyad gerekli.";
  if (String(input.company || "").trim().length < 2) errors.company = "Firma adı gerekli.";
  if (!/^[+0-9 ()-]{7,30}$/.test(String(input.phone || "").trim()) || digits.length < 10 || digits.length > 13) errors.phone = "Geçerli bir telefon numarası girin (ör. 0555 123 45 67).";
  if (!input.kvkk) errors.kvkk = "Devam etmek için aydınlatma metnini onaylayın.";
  return errors;
}

export function demoWhatsappText(input: { name: string; company: string; note?: string }) {
  const lines = ["Merhaba, MARH-LAB için demo talebi gönderdim.", "Ad soyad: " + input.name.trim(), "Firma: " + input.company.trim()];
  if (input.note && input.note.trim()) lines.push("Not: " + input.note.trim().slice(0, 300));
  return lines.join("\n");
}

export const DEMO_STATUS_LABELS: Record<string, string> = { new: "Yeni", contacted: "Görüşüldü", converted: "Firma açıldı", dropped: "Vazgeçti" };
