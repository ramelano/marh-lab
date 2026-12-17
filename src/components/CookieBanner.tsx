import React, { useEffect, useState } from "react";
import { Cookie, Settings2, X } from "lucide-react";
import { OPEN_SETTINGS_EVENT, STORAGE_INVENTORY, readCookieConsent, writeCookieConsent } from "../lib/consent";
import { legalHref } from "../config/legal";

/** Kabul et / Reddet / Ayarlar. Essential storage is always on; analytics only after "Kabul et". */
export default function CookieBanner() {
  const [open, setOpen] = useState(() => !readCookieConsent());
  const [settings, setSettings] = useState(false);
  const [analytics, setAnalytics] = useState(() => readCookieConsent()?.analytics ?? false);
  useEffect(() => {
    const show = () => { setAnalytics(readCookieConsent()?.analytics ?? false); setSettings(true); setOpen(true); };
    window.addEventListener(OPEN_SETTINGS_EVENT, show);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, show);
  }, []);
  if (!open) return null;
  const decide = (value: boolean) => { writeCookieConsent(value); setOpen(false); setSettings(false); };
  return (
    <div className={"mx-cookie lg-glass" + (settings ? " is-settings" : "")} role="dialog" aria-live="polite" aria-labelledby="mx-cookie-title">
      <div className="mx-cookie-head">
        <span className="mx-cookie-ic" aria-hidden="true"><Cookie size={18} /></span>
        <div>
          <b id="mx-cookie-title">Çerez ve yerel depolama</b>
          <p>Giriş, çevrimdışı çalışma ve güvenli senkron için zorunlu kayıtlar kullanıyoruz. Site ziyaret ölçümü yalnız onay verirseniz çalışır. <a href={legalHref("gizlilik")}>Ayrıntılar</a></p>
        </div>
        {settings && <button type="button" className="mx-icon-btn" onClick={() => { if (readCookieConsent()) { setOpen(false); setSettings(false); } else setSettings(false); }} aria-label="Ayarları kapat"><X size={16} /></button>}
      </div>
      {settings && (
        <div className="mx-cookie-settings">
          <label className="mx-cookie-row is-locked">
            <div><b>Zorunlu</b><small>{STORAGE_INVENTORY.filter((i) => i.group === "essential").map((i) => i.name).join(" · ")}</small></div>
            <input type="checkbox" checked disabled aria-label="Zorunlu kayıtlar her zaman açık" /><span className="mx-switch" aria-hidden="true" />
          </label>
          <label className="mx-cookie-row">
            <div><b>Analitik</b><small>Anonim ana sayfa ziyaret sayımı (cihaz türü, yaklaşık il/ülke). Reklam veya profil yok.</small></div>
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} aria-label="Analitik ölçüme izin ver" /><span className="mx-switch" aria-hidden="true" />
          </label>
        </div>
      )}
      <div className="mx-cookie-actions">
        {settings
          ? <button type="button" className="mx-btn mx-btn-primary" onClick={() => decide(analytics)}>Seçimi kaydet</button>
          : <button type="button" className="mx-btn mx-btn-ghost" onClick={() => setSettings(true)}><Settings2 size={15} />Ayarlar</button>}
        <button type="button" className="mx-btn mx-btn-ghost" onClick={() => decide(false)}>Reddet</button>
        <button type="button" className="mx-btn mx-btn-primary" onClick={() => decide(true)}>Kabul et</button>
      </div>
    </div>
  );
}
