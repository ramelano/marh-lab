import { useMemo } from "react";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, MoreHorizontal, Stethoscope, UserRound } from "lucide-react";
import CopyControl from "./CopyControl";
import { codeSnippets, patients, type Patient } from "./showcaseData";

function PatientCard({ patient }: { patient: Patient }) {
  return <article className="showcase-patient-card"><div className={`showcase-patient-avatar ${patient.tone}`}><UserRound size={21} /></div><div className="showcase-patient-name"><strong>{patient.name}</strong><span>{patient.detail}</span></div><MoreHorizontal size={15} className="showcase-patient-more" /><div className="showcase-patient-meta"><span><CalendarDays size={12} /> {patient.time}</span><span><Stethoscope size={12} /> {patient.doctor}</span></div></article>;
}

export default function UpcomingPatients({ offset, setOffset, patients: patientItems = patients, title = "Upcoming patients", subtitle = "Next appointments in your clinic" }: { offset: number; setOffset: (value: number) => void; patients?: Patient[]; title?: string; subtitle?: string }) {
  const visiblePatients = useMemo(() => patientItems.length ? [0, 1, 2].map((index) => patientItems[(index + offset) % patientItems.length]) : [], [offset, patientItems]);
  return <article className="showcase-panel showcase-upcoming"><div className="showcase-panel-heading"><div><h2>{title}</h2><span>{subtitle}</span></div><div className="showcase-carousel-actions">{patientItems.length > 1 && <><button type="button" onClick={() => setOffset((offset + patientItems.length - 1) % patientItems.length)} aria-label="Previous patients"><ChevronLeft size={15} /></button><button type="button" onClick={() => setOffset((offset + 1) % patientItems.length)} aria-label="Next patients"><ChevronRight size={15} /></button></>}<button type="button" className="showcase-view-all" onClick={() => patientItems.length && setOffset((offset + 1) % patientItems.length)}>View all <ArrowUpRight size={13} /></button></div><CopyControl snippet={codeSnippets.patients} /></div><div className="showcase-patient-grid">{visiblePatients.map((patient) => <PatientCard patient={patient} key={`${patient.name}-${patient.time}`} />)}{!visiblePatients.length && <div className="showcase-empty">Henüz gösterilecek kayıt yok.</div>}</div></article>;
}
