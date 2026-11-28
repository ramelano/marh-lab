import { useState } from "react";
import { CalendarDays, Check, DollarSign, HeartPulse, Microscope, Stethoscope, Syringe } from "lucide-react";
import AppointmentsChart from "./showcase/AppointmentsChart";
import CopyControl from "./showcase/CopyControl";
import DashboardHeader from "./showcase/DashboardHeader";
import MetricCard from "./showcase/MetricCard";
import RevenuePanel from "./showcase/RevenuePanel";
import Sidebar from "./showcase/Sidebar";
import { codeSnippets, navItems } from "./showcase/showcaseData";
import UpcomingPatients from "./showcase/UpcomingPatients";
import "./showcase.css";

export default function ShowcasePage() {
  const [activeNav, setActiveNav] = useState(0);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("Month");
  const [clinicOpen, setClinicOpen] = useState(false);
  const [patientOffset, setPatientOffset] = useState(0);
  const [toast, setToast] = useState("");
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 1800); };

  return <main className="showcase-page">
    <div className="showcase-floating-tags"><span>Health care</span><span>Web App</span><span>CRM</span></div>
    <div className="showcase-corner-brand"><HeartPulse size={18} /> <b>Clinexa</b></div>
    <div className="showcase-device"><div className="showcase-device-notch" /><div className="showcase-device-screen"><div className="showcase-dashboard-shell">
      <Sidebar active={activeNav} onChange={(index) => { setActiveNav(index); notify(`${navItems[index].label} selected`); }} />
      <section className="showcase-dashboard">
        <DashboardHeader query={query} setQuery={setQuery} clinicOpen={clinicOpen} setClinicOpen={setClinicOpen} onToast={notify} />
        <div className="showcase-kpi-grid">
          <MetricCard label="Active patients" value="3.549" change="31% this month" icon={Stethoscope} tone="blue" visual="bars" snippet='<MetricCard label="Active patients" value="3.549" />' />
          <MetricCard label="New patients" value="+1,537" change="13% this month" icon={CalendarDays} tone="lilac" visual="line" snippet='<MetricCard label="New patients" value="+1,537" />' />
          <MetricCard label="Revenue" value="$11,750" change="17% this month" icon={DollarSign} tone="green" visual="revenue" snippet='<MetricCard label="Revenue" value="$11,750" />' />
          <MetricCard label="Client satisfaction" value="87%" change="11% this month" icon={HeartPulse} tone="peach" visual="gauge" snippet='<MetricCard label="Satisfaction" value="87%" />' />
        </div>
        <div className="showcase-main-grid"><AppointmentsChart period={period} setPeriod={setPeriod} /><RevenuePanel /><UpcomingPatients offset={patientOffset} setOffset={setPatientOffset} /></div>
        <div className="showcase-footer-note"><div><Microscope size={15} /> <span>Healthcare operations at a glance</span></div><div><Syringe size={14} /> <span>Last synced 2 minutes ago</span></div><div className="showcase-footer-code"><CopyControl snippet={codeSnippets.rail + "\n" + codeSnippets.kpis} /></div></div>
      </section>
    </div></div></div>
    {toast && <div className="showcase-toast"><Check size={14} /> {toast}</div>}
  </main>;
}
