// "Şeffaflığı Azalt" anahtarı ve "Cam yoğunluğu" seçimi (üye ve admin ayarlarında ortak).
import React from "react";
import { effectiveReduced, GLASS_DENSITIES, GlassPrefs, SystemTransparency } from "../lib/glass-prefs";

export function GlassSettingsCard({ prefs, system, onChange, variant = "member" }: { prefs: GlassPrefs; system: SystemTransparency; onChange: (patch: Partial<GlassPrefs>) => void; variant?: "member" | "admin" }) {
  const reduced = effectiveReduced(prefs, system);
  const systemWants = system.reducedTransparency || system.contrastMore;
  const source = prefs.reduce === "auto"
    ? (systemWants ? "Cihazınızın erişilebilirlik ayarı (Şeffaflığı Azalt / Yüksek kontrast) nedeniyle açık." : "Cihaz ayarını izler; siz değiştirene kadar otomatik.")
    : "Sizin seçiminiz geçerli.";
  return (
    <section className={"glass-prefs-card " + (variant === "admin" ? "admin-card profile-settings-card" : "bg-slate-900 border border-slate-800 rounded-2xl p-5")} aria-labelledby={"glass-prefs-title-" + variant}>
      <div className="glass-prefs-head">
        <h2 id={"glass-prefs-title-" + variant} className="text-sm font-bold text-white">Liquid Glass Görünümü</h2>
        <p className="text-xs text-slate-400 mt-1">Cam yüzeylerin saydamlığını ayarlayın. Değişiklik anında uygulanır ve bu cihazda sizin için saklanır.</p>
      </div>
      <div className="glass-prefs-row">
        <div className="glass-prefs-copy">
          <b>Şeffaflığı Azalt</b>
          <small>{source}</small>
        </div>
        <button type="button" role="switch" aria-checked={reduced} aria-label="Şeffaflığı Azalt" className={"glass-switch" + (reduced ? " is-on" : "")} onClick={() => onChange({ reduce: reduced ? "off" : "on" })}>
          <span className="glass-switch-knob" aria-hidden="true" />
        </button>
      </div>
      {prefs.reduce !== "auto" && (
        <button type="button" className="glass-prefs-auto" onClick={() => onChange({ reduce: "auto" })}>Cihaz ayarını izle (otomatik)</button>
      )}
      <div className="glass-prefs-density">
        <span id={"glass-density-label-" + variant}>Cam yoğunluğu</span>
        <div className="glass-seg" role="radiogroup" aria-labelledby={"glass-density-label-" + variant} aria-disabled={reduced}>
          {GLASS_DENSITIES.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={prefs.density === d.id} disabled={reduced} title={d.hint} className={prefs.density === d.id ? "is-active" : ""} onClick={() => onChange({ density: d.id })}>{d.label}</button>
          ))}
        </div>
        <small>{reduced ? "Şeffaflığı Azalt açıkken yüzeyler düz ve opak olur." : GLASS_DENSITIES.find((d) => d.id === prefs.density)?.hint}</small>
      </div>
    </section>
  );
}
