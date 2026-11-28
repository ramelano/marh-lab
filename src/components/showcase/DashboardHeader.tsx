import { Bell, ChevronDown, HeartPulse, ShieldCheck, Search } from "lucide-react";

export default function DashboardHeader({ query, setQuery, clinicOpen, setClinicOpen, onToast }: { query: string; setQuery: (value: string) => void; clinicOpen: boolean; setClinicOpen: (value: boolean) => void; onToast: (message: string) => void }) {
  return <header className="showcase-dashboard-header">
    <div className="showcase-mobile-brand"><HeartPulse size={17} /><strong>Clinexa</strong></div>
    <div className="showcase-header-title"><div className="showcase-header-symbol"><HeartPulse size={19} /></div><div><h1>Dashboard</h1><span>Tuesday, November 13, 2025</span></div></div>
    <div className="showcase-header-actions"><label className="showcase-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search patients, invoices..." aria-label="Search patients" /></label><button type="button" className="showcase-header-icon" onClick={() => onToast("Notifications are up to date")} aria-label="Notifications"><Bell size={16} /></button><button type="button" className="showcase-user"><span>DR</span><ChevronDown size={13} /></button></div>
    <div className="showcase-clinic-select-wrap"><button type="button" className="showcase-clinic-select" onClick={() => setClinicOpen(!clinicOpen)}><span className="showcase-clinic-logo"><ShieldCheck size={13} /></span><span><b>Edem Medicover</b><small>Clinic workspace</small></span><ChevronDown size={14} /></button>{clinicOpen && <div className="showcase-clinic-menu"><button type="button" onClick={() => { setClinicOpen(false); onToast("Edem Medicover selected"); }}>Edem Medicover</button><button type="button" onClick={() => { setClinicOpen(false); onToast("Demo clinic selected"); }}>Demo clinic</button></div>}</div>
  </header>;
}
