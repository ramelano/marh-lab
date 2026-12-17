import React, { useState } from "react";
import { Bell, CheckCircle2, FileText, LogOut, Megaphone, TriangleAlert, X } from "lucide-react";
import { TERMS_VERSION, legalHref } from "../config/legal";
import type { MemberAnnouncement } from "../lib/member-api";

export function TermsGate({ onAccept, onLogout, busy, error, previousVersion }: { onAccept: () => void; onLogout: () => void; busy: boolean; error?: string; previousVersion?: string | null }) {
  const [checked, setChecked] = useState(false);
  return (
    <div className="mx-modal-backdrop is-blocking">
      <section className="mx-modal lg-sheet mx-terms" role="dialog" aria-modal="true" aria-labelledby="terms-title">
        <span className="mx-terms-ic" aria-hidden="true"><FileText size={22} /></span>
        <h2 id="terms-title">{previousVersion ? "Kullanıcı Sözleşmesi güncellendi" : "Hoş geldiniz"}</h2>
        <p className="mx-modal-sub">{previousVersion ? "Devam etmeden önce sözleşmenin güncel sürümünü onaylamanız gerekiyor." : "Uygulamayı kullanmaya başlamadan önce lütfen aşağıdaki metinleri okuyup onaylayın."}</p>
        <ul className="mx-terms-links">
          <li><a href={legalHref("kullanici-sozlesmesi")} target="_blank" rel="noreferrer">Kullanıcı Sözleşmesi</a></li>
          <li><a href={legalHref("kvkk")} target="_blank" rel="noreferrer">KVKK Aydınlatma Metni</a></li>
          <li><a href={legalHref("gizlilik")} target="_blank" rel="noreferrer">Gizlilik ve Çerez Politikası</a></li>
        </ul>
        <label className="mx-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /><span>Kullanıcı Sözleşmesi'ni (sürüm {TERMS_VERSION}) okudum ve kabul ediyorum; KVKK Aydınlatma Metni'ni okudum.</span></label>
        {error && <p className="mx-alert" role="alert">{error}</p>}
        <div className="mx-modal-actions">
          <button type="button" className="mx-btn mx-btn-ghost" onClick={onLogout}><LogOut size={16} />Çıkış yap</button>
          <button type="button" className="mx-btn mx-btn-primary" disabled={!checked || busy} onClick={onAccept}><CheckCircle2 size={16} />{busy ? "Kaydediliyor…" : "Onayla ve devam et"}</button>
        </div>
      </section>
    </div>
  );
}

const LEVEL_ICON = { info: <Megaphone size={17} />, success: <CheckCircle2 size={17} />, warning: <TriangleAlert size={17} /> };

export function MemberAnnouncements({ items, onDismiss }: { items: MemberAnnouncement[]; onDismiss: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <section className="mx-announcements" aria-label="Duyurular">
      {items.slice(0, 3).map((item) => (
        <article key={item.id} className={"mx-announcement lg-glass is-" + item.level}>
          <span className="mx-ann-ic" aria-hidden="true">{LEVEL_ICON[item.level] || <Bell size={17} />}</span>
          <div className="mx-ann-body"><b>{item.title}</b><p>{item.body}</p></div>
          <button type="button" className="mx-icon-btn" onClick={() => onDismiss(item.id)} aria-label={"Duyuruyu kapat: " + item.title}><X size={16} /></button>
        </article>
      ))}
    </section>
  );
}
