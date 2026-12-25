import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, MessageCircle, Send, X } from "lucide-react";
import { KVKK_VERSION, legalHref } from "../config/legal";
import { demoWhatsappText, validateDemoRequest, type DemoRequestErrors } from "../lib/demo-request";
import { submitDemoRequest } from "../lib/member-api";
import { salesWhatsAppUrl } from "../lib/brand";

export const OPEN_DEMO_EVENT = "marhlab:open-demo";
export function openDemoDialog() { window.dispatchEvent(new Event(OPEN_DEMO_EVENT)); }

export default function DemoRequestDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", company: "", note: "", kvkk: false, website: "" });
  const [errors, setErrors] = useState<DemoRequestErrors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState("");
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc); }, [onClose]);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const waText = demoWhatsappText(form);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateDemoRequest(form);
    setErrors(found); setServerError("");
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await submitDemoRequest({ name: form.name.trim(), phone: form.phone.trim(), company: form.company.trim(), note: form.note.trim(), kvkk: form.kvkk, kvkk_version: KVKK_VERSION, website: form.website });
      setDone(true);
    } catch (error) {
      const err = error as Error & { fields?: DemoRequestErrors; code?: string };
      if (err.fields) setErrors(err.fields);
      setServerError(err.code === "rate_limited" ? err.message : "Talep şu an gönderilemedi. WhatsApp'tan doğrudan yazabilirsiniz.");
    } finally { setBusy(false); }
  };
  return (
    <div className="mx-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="mx-modal lg-sheet" role="dialog" aria-modal="true" aria-labelledby="demo-title">
        <button type="button" className="mx-icon-btn mx-modal-close" onClick={onClose} aria-label="Kapat"><X size={18} /></button>
        {done ? (
          <div className="mx-demo-done">
            <span className="mx-done-ic" aria-hidden="true"><CheckCircle2 size={30} /></span>
            <h2 id="demo-title">Talebiniz alındı</h2>
            <p>En kısa sürede sizi arayıp kısa bir demo planlayacağız. Beklemek istemezseniz WhatsApp'tan hemen yazabilirsiniz.</p>
            <a className="mx-btn mx-btn-wa" href={salesWhatsAppUrl(waText)} target="_blank" rel="noreferrer"><MessageCircle size={17} />WhatsApp'ı aç</a>
            <button type="button" className="mx-btn mx-btn-ghost" onClick={onClose}>Kapat</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <h2 id="demo-title">Ücretsiz demo isteyin</h2>
            <p className="mx-modal-sub">Bilgilerinizi bırakın, sizi arayıp 15 dakikalık bir demo yapalım. Kayıt veya kart bilgisi gerekmez.</p>
            <div className="mx-form-grid">
              <label>Ad soyad<input ref={first} value={form.name} onChange={set("name")} autoComplete="name" aria-invalid={Boolean(errors.name)} maxLength={120} />{errors.name && <small className="mx-err">{errors.name}</small>}</label>
              <label>Telefon<input value={form.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" placeholder="0555 123 45 67" aria-invalid={Boolean(errors.phone)} maxLength={30} />{errors.phone && <small className="mx-err">{errors.phone}</small>}</label>
              <label className="mx-span">Firma adı<input value={form.company} onChange={set("company")} autoComplete="organization" aria-invalid={Boolean(errors.company)} maxLength={160} />{errors.company && <small className="mx-err">{errors.company}</small>}</label>
              <label className="mx-span">Not <span className="mx-opt">(isteğe bağlı)</span><textarea value={form.note} onChange={set("note")} rows={3} maxLength={1000} placeholder="Ör. aylık teklif sayınız, kullandığınız sistemler" /></label>
              <label className="mx-hp" aria-hidden="true">Web sitesi<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} /></label>
            </div>
            <label className="mx-check">
              <input type="checkbox" checked={form.kvkk} onChange={set("kvkk")} aria-invalid={Boolean(errors.kvkk)} />
              <span><a href={legalHref("kvkk")} target="_blank" rel="noreferrer">KVKK Aydınlatma Metni</a>'ni okudum; demo talebime dönüş yapılması için bilgilerimin işlenmesini kabul ediyorum.</span>
            </label>
            {errors.kvkk && <small className="mx-err">{errors.kvkk}</small>}
            {serverError && <p className="mx-alert" role="alert">{serverError}</p>}
            <div className="mx-modal-actions">
              <a className="mx-btn mx-btn-ghost" href={salesWhatsAppUrl(waText.replace("demo talebi gönderdim", "demo hakkında bilgi almak istiyorum"))} target="_blank" rel="noreferrer"><MessageCircle size={16} />WhatsApp'tan yaz</a>
              <button type="submit" className="mx-btn mx-btn-primary" disabled={busy}><Send size={16} />{busy ? "Gönderiliyor…" : "Talebi gönder"}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
