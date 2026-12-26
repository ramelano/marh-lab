// Ön muhasebe modülü: sade ana ekran + gelişmiş sekmeler (Alacaklar, Hareketler, Kasa & Banka, Vadeler, Raporlar, Ayarlar).
import React, { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Briefcase, Truck, CalendarClock, CalendarDays, ChartColumn, ChevronLeft, ChevronRight, CircleCheck, Download, Eye, FileSpreadsheet, FileText, Landmark, LayoutGrid, Lock, Paperclip, Pencil, PiggyBank, Plus, Printer, Repeat, Search, Settings2, SlidersHorizontal, Trash2, TrendingDown, TrendingUp, TriangleAlert, Users, Wallet, X } from "lucide-react";
import {
  ACCOUNT_TYPE_LABELS, EXPENSE_CATEGORIES, INCOME_CATEGORIES, KIND_LABELS, PAYMENT_METHODS, UNSPECIFIED_METHOD, VAT_RATES,
  accountBalances, addMonths, cashFlow, computeReceivables, customerStatement, displayCustomerName, dueItems, expenseByCategory, filterEntries,
  categoryMatrix, liabilityOverview, docLabel, isLocked, isIncomingKind, isRealized, methodLabel, monthBounds, monthLabel, monthOf, monthRange, monthlySeries, periodTotals, resolveAccountId, round2, splitInstallments, vatPart, vatSummary,
  type AccountType, type CustomerLike, type DueItem, type FinanceAccount, type FinanceEntry, type FinanceExtras, type FinanceInstallment, type FinanceRecurring, type FinanceTransfer, type JobLike, type JobStatus,
} from "./model";
import { Empty, Field, Progress, Segmented, Sheet, dateTR, parseAmount, relativeDue, tl } from "./ui";
import { exportCsv, exportExcel, openHtml, openStatement, receiptHtml } from "./exports";
import { ComparisonBars } from "../components/ComparisonBars";
import { ExportMenu } from "./ExportMenu";
import { CashCountSection, ChequesPane, DataExportCard, ImportCard, PartiesPane, PayrollPane, PeriodLockCard } from "./Advanced";
import type { MoneyIntent } from "./MoneyDialog";
import type { ReceiptApi } from "./receipts";

export type FinanceTab = "overview" | "receivables" | "parties" | "payroll" | "ledger" | "accounts" | "cheques" | "dues" | "reports" | "settings";
type Receivables = ReturnType<typeof computeReceivables>;
type Confirm = (o: { title: string; message: string; confirmLabel: string; onConfirm: () => void }) => void;
const lower = (v: unknown) => String(v || "").trim().toLocaleLowerCase("tr");
const nowIso = () => new Date().toISOString();
const softDelete = <T extends { isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string }>(item: T): T => ({ ...item, isDeleted: true, deletedAt: nowIso(), updatedAt: nowIso() });

export type FinanceModuleProps = {
  entries: FinanceEntry[]; extras: FinanceExtras; glassDebt?: number; jobs: JobLike[]; customers: CustomerLike[]; receivables: Receivables;
  accounts: FinanceAccount[]; defaultAccountId: string; company: { name: string; line?: string };
  vatEnabled: boolean; defaultVatRate: number; today: string; receipts: ReceiptApi | null;
  onOpenMoney: (i: MoneyIntent) => void; onDeleteEntry: (e: FinanceEntry) => void; onSaveEntry: (e: FinanceEntry) => void;
  onUpdateExtras: (fn: (p: FinanceExtras) => FinanceExtras) => void;
  onUpdateSettings: (patch: { financeVatEnabled?: boolean; financeDefaultVatRate?: number; financeLockedUntil?: string; financeReceiptPrefix?: string }) => void;
  chequeAccountId: string; lockedUntil: string; receiptPrefix: string;
  onImportEntries: (entries: FinanceEntry[]) => void; onExportAll: () => void; exportBusy?: boolean;
  onOpenStatement: (customerKey: string) => void;
  showToast: (m: string) => void; confirm: Confirm; tab: FinanceTab; onTabChange: (t: FinanceTab) => void;
};

export function FinanceLockedCard() {
  return (
    <div className="fx-locked lg-glass">
      <span className="fx-locked-ic"><Lock className="w-6 h-6" /></span>
      <h2>Bu özellik paketinizde yok</h2>
      <p>Ön muhasebe modülü (kasa ve banka, tahsilat takibi, vadeler, raporlar ve cari ekstre) mevcut üyelik paketinize dahil değil. Paketinizi yükseltmek için yöneticinizle iletişime geçin.</p>
    </div>
  );
}

export function FinanceModule(props: FinanceModuleProps) {
  const { tab, onTabChange, receivables, extras, today } = props;
  const dues = useMemo(() => dueItems(extras.installments, props.entries, today, props.customers, { cheques: extras.cheques, bills: extras.bills, parties: extras.parties }), [extras.installments, extras.cheques, extras.bills, extras.parties, props.entries, today, props.customers]);
  const advanced = { entries: props.entries, extras, jobs: props.jobs, customers: props.customers, accounts: props.accounts, defaultAccountId: props.defaultAccountId, chequeAccountId: props.chequeAccountId, company: props.company, today, lockedUntil: props.lockedUntil, onOpenMoney: props.onOpenMoney, onSaveEntry: props.onSaveEntry, onUpdateExtras: props.onUpdateExtras, showToast: props.showToast, confirm: props.confirm };
  const [newTransaction, setNewTransaction] = useState(false);
  const chequeCount = extras.cheques.filter((c) => !c.isDeleted && c.status === "portfolio" && c.dueDate <= today).length;
  const overdueCount = dues.filter((d) => d.overdue).length;
  const debtOptions: Array<{ value: FinanceTab; label: string; badge?: number }> = [
    { value: "receivables", label: "Alacaklar", badge: receivables.open.length },
    { value: "parties", label: "Cariler" },
    { value: "payroll", label: "Maaşlar" },
    { value: "cheques", label: "Çek / Senet", badge: chequeCount },
    { value: "dues", label: "Vadeler", badge: overdueCount },
  ];
  const cashOptions: Array<{ value: FinanceTab; label: string }> = [
    { value: "ledger", label: "Hareketler" },
    { value: "accounts", label: "Kasa & Banka" },
  ];
  const group = debtOptions.some(o => o.value === tab) ? "debt" : cashOptions.some(o => o.value === tab) ? "cash" : tab;
  const groupOptions = [
    { value: "overview", label: "Özet", icon: LayoutGrid },
    { value: "debt", label: "Alacak ve borç", icon: Briefcase },
    { value: "cash", label: "Kasa ve işlemler", icon: Wallet },
    { value: "reports", label: "Raporlar", icon: ChartColumn },
  ] as const;
  const allowNew = tab === "overview" || tab === "ledger";
  return (
    <div className="fx-root">
      <div className="fx-topbar">
        <div className="fx-title"><h1>Ön Muhasebe</h1><p>Kasanız, alacaklarınız ve kârınız tek yerde.</p></div>
        <div className="fx-head-tools">
          <button type="button" className="fx-btn is-ghost" aria-current={tab === "settings" ? "page" : undefined} onClick={() => { setNewTransaction(false); onTabChange("settings"); }}><Settings2 className="w-4 h-4" aria-hidden="true" /> Ayarlar</button>
          {allowNew && <button type="button" className="fx-btn is-primary" onClick={() => setNewTransaction(true)}><Plus className="w-4 h-4" aria-hidden="true" /> Yeni işlem</button>}
        </div>
      </div>
      <nav className="fx-module-nav" aria-label="Muhasebe bölümleri">
        <div className="fx-module-groups">
          {groupOptions.map(({ value, label, icon: Icon }) => <button type="button" key={value} onClick={() => { setNewTransaction(false); onTabChange(value === "debt" ? "receivables" : value === "cash" ? "ledger" : value); }} aria-pressed={group === value} className={"fx-btn is-ghost" + (group === value ? " is-on" : "")}><Icon className="w-4 h-4" aria-hidden="true" />{label}</button>)}
        </div>
        {group === "debt" && <Segmented label="Alacak ve borç bölümleri" value={tab} onChange={onTabChange} options={debtOptions} />}
        {group === "cash" && <Segmented label="Kasa ve işlem bölümleri" value={tab} onChange={onTabChange} options={cashOptions} />}
      </nav>
      {newTransaction && allowNew && <Sheet title="Yeni işlem" subtitle="İşlem türünü seçin." onClose={() => setNewTransaction(false)}>
        <div className="fx-transaction-options">
          <button type="button" className="fx-btn is-primary is-in" onClick={() => { setNewTransaction(false); props.onOpenMoney({ direction: "in" }); }}><ArrowDownLeft className="w-5 h-5" aria-hidden="true" /> Para geldi</button>
          <button type="button" className="fx-btn is-primary is-out" onClick={() => { setNewTransaction(false); props.onOpenMoney({ direction: "out" }); }}><ArrowUpRight className="w-5 h-5" aria-hidden="true" /> Para çıktı</button>
        </div>
      </Sheet>}
      {tab === "overview" && <Overview {...props} dues={dues} />}
      {tab === "receivables" && <ReceivablesPane {...props} />}
      {tab === "parties" && <PartiesPane {...advanced} />}
      {tab === "payroll" && <PayrollPane {...advanced} />}
      {tab === "cheques" && <ChequesPane {...advanced} />}
      {tab === "ledger" && <LedgerPane {...props} />}
      {tab === "accounts" && <AccountsPane {...props} />}
      {tab === "dues" && <DuesPane {...props} dues={dues} />}
      {tab === "reports" && <ReportsPane {...props} />}
      {tab === "settings" && <SettingsPane {...props} />}
    </div>
  );
}

