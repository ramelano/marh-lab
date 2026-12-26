import React from "react";
import { ArrowRight, CalendarDays, Layers, AlertCircle } from "lucide-react";
import { projectActions, PRODUCTION_STAGES, type QuoteRecord } from "../lib/quote-workflow";

export function WorkOverview({ quotes, today, onOpen }: { quotes: QuoteRecord[]; today: string; onOpen: (tab: string, stage?: string) => void }) {
  const soonDate = new Date(today + "T12:00:00Z");
  soonDate.setUTCDate(soonDate.getUTCDate() + 7);
  const actions = projectActions(quotes, today, soonDate.toISOString().slice(0, 10));
  const stages = PRODUCTION_STAGES.map(stage => ({ stage, count: quotes.filter(q => q.status === "approved" && (q.productionStage || "Üretimde") === stage).length }));
  return <section className="cf-panel cf-work-overview" aria-labelledby="cf-work-title">
    <div className="cf-section-heading"><div><h2 id="cf-work-title">Üretim ve teslimat</h2></div><button className="cf-ghost" onClick={() => onOpen("calendar")}><CalendarDays size={16}/> Takvim</button></div>
    <div className="cf-pipeline">
      {stages.map(({ stage, count }) => <button key={stage} onClick={() => onOpen("approved", stage)}><Layers size={17}/><b>{count}</b><span>{stage}</span></button>)}
    </div>
    <div className="cf-section-heading"><h3>Önümüzdeki 7 gün</h3><span className="cf-count">{actions.length} takip</span></div>
    {actions.length ? <div className="cf-action-list">{actions.slice(0, 5).map(({ quote, date, title, urgent, tab }) => <button key={quote.id + title} onClick={() => onOpen(tab)} className="cf-action-item">
      <span className={urgent ? "cf-action-icon urgent" : "cf-action-icon"}>{urgent ? <AlertCircle size={18}/> : <CalendarDays size={18}/>}</span>
      <span><strong>{title}</strong><small>{quote.orderCode} · {quote.customerName}</small></span>
      <time dateTime={date}>{date.split("-").reverse().join(".")}</time><ArrowRight size={15}/>
    </button>)}</div> : <p className="cf-empty">Yaklaşan veya geciken planlı montaj ve teklif süresi yok. Takvimde teslim tarihlerini ekleyebilirsiniz.</p>}
  </section>;
}
