import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BriefcaseMedical,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Copy,
  DollarSign,
  FileText,
  HeartPulse,
  LayoutGrid,
  Menu,
  MessageCircle,
  Microscope,
  MoreHorizontal,
  Pill,
  Search,
  Settings2,
  ShieldCheck,
  Stethoscope,
  Syringe,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import "./showcase.css";

type NavItem = { label: string; icon: LucideIcon };
type Patient = { name: string; detail: string; doctor: string; time: string; tone: string };

const navItems: NavItem[] = [
  { label: "Dashboard", icon: LayoutGrid },
  { label: "Patients", icon: UsersRound },
  { label: "Appointments", icon: CalendarDays },
  { label: "Prescriptions", icon: Pill },
  { label: "Invoices", icon: BriefcaseMedical },
  { label: "Messages", icon: MessageCircle },
  { label: "Reports", icon: FileText },
];

const patients: Patient[] = [
  { name: "Chloe Wilson", detail: "Thyroid function follow-up", doctor: "Dr. Daniel Ross", time: "Tue, Nov 13, 2025, 9:00 a.m.", tone: "coral" },
  { name: "Marcus Reed", detail: "Check-up", doctor: "Dr. Liam Taylor", time: "Tue, Nov 13, 2025, 12 a.m.", tone: "blue" },
  { name: "Bessie Cooper", detail: "Type 2 diabetes", doctor: "Dr. Emily Parker", time: "Tue, Nov 13, 2025, 11:45 a.m.", tone: "green" },
  { name: "Noah Brooks", detail: "Annual physical", doctor: "Dr. Emily Parker", time: "Wed, Nov 14, 2025, 10:30 a.m.", tone: "amber" },
];

const barValues = [62, 49, 83, 55, 65, 43, 36, 74, 59, 70, 67, 48];
const codeSnippets = {
  rail: '<Sidebar active="Dashboard" items={items} />',
  kpis: '<MetricGrid metrics={metrics} />',
  chart: '<AppointmentsChart period="month" />',
  patients: '<UpcomingPatients items={patients} />',
};

function CopyControl({ snippet }: { snippet: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch { setCopied(false); }
  };
  return <details className="showcase-code-control"><summary><Copy size={12} /> {copied ? "Copied" : "Code"}</summary><div className="showcase-code-popover"><code>{snippet}</code><button type="button" onClick={copy} aria-label="Copy code"><Copy size={12} /></button></div></details>;
}

function Rail({ active, onChange }: { active: number; onChange: (index: number) => void }) {
  return <aside className="showcase-rail" aria-label="Healthcare dashboard navigation">
    <div className="showcase-brand-mark"><HeartPulse size={18} /></div>
    <div className="showcase-rail-list">{navItems.map(({ label, icon: Icon }, index) => <button key={label} type="button" className={`showcase-rail-button ${active === index ? "is-active" : ""}`} onClick={() => onChange(index)} title={label} aria-label={label}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></button>)}</div>
    <div className="showcase-rail-bottom"><button type="button" title="Notifications" aria-label="Notifications"><Bell size={17} /></button><button type="button" title="Settings" aria-label="Settings"><Settings2 size={17} /></button></div>
  </aside>;
}

