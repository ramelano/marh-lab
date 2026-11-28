import CopyControl from "./CopyControl";
import { barValues, codeSnippets, monthLabels } from "./showcaseData";

export default function AppointmentsChart({ period, setPeriod }: { period: string; setPeriod: (value: string) => void }) {
  return <article className="showcase-panel showcase-appointments"><div className="showcase-panel-heading"><div><h2>Total appointments</h2><span>Patient visits across all departments</span></div><div className="showcase-period-control">{["Week", "Month", "Year"].map((item) => <button type="button" key={item} className={period === item ? "is-active" : ""} onClick={() => setPeriod(item)}>{item}</button>)}</div><CopyControl snippet={codeSnippets.chart} /></div><div className="showcase-chart"><div className="showcase-chart-y"><span>4k</span><span>3k</span><span>2k</span><span>1k</span><span>0k</span></div><div className="showcase-bars">{barValues.map((value, index) => <div className="showcase-bar-column" key={index}><div className="showcase-bar" style={{ height: `${value}%` }}><span /></div><small>{monthLabels[index]}</small></div>)}</div></div></article>;
}
