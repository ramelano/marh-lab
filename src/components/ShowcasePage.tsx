import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  Archive,
  ArrowLeft,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  FileBarChart2,
  FileText,
  FolderOpen,
  Globe2,
  LayoutGrid,
  Mail,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Play,
  Plus,
  Search,
  Send,
  Settings2,
  Sparkles,
  Star,
  TimerReset,
  Upload,
  UserRound,
  X,
  Zap,
} from "lucide-react";
import "./showcase.css";

type RailItem = { label: string; icon: typeof LayoutGrid };
type Task = { id: number; title: string; meta: string; date: string; status: "Yesterday" | "Today"; done?: boolean };

const railItems: RailItem[] = [
  { label: "Overview", icon: LayoutGrid },
  { label: "Calendar", icon: CalendarDays },
  { label: "Revenue", icon: Activity },
  { label: "Messages", icon: Mail },
  { label: "Files", icon: Archive },
  { label: "Reports", icon: FileBarChart2 },
  { label: "Settings", icon: Settings2 },
];

const tasks: Task[] = [
  { id: 1, title: "Context call", meta: "Yauhen · Tony Turner · MoveEr Inc", date: "12 Jan", status: "Yesterday" },
  { id: 2, title: "Send documents to the client", meta: "Yauhen · Tony Turner · MoveEr Inc", date: "10 Jan", status: "Today" },
  { id: 3, title: "Online meeting with the client", meta: "Yauhen · Tony Turner · MoveEr Inc", date: "9 Jan", status: "Yesterday", done: true },
  { id: 4, title: "Prepare the final estimate", meta: "Yauhen · Sarah James · MoveEr Inc", date: "8 Jan", status: "Today", done: true },
];

const codeSnippets: Record<string, string> = {
  rail: '<FloatingRail active="Revenue" items={items} />',
  header: '<KpiHeader value="$25,567.00" status="Won" />',
  timeline: '<SegmentedTimeline steps={steps} active={2} />',
  folders: '<NotchedCard tone="lemon" title="Details" />',
  activity: '<ActivityTimeline tasks={tasks} />',
  files: '<FilePreviewCard title="Bill for surgery" />',
};

function CopyControl({ snippet }: { snippet: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };
  return (
    <details className="showcase-code-control">
      <summary><Copy size={13} /> {copied ? "Kopyalandı" : "Kod"}</summary>
      <div className="showcase-code-popover">
        <code>{snippet}</code>
        <button type="button" onClick={copy} aria-label="Kodu kopyala"><Copy size={13} /></button>
      </div>
    </details>
  );
}

function SectionHeading({ eyebrow, title, snippet }: { eyebrow: string; title: string; snippet: string }) {
  return (
    <div className="showcase-section-heading">
      <div><span>{eyebrow}</span><h2>{title}</h2></div>
      <CopyControl snippet={snippet} />
    </div>
  );
}