function DashboardHeader({ query, setQuery, clinicOpen, setClinicOpen, onToast }: { query: string; setQuery: (value: string) => void; clinicOpen: boolean; setClinicOpen: (value: boolean) => void; onToast: (message: string) => void }) {
  return <header className="showcase-dashboard-header">
    <div className="showcase-mobile-brand"><HeartPulse size={17} /><strong>Clinexa</strong></div>
    <div className="showcase-header-title"><div className="showcase-header-symbol"><HeartPulse size={19} /></div><div><h1>Dashboard</h1><span>Tuesday, November 13, 2025</span></div></div>
    <div className="showcase-header-actions"><label className="showcase-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search patients, invoices..." aria-label="Search patients" /></label><button type="button" className="showcase-header-icon" onClick={() => onToast("Notifications are up to date")} aria-label="Notifications"><Bell size={16} /></button><button type="button" className="showcase-user"><span>DR</span><ChevronDown size={13} /></button></div>
    <div className="showcase-clinic-select-wrap"><button type="button" className="showcase-clinic-select" onClick={() => setClinicOpen(!clinicOpen)}><span className="showcase-clinic-logo"><ShieldCheck size={13} /></span><span><b>Edem Medicover</b><small>Clinic workspace</small></span><ChevronDown size={14} /></button>{clinicOpen && <div className="showcase-clinic-menu"><button type="button" onClick={() => { setClinicOpen(false); onToast("Edem Medicover selected"); }}>Edem Medicover</button><button type="button" onClick={() => { setClinicOpen(false); onToast("Demo clinic selected"); }}>Demo clinic</button></div>}</div>
  </header>;
}

