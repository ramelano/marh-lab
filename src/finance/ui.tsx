// Ön muhasebe arayüz yardımcıları (Liquid Glass ile uyumlu, Türkçe, mobil öncelikli).
import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function tl(value: number, opts: { sign?: boolean; compact?: boolean } = {}) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  const body = opts.compact && abs >= 1_000_000 ? (abs / 1_000_000).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " mn" : abs.toLocaleString("tr-TR", { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const sign = n < 0 ? "−" : opts.sign && n > 0 ? "+" : "";
  return sign + "₺" + body;
}
export function dateTR(iso: string) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + "." + m[2] + "." + m[1] : "—";
}
export function relativeDue(iso: string, today: string) {
  if (!iso) return "";
  const diff = Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
  if (diff === 0) return "Bugün";
  if (diff === 1) return "Yarın";
  if (diff === -1) return "Dün";
  return diff < 0 ? Math.abs(diff) + " gün gecikti" : diff + " gün sonra";
}
/** "1.250,50" / "1250.5" / "₺ 1 250" → 1250.5 (Türkçe yazımı anlar). */
export function parseAmount(input: unknown) {
  let s = String(input ?? "").replace(/[₺\s]/g, "").replace(/TL$/i, "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
  else if (/^\d{1,3}\.\d{3}$/.test(s)) s = s.replace(".", "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

export function Sheet({ title, subtitle, onClose, children, footer, wide = false, labelledBy }: { title: React.ReactNode; subtitle?: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; labelledBy?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  const id = labelledBy || "fx-sheet-title";
  // Cam kartların backdrop-filter'ı position:fixed için yeni bir taşıyıcı oluşturur; sayfa her zaman
  // görünüm alanına sabitlensin diye tema köküne (.lg-root) portal ile taşınır.
  const host = typeof document !== "undefined" ? (document.querySelector(".lg-root") as HTMLElement | null) || document.body : null;
  const node = (
    <div className="fx-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className={"fx-sheet" + (wide ? " is-wide" : "")} role="dialog" aria-modal="true" aria-labelledby={id}>
        <span className="fx-grabber" aria-hidden="true" />
        <header className="fx-sheet-head">
          <div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className="fx-icon-btn" onClick={onClose} aria-label="Kapat"><X className="w-5 h-5" /></button>
        </header>
        <div className="fx-sheet-body">{children}</div>
        {footer && <footer className="fx-sheet-foot">{footer}</footer>}
      </section>
    </div>
  );
  return host ? createPortal(node, host) : node;
}

export function Segmented<T extends string>({ value, options, onChange, label, scroll = false }: { value: T; options: Array<{ value: T; label: string; icon?: React.ComponentType<{ className?: string }>; badge?: number }>; onChange: (v: T) => void; label: string; scroll?: boolean }) {
  return (
    <div className={"fx-seg" + (scroll ? " is-scroll" : "")} role="tablist" aria-label={label}>
      {options.map(({ value: v, label: l, icon: Icon, badge }) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} className={value === v ? "is-active" : ""} onClick={() => onChange(v)}>
          {Icon && <Icon className="w-4 h-4" />}<span>{l}</span>{badge ? <b>{badge}</b> : null}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children, wide = false }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={"fx-field" + (wide ? " is-wide" : "")}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Empty({ icon: Icon, title, text, action }: { icon: React.ComponentType<{ className?: string }>; title: string; text: string; action?: React.ReactNode }) {
  return <div className="fx-empty"><span><Icon className="w-6 h-6" /></span><b>{title}</b><p>{text}</p>{action}</div>;
}

export function Progress({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  return <div className="fx-progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: pct + "%" }} /></div>;
}
