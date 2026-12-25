import React from "react";
import { PROFIT_TIER_LABELS, formatProjectCode, type ProfitTier, type WorkshopSettings } from "../lib/workshop-settings";
import { persistPhone } from "../lib/phone";

type Props = {
  settings: WorkshopSettings;
  onChange: (patch: Partial<WorkshopSettings>) => void;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[11px] text-slate-400 mb-1">{label}</span>
      {children}
    </label>
  );
}

const inputClass = "w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white";

export function WorkshopSettingsCard({ settings, onChange }: Props) {
  const num = (key: keyof WorkshopSettings) => (
    <input
      type="number"
      value={Number(settings[key] ?? 0)}
      onChange={(e) => onChange({ [key]: Number(e.target.value) } as Partial<WorkshopSettings>)}
      className={inputClass}
    />
  );
  const toggle = (key: keyof WorkshopSettings, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(settings[key])}
      onClick={() => onChange({ [key]: !settings[key] } as Partial<WorkshopSettings>)}
      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs font-semibold ${settings[key] ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-slate-700 bg-slate-950 text-slate-300"}`}
    >
      <span>{label}</span>
      <span>{settings[key] ? "Açık" : "Kapalı"}</span>
    </button>
  );

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5" aria-labelledby="workshop-settings-title">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">Sektörel Ayarlar</div>
        <h2 id="workshop-settings-title" className="text-lg font-bold text-white">KDV, Kâr, İşçilik, Fire ve Proje Kodu</h2>
        <p className="text-xs text-slate-400 mt-1">Bu değerler teklif, cam siparişi ve kesim listesinde kullanılır. Kayıtlar firmaya özeldir; bulut tablosu yoksa bu cihazda saklanır.</p>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">Kalem bazlı KDV</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {toggle("vatOnProjects", "Projelerde KDV Ekle")}
          {toggle("vatOnAluminum", "Alüminyuma KDV Ekle")}
          {toggle("vatOnGlass", "Cama KDV Ekle")}
          {toggle("vatOnAccessory", "Aksesuara KDV Ekle")}
        </div>
        <Field label="KDV oranı (%)">{num("vatRate")}</Field>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">3 kademeli kâr oranları</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Bayi kâr oranı (%)">{num("dealerProfitPct")}</Field>
          <Field label="Demonte kâr oranı (%)">{num("knockdownProfitPct")}</Field>
          <Field label="Perakende kâr oranı (%)">{num("retailProfitPct")}</Field>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Varsayılan kâr kademesi">
          {(Object.keys(PROFIT_TIER_LABELS) as ProfitTier[]).map((tier) => (
            <button key={tier} type="button" role="radio" aria-checked={settings.defaultProfitTier === tier} onClick={() => onChange({ defaultProfitTier: tier })} className={`rounded-xl px-3 py-2 text-xs font-bold border ${settings.defaultProfitTier === tier ? "bg-amber-500 text-slate-950 border-amber-400" : "bg-slate-950 text-slate-300 border-slate-700"}`}>
              {PROFIT_TIER_LABELS[tier]}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">İşçilik birim ücretleri</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Field label="Montaj işçilik ₺/m²">{num("installLaborPerM2")}</Field>
          <Field label="Montaj işçilik ₺/mtül">{num("installLaborPerMtul")}</Field>
          <Field label="Demonte işçilik ₺/m²">{num("knockdownLaborPerM2")}</Field>
          <Field label="Demonte işçilik ₺/mtül">{num("knockdownLaborPerMtul")}</Field>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">Atölye fire ve kesim</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Field label="Fire oranı (%)">{num("scrapRatePct")}</Field>
          <Field label="Maksimum fire uzunluğu (mm)">{num("maxScrapLengthMm")}</Field>
          <Field label="Testere bıçak kalınlığı (mm)">{num("sawKerfMm")}</Field>
          <Field label="Başlangıç/bitiş kesim payı (mm)">{num("cutAllowanceMm")}</Field>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">Proje kodu sayacı</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Proje kodu ön eki">
            <input value={settings.projectCodePrefix} onChange={(e) => onChange({ projectCodePrefix: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Sıradaki değer">{num("projectCodeNext")}</Field>
          <div className="flex items-end">{toggle("projectCodePadded", "Sıfır dolgulu kod")}</div>
        </div>
        <p className="text-[11px] text-slate-500">Sonraki kod: <b className="text-slate-200">{formatProjectCode(settings.projectCodePrefix, settings.projectCodeNext, settings.projectCodePadded)}</b></p>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">PDF ayarları</h3>
        {toggle("pdfGlassWhite", "PDF'te camları beyaz göster")}
        {toggle("pdfShowProjectFeatures", "PDF'te proje özelliklerini göster")}
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">Camcı paylaşımı</h3>
        <Field label="Varsayılan Camcı WhatsApp Numarası">
          <input
            className={inputClass}
            value={settings.supplierWhatsapp}
            onChange={(e) => onChange({ supplierWhatsapp: e.target.value })}
            onBlur={() => onChange({ supplierWhatsapp: persistPhone(settings.supplierWhatsapp) || settings.supplierWhatsapp })}
            placeholder="+90 500 000 00 00"
            inputMode="tel"
            autoComplete="tel"
          />
        </Field>
        <p className="text-[11px] text-slate-500">Cam siparişi WhatsApp metni bu numaraya açılır. Teklif paylaşımı müşteri kartındaki numarayı kullanır.</p>
      </div>
    </section>
  );
}