function MetricCard({ label, value, change, icon: Icon, tone, visual, snippet }: { label: string; value: string; change: string; icon: LucideIcon; tone: string; visual: "bars" | "line" | "revenue" | "gauge"; snippet: string }) {
  return <article className={`showcase-metric-card ${tone}`}><div className="showcase-card-top"><div><span>{label}</span><strong>{value}</strong></div><span className="showcase-metric-icon"><Icon size={16} /></span></div><div className="showcase-metric-bottom"><span className="showcase-change"><ArrowUpRight size={13} /> {change}</span><CopyControl snippet={snippet} /></div><div className={`showcase-metric-visual ${visual}`}>{visual === "gauge" ? <><span className="gauge-arc" /><span className="gauge-center">87%</span></> : visual === "line" ? <svg viewBox="0 0 140 45" preserveAspectRatio="none"><path d="M0 35 C15 32, 18 16, 32 24 S52 39, 66 20 S85 23, 98 9 S122 16, 140 4" /></svg> : <>{[34, 52, 42, 68, 48, 77, 58].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</>}</div></article>;
}

function AppointmentsChart({ period, setPeriod }: { period: string; setPeriod: (value: string) => void }) {
  return <article className="showcase-panel showcase-appointments"><div className="showcase-panel-heading"><div><h2>Total appointments</h2><span>Patient visits across all departments</span></div><div className="showcase-period-control">{["Week", "Month", "Year"].map((item) => <button type="button" key={item} className={period === item ? "is-active" : ""} onClick={() => setPeriod(item)}>{item}</button>)}</div><CopyControl snippet={codeSnippets.chart} /></div><div className="showcase-chart"><div className="showcase-chart-y"><span>4k</span><span>3k</span><span>2k</span><span>1k</span><span>0k</span></div><div className="showcase-bars">{barValues.map((value, index) => <div className="showcase-bar-column" key={index}><div className="showcase-bar" style={{ height: `${value}%` }}><span /></div><small>{["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][index]}</small></div>)}</div></div></article>;
}

function RevenuePanel() {
  return <article className="showcase-panel showcase-revenue"><div className="showcase-panel-heading"><div><h2>Revenue source distribution</h2><span>Where this month’s income comes from</span></div><CopyControl snippet="<RevenueDonut data={sources} />" /></div><div className="showcase-donut"><div className="showcase-donut-hole"><DollarSign size={21} /><span>Revenue</span></div></div><div className="showcase-legend"><div><i className="dot purple" /><span>Consultations</span><b>33%</b></div><div><i className="dot green" /><span>Lab tests</span><b>23%</b></div><div><i className="dot blue" /><span>Operation</span><b>19%</b></div><div><i className="dot amber" /><span>Insurance</span><b>15%</b></div><div><i className="dot gray" /><span>Others</span><b>12%</b></div></div><div className="showcase-insight"><Activity size={14} /> Your insurance income is climbing up by 12%!</div></article>;
}

function PatientCard({ patient }: { patient: Patient }) {
  return <article className="showcase-patient-card"><div className={`showcase-patient-avatar ${patient.tone}`}><UserRound size={21} /></div><div className="showcase-patient-name"><strong>{patient.name}</strong><span>{patient.detail}</span></div><MoreHorizontal size={15} className="showcase-patient-more" /><div className="showcase-patient-meta"><span><CalendarDays size={12} /> {patient.time}</span><span><Stethoscope size={12} /> {patient.doctor}</span></div></article>;
}

function UpcomingPatients({ offset, setOffset }: { offset: number; setOffset: (value: number) => void }) {
  const visiblePatients = useMemo(() => [0, 1, 2].map((index) => patients[(index + offset) % patients.length]), [offset]);
  return <article className="showcase-panel showcase-upcoming"><div className="showcase-panel-heading"><div><h2>Upcoming patients</h2><span>Next appointments in your clinic</span></div><div className="showcase-carousel-actions"><button type="button" onClick={() => setOffset((offset + patients.length - 1) % patients.length)} aria-label="Previous patients"><ChevronLeft size={15} /></button><button type="button" onClick={() => setOffset((offset + 1) % patients.length)} aria-label="Next patients"><ChevronRight size={15} /></button><button type="button" className="showcase-view-all" onClick={() => setOffset((offset + 1) % patients.length)}>View all <ArrowUpRight size={13} /></button></div><CopyControl snippet={codeSnippets.patients} /></div><div className="showcase-patient-grid">{visiblePatients.map((patient) => <PatientCard patient={patient} key={patient.name} />)}</div></article>;
}

export default function ShowcasePage() {
  const [activeNav, setActiveNav] = useState(0);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("Month");
  const [clinicOpen, setClinicOpen] = useState(false);
  const [patientOffset, setPatientOffset] = useState(0);
  const [toast, setToast] = useState("");
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 1800); };
  return <main className="showcase-page">
    <div className="showcase-floating-tags"><span>Health care</span><span>Web App</span><span>CRM</span></div><div className="showcase-corner-brand"><HeartPulse size={18} /> <b>Clinexa</b></div>
    <div className="showcase-device"><div className="showcase-device-notch" /><div className="showcase-device-screen"><div className="showcase-dashboard-shell"><Rail active={activeNav} onChange={(index) => { setActiveNav(index); notify(`${navItems[index].label} selected`); }} /><section className="showcase-dashboard"><DashboardHeader query={query} setQuery={setQuery} clinicOpen={clinicOpen} setClinicOpen={setClinicOpen} onToast={notify} /><div className="showcase-kpi-grid"><MetricCard label="Active patients" value="3.549" change="31% this month" icon={Stethoscope} tone="blue" visual="bars" snippet='<MetricCard label="Active patients" value="3.549" />' /><MetricCard label="New patients" value="+1,537" change="13% this month" icon={CalendarDays} tone="lilac" visual="line" snippet='<MetricCard label="New patients" value="+1,537" />' /><MetricCard label="Revenue" value="$11,750" change="17% this month" icon={DollarSign} tone="green" visual="revenue" snippet='<MetricCard label="Revenue" value="$11,750" />' /><MetricCard label="Client satisfaction" value="87%" change="11% this month" icon={HeartPulse} tone="peach" visual="gauge" snippet='<MetricCard label="Satisfaction" value="87%" />' /></div><div className="showcase-main-grid"><AppointmentsChart period={period} setPeriod={setPeriod} /><RevenuePanel /><UpcomingPatients offset={patientOffset} setOffset={setPatientOffset} /></div><div className="showcase-footer-note"><div><Microscope size={15} /> <span>Healthcare operations at a glance</span></div><div><Syringe size={14} /> <span>Last synced 2 minutes ago</span></div><div className="showcase-footer-code"><CopyControl snippet={codeSnippets.rail + "\n" + codeSnippets.kpis} /></div></div></section></div></div></div>
    {toast && <div className="showcase-toast"><Check size={14} /> {toast}</div>}
  </main>;
}
