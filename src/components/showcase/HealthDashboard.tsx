import { Activity, BarChart3, CheckCircle2, CircleDollarSign, UsersRound } from "lucide-react";
import MetricCard from "./MetricCard";
import AppointmentsChart from "./AppointmentsChart";
import RevenuePanel from "./RevenuePanel";
import UpcomingPatients from "./UpcomingPatients";
import type { Patient } from "./showcaseData";

export type HealthMetric = {
  label: string;
  value: string;
  change: string;
  tone: string;
  visual: "bars" | "line" | "revenue" | "gauge";
  icon: typeof Activity;
  gaugePercent?: number;
};

export type HealthDashboardProps = {
  title: string;
  subtitle: string;
  metrics: HealthMetric[];
  chartValues: number[];
  chartLabels: string[];
  chartTitle: string;
  chartSubtitle: string;
  revenueSources: Array<{ label: string; value: number; tone: "purple" | "green" | "blue" | "amber" | "gray" }>;
  revenueTotal: string;
  revenueInsight: string;
  patients: Patient[];
  patientsTitle: string;
  patientsSubtitle: string;
  period: string;
  setPeriod: (value: string) => void;
  patientOffset: number;
  setPatientOffset: (value: number) => void;
  footerNote: string;
};

export const healthIcons = { activity: Activity, chart: BarChart3, approved: CheckCircle2, revenue: CircleDollarSign, users: UsersRound };

export default function HealthDashboard({ title, subtitle, metrics, chartValues, chartLabels, chartTitle, chartSubtitle, revenueSources, revenueTotal, revenueInsight, patients, patientsTitle, patientsSubtitle, period, setPeriod, patientOffset, setPatientOffset, footerNote }: HealthDashboardProps) {
  return <div className="showcase-page marh-health-embed">
    <div className="showcase-dashboard-shell">
      <main className="showcase-dashboard">
        <header className="showcase-dashboard-header">
          <div className="showcase-header-title"><span className="showcase-header-symbol"><Activity size={17} /></span><div><h1>{title}</h1><span>{subtitle}</span></div></div>
          <div className="showcase-mobile-brand">ML</div>
        </header>
        <section className="showcase-kpi-grid">{metrics.slice(0, 4).map((metric) => <MetricCard key={metric.label} {...metric} snippet={`<MetricCard label="${metric.label}" value="${metric.value}" />`} />)}</section>
        <section className="showcase-main-grid">
          <AppointmentsChart period={period} setPeriod={setPeriod} values={chartValues} labels={chartLabels} title={chartTitle} subtitle={chartSubtitle} />
          <RevenuePanel sources={revenueSources} total={revenueTotal} insight={revenueInsight} />
          <UpcomingPatients offset={patientOffset} setOffset={setPatientOffset} patients={patients} title={patientsTitle} subtitle={patientsSubtitle} />
        </section>
        <footer className="showcase-footer-note"><span>{footerNote}</span><span>Canlı veriler • MARH-LAB</span></footer>
      </main>
    </div>
  </div>;
}
