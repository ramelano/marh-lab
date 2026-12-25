import React, { useMemo, useState } from "react";
import { STATS_PERIODS, computeWorkshopStats, type StatsPeriod } from "../lib/workshop-stats";
import type { GlassOrder, GlassOrderPayment, GlassSupplierPrice } from "../lib/glass-order";
import "./stats.css";

type QuoteLike = {
  id?: unknown;
  orderCode?: unknown;
  customerName?: unknown;
  status?: unknown;
  date?: unknown;
  projectTitle?: unknown;
  discountPercent?: unknown;
  vatIncluded?: unknown;
  items?: Array<Record<string, unknown>>;
};

type EntryLike = {
  id?: unknown;
  kind?: unknown;
  amount?: unknown;
  date?: unknown;
  dueDate?: unknown;
  isClosed?: unknown;
  customerName?: unknown;
  quoteCode?: unknown;
};

type Props = {
  quotes: QuoteLike[];
  entries: EntryLike[];
  glassOrders: GlassOrder[];
  glassPrices: GlassSupplierPrice[];
  glassPayments: GlassOrderPayment[];
  vatRate: number;
  receivables: Array<{ customerName?: string; quoteCode?: string; remaining?: number; date?: unknown; deliveryDate?: unknown }>;
  installments: Array<{ id?: string; customerName?: string; quoteCode?: string; amount?: number; dueDate?: string; status?: string; direction?: string; isDeleted?: boolean }>;
  formatMoney: (value: number) => string;
};

