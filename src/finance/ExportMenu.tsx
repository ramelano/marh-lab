// Tek tıkla dışa aktarma menüsü: Excel (.xlsx), CSV ve PDF (yazdır → PDF olarak kaydet).
import React, { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import type { Sheet } from "../lib/xlsx";
import { exportCsv, exportExcel, openTablePdf } from "./exports";

export type ExportSpec = { name: string; title: string; subtitle?: string; sheets: Sheet[]; summary?: Array<[string, string]>; note?: string };
export type ExportCompany = { name: string; line?: string };

export function ExportMenu({ build, company, label = "Dışa aktar", disabled = false, compact = false }: { build: () => ExportSpec; company: ExportCompany; label?: string; disabled?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("touchstart", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const run = (kind: "xlsx" | "csv" | "pdf") => {
    setOpen(false);
    const spec = build();
    if (kind === "xlsx") exportExcel(spec.name, spec.sheets);
    else if (kind === "csv") exportCsv(spec.name, spec.sheets[0]?.rows || []);
    else { const s = spec.sheets[0]; openTablePdf(spec.name, { title: spec.title, subtitle: spec.subtitle, companyName: company.name, companyLine: company.line, header: (s?.rows[0] || []).map((h) => String(h ?? "")), rows: (s?.rows || []).slice(1), moneyCols: s?.moneyCols, summary: spec.summary, note: spec.note }); }
  };
  return (
    <div className="fx-export" ref={ref}>
      <button type="button" className="fx-btn is-ghost is-sm" disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title={label}>
        <Download className="w-4 h-4" />{!compact && <span>{label}</span>}
      </button>
      {open && (
        <div className="fx-export-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => run("xlsx")}><FileSpreadsheet className="w-4 h-4" /><span><b>Excel</b><small>.xlsx — tablo olarak</small></span></button>
          <button type="button" role="menuitem" onClick={() => run("csv")}><FileText className="w-4 h-4" /><span><b>CSV</b><small>Diğer programlar için</small></span></button>
          <button type="button" role="menuitem" onClick={() => run("pdf")}><Printer className="w-4 h-4" /><span><b>PDF / Yazdır</b><small>Yazdır → PDF olarak kaydet</small></span></button>
        </div>
      )}
    </div>
  );
}
