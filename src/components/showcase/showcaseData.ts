import type { LucideIcon } from "lucide-react";
import { BriefcaseMedical, CalendarDays, FileText, LayoutGrid, MessageCircle, Pill, UsersRound } from "lucide-react";

export type NavItem = { label: string; icon: LucideIcon };
export type Patient = { name: string; detail: string; doctor: string; time: string; tone: string };

export const navItems: NavItem[] = [
  { label: "Dashboard", icon: LayoutGrid },
  { label: "Patients", icon: UsersRound },
  { label: "Appointments", icon: CalendarDays },
  { label: "Prescriptions", icon: Pill },
  { label: "Invoices", icon: BriefcaseMedical },
  { label: "Messages", icon: MessageCircle },
  { label: "Reports", icon: FileText },
];

export const patients: Patient[] = [
  { name: "Chloe Wilson", detail: "Thyroid function follow-up", doctor: "Dr. Daniel Ross", time: "Tue, Nov 13, 2025, 9:00 a.m.", tone: "coral" },
  { name: "Marcus Reed", detail: "Check-up", doctor: "Dr. Liam Taylor", time: "Tue, Nov 13, 2025, 12 a.m.", tone: "blue" },
  { name: "Bessie Cooper", detail: "Type 2 diabetes", doctor: "Dr. Emily Parker", time: "Tue, Nov 13, 2025, 11:45 a.m.", tone: "green" },
  { name: "Noah Brooks", detail: "Annual physical", doctor: "Dr. Emily Parker", time: "Wed, Nov 14, 2025, 10:30 a.m.", tone: "amber" },
];

export const barValues = [62, 49, 83, 55, 65, 43, 36, 74, 59, 70, 67, 48];
export const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const codeSnippets = {
  rail: '<Sidebar active="Dashboard" items={items} />',
  kpis: '<MetricGrid metrics={metrics} />',
  chart: '<AppointmentsChart period="month" />',
  patients: '<UpcomingPatients items={patients} />',
};
