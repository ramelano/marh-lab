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

/** Strict, positive TL entry parser. Accepts TR grouping or a decimal dot with 1–2 digits;
 * refuses ambiguous malformed grouping and values that cannot safely be represented in kuruş. */
export function parseMoneyEntry(input: unknown): number {
  const raw=String(input??"").trim().replace(/^₺\s*/,"").replace(/\s*TL$/i,"").trim();
  if(!raw) return NaN;
  const s=raw.replace(/[\u00a0\u202f]/g," ");
  const tr=/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+)(?:,\d{0,2})?$/;
  const decimalDot=/^\d+\.\d{1,2}$/;
  let normalized:string;
  if(tr.test(s)) normalized=s.replace(/[. ]/g,"").replace(",",".");
  else if(decimalDot.test(s)) normalized=s;
  else return NaN;
  const [whole,fraction=""]=normalized.split(".");
  const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(cents) && cents>=0 ? cents/100 : NaN;
}
export function formatMoneyEntry(value: number): string {
  return Number.isFinite(value) && value>=0 ? value.toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2}) : "";
}
export function normalizeMoneyEntry(value: string): string {
  const amount=parseMoneyEntry(value);
  return Number.isFinite(amount)?formatMoneyEntry(amount):value;
}

export function MoneyAmountInput({value,onChange,autoFocus=false,label="Tutar (KDV dahil)",attempted=false}:{value:string;onChange:(v:string)=>void;autoFocus?:boolean;label?:string;attempted?:boolean}) {
  const amount=parseMoneyEntry(value);
  const invalid=(attempted||Boolean(value.trim()))&&(!Number.isFinite(amount)||amount<=0);
  return <label className="fx-amount">
    <span>{label}</span>
    <div className="fx-amount-control" data-invalid={invalid}><i aria-hidden="true">₺</i>
      <input autoFocus={autoFocus} inputMode="decimal" enterKeyHint="done" value={value}
        onChange={e=>onChange(e.target.value)} onBlur={()=>onChange(normalizeMoneyEntry(value))}
        placeholder="0,00" aria-label="Tutar (TL)" aria-invalid={invalid} />
    </div>
    {invalid?<small role="alert" className="fx-money-error">Geçerli bir tutar girin (ör. 13.300,50).</small>:
      <small>{Number.isFinite(amount)&&amount>0? "Tutar: ₺"+formatMoneyEntry(amount):"Örn. 13.300,50"}</small>}
  </label>;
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
