import React, { useEffect, useState } from "react";
import { ArrowLeft, FileText, ShieldCheck, Cookie } from "lucide-react";
import { LEGAL_DEFAULTS, LEGAL_DOCS, legalHref, type LegalDoc, type LegalInfo } from "../config/legal";
import { legalDocument } from "../legal/texts";
import { fetchLegalInfo } from "../lib/member-api";
import { openCookieSettings } from "../lib/consent";

const ICONS: Record<LegalDoc, React.ReactNode> = { "kullanici-sozlesmesi": <FileText size={16} />, kvkk: <ShieldCheck size={16} />, gizlilik: <Cookie size={16} /> };

export function useLegalInfo() {
  const [info, setInfo] = useState<LegalInfo>(LEGAL_DEFAULTS);
  useEffect(() => { let alive = true; void fetchLegalInfo().then((value) => { if (alive) setInfo(value); }); return () => { alive = false; }; }, []);
  return info;
}

export function LegalLinks({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <nav className={"mx-legal-links " + className} aria-label="Yasal metinler">
      {LEGAL_DOCS.map((doc) => <a key={doc.id} href={legalHref(doc.id)}>{compact && doc.id === "gizlilik" ? "Gizlilik ve Çerez" : compact && doc.id === "kvkk" ? "KVKK" : doc.label}</a>)}
      <button type="button" onClick={openCookieSettings}>Çerez ayarları</button>
    </nav>
  );
}

export default function LegalPage({ doc, onClose }: { doc: LegalDoc; onClose: () => void }) {
  const info = useLegalInfo();
  const document = legalDocument(doc, info);
  useEffect(() => { window.scrollTo(0, 0); const el = window.document.getElementById("mx-legal-top"); el?.focus({ preventScroll: true }); }, [doc]);
  return (
    <div className="mx-legal" role="dialog" aria-modal="true" aria-labelledby="mx-legal-title">
      <div className="mx-legal-scroll">
        <header className="mx-legal-head lg-glass">
          <button type="button" className="mx-icon-btn" onClick={onClose} aria-label="Geri dön"><ArrowLeft size={18} /></button>
          <div className="mx-legal-brand"><b>{info.service_name || LEGAL_DEFAULTS.service_name}</b><span>Yasal metinler</span></div>
        </header>
        <nav className="mx-legal-tabs" aria-label="Belgeler">
          {LEGAL_DOCS.map((item) => <a key={item.id} href={legalHref(item.id)} className={item.id === doc ? "active" : ""} aria-current={item.id === doc ? "page" : undefined}>{ICONS[item.id]}<span>{item.label}</span></a>)}
        </nav>
        <article className="mx-legal-card lg-glass" tabIndex={-1} id="mx-legal-top">
          <h1 id="mx-legal-title">{document.title}</h1>
          <p className="mx-legal-version">Sürüm: {document.version}</p>
          <p className="mx-legal-intro">{document.intro}</p>
          {document.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs?.map((p, i) => <p key={i}>{p}</p>)}
              {section.items && <ul>{section.items.map((item, i) => <li key={i}>{item}</li>)}</ul>}
            </section>
          ))}
        </article>
        <footer className="mx-legal-foot"><LegalLinks compact /></footer>
      </div>
    </div>
  );
}