function FloatingRail({ active, onChange }: { active: number; onChange: (index: number) => void }) {
  return (
    <aside className="showcase-rail" aria-label="Component navigation">
      <div className="showcase-rail-mark">p</div>
      <div className="showcase-rail-items">
        {railItems.map(({ label, icon: Icon }, index) => (
          <button className={`showcase-rail-button ${active === index ? "is-active" : ""}`} key={label} type="button" onClick={() => onChange(index)} title={label} aria-label={label}>
            <Icon size={17} strokeWidth={1.8} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <button className="showcase-rail-more" type="button" aria-label="More navigation"><MoreHorizontal size={17} /></button>
    </aside>
  );
}

function TopHeader({ timerRunning, onToggleTimer }: { timerRunning: boolean; onToggleTimer: () => void }) {
  return (
    <header className="showcase-topbar">
      <div className="showcase-breadcrumb"><button type="button" aria-label="Back"><ArrowLeft size={15} /></button><strong>Sarah James</strong><span>MoveEr Inc</span></div>
      <label className="showcase-search"><Search size={14} /><input aria-label="Search" placeholder="Search" /><button type="button" aria-label="Add"><Plus size={16} /></button></label>
      <div className="showcase-top-actions"><button type="button" aria-label="Notifications"><Bell size={15} /></button><button type="button" aria-label="Help"><CircleHelp size={15} /></button><div className="showcase-avatar">SJ</div></div>
      <div className="showcase-kpi-row">
        <div className="showcase-kpi-label">Client revenue</div>
        <div className="showcase-kpi-value"><small>$</small>25,567<em>.00</em></div>
        <div className="showcase-status-actions">
          <button type="button" className={`showcase-timer ${timerRunning ? "is-running" : ""}`} onClick={onToggleTimer}><Clock3 size={14} /> {timerRunning ? "Timer running" : "Start timer"}<Play size={11} /></button>
          <button type="button" className="showcase-add-round" aria-label="Add action"><Plus size={15} /></button>
          <button type="button" className="showcase-status won">Won</button><button type="button" className="showcase-status lost">Lost</button><button type="button" className="showcase-status-more" aria-label="More actions"><MoreHorizontal size={15} /></button>
        </div>
      </div>
    </header>
  );
}

function SegmentedTimeline() {
  return (
    <div className="showcase-timeline-wrap">
      <div className="showcase-timeline-meta"><span>Scheduled</span><span><CalendarDays size={13} /> February 24, 2024</span></div>
      <div className="showcase-timeline">
        <div className="showcase-timeline-segment done"><span>9 Days</span><Check size={14} /></div>
        <div className="showcase-timeline-segment done wide"><span>13 Days</span><Check size={14} /></div>
        <div className="showcase-timeline-segment current"><span>9 Days</span><Clock3 size={13} /></div>
        <div className="showcase-timeline-segment empty" /><span className="showcase-zero">0 Days</span>
      </div>
    </div>
  );
}

function NotchedCard({ tone, title, icon, children }: { tone: "lemon" | "lilac"; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <article className={`showcase-notched-card ${tone}`}>
      <div className="showcase-notched-head"><div><span className="showcase-card-icon">{icon}</span><b>{title}</b></div><div className="showcase-card-actions"><button type="button" aria-label="Edit"><Pencil size={13} /></button><button type="button" aria-label="More"><MoreHorizontal size={14} /></button></div></div>
      <div className="showcase-notched-content">{children}</div>
    </article>
  );
}

function DetailCards() {
  return (
    <div className="showcase-card-stack">
      <NotchedCard tone="lemon" title="Details" icon={<UserRound size={14} />}>
        <dl className="showcase-detail-list"><div><dt>Name</dt><dd>Sarah James</dd></div><div><dt>Company</dt><dd>MoveEr Inc</dd></div><div><dt>Email</dt><dd>sarah.james@gmail.com</dd></div><div><dt>Phone</dt><dd>+1-202-555-0152</dd></div></dl>
        <div className="showcase-socials"><button type="button"><Send size={12} /></button><button type="button"><Globe2 size={12} /></button><button type="button"><MessageIcon /></button><button type="button"><Mail size={12} /></button><button type="button"><Sparkles size={12} /></button></div>
      </NotchedCard>
      <NotchedCard tone="lilac" title="Revenue" icon={<Zap size={14} />}>
        <dl className="showcase-detail-list"><div><dt>Subscription</dt><dd>$5.000</dd></div><div><dt>Start date</dt><dd>9 September</dd></div><div><dt>End date</dt><dd>12 november</dd></div></dl>
        <div className="showcase-progress"><span style={{ width: "72%" }} /></div><small>72% of annual target</small>
      </NotchedCard>
    </div>
  );
}

function MessageIcon() { return <span className="showcase-message-mark">◈</span>; }

function ActivityTimeline({ completed, onToggle }: { completed: number[]; onToggle: (id: number) => void }) {
  return (
    <div className="showcase-activity-list">
      {tasks.map((task) => {
        const done = task.done || completed.includes(task.id);
        return <div className={`showcase-task ${done ? "is-done" : ""}`} key={task.id}>
          <div className="showcase-task-node"><span>{task.date}</span><div>{done ? <Check size={13} /> : <Clock3 size={13} />}</div></div>
          <button className="showcase-task-body" type="button" onClick={() => onToggle(task.id)}><span className="showcase-checkbox">{done && <Check size={12} />}</span><strong>{task.title}</strong><em>{task.status}</em><MoreHorizontal className="task-more" size={14} /><small>{task.meta}</small></button>
        </div>;
      })}
      <div className="showcase-note-bar"><Paperclip size={14} /><input aria-label="Take a note" placeholder="Take a note" /><button type="button"><Plus size={14} /> Add new</button></div>
    </div>
  );
}

function FilePreviewCard({ title, date, kind }: { title: string; date: string; kind: "invoice" | "report" }) {
  return <article className="showcase-file-card"><div className="showcase-file-meta"><span>{date}</span><div><button type="button" aria-label="Favorite"><Star size={13} /></button><button type="button" aria-label="More"><MoreHorizontal size={14} /></button></div></div><h3>{title}</h3><div className={`showcase-document ${kind}`}><div className="document-topline"><b>{kind === "invoice" ? "INVOICE" : "EXPENSE REPORT"}</b><span>MARH-LAB</span></div><div className="document-title">{kind === "invoice" ? "Medical services invoice" : "Monthly expenses"}</div><div className="document-lines"><i /><i /><i /><i /><i /><i /></div><div className="document-total">{kind === "invoice" ? "$2,450.00" : "$3,821.00"}</div></div></article>;
}

export default function ShowcasePage() {
  const [activeRail, setActiveRail] = useState(2);
  const [timerRunning, setTimerRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [completed, setCompleted] = useState<number[]>([]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!timerRunning) return undefined;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning]);

  const timerLabel = useMemo(() => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`, [seconds]);
  const toggleTask = (id: number) => setCompleted((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 1800); };

  return <main className="showcase-page">
    <div className="showcase-noise" />
    <div className="showcase-shell">
      <FloatingRail active={activeRail} onChange={(index) => { setActiveRail(index); notify(`${railItems[index].label} selected`); }} />
      <section className="showcase-workspace">
        <div className="showcase-lab-bar"><div><span className="showcase-lab-dot" /> MARH-LAB UI Component Lab <span>— Önizleme & Kopyala</span></div><div className="showcase-lab-actions"><span className="showcase-live-dot" /> Interactive preview <button type="button" onClick={() => notify("Showcase is ready to use")}><CircleHelp size={14} /></button></div></div>
        <TopHeader timerRunning={timerRunning} onToggleTimer={() => { setTimerRunning((running) => !running); notify(timerRunning ? "Timer paused" : "Timer started"); }} />
        <div className="showcase-timer-readout"><TimerReset size={13} /> {timerLabel}</div>
        <SegmentedTimeline />
        <div className="showcase-tabs"><span className="is-selected">Notes</span><span>Activity</span><span>Call</span><span>Mails</span><span>Documents</span><span>Invoice</span><span>Invoice</span></div>
        <div className="showcase-section-grid">
          <section><SectionHeading eyebrow="01 · SURFACE" title="Notched folder cards" snippet={codeSnippets.folders} /><DetailCards /></section>
          <section className="showcase-activity-section"><SectionHeading eyebrow="02 · FLOW" title="Planned & done" snippet={codeSnippets.activity} /><ActivityTimeline completed={completed} onToggle={toggleTask} /></section>
          <section className="showcase-files-section"><SectionHeading eyebrow="03 · PREVIEW" title="Files" snippet={codeSnippets.files} /><div className="showcase-files-grid"><FilePreviewCard date="12 Jan" title="Bill for surgery" kind="invoice" /><FilePreviewCard date="5 Jan" title="Expense report" kind="report" /></div><button type="button" className="showcase-upload" onClick={() => notify("Upload action") }><Upload size={14} /> Upload a new file <ChevronRight size={14} /></button></section>
        </div>
        <div className="showcase-component-strip"><SectionHeading eyebrow="04 · PRIMITIVES" title="Floating rail · KPI · segmented timeline" snippet={`${codeSnippets.rail}\n${codeSnippets.header}\n${codeSnippets.timeline}`} /><div className="showcase-primitive-row"><span><Archive size={14} /> Floating icon rail</span><span><FileText size={14} /> Large KPI header</span><span><CheckCircle2 size={14} /> Segmented timeline</span><span><Download size={14} /> Exportable surface</span></div></div>
      </section>
    </div>
    {toast && <div className="showcase-toast"><Check size={14} /> {toast}</div>}
  </main>;
}
