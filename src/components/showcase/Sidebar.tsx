import { Bell, HeartPulse, Settings2 } from "lucide-react";
import { navItems } from "./showcaseData";

export default function Sidebar({ active, onChange }: { active: number; onChange: (index: number) => void }) {
  return <aside className="showcase-rail" aria-label="Healthcare dashboard navigation">
    <div className="showcase-brand-mark"><HeartPulse size={18} /></div>
    <div className="showcase-rail-list">{navItems.map(({ label, icon: Icon }, index) => <button key={label} type="button" className={`showcase-rail-button ${active === index ? "is-active" : ""}`} onClick={() => onChange(index)} title={label} aria-label={label}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></button>)}</div>
    <div className="showcase-rail-bottom"><button type="button" title="Notifications" aria-label="Notifications"><Bell size={17} /></button><button type="button" title="Settings" aria-label="Settings"><Settings2 size={17} /></button></div>
  </aside>;
}
