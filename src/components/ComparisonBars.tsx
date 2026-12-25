import React from "react";

type Point = { key: string; label: string; a: number; b: number; projected?: boolean };
const compact = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const axisMoney = (v:number) => {
  const a=Math.abs(v);
  return a>=1e9 ? compact.format(v/1e9)+" mr ₺" : a>=1e6 ? compact.format(v/1e6)+" mn ₺" : a>=1e3 ? compact.format(v/1e3)+" bin ₺" : compact.format(v)+" ₺";
};

/** Shared monetary chart: real zero baseline, readable labels and exact value table. */
export function ComparisonBars({ points, first, second, formatMoney, showTable = true }: {
  points: Point[]; first: string; second: string; formatMoney: (value: number) => string; showTable?: boolean;
}) {
  const peak = Math.max(0, ...points.flatMap(p => [p.a, p.b]));
  const bottom = Math.min(0, ...points.flatMap(p => [p.a, p.b]));
  if (points.length === 1 && bottom === 0) {
    const point=points[0];
    return <div className="ml-comparison ml-single">
      <p className="ml-single-month">{point.label}{point.projected ? " · Beklenen" : ""}</p>
      {peak === 0 && <p className="ml-chart-empty">Bu dönemde gösterilecek tutar yok.</p>}
      {[{label:first,value:point.a,css:"ml-chart-a"},{label:second,value:point.b,css:"ml-chart-b"}].map(row=><div key={row.label} className="ml-single-row">
        <div><span>{row.label}</span><strong>{formatMoney(row.value)}</strong></div>
        <div className="ml-single-track"><i className={row.css} style={{width:`${peak > 0 ? row.value/peak*100 : 0}%`}}/></div>
      </div>)}
    </div>;
  }
  const span = Math.max(1, peak-bottom);
  const power = 10 ** Math.floor(Math.log10(span / 4));
  const step = ([1, 2, 5, 10].find(n => n * power >= span / 4) || 10) * power;
  const max = Math.max(step, Math.ceil(peak / step) * step);
  const min = Math.floor(bottom / step) * step;
  const ticks = Array.from({ length: Math.round((max-min)/step)+1 }, (_,i) => min+i*step);
  const width = Math.max(350, points.length * 59 + 72), height = 208;
  const left = 67, right = 8, top = 12, base = height-31;
  const y = (v: number) => top + (max-v)/(max-min)*(base-top);
  const group = (width-left-right)/Math.max(1, points.length);
  const bars = Math.min(20, group*.31);
  return <div className="ml-comparison">
    {peak === 0 && bottom === 0 && <p className="ml-chart-empty">Bu dönemde gösterilecek tutar yok.</p>}
    <div className="ml-chart-scroll" tabIndex={0} aria-label="Grafik alanı, gerekirse yatay kaydırın">
      <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: width < 400 ? 0 : Math.min(width, 780) }} role="img" aria-label={first+" ve "+second+" karşılaştırması (TL)"}>
        {ticks.map(t => <g key={t}>
          <line x1={left} x2={width-right} y1={y(t)} y2={y(t)} className={t === 0 ? "ml-chart-zero" : "ml-chart-grid"}/>
          <text x={left-7} y={y(t)+4} className="ml-chart-axis" textAnchor="end">{axisMoney(t)}</text>
        </g>)}
        {points.map((p,i) => {
          const cx = left + (i+.5)*group;
          return <g key={p.key} className={p.projected ? "ml-chart-projected" : undefined}>
            <title>{p.label}{p.projected ? " (beklenen)" : ""}: {first} {formatMoney(p.a)}, {second} {formatMoney(p.b)}</title>
            <rect className="ml-chart-a" x={cx-bars-2} y={Math.min(y(0),y(p.a))} width={bars} height={Math.abs(y(p.a)-y(0))} rx="2"/>
            <rect className="ml-chart-b" x={cx+2} y={Math.min(y(0),y(p.b))} width={bars} height={Math.abs(y(p.b)-y(0))} rx="2"/>
            <text x={cx} y={height-9} className="ml-chart-axis" textAnchor="middle">{p.label}</text>
          </g>;
        })}
      </svg>
    </div>
    {showTable && points.length > 0 && <details className="ml-chart-details">
      <summary>Aylık tutarları göster</summary>
      <div className="ml-chart-scroll"><table><thead><tr><th scope="col">Ay</th><th scope="col">{first}</th><th scope="col">{second}</th></tr></thead><tbody>
        {points.map(p => <tr key={p.key}><th scope="row">{p.label}{p.projected ? " (beklenen)" : ""}</th><td>{formatMoney(p.a)}</td><td>{formatMoney(p.b)}</td></tr>)}
      </tbody></table></div>
    </details>}
  </div>;
}
