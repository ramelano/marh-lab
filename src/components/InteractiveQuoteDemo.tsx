import React, { useId, useState } from "react";
import { ArrowRight, RefreshCw, Calculator, Check, Info } from "lucide-react";
import { calcQuoteTotals } from "../lib/pricing";
import { demoNumber, demoFrame } from "../lib/public-demo";
import { openDemoDialog } from "./DemoRequestDialog";

const SYSTEMS = [
  { name: "Motorlu giyotin", price: 12500, panels: 3 },
  { name: "Katlanır cam balkon", price: 5900, panels: 5 },
  { name: "Sürme cam balkon", price: 6900, panels: 4 },
  { name: "Isıcamlı cam balkon", price: 9800, panels: 4 },
];
const money = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2 }).format(n);
const area = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " m²";
const FIELDS = [
  { key: "width", label: "Genişlik (cm)", min: 50, max: 1500, integer: false },
  { key: "height", label: "Yükseklik (cm)", min: 50, max: 400, integer: false },
  { key: "panels", label: "Kanat sayısı", min: 2, max: 12, integer: true },
  { key: "quantity", label: "Adet", min: 1, max: 20, integer: true },
] as const;
const INITIAL = { width: "420", height: "220", panels: "3", quantity: "1" };

function DemoDrawing({ width, height, panels, horizontal }: { width: number; height: number; panels: number; horizontal: boolean }) {
  const id = useId();
  const { x, y, w, h } = demoFrame(width, height);
  const right = x+w, bottom = y+h;
  return <svg role="img" aria-label={width+" cm genişlik, "+height+" cm yükseklik, "+panels+" kanatlı şematik çizim"} viewBox="0 0 380 242" className="lp-demo-svg">
    <defs>
      <linearGradient id={id+"glass"} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e0f2fe"/><stop offset="1" stopColor="#93c5fd"/></linearGradient>
      <marker id={id+"arrow"} viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 8 0 L 0 4 L 8 8" fill="none" stroke="currentColor" strokeWidth="1.1"/></marker>
    </defs>
    <g stroke="currentColor" strokeWidth="1" opacity=".8" fill="none">
      <path d={`M ${x} ${y-4} V ${y-24} M ${right} ${y-4} V ${y-24} M ${right+4} ${y} H ${right+27} M ${right+4} ${bottom} H ${right+27}`}/>
      <line x1={x+2} x2={right-2} y1={y-15} y2={y-15} markerStart={`url(#${id}arrow)`} markerEnd={`url(#${id}arrow)`}/>
      <line x1={right+19} x2={right+19} y1={y+2} y2={bottom-2} markerStart={`url(#${id}arrow)`} markerEnd={`url(#${id}arrow)`}/>
    </g>
    <text x={x+w/2} y={y-23} textAnchor="middle" fill="currentColor" fontSize="12" fontWeight="600">{width.toLocaleString("tr-TR")} cm</text>
    <text x={right+31} y={y+h/2} transform={`rotate(90 ${right+31} ${y+h/2})`} textAnchor="middle" fill="currentColor" fontSize="12" fontWeight="600">{height.toLocaleString("tr-TR")} cm</text>
    <rect x={x} y={y} width={w} height={h} rx="2" fill={`url(#${id}glass)`} stroke="#314b69" strokeWidth="3"/>
    {Array.from({ length: panels-1 }, (_, i) => horizontal
      ? <line key={i} x1={x} x2={right} y1={y+h*(i+1)/panels} y2={y+h*(i+1)/panels} stroke="#314b69" strokeWidth="2.2"/>
      : <line key={i} x1={x+w*(i+1)/panels} x2={x+w*(i+1)/panels} y1={y} y2={bottom} stroke="#314b69" strokeWidth="2.2"/>)}
    <text x="174" y="230" textAnchor="middle" fill="currentColor" fontSize="11.5">{panels} kanat · Üretim çizimi değildir</text>
  </svg>;
}

