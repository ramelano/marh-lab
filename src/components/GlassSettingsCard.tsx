// "Şeffaflığı Azalt", "Cam yoğunluğu" ve özel arka plan görseli (üye ve admin ayarlarında ortak).
import React from "react";
import { effectiveReduced, GLASS_DENSITIES, GlassPrefs, SystemTransparency } from "../lib/glass-prefs";
import { WALLPAPER_SCRIM_MAX } from "../lib/wallpaper";

export type WallpaperSettingsProps = {
  active: boolean;
  previewUrl: string | null;
  scrim: number;
  busy?: boolean;
  onFile: (file: File) => void;
  onReset: () => void;
  onScrim: (scrim: number) => void;
};

export function GlassSettingsCard({ prefs, system, onChange, variant = "member", wallpaper }: { prefs: GlassPrefs; system: SystemTransparency; onChange: (patch: Partial<GlassPrefs>) => void; variant?: "member" | "admin"; wallpaper?: WallpaperSettingsProps }) {
  const reduced = effectiveReduced(prefs, system);
  const systemWants = system.reducedTransparency || system.contrastMore;
  const source = prefs.reduce === "auto"
    ? (systemWants ? "Cihazınızın erişilebilirlik ayarı (Şeffaflığı Azalt / Yüksek kontrast) nedeniyle açık." : "Cihaz ayarını izler; siz değiştirene kadar otomatik.")
    : "Sizin seçiminiz geçerli.";
  return (
    <section className={"glass-prefs-card " + (variant === "admin" ? "admin-card profile-settings-card" : "bg-slate-900 border border-slate-800 rounded-2xl p-5")} aria-labelledby={"glass-prefs-title-" + variant}>
      <div className="glass-prefs-head">
        <h2 id={"glass-prefs-title-" + variant} className="text-sm font-bold text-white">Liquid Glass Görünümü</h2>
        <p className="text-xs text-slate-400 mt-1">Cam yüzeylerin saydamlığını ve arka plan görselini ayarlayın. Değişiklik anında uygulanır ve yalnızca bu cihazda saklanır.</p>
      </div>
      <div className="glass-prefs-split">
        <div className="glass-prefs-col">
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
        </div>
        {wallpaper && (
          <div className="glass-wallpaper" role="group" aria-labelledby={"glass-wallpaper-title-" + variant}>
            <div className="glass-wallpaper-copy">
              <b id={"glass-wallpaper-title-" + variant}>Arka Plan Görseli</b>
              <small>Cam yüzeyler seçtiğiniz fotoğrafın üzerinde durur. Görsel buluta gitmez. Yazdırma ve A4 önizleme beyaz kâğıtta kalır.</small>
            </div>
            <div className="glass-wallpaper-row">
              <div className="glass-wallpaper-thumb" aria-hidden="true">
                {wallpaper.active && wallpaper.previewUrl ? <img src={wallpaper.previewUrl} alt="" /> : null}
              </div>
              <div className="glass-wallpaper-actions">
                <label className="glass-wallpaper-upload">
                  {wallpaper.busy ? "İşleniyor…" : "Görsel Yükle"}
                  <input
                    className="glass-wallpaper-file"
                    type="file"
                    accept="image/*"
                    disabled={wallpaper.busy}
                    aria-label="Görsel Yükle"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) wallpaper.onFile(file);
                    }}
                  />
                </label>
                {wallpaper.active && (
                  <button type="button" className="glass-wallpaper-reset" disabled={wallpaper.busy} onClick={wallpaper.onReset}>Varsayılana Dön</button>
                )}
              </div>
            </div>
            <label className="glass-wallpaper-range">
              <span id={"glass-scrim-label-" + variant}>Arka Plan Karartma / Kontrast</span>
              <span className="glass-wallpaper-range-line">
                <input
                  type="range"
                  min={0}
                  max={WALLPAPER_SCRIM_MAX}
                  step={1}
                  value={wallpaper.scrim}
                  aria-labelledby={"glass-scrim-label-" + variant}
                  aria-valuemin={0}
                  aria-valuemax={WALLPAPER_SCRIM_MAX}
                  aria-valuenow={wallpaper.scrim}
                  aria-valuetext={wallpaper.scrim + "%"}
                  onChange={(event) => wallpaper.onScrim(Number(event.target.value))}
                />
                <output>{wallpaper.scrim}%</output>
              </span>
              <small>Parlak veya kalabalık fotoğraflarda yazılar okunaklı kalsın. Koyu temada karartma, açık temada ince bir ışık perdesi.</small>
            </label>
          </div>
        )}
      </div>
    </section>
  );
}
