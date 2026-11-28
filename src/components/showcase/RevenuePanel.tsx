import { Activity, DollarSign } from "lucide-react";
import CopyControl from "./CopyControl";

export default function RevenuePanel() {
  return <article className="showcase-panel showcase-revenue"><div className="showcase-panel-heading"><div><h2>Revenue source distribution</h2><span>Where this month’s income comes from</span></div><CopyControl snippet="<RevenueDonut data={sources} />" /></div><div className="showcase-donut"><div className="showcase-donut-hole"><DollarSign size={21} /><span>Revenue</span></div></div><div className="showcase-legend"><div><i className="dot purple" /><span>Consultations</span><b>33%</b></div><div><i className="dot green" /><span>Lab tests</span><b>23%</b></div><div><i className="dot blue" /><span>Operation</span><b>19%</b></div><div><i className="dot amber" /><span>Insurance</span><b>15%</b></div><div><i className="dot gray" /><span>Others</span><b>12%</b></div></div><div className="showcase-insight"><Activity size={14} /> Your insurance income is climbing up by 12%!</div></article>;
}