function MonthChart({ rows, formatMoney }: { rows: Array<{ key: string; label: string; revenue: number; collected: number }>; formatMoney: (value: number) => string }) {
  const max = Math.max(1, ...rows.flatMap((row) => [row.revenue, row.collected]));
  const width = 320;
  const height = 148;
  const pad = { l: 8, r: 8, t: 10, b: 28 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const group = innerW / Math.max(rows.length, 1);
  return (
    <svg className="ws-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Aylık ciro ve tahsilat karşılaştırması">
      {rows.map((row, index) => {
        const x = pad.l + index * group;
        const revH = (row.revenue / max) * innerH;
        const colH = (row.collected / max) * innerH;
        const barW = Math.max(6, group * 0.28);
        return (
          <g key={row.key}>
            <rect className="ws-bar-rev" x={x + group * 0.18} y={pad.t + innerH - revH} width={barW} height={revH} rx="3" />
            <rect className="ws-bar-col" x={x + group * 0.52} y={pad.t + innerH - colH} width={barW} height={colH} rx="3" />
            <text className="ws-bar-label" x={x + group / 2} y={height - 8} textAnchor="middle">{row.label}</text>
            <title>{`${row.label}: ciro ${formatMoney(row.revenue)}, tahsilat ${formatMoney(row.collected)}`}</title>
          </g>
        );
      })}
    </svg>
  );
}

function SpecBars({ rows }: { rows: Array<{ name: string; m2: number }> }) {
  const max = Math.max(1, ...rows.map((row) => row.m2));
  if (!rows.length) return <p className="ws-empty">Bu dönemde cam siparişi yok.</p>;
  return (
    <ul className="ws-spec-list">
      {rows.map((row) => (
        <li key={row.name}>
          <span>{row.name}</span>
          <b>{row.m2.toLocaleString("tr-TR", { maximumFractionDigits: 2 })} m²</b>
          <i style={{ width: `${Math.max(8, (row.m2 / max) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}

export function StatsModule({ quotes, entries, glassOrders, glassPrices, glassPayments, vatRate, receivables, installments, formatMoney }: Props) {
  const [period, setPeriod] = useState<StatsPeriod>("month");
  const stats = useMemo(
    () => computeWorkshopStats({ quotes, entries, glassOrders, glassPrices, glassPayments, period, vatRate, receivables, installments }),
    [quotes, entries, glassOrders, glassPrices, glassPayments, period, vatRate, receivables, installments],
  );

  return (
    <section className="ws-page" aria-label="İstatistikler">
      <header className="ws-head lg-glass lg-refract">
        <div>
          <div className="ws-kicker">Atölye özeti</div>
          <h1>İstatistikler</h1>
        </div>
        <div className="ws-period" role="tablist" aria-label="Dönem">
          {STATS_PERIODS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={period === item.id} className={period === item.id ? "is-active" : ""} onClick={() => setPeriod(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="ws-kpis" aria-label="Dönem göstergeleri">
        <article className="ws-kpi lg-glass lg-refract"><span>Toplam Ciro</span><b>{formatMoney(stats.revenue)}</b></article>
        <article className="ws-kpi lg-glass lg-refract"><span>Tahsil Edilen</span><b>{formatMoney(stats.collected)}</b></article>
        <article className="ws-kpi lg-glass lg-refract"><span>Camcı Maliyeti</span><b>{formatMoney(stats.glassCost)}</b></article>
        <article className="ws-kpi lg-glass lg-refract"><span>Tahmini Net Kâr</span><b>{formatMoney(stats.netProfit)}</b></article>
      </div>

      <article className="ws-card lg-glass lg-refract">
        <h2>Aylık Ciro & Tahsilat Karşılaştırması</h2>
        <div className="ws-legend"><span className="is-rev">Ciro</span><span className="is-col">Tahsilat</span></div>
        <MonthChart rows={stats.monthly} formatMoney={formatMoney} />
      </article>

      <article className="ws-card lg-glass lg-refract">
        <h2>Teklif Dönüşüm Analizi</h2>
        <div className="ws-mini">
          <div><span>Verilen</span><b>{stats.given}</b></div>
          <div><span>Onaylanan</span><b>{stats.approvedCount}</b></div>
          <div><span>Bekleyen</span><b>{stats.pendingCount}</b></div>
          <div><span>Dönüşüm</span><b>%{stats.conversionPct.toLocaleString("tr-TR")}</b></div>
        </div>
        <p className="ws-note">Ortalama iş tutarı {formatMoney(stats.avgJob)}</p>
        <ul className="ws-plain">
          {stats.systems.length === 0 ? <li>Bu dönemde teklif yok.</li> : stats.systems.map((row) => (
            <li key={row.name}><span>{row.name}</span><b>{row.count} teklif • {formatMoney(row.amount)}</b></li>
          ))}
        </ul>
      </article>

      <article className="ws-card lg-glass lg-refract">
        <h2>Cam Tüketimi & Tedarikçi Özeti</h2>
        <div className="ws-mini">
          <div><span>Sipariş m²</span><b>{stats.glassM2.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}</b></div>
          <div><span>Camcıya ödenen</span><b>{formatMoney(stats.glassPaid)}</b></div>
          <div><span>Kalan borç</span><b>{formatMoney(stats.glassDebt)}</b></div>
        </div>
        <SpecBars rows={stats.glassSpecs} />
      </article>

      <article className="ws-card lg-glass lg-refract">
        <h2>En Çok İş Yapan Müşteriler</h2>
        <ul className="ws-plain">
          {stats.topCustomers.length === 0 ? <li>Bu dönemde onaylı iş yok.</li> : stats.topCustomers.map((row) => (
            <li key={row.name}><span>{row.name}</span><b>{row.jobs} iş • {formatMoney(row.revenue)}</b></li>
          ))}
        </ul>
      </article>

      <article className="ws-card lg-glass lg-refract">
        <h2>Vadesi Geçen Alacaklar</h2>
        <ul className="ws-plain">
          {stats.overdue.length === 0 ? <li>Vadesi geçen alacak yok.</li> : stats.overdue.map((row) => (
            <li key={row.id}><span>{row.customerName}{row.quoteCode ? ` • ${row.quoteCode}` : ""}<small>{row.reason} • {row.dueDate.split("-").reverse().join(".")}</small></span><b>{formatMoney(row.amount)}</b></li>
          ))}
        </ul>
      </article>
    </section>
  );
}