// ------------------------------------------------------------------ Özet
function Overview(props: FinanceModuleProps & { dues: DueItem[] }) {
  const { entries, receivables, accounts, extras, defaultAccountId, today, dues } = props;
  const balances = useMemo(() => accountBalances(accounts, entries, extras.transfers, defaultAccountId), [accounts, entries, extras.transfers, defaultAccountId]);
  const month = monthOf(today);
  const b = monthBounds(month);
  const m = useMemo(() => periodTotals(entries, b.from, b.to), [entries, b.from, b.to]);
  const recent = useMemo(() => [...entries].sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.updatedAt || "").localeCompare(String(x.updatedAt || ""))).slice(0, 5), [entries]);
  const customersById = useMemo(() => new Map(props.customers.map((c) => [String(c.id), c])), [props.customers]);
  const liability = liabilityOverview(extras.parties, extras.bills, entries, dues, props.glassDebt || 0);
  const upcoming = dues.filter((d) => d.overdue || d.date <= addMonths(today, 1)).slice(0, 5);
  return (
    <div className="fx-stack-lg">
      <div className="fx-cards3">
        <button type="button" className="fx-card is-cash" onClick={() => props.onTabChange("accounts")}>
          <span className="fx-card-q"><Wallet className="w-4 h-4" /> Kasa ve banka</span>
          <b className="fx-card-big">{tl(balances.total)}</b>
          <span className="fx-card-note">{balances.rows.filter((r) => !r.account.isArchived).length} aktif hesap</span>
        </button>
        <button type="button" className="fx-card is-recv" onClick={() => props.onTabChange("receivables")}>
          <span className="fx-card-q"><Users className="w-4 h-4" /> Açık alacaklar</span>
          <b className="fx-card-big">{tl(receivables.totalRemaining)}</b>
          <span className="fx-card-note">{receivables.open.length} bekleyen iş</span>
        </button>
        <button type="button" className={"fx-card " + (m.net >= 0 ? "is-profit" : "is-loss")} onClick={() => props.onTabChange("reports")}>
          <span className="fx-card-q">{m.net >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />} Bu ay net sonuç</span>
          <b className="fx-card-big">{tl(m.net)}</b>
          <span className="fx-card-note">{m.revenue === 0 && m.expense === 0 ? "Henüz hareket yok" : monthLabel(month, true)}</span>
        </button>
      </div>

      <section className="fx-panel">
        <header><h2><Wallet className="w-4 h-4"/> Borç durumumuz</h2><button type="button" className="fx-link" onClick={() => props.onTabChange("parties")}>Cariler <ChevronRight className="w-4 h-4"/></button></header>
        <div className="fx-kpis fx-liability-kpis">
          <div><small>Kayıtlı toplam cari borcu</small><b className="is-out">{tl(liability.partyDebt)}</b></div>
          <div><small>Camcı modülündeki borç</small><b className="is-out">{tl(liability.glassDebt)}</b></div>
          <div><small>Diğer vadeli çıkışlar</small><b>{tl(liability.otherDue)}</b></div>
        </div>
        <p className="fx-hint">Cari borcu maaş borçları dahil tüm kayıtlı cari borçlarını kapsar. Cam siparişi verildiğinde camcı borcu otomatik burada görünür. Aynı borcu ayrıca cariye kaydetmeyin. Vadeli çıkışlar ayrı takip edilir. Çifte sayımı önlemek için bu üç tutar otomatik toplanmaz.</p>
        <button type="button" className="fx-btn is-ghost is-sm" onClick={() => props.onTabChange("payroll")}><Users className="w-4 h-4"/> Maaş takibini aç</button>
      </section>

      <section className="fx-panel">
        <header><h2><Briefcase className="w-4 h-4" /> Tahsilat bekleyen işler</h2>{receivables.open.length > 4 && <button type="button" className="fx-link" onClick={() => props.onTabChange("receivables")}>Tümü ({receivables.open.length}) <ChevronRight className="w-4 h-4" /></button>}</header>
        {receivables.open.length ? <JobList items={receivables.open.slice(0, 4)} onPay={(s) => props.onOpenMoney({ direction: "in", quoteId: s.job.id })} onStatement={(s) => props.onOpenStatement(s.customerKey)} /> :
          <Empty icon={CircleCheck} title="Bekleyen tahsilat yok" text="Onayladığınız teklifler burada otomatik görünür; ödeme girdikçe kalan tutar düşer." />}
      </section>

      <div className="fx-grid2 is-top">
        <section className="fx-panel">
          <header><h2><CalendarClock className="w-4 h-4" /> Yaklaşan vadeler</h2><button type="button" className="fx-link" onClick={() => props.onTabChange("dues")}>Vadeler <ChevronRight className="w-4 h-4" /></button></header>
          {upcoming.length ? <DueList items={upcoming} today={today} onAct={(d) => actOnDue(d, props)} /> : <Empty icon={CalendarDays} title="Yakın vade yok" text="Taksit planı oluşturduğunuzda ödeme günleri burada hatırlatılır." />}
        </section>
        <section className="fx-panel">
          <header><h2><FileText className="w-4 h-4" /> Son hareketler</h2><button type="button" className="fx-link" onClick={() => props.onTabChange("ledger")}>Hepsi <ChevronRight className="w-4 h-4" /></button></header>
          {recent.length ? <ul className="fx-rows">{recent.map((e) => <EntryRow key={e.id} entry={e} name={displayCustomerName(e, customersById)} accounts={accounts} onEdit={() => props.onOpenMoney({ direction: isIncomingKind(String(e.kind)) ? "in" : "out", entry: e })} />)}</ul>
            : <Empty icon={PiggyBank} title="Henüz hareket yok" text="İlk tahsilatınızı veya harcamanızı Yeni işlem ile kaydedin." />}
        </section>
      </div>
    </div>
  );
}

function actOnDue(d: DueItem, props: FinanceModuleProps) {
  if (d.cheque) { props.onTabChange("cheques"); return; }
  if (d.bill) { props.onOpenMoney({ direction: "out", partyId: d.bill.partyId, amount: d.amount, category: d.bill.category === "Maaş" ? "Maaş" : undefined }); return; }
  if (d.installment) props.onOpenMoney({ direction: d.direction, installment: d.installment, quoteId: d.installment.quoteId, amount: d.amount });
  else if (d.entry) props.confirm({ title: "Vadeli kaydı kapat", message: (d.entry.description || "Kayıt") + " • " + tl(d.amount) + " ödendi olarak işaretlensin mi? Kasaya bugün itibarıyla değil, kaydın kendi tarihiyle yansır.", confirmLabel: "Evet, ödendi", onConfirm: () => props.onSaveEntry({ ...d.entry!, isClosed: true, updatedAt: nowIso() }) });
}