export default function InteractiveQuoteDemo() {
  const [system, setSystem] = useState(0);
  const [fields, setFields] = useState(INITIAL);
  const [discount, setDiscount] = useState(0);
  const [vat, setVat] = useState(true);
  const current = SYSTEMS[system];
  const values = FIELDS.map(f => demoNumber(fields[f.key], f.min, f.max, f.integer));
  const [width, height, panels, quantity] = values;
  const totals = width !== null && height !== null && panels !== null && quantity !== null
    ? calcQuoteTotals([{ widthCm: width, heightCm: height, quantity, unitPrice: current.price }], discount, vat, 20)
    : null;
  const reset = () => { setSystem(0); setFields(INITIAL); setDiscount(0); setVat(true); };

  return <div className="lp-card lp-live-demo">
    <div className="lp-demo-inputs">
      <div className="lp-demo-head"><span><Calculator size={18}/> Teklif hesaplayıcı</span><button type="button" className="lp-demo-reset" onClick={reset}><RefreshCw size={14}/> Sıfırla</button></div>
      <label>Sistem<select value={system} onChange={e => { const idx = Number(e.target.value); setSystem(idx); setFields(f => ({ ...f, panels: String(SYSTEMS[idx].panels) })); }}>{SYSTEMS.map((s,i) => <option key={s.name} value={i}>{s.name}</option>)}</select></label>
      <div className="lp-demo-fields">
        {FIELDS.map((f, i) => <label key={f.key}>{f.label}
          <input type="number" inputMode={f.integer ? "numeric" : "decimal"} min={f.min} max={f.max} step={f.integer ? 1 : "any"} value={fields[f.key]} aria-invalid={values[i] === null} aria-describedby={values[i] === null ? "demo-"+f.key+"-error" : undefined} onChange={e => setFields(v => ({...v, [f.key]: e.target.value}))}/>
          {values[i] === null && <small id={"demo-"+f.key+"-error"} className="lp-demo-error">{f.min}–{f.max} arası {f.integer ? "tam sayı" : "değer"} girin.</small>}
        </label>)}
      </div>
      <label className="lp-demo-range">İndirim <b>%{discount}</b><input type="range" min="0" max="25" value={discount} onChange={e => setDiscount(Number(e.target.value))}/></label>
      <label className="lp-demo-toggle"><input type="checkbox" checked={vat} onChange={e => setVat(e.target.checked)}/> KDV dahil (%20, örnek)</label>
      <p className="lp-demo-note"><Check size={16}/> Hesaplamayı denemek için giriş veya kayıt gerekmez.</p>
    </div>
    <div className="lp-demo-result">
      <div className="lp-demo-result-head"><span className="lp-demo-result-label">Teknik ön izleme</span><span className="lp-demo-example">Örnek hesaplama</span></div>
      <div className="lp-demo-drawing">
        {width !== null && height !== null && panels !== null ? <DemoDrawing width={width} height={height} panels={panels} horizontal={system === 0}/> : <p className="lp-demo-invalid">Ön izleme için geçerli ölçü ve kanat sayısı girin.</p>}
      </div>
      <div className="lp-demo-breakdown">
        <span>Toplam alan</span><b>{totals ? area(totals.totalArea) : "—"}</b>
        <span>Örnek birim fiyat</span><b>{money(current.price)}/m²</b>
        <span>Ara toplam</span><b>{totals ? money(totals.subtotal) : "—"}</b>
        <span>İndirim (%{discount})</span><b>{totals ? (totals.discountAmount > 0 ? "−" : "")+money(totals.discountAmount) : "—"}</b>
        <span>KDV</span><b>{totals ? vat ? money(totals.vatAmount) : "Hariç" : "—"}</b>
      </div>
      <div className="lp-demo-total" aria-live="polite"><span>Örnek teklif toplamı</span><strong>{totals ? money(totals.grandTotal) : "—"}</strong></div>
      <p className="lp-demo-note"><Info size={16}/> Fiyatlar ve çizim temsilidir; ticari teklif veya üretim belgesi değildir.</p>
      <button type="button" className="lp-btn lp-btn-primary lp-demo-cta" onClick={openDemoDialog}>Firmanıza özel demo isteyin <ArrowRight size={18}/></button>
    </div>
  </div>;
}
