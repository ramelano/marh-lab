import React, { useMemo, useState } from "react";
import { CALENDAR_FILTERS, collectCalendarJobs, datesWithJobs, filterCalendarJobs, monthGrid, type CalendarFilter } from "../lib/workshop-calendar";
import { readQuoteDeliveryDate } from "../lib/quote-schedule";
import type { GlassOrder } from "../lib/glass-order";
import "./calendar.css";

type QuoteLike = {
  id?: unknown;
  orderCode?: unknown;
  customerName?: unknown;
  projectTitle?: unknown;
  status?: unknown;
  date?: unknown;
  deliveryDate?: unknown;
  items?: unknown;
};

type Props = {
  quotes: QuoteLike[];
  glassOrders: GlassOrder[];
  onOpenQuote: (quoteId: string) => void;
  onOpenGlass: (orderId: string) => void;
  onSetQuoteDate: (quoteId: string, date: string) => void;
  onSetGlassDate: (orderId: string, date: string) => void;
};

const WEEKDAYS = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"];

export function CalendarModule({ quotes, glassOrders, onOpenQuote, onOpenGlass, onSetQuoteDate, onSetGlassDate }: Props) {
  const now = useMemo(() => new Date(), []);
  const [filter, setFilter] = useState<CalendarFilter>("week");
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const jobs = useMemo(() => collectCalendarJobs(quotes, glassOrders, now), [quotes, glassOrders, now]);
  const visible = useMemo(() => filterCalendarJobs(jobs, filter, now, selectedDay), [jobs, filter, now, selectedDay]);
  const marked = useMemo(() => datesWithJobs(jobs), [jobs]);
  const cells = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const undatedQuotes = quotes.filter((quote) => quote.status === "approved" && !readQuoteDeliveryDate(quote));

  return (
    <section className="wc-page" aria-label="Montaj ve teslim takvimi">
      <header className="wc-head lg-glass lg-refract">
        <div>
          <div className="wc-kicker">Saha planı</div>
          <h1>Montaj & Teslim</h1>
        </div>
      </header>

      <div className="wc-tabs" role="group" aria-label="Takvim süzgeçleri">
        {CALENDAR_FILTERS.map((item) => (
          <button key={item.id} type="button" aria-pressed={filter === item.id} className={filter === item.id ? "is-active" : ""} onClick={() => { setFilter(item.id); setSelectedDay(null); }}>
            {item.label}
          </button>
        ))}
      </div>

      <article className="wc-card lg-glass lg-refract">
        <div className="wc-month-nav">
          <button type="button" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Önceki ay">‹</button>
          <b>{cursor.toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}</b>
          <button type="button" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Sonraki ay">›</button>
        </div>
        <div className="wc-weekdays">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
        <div className="wc-grid" role="group" aria-label="Aylık takvim">
          {cells.map((cell) => {
            const has = marked.has(cell.iso);
            return (
              <button
                key={cell.iso + String(cell.inMonth)}
                type="button" aria-label={new Date(cell.iso + "T12:00:00").toLocaleDateString("tr-TR", {day: "numeric", month:"long", year:"numeric"}) + (has ? " · Planlı iş var" : "")} aria-pressed={selectedDay === cell.iso}
                className={"wc-day" + (cell.inMonth ? "" : " is-out") + (has ? " has-job" : "") + (selectedDay === cell.iso ? " is-selected" : "")}
                onClick={() => setSelectedDay((prev) => prev === cell.iso ? null : cell.iso)}
              >
                <span>{cell.day}</span>
                {has ? <i /> : null}
              </button>
            );
          })}
        </div>
      </article>

      <article className="wc-card lg-glass lg-refract">
        <h2>{selectedDay ? selectedDay.split("-").reverse().join(".") + " işleri" : "Sıradaki işler"}</h2>
        {visible.length === 0 ? <p className="wc-empty">Bu süzgeçte teslim veya montaj kaydı yok.</p> : (
          <ul className="wc-list">
            {visible.map((job) => (
              <li key={job.id}>
                <div>
                  <strong>{job.customerName}</strong>
                  <small>{job.projectTitle} • {job.orderCode} • {job.date.split("-").reverse().join(".")}</small>
                  <em className={job.waitingGlass ? "is-wait" : "is-ready"}>{job.glassLabel}</em>
                </div>
                <div className="wc-actions">
                  {job.quoteId ? <button type="button" onClick={() => onOpenQuote(job.quoteId)}>Teklif</button> : null}
                  {job.glassOrderId ? <button type="button" onClick={() => onOpenGlass(job.glassOrderId)}>Cam</button> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </article>

      {undatedQuotes.length > 0 && (
        <details className="wc-card ml-disclosure"><summary>Planlanacak işler ({undatedQuotes.length})</summary>
          <ul className="wc-list">
            {undatedQuotes.map((quote) => (
              <li key={String(quote.id)}>
                <div>
                  <strong>{String(quote.customerName || "Müşteri")}</strong>
                  <small>{String(quote.projectTitle || "")} • {String(quote.orderCode || "")}</small>
                </div>
                <label className="wc-date">
                  <span>Teslim / Montaj Tarihi</span>
                  <input type="date" onChange={(event) => onSetQuoteDate(String(quote.id), event.target.value)} />
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {visible.some((job) => job.quoteId || job.glassOrderId) && (
        <details className="wc-card ml-disclosure"><summary>Planlı işlerin tarihlerini güncelle</summary>
          <ul className="wc-list">
            {visible.map((job) => (
              <li key={"edit-" + job.id}>
                <div>
                  <strong>{job.orderCode}</strong>
                  <small>{job.customerName}</small>
                </div>
                <label className="wc-date">
                  <span>Teslim / Montaj Tarihi</span>
                  <input
                    type="date"
                    value={job.date}
                    onChange={(event) => {
                      if (job.quoteId) onSetQuoteDate(job.quoteId, event.target.value);
                      else if (job.glassOrderId) onSetGlassDate(job.glassOrderId, event.target.value);
                    }}
                  />
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