function JobList({ items, onPay, onStatement, onPlan }: { items: JobStatus[]; onPay: (s: JobStatus) => void; onStatement: (s: JobStatus) => void; onPlan?: (s: JobStatus) => void }) {
  return (
    <ul className="fx-jobs">
      {items.map((s) => {
        const pct = s.total > 0 ? (s.collected / s.total) * 100 : 100;
        return (
          <li key={s.job.id} className={s.done ? "is-done" : ""}>
            <div className="fx-job-head">
              <div className="fx-job-who"><b>{s.job.customerName}</b><small>{s.job.orderCode}{s.job.projectTitle ? " • " + s.job.projectTitle : ""}</small></div>
              {s.done ? <span className="fx-pill is-ok"><CircleCheck className="w-3.5 h-3.5" /> Tamamlandı</span> : <span className="fx-job-left"><small>Kalan</small><b>{tl(s.remaining)}</b></span>}
            </div>
            <Progress value={pct} label="Tahsilat ilerlemesi" />
            <div className="fx-job-nums"><span>Tutar <b>{tl(s.total)}</b></span><span>Tahsil edilen <b>{tl(s.collected)}</b></span></div>
            <div className="fx-job-actions">
              {!s.done && <button type="button" className="fx-btn is-primary is-in is-sm" onClick={() => onPay(s)}><ArrowDownLeft className="w-4 h-4" /> Para Geldi</button>}
              {onPlan && !s.done && <button type="button" className="fx-btn is-ghost is-sm" onClick={() => onPlan(s)}><CalendarClock className="w-4 h-4" /> Vade planı</button>}
              <button type="button" className="fx-btn is-ghost is-sm" onClick={() => onStatement(s)}><FileText className="w-4 h-4" /> Ekstre</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function EntryRow({ entry, name, accounts, onEdit, onDelete, onReceipt, onPrint, locked = false }: { entry: FinanceEntry; name: string; accounts: FinanceAccount[]; onEdit?: () => void; onDelete?: () => void; onReceipt?: () => void; onPrint?: () => void; locked?: boolean }) {
  if (locked) { onEdit = undefined; onDelete = undefined; }
  const incoming = isIncomingKind(String(entry.kind));
  const pending = !isRealized(entry);
  const account = accounts.find((a) => a.id === entry.accountId);
  return (
    <li className={"fx-row " + (incoming ? "is-in" : "is-out") + (pending ? " is-pending" : "")}>
      <button type="button" className="fx-row-main" onClick={onEdit} disabled={!onEdit}>
        <span className="fx-row-ic">{incoming ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}</span>
        <span className="fx-row-text">
          <b>{name || entry.category || KIND_LABELS[String(entry.kind)] || "Hareket"}</b>
          <small>{dateTR(entry.date)} • {entry.description && entry.description !== "Açıklama eklenmedi" ? entry.description : entry.category || KIND_LABELS[String(entry.kind)]}{entry.quoteCode ? " • " + entry.quoteCode : ""}</small>
          <small className="fx-row-meta"><span>{methodLabel(entry.paymentMethod)}</span>{account && <span>{account.name}</span>}{entry.category && <span>{entry.category}</span>}{pending && <span className="is-warn">Vade {dateTR(entry.dueDate || "")}</span>}{entry.recurringId && <span><Repeat className="w-3 h-3 inline" /> Otomatik</span>}{entry.documentNo && <span title={docLabel(entry.documentType, entry.documentNo)}>{docLabel(entry.documentType, entry.documentNo)}</span>}{locked && <span><Lock className="w-3 h-3 inline" /> Kilitli dönem</span>}</small>
        </span>
        <span className="fx-row-amt">{incoming ? "+" : "−"}{tl(entry.amount)}</span>
      </button>
      {(onReceipt || onDelete || onPrint) && <span className="fx-row-actions">
        {onPrint && incoming && <button type="button" className="fx-icon-btn" onClick={onPrint} aria-label="Tahsilat makbuzu yazdır" title="Tahsilat makbuzu"><Printer className="w-4 h-4" /></button>}
        {entry.attachmentPath && onReceipt && <button type="button" className="fx-icon-btn" onClick={onReceipt} aria-label="Belgeyi aç"><Paperclip className="w-4 h-4" /></button>}
        {onEdit && <button type="button" className="fx-icon-btn" onClick={onEdit} aria-label="Düzenle"><Pencil className="w-4 h-4" /></button>}
        {onDelete && <button type="button" className="fx-icon-btn is-danger" onClick={onDelete} aria-label="Sil"><Trash2 className="w-4 h-4" /></button>}
      </span>}
    </li>
  );
}

function DueList({ items, today, onAct, onCancel }: { items: DueItem[]; today: string; onAct: (d: DueItem) => void; onCancel?: (d: DueItem) => void }) {
  return (
    <ul className="fx-dues">
      {items.map((d) => (
        <li key={d.source + d.id} className={(d.overdue ? "is-overdue " : "") + (d.direction === "in" ? "is-in" : "is-out")}>
          <span className="fx-due-date"><b>{dateTR(d.date).slice(0, 5)}</b><small>{relativeDue(d.date, today)}</small></span>
          <span className="fx-due-main"><b>{d.title}</b><small>{d.direction === "in" ? "Tahsil edilecek" : "Ödenecek"}{d.detail ? " • " + d.detail : ""}</small></span>
          <span className="fx-due-amt">{tl(d.amount)}</span>
          <span className="fx-due-actions">
            <button type="button" className={"fx-btn is-sm is-primary " + (d.direction === "in" ? "is-in" : "is-out")} onClick={() => onAct(d)}>{d.cheque ? "Çeke git" : d.bill ? "Ödeme yap" : d.direction === "in" ? "Tahsil edildi" : "Ödendi"}</button>
            {onCancel && d.installment && <button type="button" className="fx-icon-btn" onClick={() => onCancel(d)} aria-label="Vadeyi iptal et"><X className="w-4 h-4" /></button>}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ Alacaklar
function ReceivablesPane(props: FinanceModuleProps) {
  const { receivables } = props;
  const [showDone, setShowDone] = useState(false);
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState<JobStatus | null>(null);
  const match = (s: JobStatus) => lower(s.job.customerName + " " + s.job.orderCode + " " + (s.job.projectTitle || "")).includes(lower(q));
  const list = (showDone ? [...receivables.open, ...receivables.done] : receivables.open).filter(match);
  const advances = [...receivables.balances.values()].filter((b) => b.advance > 0);
  return (
    <div className="fx-stack-lg">
      <div className="fx-kpis">
        <div><small>Toplam alacak</small><b>{tl(receivables.totalRemaining)}</b></div>
        <div><small>Açık iş</small><b>{receivables.open.length}</b></div>
        <div><small>Tamamlanan</small><b>{receivables.done.length}</b></div>
        {receivables.totalAdvance > 0 && <div><small>Fazla ödeme (avans)</small><b>{tl(receivables.totalAdvance)}</b></div>}
      </div>
      <section className="fx-panel">
        <header><h2><Briefcase className="w-4 h-4" /> Tahsilat bekleyen işler</h2>
          <div className="fx-head-tools"><div className="fx-search"><Search className="w-4 h-4" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Müşteri / iş ara" aria-label="Alacak ara" /></div>
            <label className="fx-check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Tamamlananlar</label>
            <ExportMenu company={props.company} disabled={!receivables.jobs.length} build={() => ({ name: "alacaklar-" + props.today, title: "Alacaklar (tahsilat bekleyen işler)", subtitle: dateTR(props.today) + " itibarıyla", sheets: [
              { name: "İşler", moneyCols: [4, 5, 6], rows: [["Müşteri", "İş", "Açıklama", "Onay tarihi", "Tutar", "Tahsil edilen", "Kalan", "Durum", "Son ödeme"], ...receivables.jobs.map((j) => [j.job.customerName, j.job.orderCode, j.job.projectTitle || "", j.job.date ? dateTR(j.job.date) : "", j.total, j.collected, j.remaining, j.done ? "Tamamlandı" : "Bekliyor", j.lastPaymentDate ? dateTR(j.lastPaymentDate) : ""])] },
              { name: "Müşteri bakiyeleri", moneyCols: [1, 2, 3, 4], rows: [["Müşteri", "İş toplamı", "Tahsil edilen", "Kalan", "Avans"], ...[...receivables.balances.values()].map((c) => [c.name, c.work, c.collected, c.remaining, c.advance])] },
            ], summary: [["Toplam alacak", tl(receivables.totalRemaining)], ["Açık iş", String(receivables.open.length)]] })} /></div></header>
        <p className="fx-hint">Onaylanan teklifler buraya otomatik düşer. Teklif onaydan çıkarılır veya silinirse işe bağlı ödemeler kaybolmaz; müşterinin bakiyesinde “fazla ödeme (avans)” olarak görünür.</p>
        {list.length ? <JobList items={list} onPay={(s) => props.onOpenMoney({ direction: "in", quoteId: s.job.id })} onStatement={(s) => props.onOpenStatement(s.customerKey)} onPlan={(s) => setPlan(s)} />
          : <Empty icon={CircleCheck} title={q ? "Eşleşen iş yok" : "Bekleyen tahsilat yok"} text={q ? "Aramayı değiştirip tekrar deneyin." : "Teklifleri onayladığınızda tahsilat takibi otomatik başlar."} />}
      </section>
      {advances.length > 0 && <section className="fx-panel">
        <header><h2><PiggyBank className="w-4 h-4" /> Fazla ödeme (avans) olan müşteriler</h2></header>
        <ul className="fx-simple">{advances.map((b) => <li key={b.key}><span>{b.name}</span><b>{tl(b.advance)}</b><button type="button" className="fx-btn is-ghost is-sm" onClick={() => props.onOpenStatement(b.key)}>Ekstre</button></li>)}</ul>
      </section>}
      {plan && <InstallmentPlanDialog job={plan} today={props.today} onClose={() => setPlan(null)} onSave={(items) => { props.onUpdateExtras((p) => ({ ...p, installments: [...p.installments, ...items] })); props.showToast(items.length + " taksitlik vade planı oluşturuldu."); setPlan(null); }} />}
    </div>
  );
}

function InstallmentPlanDialog({ job, today, onClose, onSave, direction = "in" }: { job: JobStatus | null; today: string; onClose: () => void; onSave: (items: FinanceInstallment[]) => void; direction?: "in" | "out" }) {
  const [dir, setDir] = useState<"in" | "out">(job ? "in" : direction);
  const [title, setTitle] = useState(job ? job.job.customerName : "");
  const [totalText, setTotalText] = useState(job ? String(job.remaining).replace(".", ",") : "");
  const [count, setCount] = useState(3);
  const [first, setFirst] = useState(addMonths(today, 1));
  const [note, setNote] = useState("");
  const total = parseAmount(totalText);
  const preview = Number.isFinite(total) && total > 0 ? splitInstallments(total, count, first) : [];
  const save = () => {
    if (!preview.length) return;
    if (!title.trim()) return;
    onSave(preview.map((p, i) => ({ id: crypto.randomUUID(), quoteId: job?.job.id || "", quoteCode: job?.job.orderCode || "", customerName: title.trim(), direction: dir, amount: p.amount, dueDate: p.dueDate, description: (note.trim() ? note.trim() + " • " : "") + (i + 1) + "/" + preview.length + ". taksit", status: "open", updatedAt: nowIso() })));
  };
  return (
    <Sheet onClose={onClose} title="Vade / taksit planı" subtitle={job ? job.job.customerName + " • " + job.job.orderCode : "Alacak veya borç için ödeme günleri planlayın."}
      footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button><button type="button" className="fx-btn is-primary" disabled={!preview.length || !title.trim()} onClick={save}><CircleCheck className="w-4 h-4" /> Planı kaydet</button></div>}>
      <div className="fx-stack">
        {!job && <div className="fx-chips is-select"><button type="button" className={dir === "in" ? "is-active" : ""} onClick={() => setDir("in")}>Tahsil edeceğim</button><button type="button" className={dir === "out" ? "is-active" : ""} onClick={() => setDir("out")}>Ödeyeceğim</button></div>}
        {!job && <Field label={dir === "in" ? "Kimden?" : "Kime?"}><input className="fx-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={dir === "in" ? "Müşteri adı" : "Tedarikçi / kişi"} /></Field>}
        <div className="fx-grid2">
          <Field label="Toplam tutar"><input className="fx-input" inputMode="decimal" value={totalText} onChange={(e) => setTotalText(e.target.value)} /></Field>
          <Field label="Taksit sayısı"><select className="fx-input" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field>
          <Field label="İlk ödeme günü"><input className="fx-input" type="date" value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
          <Field label="Not (isteğe bağlı)"><input className="fx-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Örn. senet" /></Field>
        </div>
        {preview.length > 0 && <ul className="fx-simple is-compact">{preview.map((p, i) => <li key={i}><span>{i + 1}. taksit • {dateTR(p.dueDate)}</span><b>{tl(p.amount)}</b></li>)}</ul>}
        <p className="fx-hint">Plan yalnızca hatırlatmadır; para geldiğinde “Tahsil edildi” deyince kasaya işlenir.</p>
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Hareketler
type Range = "month" | "last" | "year" | "all" | "custom";
function rangeDates(range: Range, today: string, custom: { from: string; to: string }) {
  const month = monthOf(today);
  if (range === "month") return { from: month + "-01", to: today };
  if (range === "last") { const lm = addMonths(month + "-01", -1).slice(0, 7); const b = monthBounds(lm); return { from: b.from, to: lm + "-31" }; }
  if (range === "year") return { from: today.slice(0, 4) + "-01-01", to: today.slice(0, 4) + "-12-31" };
  if (range === "custom") return custom;
  return { from: "", to: "" };
}
function LedgerPane(props: FinanceModuleProps) {
  const { entries, customers, accounts, defaultAccountId, today } = props;
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>("all");
  const [custom, setCustom] = useState({ from: monthOf(today) + "-01", to: today });
  const [kind, setKind] = useState("all");
  const [category, setCategory] = useState("all");
  const [accountId, setAccountId] = useState("all");
  const [method, setMethod] = useState("all");
  const [customerKey, setCustomerKey] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(60);
  const customersById = useMemo(() => new Map(customers.map((c) => [String(c.id), c])), [customers]);
  const dates = rangeDates(range, today, custom);
  const list = useMemo(() => filterEntries(entries, { search, from: dates.from, to: dates.to, kind, category, accountId, method, customerKey }, customers, accounts, defaultAccountId), [entries, search, dates.from, dates.to, kind, category, accountId, method, customerKey, customers, accounts, defaultAccountId]);
  const sums = list.reduce((t, e) => { if (!isRealized(e)) return t; if (isIncomingKind(String(e.kind))) t.in += e.amount; else t.out += e.amount; return t; }, { in: 0, out: 0 });
  const categories = [...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, ...entries.map((e) => e.category || "Kategorisiz")])];
  const customerOptions = [...new Map(entries.map((e) => [lower(displayCustomerName(e, customersById)), displayCustomerName(e, customersById)])).entries()].filter(([k]) => k);
  const activeFilterCount = [kind, category, accountId, method, customerKey].filter((v) => v !== "all").length;
  const openReceipt = async (e: FinanceEntry) => {
    if (!props.receipts || !e.attachmentPath) { props.showToast("Belgeyi açmak için bulut bağlantısı gerekir."); return; }
    const win = window.open("", "_blank");
    try { const url = await props.receipts.url(e.attachmentPath); if (win) win.location.href = url; else window.location.href = url; }
    catch { win?.close(); props.showToast("Belge açılamadı; bağlantınızı kontrol edin."); }
  };
  const printReceipt = (e: FinanceEntry) => openHtml("makbuz-" + (e.documentNo || e.date), receiptHtml({ companyName: props.company.name, companyLine: props.company.line, documentNo: e.documentType === "makbuz" ? e.documentNo || "" : "", date: e.date, payer: displayCustomerName(e, customersById) || "—", amount: e.amount, method: methodLabel(e.paymentMethod), description: e.description || e.category || "", jobRef: e.quoteCode || "" }));
  const rows = () => [["Tarih", "Tür", "Müşteri / Kime", "Açıklama", "Kategori", "Ödeme şekli", "Hesap", "İş", "Giren", "Çıkan", "KDV oranı", "İçindeki KDV", "Vade", "Durum", "Belge"], ...list.map((e) => {
    const inc = isIncomingKind(String(e.kind));
    return [dateTR(e.date), KIND_LABELS[String(e.kind)] || e.kind, displayCustomerName(e, customersById), e.description || "", e.category || "", methodLabel(e.paymentMethod), accounts.find((a) => a.id === resolveAccountId(e, accounts, defaultAccountId))?.name || "", e.quoteCode || "", inc ? e.amount : "", inc ? "" : e.amount, e.vatRate == null ? "" : e.vatRate, e.vatRate == null ? "" : vatPart(e.amount, e.vatRate), e.dueDate ? dateTR(e.dueDate) : "", isRealized(e) ? "Gerçekleşti" : "Vadeli", docLabel(e.documentType, e.documentNo)];
  })];
  return (
    <div className="fx-stack-lg">
      <section className="fx-panel">
        <div className="fx-ledger-tools">
          <div className="fx-search is-grow"><Search className="w-4 h-4" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ara: müşteri, açıklama, tutar…" aria-label="Hareket ara" /></div>
          <button type="button" className={"fx-btn is-ghost is-sm" + (activeFilterCount ? " is-on" : "")} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal className="w-4 h-4" /> Filtre{activeFilterCount ? " (" + activeFilterCount + ")" : ""}</button>
        </div>
        <div className="fx-chips is-select is-scroll">
          {([["all", "Tümü"], ["month", "Bu ay"], ["last", "Geçen ay"], ["year", "Bu yıl"], ["custom", "Tarih aralığı"]] as Array<[Range, string]>).map(([v, l]) => <button key={v} type="button" className={range === v ? "is-active" : ""} onClick={() => setRange(v)}>{l}</button>)}
        </div>
        {range === "custom" && <div className="fx-grid2"><Field label="Başlangıç"><input className="fx-input" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></Field><Field label="Bitiş"><input className="fx-input" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></Field></div>}
        {showFilters && <div className="fx-filter-grid">
          <Field label="Tür"><select className="fx-input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">Hepsi</option><option value="in">Giren para</option><option value="out">Çıkan para</option><option value="expense">Yalnız giderler</option><option value="refund">İadeler</option></select></Field>
          <Field label="Kategori"><select className="fx-input" value={category} onChange={(e) => setCategory(e.target.value)}><option value="all">Hepsi</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Hesap"><select className="fx-input" value={accountId} onChange={(e) => setAccountId(e.target.value)}><option value="all">Hepsi</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Ödeme şekli"><select className="fx-input" value={method} onChange={(e) => setMethod(e.target.value)}><option value="all">Hepsi</option>{[...PAYMENT_METHODS, UNSPECIFIED_METHOD].map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Müşteri / kişi"><select className="fx-input" value={customerKey} onChange={(e) => setCustomerKey(e.target.value)}><option value="all">Hepsi</option>{customerOptions.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
          {activeFilterCount > 0 && <button type="button" className="fx-btn is-ghost is-sm" onClick={() => { setKind("all"); setCategory("all"); setAccountId("all"); setMethod("all"); setCustomerKey("all"); }}>Filtreleri temizle</button>}
        </div>}
        <div className="fx-sumbar"><span>Giren <b className="is-in">{tl(sums.in)}</b></span><span>Çıkan <b className="is-out">{tl(sums.out)}</b></span><span>Fark <b>{tl(round2(sums.in - sums.out), { sign: true })}</b></span><span className="fx-sumbar-tools"><ExportMenu company={props.company} disabled={!list.length} build={() => ({ name: "hareketler-" + today, title: "Hareketler", subtitle: (dates.from ? dateTR(dates.from) : "Başlangıç") + " – " + (dates.to ? dateTR(dates.to) : dateTR(today)), sheets: [{ name: "Hareketler", rows: rows(), moneyCols: [8, 9, 11] }], summary: [["Giren", tl(sums.in)], ["Çıkan", tl(sums.out)], ["Fark", tl(round2(sums.in - sums.out))]] })} /></span></div>
        {list.length ? <ul className="fx-rows is-full">{list.slice(0, limit).map((e) => <EntryRow key={e.id} entry={e} name={displayCustomerName(e, customersById)} accounts={accounts}
          onEdit={() => props.onOpenMoney({ direction: isIncomingKind(String(e.kind)) ? "in" : "out", entry: e })} onDelete={() => props.onDeleteEntry(e)} onReceipt={() => openReceipt(e)} onPrint={() => printReceipt(e)} locked={isLocked(e.date, props.lockedUntil)} />)}</ul>
          : <Empty icon={FileText} title={entries.length ? "Eşleşen hareket yok" : "Henüz hareket yok"} text={entries.length ? "Arama veya filtreleri değiştirin." : "“Para Geldi” veya “Para Çıktı” ile ilk kaydınızı ekleyin."} />}
        {list.length > limit && <button type="button" className="fx-btn is-ghost fx-more" onClick={() => setLimit(limit + 100)}>Daha fazla göster ({list.length - limit})</button>}
        <p className="fx-hint">Ödeme şekli bilinmeyen eski kayıtlar “{UNSPECIFIED_METHOD}” olarak gösterilir; dokunup düzenleyebilirsiniz.</p>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ Kasa & Banka
function AccountsPane(props: FinanceModuleProps) {
  const { accounts, entries, extras, defaultAccountId, today } = props;
  const balances = useMemo(() => accountBalances(accounts, entries, extras.transfers, defaultAccountId), [accounts, entries, extras.transfers, defaultAccountId]);
  const [editing, setEditing] = useState<FinanceAccount | "new" | null>(null);
  const [transfer, setTransfer] = useState(false);
  const transfers = extras.transfers.filter((t) => !t.isDeleted).sort((a, b) => b.date.localeCompare(a.date));
  const name = (id: string) => accounts.find((a) => a.id === id)?.name || "Silinmiş hesap";
  const icon = (t: AccountType) => (t === "bank" ? Landmark : t === "card" ? Wallet : t === "cash" ? PiggyBank : Wallet);
  return (
    <div className="fx-stack-lg">
      <div className="fx-kpis"><div><small>Toplam (tüm hesaplar)</small><b>{tl(balances.total)}</b></div></div>
      <section className="fx-panel">
        <header><h2><Landmark className="w-4 h-4" /> Hesaplarım</h2><div className="fx-head-tools">
          <ExportMenu company={props.company} compact build={() => ({ name: "kasa-banka-" + today, title: "Kasa ve banka hesapları", subtitle: dateTR(today) + " itibarıyla", sheets: [
            { name: "Hesaplar", moneyCols: [2, 3], rows: [["Hesap", "Tür", "Açılış bakiyesi", "Güncel bakiye"], ...balances.rows.map(({ account, balance }) => [account.name, ACCOUNT_TYPE_LABELS[account.type], account.openingBalance, balance])] },
            { name: "Virmanlar", moneyCols: [3], rows: [["Tarih", "Nereden", "Nereye", "Tutar", "Açıklama"], ...transfers.map((t) => [dateTR(t.date), name(t.fromAccountId), name(t.toAccountId), t.amount, t.description || ""])] },
            { name: "Kasa sayımları", moneyCols: [2, 3, 4], rows: [["Tarih", "Kasa", "Olması gereken", "Sayılan", "Fark", "Not"], ...extras.cashCounts.filter((c) => !c.isDeleted).map((c) => [dateTR(c.date), name(c.accountId), c.expected, c.counted, c.difference, c.note || ""])] },
          ], summary: [["Toplam", tl(balances.total)]] })} />
          <button type="button" className="fx-btn is-ghost is-sm" disabled={accounts.length < 2} onClick={() => setTransfer(true)}><ArrowLeftRight className="w-4 h-4" /> Hesaplar arası virman</button>
          <button type="button" className="fx-btn is-primary is-sm" onClick={() => setEditing("new")}><Plus className="w-4 h-4" /> Hesap ekle</button></div></header>
        <div className="fx-accounts">
          {balances.rows.map(({ account, balance }) => { const Icon = icon(account.type); return (
            <button key={account.id} type="button" className={"fx-account" + (account.isArchived ? " is-archived" : "")} onClick={() => setEditing(account)}>
              <span className="fx-account-ic"><Icon className="w-5 h-5" /></span>
              <span className="fx-account-main"><b>{account.name}</b><small>{ACCOUNT_TYPE_LABELS[account.type]}{account.isArchived ? " • arşivde" : ""}{account.id === defaultAccountId ? " • varsayılan" : ""}</small></span>
              <span className={"fx-account-bal" + (balance < 0 ? " is-neg" : "")}>{tl(balance)}</span>
            </button>
          ); })}
        </div>
        <p className="fx-hint">Hesap seçilmeden girilmiş eski kayıtlar varsayılan nakit kasada gösterilir. Açılış bakiyesini hesaba dokunarak düzeltebilirsiniz.</p>
      </section>
      <CashCountSection entries={props.entries} extras={extras} jobs={props.jobs} customers={props.customers} accounts={accounts} defaultAccountId={defaultAccountId} chequeAccountId={props.chequeAccountId} company={props.company} today={today} lockedUntil={props.lockedUntil} onOpenMoney={props.onOpenMoney} onSaveEntry={props.onSaveEntry} onUpdateExtras={props.onUpdateExtras} showToast={props.showToast} confirm={props.confirm} />
      <section className="fx-panel">
        <header><h2><ArrowLeftRight className="w-4 h-4" /> Virmanlar</h2></header>
        {transfers.length ? <ul className="fx-simple">{transfers.map((t) => <li key={t.id}><span>{dateTR(t.date)} • {name(t.fromAccountId)} → {name(t.toAccountId)}{t.description ? " • " + t.description : ""}</span><b>{tl(t.amount)}</b>
          <button type="button" className="fx-icon-btn is-danger" aria-label="Virmanı sil" onClick={() => props.confirm({ title: "Virmanı sil", message: tl(t.amount) + " tutarındaki virman silinsin mi? Hesap bakiyeleri yeniden hesaplanır.", confirmLabel: "Evet, sil", onConfirm: () => props.onUpdateExtras((p) => ({ ...p, transfers: p.transfers.map((x) => (x.id === t.id ? softDelete(x) : x)) })) })}><Trash2 className="w-4 h-4" /></button></li>)}</ul>
          : <Empty icon={ArrowLeftRight} title="Virman yok" text="Kasadan bankaya para yatırdığınızda veya bankadan nakit çektiğinizde buradan kaydedin; kârı etkilemez." />}
      </section>
      {editing && <AccountDialog account={editing === "new" ? null : editing} isDefault={editing !== "new" && editing.id === defaultAccountId} onClose={() => setEditing(null)}
        onSave={(a) => { props.onUpdateExtras((p) => ({ ...p, accounts: p.accounts.some((x) => x.id === a.id) ? p.accounts.map((x) => (x.id === a.id ? a : x)) : [...p.accounts, a] })); props.showToast("Hesap kaydedildi."); setEditing(null); }}
        onDelete={(a) => props.confirm({ title: "Hesabı sil", message: a.name + " silinsin mi? Bu hesaba ait hareketler silinmez; varsayılan kasada görünür.", confirmLabel: "Evet, sil", onConfirm: () => { props.onUpdateExtras((p) => ({ ...p, accounts: p.accounts.map((x) => (x.id === a.id ? softDelete(x) : x)) })); setEditing(null); } })}
        nextOrder={accounts.length} />}
      {transfer && <TransferDialog accounts={accounts.filter((a) => !a.isArchived)} today={today} onClose={() => setTransfer(false)} onSave={(t) => { props.onUpdateExtras((p) => ({ ...p, transfers: [...p.transfers, t] })); props.showToast("Virman kaydedildi."); setTransfer(false); }} />}
    </div>
  );
}

function AccountDialog({ account, isDefault, onClose, onSave, onDelete, nextOrder }: { account: FinanceAccount | null; isDefault: boolean; onClose: () => void; onSave: (a: FinanceAccount) => void; onDelete: (a: FinanceAccount) => void; nextOrder: number }) {
  const [name, setName] = useState(account?.name || "");
  const [type, setType] = useState<AccountType>(account?.type || "bank");
  const [opening, setOpening] = useState(account ? String(account.openingBalance).replace(".", ",") : "0");
  const [archived, setArchived] = useState(Boolean(account?.isArchived));
  const valid = name.trim().length > 0 && Number.isFinite(parseAmount(opening || "0"));
  return (
    <Sheet onClose={onClose} title={account ? "Hesabı düzenle" : "Yeni hesap"} subtitle="Nakit kasa, banka hesabı veya kredi kartı."
      footer={<div className="fx-foot-row">{account && !isDefault ? <button type="button" className="fx-btn is-ghost is-danger" onClick={() => onDelete(account)}><Trash2 className="w-4 h-4" /> Sil</button> : <button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button>}
        <button type="button" className="fx-btn is-primary" disabled={!valid} onClick={() => onSave({ id: account?.id || crypto.randomUUID(), name: name.trim(), type, openingBalance: parseAmount(opening || "0") || 0, sortOrder: account?.sortOrder ?? nextOrder, isArchived: archived, isDeleted: false, updatedAt: nowIso() })}>Kaydet</button></div>}>
      <div className="fx-stack">
        <Field label="Hesap adı"><input className="fx-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Örn. Ziraat Bankası" autoFocus /></Field>
        <div className="fx-chips is-select">{(Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]).map((t) => <button key={t} type="button" className={type === t ? "is-active" : ""} onClick={() => setType(t)}>{ACCOUNT_TYPE_LABELS[t]}</button>)}</div>
        <Field label="Açılış bakiyesi" hint="Bu hesabı kullanmaya başladığınızda içindeki para. Kredi kartı borcu için eksi yazabilirsiniz."><input className="fx-input" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} /></Field>
        {account && !isDefault && <label className="fx-check"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Arşivle (yeni kayıtlarda gösterme)</label>}
      </div>
    </Sheet>
  );
}

function TransferDialog({ accounts, today, onClose, onSave }: { accounts: FinanceAccount[]; today: string; onClose: () => void; onSave: (t: FinanceTransfer) => void }) {
  const [from, setFrom] = useState(accounts[0]?.id || "");
  const [to, setTo] = useState(accounts[1]?.id || "");
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const amount = parseAmount(amountText);
  const valid = from && to && from !== to && Number.isFinite(amount) && amount > 0 && date;
  return (
    <Sheet onClose={onClose} title="Hesaplar arası virman" subtitle="Örn. kasadaki nakdi bankaya yatırmak. Kâr/zararı etkilemez."
      footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button><button type="button" className="fx-btn is-primary" disabled={!valid} onClick={() => onSave({ id: crypto.randomUUID(), fromAccountId: from, toAccountId: to, amount: round2(amount), date, description: note.trim(), updatedAt: nowIso() })}>Kaydet</button></div>}>
      <div className="fx-stack">
        <div className="fx-grid2">
          <Field label="Nereden?"><select className="fx-input" value={from} onChange={(e) => setFrom(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Nereye?"><select className="fx-input" value={to} onChange={(e) => setTo(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Tutar"><input className="fx-input" inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0" autoFocus /></Field>
          <Field label="Tarih"><input className="fx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Not (isteğe bağlı)"><input className="fx-input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {from === to && <p className="fx-hint is-warn">Kaynak ve hedef hesap farklı olmalı.</p>}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Vadeler
function DuesPane(props: FinanceModuleProps & { dues: DueItem[] }) {
  const { dues, today } = props;
  const [view, setView] = useState<"list" | "calendar">("list");
  const [month, setMonth] = useState(monthOf(today));
  const [plan, setPlan] = useState(false);
  const overdue = dues.filter((d) => d.overdue);
  const week = dues.filter((d) => !d.overdue && d.date <= addDays(today, 7));
  const later = dues.filter((d) => !d.overdue && d.date > addDays(today, 7));
  const cancel = (d: DueItem) => props.confirm({ title: "Vadeyi iptal et", message: d.title + " • " + tl(d.amount) + " vadesi iptal edilsin mi?", confirmLabel: "Evet, iptal et", onConfirm: () => props.onUpdateExtras((p) => ({ ...p, installments: p.installments.map((x) => (x.id === d.id ? { ...x, status: "cancelled", updatedAt: nowIso() } : x)) })) });
  const act = (d: DueItem) => actOnDue(d, props);
  const sumIn = dues.filter((d) => d.direction === "in").reduce((t, d) => t + d.amount, 0);
  const sumOut = dues.filter((d) => d.direction === "out").reduce((t, d) => t + d.amount, 0);
  return (
    <div className="fx-stack-lg">
      <div className="fx-kpis">
        <div className={overdue.length ? "is-warn" : ""}><small>Geciken</small><b>{overdue.length}</b></div>
        <div><small>Beklenen tahsilat</small><b>{tl(sumIn)}</b></div>
        <div><small>Yapılacak ödeme</small><b>{tl(sumOut)}</b></div>
      </div>
      <section className="fx-panel">
        <header><h2><CalendarClock className="w-4 h-4" /> Vadeler</h2><div className="fx-head-tools">
          <Segmented label="Görünüm" value={view} onChange={(v) => setView(v as "list" | "calendar")} options={[{ value: "list", label: "Liste" }, { value: "calendar", label: "Takvim" }]} />
          <ExportMenu company={props.company} compact disabled={!dues.length} build={() => ({ name: "vadeler-" + today, title: "Vadeler", subtitle: dateTR(today) + " itibarıyla", sheets: [{ name: "Vadeler", moneyCols: [4], rows: [["Vade", "Yön", "Kimden / kime", "Açıklama", "Tutar", "Durum", "Kaynak"], ...dues.map((d) => [dateTR(d.date), d.direction === "in" ? "Tahsil edilecek" : "Ödenecek", d.title, d.detail, d.amount, d.overdue ? "Gecikmiş" : "Bekliyor", d.source === "installment" ? "Taksit" : d.source === "cheque" ? "Çek/senet" : d.source === "bill" ? "Alış" : "Vadeli kayıt"])] }], summary: [["Beklenen tahsilat", tl(sumIn)], ["Yapılacak ödeme", tl(sumOut)], ["Geciken", String(overdue.length)]] })} />
          <button type="button" className="fx-btn is-primary is-sm" onClick={() => setPlan(true)}><Plus className="w-4 h-4" /> Vade planı</button></div></header>
        {view === "list" ? (dues.length ? <>
          {overdue.length > 0 && <><h3 className="fx-sub is-warn"><TriangleAlert className="w-4 h-4" /> Gecikmiş ({overdue.length})</h3><DueList items={overdue} today={today} onAct={act} onCancel={cancel} /></>}
          {week.length > 0 && <><h3 className="fx-sub">Bu hafta</h3><DueList items={week} today={today} onAct={act} onCancel={cancel} /></>}
          {later.length > 0 && <><h3 className="fx-sub">Daha sonra</h3><DueList items={later} today={today} onAct={act} onCancel={cancel} /></>}
        </> : <Empty icon={CalendarDays} title="Açık vade yok" text="Alacaklar sekmesinden bir iş için taksit planı oluşturabilir veya buradan serbest bir vade planı ekleyebilirsiniz." />)
          : <DueCalendar month={month} setMonth={setMonth} dues={dues} today={today} onAct={act} />}
      </section>
      {plan && <InstallmentPlanDialog job={null} today={today} onClose={() => setPlan(false)} onSave={(items) => { props.onUpdateExtras((p) => ({ ...p, installments: [...p.installments, ...items] })); props.showToast("Vade planı kaydedildi."); setPlan(false); }} />}
    </div>
  );
}
function addDays(date: string, n: number) { const t = Date.parse(date + "T00:00:00Z") + n * 86400000; return new Date(t).toISOString().slice(0, 10); }
function DueCalendar({ month, setMonth, dues, today, onAct }: { month: string; setMonth: (m: string) => void; dues: DueItem[]; today: string; onAct: (d: DueItem) => void }) {
  const [selected, setSelected] = useState<string>("");
  const first = new Date(month + "-01T00:00:00Z");
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const byDay = new Map<string, DueItem[]>();
  dues.forEach((d) => { if (monthOf(d.date) === month) { const k = d.date; byDay.set(k, [...(byDay.get(k) || []), d]); } });
  const cells: Array<string | null> = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => month + "-" + String(i + 1).padStart(2, "0"))];
  const sel = selected && byDay.get(selected);
  return (
    <div className="fx-cal">
      <div className="fx-cal-head"><button type="button" className="fx-icon-btn" aria-label="Önceki ay" onClick={() => setMonth(addMonths(month + "-01", -1).slice(0, 7))}><ChevronLeft className="w-4 h-4" /></button><b>{monthLabel(month, true)}</b><button type="button" className="fx-icon-btn" aria-label="Sonraki ay" onClick={() => setMonth(addMonths(month + "-01", 1).slice(0, 7))}><ChevronRight className="w-4 h-4" /></button></div>
      <div className="fx-cal-grid">
        {["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"].map((d) => <span key={d} className="fx-cal-dow">{d}</span>)}
        {cells.map((d, i) => d ? (
          <button key={d} type="button" className={"fx-cal-day" + (d === today ? " is-today" : "") + (d === selected ? " is-selected" : "") + (byDay.has(d) ? " has-due" : "") + ((byDay.get(d) || []).some((x) => x.overdue) ? " is-overdue" : "")} aria-label={dateTR(d) + (byDay.has(d) ? ", " + (byDay.get(d)?.length || 0) + " vade" : "")} aria-pressed={d === selected} aria-current={d === today ? "date" : undefined} onClick={() => setSelected(d)}>
            <span>{Number(d.slice(8))}</span>{byDay.has(d) && <i>{(byDay.get(d) || []).map((x) => <em key={x.id} className={x.direction === "in" ? "is-in" : "is-out"} />)}</i>}
          </button>) : <span key={"e" + i} />)}
      </div>
      {sel ? <DueList items={sel} today={today} onAct={onAct} /> : <p className="fx-hint">Noktalı günlere dokunarak o günün vadelerini görün. Yeşil: tahsilat, kırmızı: ödeme.</p>}
    </div>
  );
}

// ------------------------------------------------------------------ Raporlar
function Bars({ data, showTable = true }: { data: Array<{ label: string; a: number; b: number; projected?: boolean }>; showTable?: boolean }) {
  return <ComparisonBars points={data.map(d => ({ ...d, key: d.label }))} first="Giren" second="Çıkan" formatMoney={tl} showTable={showTable}/>;
}
function ReportsPane(props: FinanceModuleProps) {
  const { entries, today, receivables, extras, vatEnabled } = props;
  const [report, setReport] = useState<"profit" | "cash" | "expenses" | "jobs" | "vat">("profit");
  const [range, setRange] = useState<Range>("month");
  const [custom, setCustom] = useState({ from: today.slice(0, 4) + "-01-01", to: today });
  const dates = rangeDates(range === "all" ? "year" : range, today, custom);
  const pl = useMemo(() => periodTotals(entries, dates.from, dates.to), [entries, dates.from, dates.to]);
  const cats = useMemo(() => expenseByCategory(entries, dates.from, dates.to), [entries, dates.from, dates.to]);
  const series = useMemo(() => monthlySeries(entries, monthOf(today), 12), [entries, today]);
  const flow = useMemo(() => cashFlow(entries, extras.installments, today, 6, 3), [entries, extras.installments, today]);
  const vat = useMemo(() => vatSummary(entries, monthRange(monthOf(today), 6)), [entries, today]);
  const jobs = [...receivables.jobs].sort((a, b) => b.total - a.total);
  const catMonths = monthRange(monthOf(today), 6);
  const matrix = useMemo(() => categoryMatrix(entries, catMonths), [entries, catMonths.join(",")]);
  const reportSpec = () => ({ name: "muhasebe-raporu-" + today, title: "Kâr – zarar raporu", subtitle: (dates.from ? dateTR(dates.from) : "Başlangıç") + " – " + (dates.to ? dateTR(dates.to) : dateTR(today)), summary: [["Net gelir", tl(pl.revenue)], ["Giderler", tl(pl.expense)], [pl.net >= 0 ? "Net kâr" : "Net zarar", tl(pl.net)]] as Array<[string, string]>, sheets: [
    { name: "Kâr-Zarar", moneyCols: [1], rows: [["Kalem", "Tutar"], ["Tahsilat ve gelirler", round2(pl.income + pl.adjIn)], ["İadeler", -round2(pl.refund + pl.adjOut)], ["Net gelir", pl.revenue], ["Giderler", -pl.expense], ["Net kâr / zarar", pl.net], ...cats.map((c) => ["Gider: " + c.category, -c.amount])] },
    { name: "Aylık", moneyCols: [1, 2, 3, 4], rows: [["Ay", "Giren", "Çıkan", "Fark", "Kâr"], ...series.map((s) => [monthLabel(s.month, true), s.inflow, s.outflow, s.net, s.profit])] },
    { name: "Nakit akışı", moneyCols: [1, 2, 3], rows: [["Ay", "Giren", "Çıkan", "Fark", "Durum"], ...flow.map((f) => [monthLabel(f.month, true), f.projected ? f.expectedIn : f.inflow, f.projected ? f.expectedOut : f.outflow, round2((f.projected ? f.expectedIn - f.expectedOut : f.inflow - f.outflow)), f.projected ? "Beklenen" : "Gerçekleşen"])] },
    { name: "İş kârlılığı", moneyCols: [2, 3, 4, 5, 6], rows: [["İş", "Müşteri", "Tutar", "Tahsil edilen", "Kalan", "Maliyet", "Kâr", "Kâr %"], ...jobs.map((s) => [s.job.orderCode, s.job.customerName, s.total, s.collected, s.remaining, s.cost, s.profit, s.total ? round2((s.profit / s.total) * 100) : 0])] },
    { name: "Gider kategorileri", moneyCols: catMonths.map((_, i) => i + 1).concat([catMonths.length + 1]), rows: [["Kategori", ...catMonths.map((m) => monthLabel(m, true)), "Toplam"], ...matrix.map((r) => [r.category, ...r.values, r.total])] },
    ...(vatEnabled ? [{ name: "KDV", moneyCols: [1, 2, 3], rows: [["Ay", "Hesaplanan KDV", "İndirilecek KDV", "Fark"], ...vat.map((v) => [monthLabel(v.month, true), v.output, v.input, v.payable])] }] : []),
  ] });
  const exportAll = () => exportExcel("muhasebe-raporu-" + today, [
    { name: "Kar-Zarar", rows: [["Dönem", (dates.from || "Başlangıç") + " – " + (dates.to || today)], ["Tahsilat ve gelirler", pl.income + pl.adjIn], ["İadeler", -pl.refund - pl.adjOut], ["Net gelir", pl.revenue], ["Giderler", -pl.expense], ["Net kâr / zarar", pl.net], [], ["Gider kategorisi", "Tutar"], ...cats.map((c) => [c.category, c.amount])] },
    { name: "Aylik", rows: [["Ay", "Giren", "Çıkan", "Fark", "Kâr"], ...series.map((s) => [monthLabel(s.month, true), s.inflow, s.outflow, s.net, s.profit])] },
    { name: "Is Karliligi", rows: [["İş", "Müşteri", "Tutar", "Tahsil edilen", "Kalan", "Maliyet", "Kâr", "Kâr %"], ...jobs.map((s) => [s.job.orderCode, s.job.customerName, s.total, s.collected, s.remaining, s.cost, s.profit, s.total ? round2((s.profit / s.total) * 100) : 0])] },
    ...(vatEnabled ? [{ name: "KDV", rows: [["Ay", "Hesaplanan KDV", "İndirilecek KDV", "Fark"], ...vat.map((v) => [monthLabel(v.month, true), v.output, v.input, v.payable])] }] : []),
  ]);
  return (
    <div className="fx-stack-lg">
      <Segmented<"profit" | "cash" | "expenses" | "jobs" | "vat"> label="Rapor bölümleri" value={report} onChange={setReport} options={[{value:"profit",label:"Kârlılık"},{value:"cash",label:"Nakit akışı"},{value:"expenses",label:"Giderler"},{value:"jobs",label:"İş kârlılığı"},...(vatEnabled ? [{value:"vat" as const,label:"KDV"}] : [])]} />
      <div className="fx-ledger-tools">
        {report === "profit" && <div className="fx-chips is-select is-scroll">{([["month", "Bu ay"], ["last", "Geçen ay"], ["year", "Bu yıl"], ["custom", "Tarih aralığı"]] as Array<[Range, string]>).map(([v, l]) => <button key={v} type="button" className={range === v ? "is-active" : ""} aria-pressed={range === v} onClick={() => setRange(v)}>{l}</button>)}</div>}
        <ExportMenu company={props.company} label="Raporu indir" build={reportSpec} />
      </div>
      {report === "profit" && range === "custom" && <div className="fx-grid2"><Field label="Başlangıç"><input className="fx-input" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></Field><Field label="Bitiş"><input className="fx-input" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></Field></div>}
      {report === "profit" && <div className="fx-grid2 is-top">
        <section className="fx-panel">
          <header><h2><TrendingUp className="w-4 h-4" /> Kâr – zarar</h2></header>
          <ul className="fx-pl">
            <li><span>Tahsilat ve gelirler</span><b className="is-in">{tl(pl.income + pl.adjIn)}</b></li>
            {pl.refund + pl.adjOut > 0 && <li><span>İadeler</span><b className="is-out">−{tl(pl.refund + pl.adjOut)}</b></li>}
            <li><span>Giderler</span><b className="is-out">−{tl(pl.expense)}</b></li>
            <li className="is-total"><span>{pl.net >= 0 ? "Net kâr" : "Net zarar"}</span><b className={pl.net >= 0 ? "is-in" : "is-out"}>{tl(pl.net)}</b></li>
          </ul>
          {cats.length > 0 && <><h3 className="fx-sub">Giderlerin dağılımı</h3><ul className="fx-catbars">{cats.map((c) => <li key={c.category}><span>{c.category}</span><Progress value={pl.expense ? (c.amount / pl.expense) * 100 : 0} label={c.category + " gider payı"} /><b>{tl(c.amount)}</b></li>)}</ul></>}
        </section>
        <section className="fx-panel">
          <header><h2><ChartColumn className="w-4 h-4" /> Son 12 ay</h2><span className="fx-legend"><i className="is-a" /> Giren <i className="is-b" /> Çıkan</span></header>
          <Bars data={series.map((s) => ({ label: monthLabel(s.month), a: s.inflow, b: s.outflow }))} />
        </section>
      </div>}
      {report === "cash" && <section className="fx-panel">
        <header><h2><ArrowLeftRight className="w-4 h-4" /> Nakit akışı</h2><span className="fx-legend">Soluk sütunlar: önümüzdeki aylar için vadelerden beklenen</span></header>
        <Bars data={flow.map((f) => ({ label: monthLabel(f.month), a: f.projected ? f.expectedIn : f.inflow, b: f.projected ? f.expectedOut : f.outflow, projected: f.projected }))} showTable={false} />
        <div className="fx-table-wrap"><table className="fx-table"><thead><tr><th>Ay</th><th className="n">Giren</th><th className="n">Çıkan</th><th className="n">Fark</th></tr></thead><tbody>
          {flow.map((f) => <tr key={f.month} className={f.projected ? "is-projected" : ""}><td>{monthLabel(f.month, true)}{f.projected ? " (beklenen)" : ""}</td><td className="n">{tl(f.projected ? f.expectedIn : f.inflow)}</td><td className="n">{tl(f.projected ? f.expectedOut : f.outflow)}</td><td className="n">{tl(f.projected ? f.expectedIn - f.expectedOut : f.net, { sign: true })}</td></tr>)}
        </tbody></table></div>
      </section>}
      {report === "expenses" && <section className="fx-panel">
        <header><h2><TrendingDown className="w-4 h-4" /> Gider kategorileri (son 6 ay)</h2></header>
        {matrix.length ? <div className="fx-table-wrap"><table className="fx-table is-matrix"><thead><tr><th>Kategori</th>{catMonths.map((m) => <th key={m} className="n">{monthLabel(m).split(" ")[0]}</th>)}<th className="n">Toplam</th></tr></thead><tbody>
          {matrix.map((r) => <tr key={r.category}><td>{r.category}</td>{r.values.map((v, i) => <td key={i} className="n">{v ? tl(v) : "—"}</td>)}<td className="n"><b>{tl(r.total)}</b></td></tr>)}
        </tbody></table></div> : <Empty icon={TrendingDown} title="Gider yok" text="Son 6 ayda kaydedilmiş gider bulunmuyor." />}
      </section>}
      {report === "jobs" && <section className="fx-panel">
        <header><h2><Briefcase className="w-4 h-4" /> İş kârlılığı</h2></header>
        <p className="fx-hint">Bir gideri “işin maliyeti” olarak bağladığınızda burada o işin kârı hesaplanır.</p>
        {jobs.length ? <div className="fx-table-wrap"><table className="fx-table"><thead><tr><th>İş</th><th className="n">Tutar</th><th className="n">Maliyet</th><th className="n">Kâr</th><th className="n">%</th></tr></thead><tbody>
          {jobs.map((s) => <tr key={s.job.id}><td><b>{s.job.customerName}</b><small>{s.job.orderCode}</small></td><td className="n">{tl(s.total)}</td><td className="n">{tl(s.cost)}</td><td className={"n " + (s.profit >= 0 ? "is-in" : "is-out")}>{tl(s.profit)}</td><td className="n">{s.total ? Math.round((s.profit / s.total) * 100) : 0}</td></tr>)}
        </tbody></table></div> : <Empty icon={Briefcase} title="Onaylı iş yok" text="Teklif onaylandığında iş kârlılığı burada görünür." />}
      </section>}
      {report === "vat" && vatEnabled && <section className="fx-panel">
        <header><h2><FileText className="w-4 h-4" /> KDV özeti (son 6 ay)</h2></header>
        <div className="fx-table-wrap"><table className="fx-table"><thead><tr><th>Ay</th><th className="n">Hesaplanan</th><th className="n">İndirilecek</th><th className="n">Fark</th></tr></thead><tbody>
          {vat.map((v) => <tr key={v.month}><td>{monthLabel(v.month, true)}</td><td className="n">{tl(v.output)}</td><td className="n">{tl(v.input)}</td><td className="n">{tl(v.payable)}</td></tr>)}
        </tbody></table></div>
        <p className="fx-hint">Yalnızca KDV oranı girilmiş kayıtlar hesaba katılır. Resmî beyanname için muhasebecinize danışın.</p>
      </section>}
    </div>
  );
}

// ------------------------------------------------------------------ Ayarlar
function SettingsPane(props: FinanceModuleProps) {
  const { extras, accounts, today } = props;
  const [settingGroup, setSettingGroup] = useState<"general" | "recurring" | "data">("general");
  const [edit, setEdit] = useState<FinanceRecurring | "new" | null>(null);
  const templates = extras.recurring.filter((r) => !r.isDeleted);
  return (
    <div className="fx-stack-lg">
      <Segmented<"general" | "recurring" | "data"> label="Muhasebe ayarları" value={settingGroup} onChange={setSettingGroup} options={[{value:"general",label:"Genel / belgeler"},{value:"recurring",label:"Tekrarlayan giderler"},{value:"data",label:"Dönem ve veri yönetimi"}]} />
      {settingGroup === "general" && <section className="fx-panel">
        <header><h2><FileText className="w-4 h-4" /> KDV takibi</h2></header>
        <label className="fx-switch-row"><span><b>KDV'yi ayrıca takip et</b><small>Kapalıyken tutarlar KDV dahil kabul edilir. Açınca kayıtlarda KDV oranı seçilir; raporlarda hesaplanan ve indirilecek KDV görünür.</small></span>
          <button type="button" role="switch" aria-label="KDV’yi ayrıca takip et" aria-checked={props.vatEnabled} className={"fx-switch" + (props.vatEnabled ? " is-on" : "")} onClick={() => props.onUpdateSettings({ financeVatEnabled: !props.vatEnabled })}><i /></button></label>
        {props.vatEnabled && <Field label="Varsayılan KDV oranı"><select className="fx-input" value={props.defaultVatRate} onChange={(e) => props.onUpdateSettings({ financeDefaultVatRate: Number(e.target.value) })}>{VAT_RATES.map((r) => <option key={r} value={r}>%{r}</option>)}</select></Field>}
      </section>}
      {settingGroup === "recurring" && <section className="fx-panel">
        <header><h2><Repeat className="w-4 h-4" /> Tekrarlayan giderler</h2><button type="button" className="fx-btn is-primary is-sm" onClick={() => setEdit("new")}><Plus className="w-4 h-4" /> Ekle</button></header>
        <p className="fx-hint">Kira, maaş, internet gibi her ay aynı gün ödenen giderler zamanı gelince otomatik “Para Çıktı” olarak eklenir. Yanlış eklenen bir ayı hareketlerden silebilirsiniz; tekrar oluşmaz.</p>
        {templates.length ? <ul className="fx-simple">{templates.map((t) => <li key={t.id} className={t.isActive ? "" : "is-muted"}><span><b>{t.name}</b><small>Her ayın {t.dayOfMonth}. günü • {t.category}{t.isActive ? "" : " • durduruldu"}</small></span><b>{tl(t.amount)}</b><button type="button" className="fx-icon-btn" aria-label="Düzenle" onClick={() => setEdit(t)}><Pencil className="w-4 h-4" /></button></li>)}</ul>
          : <Empty icon={Repeat} title="Tekrarlayan gider yok" text="Örneğin “Dükkan kirası – her ayın 5'i” ekleyin; unutmazsınız." />}
      </section>}
      {settingGroup === "general" && <section className="fx-panel">
        <header><h2><FileText className="w-4 h-4" /> Tahsilat makbuzu numarası</h2></header>
        <p className="fx-hint">“Para Geldi” kayıtlarına otomatik makbuz numarası verilir (örn. {(props.receiptPrefix || "MKB") + "-" + today.slice(0, 4) + "-0001"}). Hareketler listesinden makbuzu yazdırabilir veya PDF olarak kaydedebilirsiniz.</p>
        <Field label="Makbuz öneki"><input className="fx-input" value={props.receiptPrefix} maxLength={8} onChange={(e) => props.onUpdateSettings({ financeReceiptPrefix: e.target.value.toLocaleUpperCase("tr").replace(/[^A-Z0-9ĞÜŞİÖÇ]/g, "").slice(0, 8) })} placeholder="MKB" /></Field>
      </section>}
      {settingGroup === "data" && <><PeriodLockCard lockedUntil={props.lockedUntil} today={today} confirm={props.confirm} onChange={(v) => { props.onUpdateSettings({ financeLockedUntil: v }); props.showToast(v ? dateTR(v) + " ve öncesi kilitlendi." : "Dönem kilidi kaldırıldı."); }} />
      <ImportCard today={today} lockedUntil={props.lockedUntil} showToast={props.showToast} onImport={props.onImportEntries} />
      <DataExportCard onExportAll={props.onExportAll} busy={props.exportBusy} /></>}
      {settingGroup === "general" && <section className="fx-panel">
        <header><h2><Eye className="w-4 h-4" /> Bilgi</h2></header>
        <ul className="fx-info">
          <li>Giderler müşteri alacağını etkilemez; yalnızca kasayı ve kârı etkiler.</li>
          <li>Onaylanan her teklif “Tahsilat bekleyen işler” listesine kendiliğinden gelir.</li>
          <li>Ödeme şekli bilinmeyen eski kayıtlar “Belirtilmemiş” görünür.</li>
          <li>Fiş fotoğrafları yalnızca firmanıza açık özel bir alanda saklanır.</li>
        </ul>
      </section>}
      {edit && <RecurringDialog item={edit === "new" ? null : edit} accounts={accounts} defaultAccountId={props.defaultAccountId} today={today} onClose={() => setEdit(null)}
        onSave={(r) => { props.onUpdateExtras((p) => ({ ...p, recurring: p.recurring.some((x) => x.id === r.id) ? p.recurring.map((x) => (x.id === r.id ? r : x)) : [...p.recurring, r] })); props.showToast("Tekrarlayan gider kaydedildi."); setEdit(null); }}
        onDelete={(r) => props.confirm({ title: "Tekrarlayan gideri sil", message: r.name + " silinsin mi? Daha önce eklenmiş hareketler silinmez.", confirmLabel: "Evet, sil", onConfirm: () => { props.onUpdateExtras((p) => ({ ...p, recurring: p.recurring.map((x) => (x.id === r.id ? softDelete(x) : x)) })); setEdit(null); } })} />}
    </div>
  );
}
function RecurringDialog({ item, accounts, defaultAccountId, today, onClose, onSave, onDelete }: { item: FinanceRecurring | null; accounts: FinanceAccount[]; defaultAccountId: string; today: string; onClose: () => void; onSave: (r: FinanceRecurring) => void; onDelete: (r: FinanceRecurring) => void }) {
  const [name, setName] = useState(item?.name || "");
  const [category, setCategory] = useState(item?.category || "Kira");
  const [amountText, setAmountText] = useState(item ? String(item.amount).replace(".", ",") : "");
  const [day, setDay] = useState(item?.dayOfMonth || 1);
  const [accountId, setAccountId] = useState(item?.accountId || defaultAccountId);
  const [method, setMethod] = useState(item?.paymentMethod || "Havale/EFT");
  const [active, setActive] = useState(item ? item.isActive : true);
  const [includeThisMonth, setIncludeThisMonth] = useState(false);
  const amount = parseAmount(amountText);
  const valid = name.trim() && Number.isFinite(amount) && amount > 0;
  const thisMonth = monthOf(today);
  const startPeriod = item?.startPeriod || (includeThisMonth ? thisMonth : addMonths(thisMonth + "-01", 1).slice(0, 7));
  return (
    <Sheet onClose={onClose} title={item ? "Tekrarlayan gider" : "Yeni tekrarlayan gider"} subtitle="Her ay otomatik eklenir."
      footer={<div className="fx-foot-row">{item ? <button type="button" className="fx-btn is-ghost is-danger" onClick={() => onDelete(item)}><Trash2 className="w-4 h-4" /> Sil</button> : <button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button>}
        <button type="button" className="fx-btn is-primary" disabled={!valid} onClick={() => onSave({ id: item?.id || crypto.randomUUID(), name: name.trim(), category, amount: round2(amount), dayOfMonth: Math.min(28, Math.max(1, day)), accountId, paymentMethod: method, startPeriod, isActive: active, isDeleted: false, updatedAt: nowIso() })}>Kaydet</button></div>}>
      <div className="fx-stack">
        <Field label="Adı"><input className="fx-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Örn. Dükkan kirası" autoFocus /></Field>
        <div className="fx-grid2">
          <Field label="Tutar"><input className="fx-input" inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} /></Field>
          <Field label="Her ayın kaçında?"><select className="fx-input" value={day} onChange={(e) => setDay(Number(e.target.value))}>{Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}</select></Field>
          <Field label="Kategori"><select className="fx-input" value={category} onChange={(e) => setCategory(e.target.value)}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Ödeme şekli"><select className="fx-input" value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
          {accounts.length > 1 && <Field label="Hesap"><select className="fx-input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
        </div>
        {!item && <label className="fx-check"><input type="checkbox" checked={includeThisMonth} onChange={(e) => setIncludeThisMonth(e.target.checked)} /> Bu ayınki de eklensin ({monthLabel(thisMonth, true)})</label>}
        {item && <label className="fx-check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Etkin (kapatırsanız yeni ay eklenmez)</label>}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ Cari ekstre
export function StatementSheet({ customerKey, jobs, entries, customers, receivables, company, today, onClose, onOpenMoney, onDeleteEntry, accounts }: {
  customerKey: string; jobs: JobLike[]; entries: FinanceEntry[]; customers: CustomerLike[]; receivables: Receivables; company: { name: string; line?: string }; today: string; accounts: FinanceAccount[];
  onClose: () => void; onOpenMoney: (i: MoneyIntent) => void; onDeleteEntry: (e: FinanceEntry) => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const st = useMemo(() => customerStatement(customerKey, jobs, entries, customers, from, to || "9999-12-31"), [customerKey, jobs, entries, customers, from, to]);
  const balance = receivables.balances.get(customerKey);
  const name = balance?.name || customers.find((c) => lower(c.name) === customerKey)?.name || customerKey;
  const customerJobs = receivables.jobs.filter((s) => s.customerKey === customerKey);
  const customersById = new Map(customers.map((c) => [String(c.id), c]));
  const ownEntries = entries.filter((e) => lower(displayCustomerName(e, customersById)) === customerKey || customerJobs.some((s) => s.job.id === e.quoteId || (e.quoteCode && lower(e.quoteCode) === lower(s.job.orderCode)))).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const printedAt = new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  const excelRows = [["Tarih", "Açıklama", "İş", "Ödeme şekli", "Borç", "Alacak", "Bakiye"], ["", "Devreden", "", "", "", "", st.opening], ...st.rows.map((r) => [r.date, r.description, r.ref, r.method, r.debit || "", r.credit || "", r.balance]), ["", "Toplam", "", "", st.debit, st.credit, st.closing]];
  return (
    <Sheet wide onClose={onClose} title={name + " — Cari hesap"} subtitle="Onaylı işler borç, ödemeler alacak olarak gösterilir. Giderler bu hesabı etkilemez."
      footer={<div className="fx-foot-row is-wrap">
        <div className="fx-foot-actions"><button type="button" className="fx-btn is-ghost" onClick={() => openStatement({ companyName: company.name, companyLine: company.line, customerName: name, from, to, opening: st.opening, rows: st.rows, debit: st.debit, credit: st.credit, closing: st.closing, printedAt })}><Printer className="w-4 h-4" /> PDF / Yazdır</button>
          <button type="button" className="fx-btn is-ghost" onClick={() => exportExcel("cari-ekstre-" + name, [{ name: "Ekstre", rows: excelRows }])}><FileSpreadsheet className="w-4 h-4" /> Excel</button></div>
        <button type="button" className="fx-btn is-primary is-in" onClick={() => onOpenMoney({ direction: "in", customerKey, quoteId: customerJobs.find((s) => !s.done)?.job.id })}><ArrowDownLeft className="w-4 h-4" /> Para Geldi</button></div>}>
      <div className="fx-stack">
        <div className="fx-kpis is-4">
          <div><small>Toplam iş</small><b>{tl(balance?.work || 0)}</b></div>
          <div><small>Ödenen</small><b>{tl(balance?.collected || 0)}</b></div>
          <div className={(balance?.remaining || 0) > 0 ? "is-warn" : ""}><small>Kalan borç</small><b>{tl(balance?.remaining || 0)}</b></div>
          {(balance?.advance || 0) > 0 && <div><small>Fazla ödeme (avans)</small><b>{tl(balance!.advance)}</b></div>}
        </div>
        {customerJobs.length > 0 && <JobList items={customerJobs} onPay={(s) => onOpenMoney({ direction: "in", quoteId: s.job.id })} onStatement={() => undefined} />}
        <div className="fx-grid2"><Field label="Başlangıç (isteğe bağlı)"><input className="fx-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="Bitiş (isteğe bağlı)"><input className="fx-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field></div>
        <div className="fx-table-wrap"><table className="fx-table"><thead><tr><th>Tarih</th><th>Açıklama</th><th className="n">Borç</th><th className="n">Alacak</th><th className="n">Bakiye</th></tr></thead><tbody>
          {from && <tr><td>—</td><td>Devreden</td><td /><td /><td className="n">{tl(st.opening)}</td></tr>}
          {st.rows.map((r, i) => <tr key={i}><td>{dateTR(r.date)}</td><td>{r.description}<small>{[r.ref, r.method].filter(Boolean).join(" • ")}</small></td><td className="n">{r.debit ? tl(r.debit) : ""}</td><td className="n is-in">{r.credit ? tl(r.credit) : ""}</td><td className="n"><b>{tl(r.balance)}</b></td></tr>)}
          {!st.rows.length && <tr><td colSpan={5} className="fx-muted">Bu dönemde hareket yok.</td></tr>}
        </tbody></table></div>
        {ownEntries.length > 0 && <><h3 className="fx-sub">Bu müşteriye ait kayıtlar</h3><ul className="fx-rows">{ownEntries.slice(0, 30).map((e) => <EntryRow key={e.id} entry={e} name={displayCustomerName(e, customersById)} accounts={accounts} onEdit={() => onOpenMoney({ direction: isIncomingKind(String(e.kind)) ? "in" : "out", entry: e })} onDelete={() => onDeleteEntry(e)} />)}</ul></>}
      </div>
    </Sheet>
  );
}
