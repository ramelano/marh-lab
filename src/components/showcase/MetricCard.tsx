import { ArrowUpRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import CopyControl from "./CopyControl";

type MetricVisual = "bars" | "line" | "revenue" | "gauge";

export default function MetricCard({ label, value, change, icon: Icon, tone, visual, snippet, gaugePercent }: { label: string; value: string; change: string; icon: LucideIcon; tone: string; visual: MetricVisual; snippet: string; gaugePercent?: number }) {
  const normalizedGauge = Math.max(0, Math.min(100, gaugePercent ?? 0));
  return <article className={`showcase-metric-card ${tone}`}><div className="showcase-card-top"><div><span>{label}</span><strong>{value}</strong></div><span className="showcase-metric-icon"><Icon size={16} /></span></div><div className="showcase-metric-bottom"><span className="showcase-change"><ArrowUpRight size={13} /> {change}</span><CopyControl snippet={snippet} /></div><div className={`showcase-metric-visual ${visual}`}>{visual === "gauge" ? <><span className="gauge-arc" style={{ borderColor: `#b5bdf0 transparent transparent`, transform: `rotate(${-90 + normalizedGauge * 1.8}deg)` }} /><span className="gauge-center">{Math.round(normalizedGauge)}%</span></> : visual === "line" ? <svg viewBox="0 0 140 45" preserveAspectRatio="none"><path d="M0 35 C15 32, 18 16, 32 24 S52 39, 66 20 S85 23, 98 9 S122 16, 140 4" /></svg> : <>{[34, 52, 42, 68, 48, 77, 58].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</>}</div></article>;
}
