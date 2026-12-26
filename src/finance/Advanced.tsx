// Ön muhasebe gelişmiş bölümler: Cariler (tedarikçi/usta), Çek/Senet, Gün sonu kasa sayımı,
// toplu içe aktarma, dönem kapama ve "Tüm verilerimi indir". Sade ana ekranı kalabalıklaştırmaz; sekmelerde durur.
import React, { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, Calculator, CircleCheck, Download, FileSpreadsheet, FileText, HardDriveDownload, Lock, LockOpen, Pencil, Plus, Printer, Search, Trash2, TriangleAlert, Truck, Undo2, Upload, Users } from "lucide-react";
import {
  CHEQUE_STATUS_LABELS, DOCUMENT_TYPES, EXPENSE_CATEGORIES, IMPORT_TEMPLATE_HEADER, PARTY_KIND_LABELS, TRY_DENOMINATIONS,
  accountBalances, billPayments, chequeSummary, countFromBreakdown, docLabel, importEntriesFromCsv, isLocked, partyBalances, partyStatement, round2, salaryOverview, monthOf,
  type CustomerLike, type FinanceAccount, type FinanceBill, type FinanceCashCount, type FinanceCheque, type FinanceEntry, type FinanceExtras, type FinanceParty, type JobLike, type PartyKind,
} from "./model";
import { Empty, Field, Segmented, Sheet, MoneyAmountInput, formatMoneyEntry, parseMoneyEntry, dateTR, parseAmount, relativeDue, tl } from "./ui";
import { exportCsv, exportExcel, openTablePdf } from "./exports";
import { ExportMenu, type ExportCompany } from "./ExportMenu";
import type { MoneyIntent } from "./MoneyDialog";

type Confirm = (o: { title: string; message: string; confirmLabel: string; onConfirm: () => void }) => void;
const nowIso = () => new Date().toISOString();
const lower = (v: unknown) => String(v || "").trim().toLocaleLowerCase("tr");
const softDelete = <T extends { isDeleted?: boolean; deletedAt?: string | null; updatedAt?: string }>(item: T): T => ({ ...item, isDeleted: true, deletedAt: nowIso(), updatedAt: nowIso() });
const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);

export type AdvancedProps = {
  entries: FinanceEntry[]; extras: FinanceExtras; jobs: JobLike[]; customers: CustomerLike[]; accounts: FinanceAccount[];
  defaultAccountId: string; chequeAccountId: string; company: ExportCompany; today: string; lockedUntil: string;
  onOpenMoney: (i: MoneyIntent) => void; onSaveEntry: (e: FinanceEntry) => void; onUpdateExtras: (fn: (p: FinanceExtras) => FinanceExtras) => void;
  showToast: (m: string) => void; confirm: Confirm;
};

// ================================================================== Cariler
export function PartiesPane(props: AdvancedProps) {
  const { extras, entries, company, today } = props;
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<FinanceParty | "new" | null>(null);
  const [bill, setBill] = useState<{ partyId?: string; bill?: FinanceBill } | null>(null);
  const [statement, setStatement] = useState<FinanceParty | null>(null);
  const balances = useMemo(() => partyBalances(extras.parties, extras.bills, entries), [extras.parties, extras.bills, entries]);
  const list = balances.filter((b) => !b.party.isArchived && lower(b.party.name + " " + (b.party.phone || "") + " " + (b.party.taxNo || "")).includes(lower(q)));
  const totalDebt = round2(balances.reduce((s, b) => s + Math.max(0, b.balance), 0));
  const openBills = balances.reduce((s, b) => s + b.openBills, 0);
  const bills = extras.bills.filter((b) => !b.isDeleted).sort((a, b) => b.date.localeCompare(a.date));
  const partyName = (id: string) => extras.parties.find((p) => p.id === id)?.name || "Silinmiş cari";
  const paid = useMemo(() => billPayments(extras.bills, entries, extras.parties), [extras.bills, entries, extras.parties]);
  const exportSpec = () => ({
    name: "cariler-" + today, title: "Cari hesaplar (tedarikçi / usta)", subtitle: dateTR(today) + " itibarıyla",
    sheets: [
      { name: "Cariler", moneyCols: [5, 6, 7], rows: [["Cari", "Tür", "Telefon", "Vergi dairesi", "Vergi no", "Alışlar", "Ödemeler", "Bakiye (borcumuz)", "Son hareket"], ...balances.map((b) => [b.party.name, PARTY_KIND_LABELS[b.party.kind], b.party.phone || "", b.party.taxOffice || "", b.party.taxNo || "", b.billed, b.paid, b.balance, b.lastDate ? dateTR(b.lastDate) : ""])] },
      { name: "Alışlar", moneyCols: [5, 6], rows: [["Tarih", "Cari", "Belge", "Kategori", "Açıklama", "Tutar", "Kalan", "Vade"], ...bills.map((b) => [dateTR(b.date), partyName(b.partyId), docLabel(b.documentType, b.documentNo), b.category || "", b.description || "", b.amount, round2(b.amount - (paid.get(b.id) || 0)), b.dueDate ? dateTR(b.dueDate) : ""])] },
    ],
    summary: [["Toplam borcumuz", tl(totalDebt)], ["Açık alış", String(openBills)]] as Array<[string, string]>,
  });
  return (
    <div className="fx-stack-lg">
      <div className="fx-kpis">
        <div><small>Tedarikçilere borcumuz</small><b className={totalDebt > 0 ? "is-out" : ""}>{tl(totalDebt)}</b></div>
        <div><small>Ödenmemiş alış</small><b>{openBills}</b></div>
        <div><small>Cari sayısı</small><b>{balances.length}</b></div>
      </div>
      <section className="fx-panel">
        <header><h2><Truck className="w-4 h-4" /> Cariler (tedarikçi, usta, taşeron)</h2>
          <div className="fx-head-tools">
            <div className="fx-search"><Search className="w-4 h-4" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari ara" aria-label="Cari ara" /></div>
            <ExportMenu company={company} build={exportSpec} disabled={!balances.length} />
            <button type="button" className="fx-btn is-ghost is-sm" disabled={!balances.length} onClick={() => setBill({})}><FileText className="w-4 h-4" /> Alış / borç ekle</button>
            <button type="button" className="fx-btn is-primary is-sm" onClick={() => setEditing("new")}><Plus className="w-4 h-4" /> Cari ekle</button>
          </div></header>
        <p className="fx-hint">Veresiye aldığınız malzemeyi “Alış / borç ekle” ile yazın, ödediğinizde “Ödeme yap” deyin. Bakiye, tedarikçiye kalan borcunuzu gösterir. Müşteri alacakları “Alacaklar” sekmesindedir.</p>
        {list.length ? (
          <ul className="fx-party-list">
            {list.map((b) => (
              <li key={b.party.id} className="fx-party">
                <button type="button" className="fx-party-main" onClick={() => setStatement(b.party)}>
                  <span className="fx-pick-ic">{b.party.kind === "supplier" ? <Truck className="w-4 h-4" /> : <Users className="w-4 h-4" />}</span>
                  <span className="fx-party-text"><b title={b.party.name}>{b.party.name}</b><small>{PARTY_KIND_LABELS[b.party.kind]}{b.party.phone ? " • " + b.party.phone : ""}{b.openBills ? " • " + b.openBills + " açık alış" : ""}</small></span>
                  <span className={"fx-party-bal" + (b.balance > 0 ? " is-out" : b.balance < 0 ? " is-in" : "")}><small>{b.balance > 0 ? "Borcumuz" : b.balance < 0 ? "Alacağımız" : "Bakiye"}</small><b>{tl(Math.abs(b.balance))}</b></span>
                </button>
                <span className="fx-party-actions">
                  <button type="button" className="fx-btn is-sm is-primary is-out" onClick={() => props.onOpenMoney({ direction: "out", partyId: b.party.id, amount: b.balance > 0 ? b.balance : undefined })}><ArrowUpRight className="w-4 h-4" /> Ödeme yap</button>
                  <button type="button" className="fx-btn is-sm is-ghost" onClick={() => setBill({ partyId: b.party.id })}><Plus className="w-4 h-4" /> Alış</button>
                  <button type="button" className="fx-btn is-sm is-ghost" onClick={() => setStatement(b.party)}><FileText className="w-4 h-4" /> Ekstre</button>
                  <button type="button" className="fx-icon-btn" aria-label="Cariyi düzenle" onClick={() => setEditing(b.party)}><Pencil className="w-4 h-4" /></button>
                </span>
              </li>
            ))}
          </ul>
        ) : <Empty icon={Truck} title={q ? "Eşleşen cari yok" : "Henüz cari yok"} text={q ? "Aramayı değiştirin." : "Malzeme aldığınız tedarikçileri ve çalıştığınız ustaları ekleyin; borcunuzu ve ödemelerinizi tek yerden izleyin."} action={!q ? <button type="button" className="fx-btn is-primary" onClick={() => setEditing("new")}><Plus className="w-4 h-4" /> İlk cariyi ekle</button> : undefined} />}
      </section>
      {bills.length > 0 && <section className="fx-panel">
        <header><h2><FileText className="w-4 h-4" /> Son alışlar</h2></header>
        <ul className="fx-simple">{bills.slice(0, 12).map((b) => { const open = round2(b.amount - (paid.get(b.id) || 0)); return (
          <li key={b.id}><span>{dateTR(b.date)} • {partyName(b.partyId)}{b.documentNo ? " • " + docLabel(b.documentType, b.documentNo) : ""}{b.description ? " • " + b.description : ""}{b.dueDate && open > 0 ? " • vade " + dateTR(b.dueDate) : ""}{open <= 0 ? " • ödendi" : ""}</span><b>{tl(b.amount)}</b>
            <button type="button" className="fx-icon-btn" aria-label="Alışı düzenle" onClick={() => setBill({ bill: b })}><Pencil className="w-4 h-4" /></button>
            <button type="button" className="fx-icon-btn is-danger" aria-label="Alışı sil" disabled={isLocked(b.date, props.lockedUntil)} onClick={() => props.confirm({ title: "Alışı sil", message: tl(b.amount) + " tutarındaki alış kaydı silinsin mi? Cari bakiyesi yeniden hesaplanır.", confirmLabel: "Evet, sil", onConfirm: () => props.onUpdateExtras((p) => ({ ...p, bills: p.bills.map((x) => (x.id === b.id ? softDelete(x) : x)) })) })}><Trash2 className="w-4 h-4" /></button></li>
        ); })}</ul>
      </section>}
      {editing && <PartyDialog party={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={(p) => { props.onUpdateExtras((x) => ({ ...x, parties: upsert(x.parties, p) })); props.showToast("Cari kaydedildi."); setEditing(null); }}
        onDelete={(p) => props.confirm({ title: "Cariyi sil", message: p.name + " silinsin mi? Bu cariye ait ödeme hareketleri silinmez.", confirmLabel: "Evet, sil", onConfirm: () => { props.onUpdateExtras((x) => ({ ...x, parties: x.parties.map((y) => (y.id === p.id ? softDelete(y) : y)) })); setEditing(null); } })} />}
      {bill && <BillDialog bill={bill.bill || null} partyId={bill.partyId} parties={extras.parties.filter((p) => !p.isDeleted)} jobs={props.jobs} today={today} lockedUntil={props.lockedUntil} showToast={props.showToast} onClose={() => setBill(null)}
        onSave={(b) => { props.onUpdateExtras((x) => ({ ...x, bills: upsert(x.bills, b) })); props.showToast("Alış kaydedildi; cari bakiyesi güncellendi."); setBill(null); }} />}
      {statement && <PartyStatementSheet party={statement} bills={extras.bills} entries={entries} company={company} today={today} onClose={() => setStatement(null)} onPay={() => { setStatement(null); props.onOpenMoney({ direction: "out", partyId: statement.id }); }} />}
    </div>
  );
}

function PartyDialog({ party, initialKind = "supplier", onClose, onSave, onDelete }: { party: FinanceParty | null; initialKind?: PartyKind; onClose: () => void; onSave: (p: FinanceParty) => void; onDelete: (p: FinanceParty) => void }) {
  const [f, setF] = useState<FinanceParty>(() => party || { id: crypto.randomUUID(), name: "", kind: initialKind, openingBalance: 0 });
  const [opening, setOpening] = useState(party ? String(party.openingBalance || "").replace(".", ",") : "");
  const set = (patch: Partial<FinanceParty>) => setF((p) => ({ ...p, ...patch }));
  const save = () => { if (!f.name.trim()) return; const ob = opening.trim() ? parseAmount(opening) : 0; onSave({ ...f, name: f.name.trim(), openingBalance: Number.isFinite(ob) ? round2(ob) : 0, updatedAt: nowIso() }); };
  return (
    <Sheet onClose={onClose} title={party ? "Cariyi düzenle" : initialKind === "other" ? "Yeni personel carisi" : "Yeni cari"} subtitle={initialKind === "other" ? "Çalışanın maaş ve avanslarını ayrı cari hesabında takip edin." : "Tedarikçi, usta veya ödeme yaptığınız diğer kişi/firmalar."}
      footer={<div className="fx-foot-row">{party ? <button type="button" className="fx-btn is-ghost is-danger" onClick={() => onDelete(party)}><Trash2 className="w-4 h-4" /> Sil</button> : <button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button>}<button type="button" className="fx-btn is-primary" disabled={!f.name.trim()} onClick={save}>Kaydet</button></div>}>
      <div className="fx-stack">
        <Field label="Ad / unvan"><input className="fx-input" autoFocus value={f.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder={initialKind === "other" ? "Çalışanın adı soyadı" : "Örn. Alüminyum Tedarik Ltd."} /></Field>
        {initialKind !== "other" && <Field label="Türü"><div className="fx-chips is-select">{(Object.keys(PARTY_KIND_LABELS) as PartyKind[]).map((k) => <button key={k} type="button" className={f.kind === k ? "is-active" : ""} onClick={() => set({ kind: k })}>{PARTY_KIND_LABELS[k]}</button>)}</div></Field>}
        <div className="fx-grid2">
          <Field label="Telefon"><input className="fx-input" inputMode="tel" value={f.phone || ""} onChange={(e) => set({ phone: e.target.value })} /></Field>
          <Field label="E-posta"><input className="fx-input" inputMode="email" value={f.email || ""} onChange={(e) => set({ email: e.target.value })} /></Field>
          <Field label="Vergi dairesi"><input className="fx-input" value={f.taxOffice || ""} onChange={(e) => set({ taxOffice: e.target.value })} /></Field>
          <Field label="Vergi / TC no"><input className="fx-input" inputMode="numeric" value={f.taxNo || ""} maxLength={11} onChange={(e) => set({ taxNo: e.target.value.replace(/\D/g, "") })} /></Field>
        </div>
        <Field label="IBAN (isteğe bağlı)"><input className="fx-input" value={f.iban || ""} maxLength={34} onChange={(e) => set({ iban: e.target.value.toUpperCase().replace(/\s+/g, "") })} placeholder="TR.." /></Field>
        <Field label="Açılış bakiyesi (bugüne kadarki borcunuz)" hint="Programı kullanmaya başlamadan önce bu cariye olan borcunuz. Alacaklıysanız eksi yazın."><input className="fx-input" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" /></Field>
        <Field label="Not"><input className="fx-input" value={f.note || ""} maxLength={300} onChange={(e) => set({ note: e.target.value })} /></Field>
      </div>
    </Sheet>
  );
}

function BillDialog({ bill, partyId, initialCategory = "Malzeme", parties, jobs, today, lockedUntil, showToast, onClose, onSave }: { bill: FinanceBill | null; initialCategory?: string; partyId?: string; parties: FinanceParty[]; jobs: JobLike[]; today: string; lockedUntil: string; showToast: (m: string) => void; onClose: () => void; onSave: (b: FinanceBill) => void }) {
  const [f, setF] = useState<FinanceBill>(() => bill || { id: crypto.randomUUID(), partyId: partyId || parties[0]?.id || "", date: today, amount: 0, documentType: initialCategory === "Maaş" ? "" : "fatura", category: initialCategory });
  const [amount, setAmount] = useState(bill ? formatMoneyEntry(bill.amount) : "");
  const set = (patch: Partial<FinanceBill>) => setF((p) => ({ ...p, ...patch }));
  const a = parseMoneyEntry(amount);
  const [attempted,setAttempted] = useState(false);
  const save = () => {
    setAttempted(true);
    if (!f.partyId) return showToast("Cari seçin.");
    if (!f.date) return showToast("Tarih seçin.");
    if (!Number.isFinite(a) || a <= 0) return showToast("Tutar sıfırdan büyük olmalıdır.");
    if (isLocked(f.date, lockedUntil)) return showToast("Bu tarih kapanmış döneme ait (" + dateTR(lockedUntil) + " ve öncesi). Ayarlar'dan dönem kilidini açın.");
    const job = jobs.find((j) => j.id === f.quoteId);
    onSave({ ...f, amount: round2(a), quoteCode: job ? job.orderCode : "", quoteId: job ? job.id : "", updatedAt: nowIso() });
  };
  return (
    <Sheet onClose={onClose} title={initialCategory === "Maaş" ? "Maaş borcu kaydı" : bill ? "Alışı düzenle" : "Alış / borç ekle"} subtitle={initialCategory === "Maaş" ? "Personele ödenecek tutarı kaydedin. Bu işlem kasadan para çıkarmaz; gerçek ödemeyi ayrıca kaydedin." : "Veresiye aldığınız malzeme veya hizmet. Kasadan para çıkmaz; ödediğinizde “Ödeme yap” deyin."}
      footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button><button type="button" className="fx-btn is-primary" onClick={save}>Kaydet</button></div>}>
      <div className="fx-stack">
        <Field label="Cari"><select className="fx-input" aria-invalid={attempted&&!f.partyId} value={f.partyId} onChange={(e) => set({ partyId: e.target.value })}>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <MoneyAmountInput value={amount} onChange={setAmount} attempted={attempted} />
        <div className="fx-grid2">
          <Field label="Tarih"><input className="fx-input" type="date" aria-invalid={attempted&&(!f.date||isLocked(f.date,lockedUntil))} value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Son ödeme tarihi (isteğe bağlı)" hint="Girerseniz Vadeler'de görünür."><input className="fx-input" type="date" value={f.dueDate || ""} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
          <Field label="Belge türü"><select className="fx-input" value={f.documentType || ""} onChange={(e) => set({ documentType: e.target.value })}><option value="">Belge yok</option>{DOCUMENT_TYPES.filter((d) => d.value !== "makbuz").map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></Field>
          <Field label="Belge no"><input className="fx-input" value={f.documentNo || ""} maxLength={60} onChange={(e) => set({ documentNo: e.target.value })} placeholder="Örn. ABC2026000123" /></Field>
          {initialCategory !== "Maaş" && <Field label="Kategori"><select className="fx-input" value={f.category || ""} onChange={(e) => set({ category: e.target.value })}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>}
          {jobs.length > 0 && <Field label="Bir işin maliyeti mi?"><select className="fx-input" value={f.quoteId || ""} onChange={(e) => set({ quoteId: e.target.value })}><option value="">Hiçbir işe bağlama</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.customerName} — {j.orderCode}</option>)}</select></Field>}
        </div>
        <Field label="Açıklama"><input className="fx-input" value={f.description || ""} maxLength={200} onChange={(e) => set({ description: e.target.value })} placeholder={initialCategory === "Maaş" ? "Örn. Aralık 2026 maaşı" : "Örn. 40 boy profil, 12 m² cam"} /></Field>
      </div>
    </Sheet>
  );
}

export function PayrollPane(props: AdvancedProps) {
  const {extras, entries, today} = props;
  const [newStaff, setNewStaff] = useState(false);
  const [bill, setBill] = useState<FinanceBill | "new" | null>(null);
  const staff = extras.parties.filter(p => !p.isDeleted && !p.isArchived && p.kind === "other");
  const summary = salaryOverview(extras.parties, extras.bills, entries, monthOf(today));
  return <div className="fx-stack-lg">
    <div className="fx-kpis">
      <div><small>Bu ay kaydedilen maaş</small><b>{tl(summary.accruedThisMonth)}</b></div>
      <div><small>Bu ay maaş kategorisinde ödenen</small><b>{tl(summary.paidThisMonth)}</b></div>
      <div><small>Kalan maaş borcu</small><b className="is-out">{tl(summary.outstanding)}</b></div>
    </div>
    <section className="fx-panel">
      <header><h2><Users className="w-4 h-4"/> Personel maaş takibi</h2><div className="fx-head-tools">
        <button type="button" className="fx-btn is-ghost is-sm" onClick={() => setNewStaff(true)}><Plus className="w-4 h-4"/> Personel carisi ekle</button>
        <button type="button" className="fx-btn is-primary is-sm" disabled={!staff.length} onClick={() => setBill("new")}><Plus className="w-4 h-4"/> Maaş borcu ekle</button>
      </div></header>
      <p className="fx-hint">Her çalışan için ayrı bir “Diğer cari” açın. Aynı caride malzeme borcu tutmayın. Maaşı borç olarak kaydedin, avans veya kısmi ödeme yaptığınızda ödeme tutarını girin. Ödeme kayıtları en eski borçtan düşer; çek/senet vadeleri ayrıca Vadeler’de görünür. Bu ekran yasal bordro değildir.</p>
      {!staff.length && <p className="fx-hint">Önce personel carisi ekleyin.</p>}
      {summary.rows.length ? <ul className="fx-party-list">
        {summary.rows.map(({bill:b,name,remaining}) => <li className="fx-party" key={b.id}>
          <div className="fx-party-main"><span className="fx-pick-ic"><Users className="w-4 h-4"/></span><span className="fx-party-text"><b>{name}</b><small>{dateTR(b.date)}{b.description ? " · "+b.description : ""}{b.dueDate ? " · Vade "+dateTR(b.dueDate) : ""}</small></span><span className="fx-party-bal"><small>{remaining > 0 ? "Kalan / toplam" : "Ödeme ile karşılandı"}</small><b>{tl(remaining)} / {tl(b.amount)}</b></span></div>
          <span className="fx-party-actions">
          {remaining > 0 && <button type="button" className="fx-btn is-primary is-out is-sm" onClick={() => props.onOpenMoney({direction:"out",partyId:b.partyId,amount:remaining,category:"Maaş"})}>Ödeme kaydet</button>}
          <button type="button" className="fx-btn is-ghost is-sm" onClick={() => setBill(b)}>Düzenle</button>
          </span>
        </li>)}
      </ul> : <Empty icon={Users} title="Maaş kaydı yok" text="Personel carisi açıp aylık maaş borcunu ekleyebilirsiniz."/>}
    </section>
    {newStaff && <PartyDialog party={null} initialKind="other" onClose={() => setNewStaff(false)} onSave={p => {props.onUpdateExtras(x=>({...x,parties:upsert(x.parties,{...p,kind:"other"})}));setNewStaff(false);props.showToast("Personel carisi kaydedildi.");}} onDelete={()=>{}}/>}
    {bill && <BillDialog bill={bill === "new" ? null : bill} initialCategory="Maaş" parties={staff.some(p=>p.id===(bill !== "new" && bill.partyId)) || bill==="new" ? staff : [...staff,...extras.parties.filter(p=>p.id===bill.partyId)]} jobs={[]} today={today} lockedUntil={props.lockedUntil} showToast={props.showToast} onClose={()=>setBill(null)} onSave={b=>{props.onUpdateExtras(x=>({...x,bills:upsert(x.bills,{...b,category:"Maaş"})}));setBill(null);props.showToast("Maaş borcu kaydedildi.");}}/>}
  </div>;
}

function PartyStatementSheet({ party, bills, entries, company, today, onClose, onPay }: { party: FinanceParty; bills: FinanceBill[]; entries: FinanceEntry[]; company: ExportCompany; today: string; onClose: () => void; onPay: () => void }) {
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const st = useMemo(() => partyStatement(party, bills, entries, from, to || "9999-12-31"), [party, bills, entries, from, to]);
  const rows = [["Tarih", "Açıklama", "Belge / ödeme", "Borç (ödediğimiz)", "Alacak (aldığımız)", "Bakiye"], ...st.rows.map((r) => [dateTR(r.date), r.description, r.ref, r.debit || "", r.credit || "", r.balance])];
  const summary: Array<[string, string]> = [["Devreden", tl(st.opening)], ["Alışlar", tl(st.credit)], ["Ödemeler", tl(st.debit)], ["Kalan borcumuz", tl(st.closing)]];
  const period = from || to ? (from ? dateTR(from) : "Başlangıç") + " – " + (to ? dateTR(to) : "Bugün") : "Tüm hareketler";
  return (
    <Sheet wide onClose={onClose} title={party.name + " — cari ekstre"} subtitle="Alışlar borcunuzu artırır, ödemeler azaltır. Pozitif bakiye tedarikçiye borcunuzdur."
      footer={<div className="fx-foot-row is-wrap">
        <button type="button" className="fx-btn is-ghost" onClick={() => openTablePdf("cari-ekstre-" + party.name, { title: "Cari hesap ekstresi", subtitle: party.name + " • " + period, companyName: company.name, companyLine: company.line, header: rows[0] as string[], rows: rows.slice(1), moneyCols: [3, 4, 5], summary })}><Printer className="w-4 h-4" /> PDF / Yazdır</button>
        <button type="button" className="fx-btn is-ghost" onClick={() => exportExcel("cari-ekstre-" + party.name, [{ name: "Ekstre", rows, moneyCols: [3, 4, 5] }])}><FileSpreadsheet className="w-4 h-4" /> Excel</button>
        <button type="button" className="fx-btn is-ghost" onClick={() => exportCsv("cari-ekstre-" + party.name, rows)}><FileText className="w-4 h-4" /> CSV</button>
        <button type="button" className="fx-btn is-primary is-out" onClick={onPay}><ArrowUpRight className="w-4 h-4" /> Ödeme yap</button></div>}>
      <div className="fx-kpis is-compact">{summary.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      <div className="fx-grid2"><Field label="Başlangıç (isteğe bağlı)"><input className="fx-input" type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="Bitiş (isteğe bağlı)"><input className="fx-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field></div>
      {st.rows.length ? <div className="fx-table-wrap"><table className="fx-table"><thead><tr><th>Tarih</th><th>Açıklama</th><th className="n">Borç</th><th className="n">Alacak</th><th className="n">Bakiye</th></tr></thead>
        <tbody>{st.rows.map((r, i) => <tr key={i}><td>{dateTR(r.date)}</td><td>{r.description}{r.ref && <small>{r.ref}</small>}</td><td className="n">{r.debit ? tl(r.debit) : ""}</td><td className="n">{r.credit ? tl(r.credit) : ""}</td><td className="n">{tl(r.balance)}</td></tr>)}</tbody></table></div>
        : <Empty icon={FileText} title="Hareket yok" text="Bu cari için seçilen dönemde alış veya ödeme yok." />}
    </Sheet>
  );
}

// ================================================================== Çek / Senet
type ChequeFilter = "portfolio" | "out" | "closed" | "all";
export function ChequesPane(props: AdvancedProps) {
  const { extras, today, company } = props;
  const [filter, setFilter] = useState<ChequeFilter>("portfolio");
  const [action, setAction] = useState<{ cheque: FinanceCheque; type: "collect" | "endorse" | "bounce" | "pay" } | null>(null);
  const live = extras.cheques.filter((c) => !c.isDeleted);
  const sum = chequeSummary(live, today);
  const list = live.filter((c) => filter === "all" ? true : filter === "portfolio" ? c.direction === "in" && c.status === "portfolio" : filter === "out" ? c.direction === "out" && c.status === "portfolio" : c.status !== "portfolio")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const partyName = (id?: string) => extras.parties.find((p) => p.id === id)?.name || "";
  const who = (c: FinanceCheque) => (c.direction === "in" ? c.customerName || c.drawerName : partyName(c.partyId) || c.drawerName) || (c.direction === "in" ? "Alınan" : "Verilen");
  const exportSpec = () => ({
    name: "cek-senet-" + today, title: "Çek / senet listesi", subtitle: dateTR(today) + " itibarıyla",
    sheets: [{ name: "Çek-Senet", moneyCols: [6], rows: [["Vade", "Tür", "Yön", "No", "Banka", "Kimden / kime", "Tutar", "Durum", "İş", "Not"], ...live.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((c) => [dateTR(c.dueDate), c.kind === "senet" ? "Senet" : "Çek", c.direction === "in" ? "Alınan" : "Verilen", c.serialNo || "", c.bankName || "", who(c), c.amount, CHEQUE_STATUS_LABELS[c.status], c.quoteCode || "", c.note || ""])] }],
    summary: [["Portföyde (alınan)", tl(sum.inPortfolio)], ["Ödenecek (verilen)", tl(sum.outOpen)], ["Vadesi geçen", tl(sum.overdue)]] as Array<[string, string]>,
  });
  return (
    <div className="fx-stack-lg">
      <div className="fx-kpis">
        <div><small>Portföydeki çek/senet</small><b>{tl(sum.inPortfolio)}</b><em>{sum.inCount} adet</em></div>
        <div><small>Verdiğimiz (ödenecek)</small><b className={sum.outOpen ? "is-out" : ""}>{tl(sum.outOpen)}</b><em>{sum.outCount} adet</em></div>
        <div><small>Bu hafta vadesi gelen</small><b>{tl(sum.dueThisWeek)}</b></div>
        {sum.overdue > 0 && <div className="is-warn"><small>Vadesi geçmiş</small><b>{tl(sum.overdue)}</b></div>}
      </div>
      <section className="fx-panel">
        <header><h2><Banknote className="w-4 h-4" /> Çek / senet</h2>
          <div className="fx-head-tools">
            <ExportMenu company={company} build={exportSpec} disabled={!live.length} />
            <button type="button" className="fx-btn is-ghost is-sm" onClick={() => props.onOpenMoney({ direction: "out", method: "Çek" })}><ArrowUpRight className="w-4 h-4" /> Çek/senet verdim</button>
            <button type="button" className="fx-btn is-primary is-sm is-in" onClick={() => props.onOpenMoney({ direction: "in", method: "Çek" })}><ArrowDownLeft className="w-4 h-4" /> Çek/senet aldım</button>
          </div></header>
        <Segmented label="Çek filtresi" value={filter} onChange={(v) => setFilter(v as ChequeFilter)} options={[{ value: "portfolio", label: "Portföyde", badge: sum.inCount }, { value: "out", label: "Verdiğimiz", badge: sum.outCount }, { value: "closed", label: "Kapananlar" }, { value: "all", label: "Tümü" }]} />
        {list.length ? <ul className="fx-cheques">{list.map((c) => {
          const overdue = c.status === "portfolio" && c.dueDate < today;
          return (
            <li key={c.id} className={"fx-cheque " + (c.direction === "in" ? "is-in" : "is-out") + (overdue ? " is-overdue" : "") + (c.status !== "portfolio" ? " is-closed" : "")}>
              <span className="fx-due-date"><b>{dateTR(c.dueDate).slice(0, 5)}</b><small>{c.status === "portfolio" ? relativeDue(c.dueDate, today) : dateTR(c.dueDate).slice(6)}</small></span>
              <span className="fx-cheque-main"><b title={who(c)}>{who(c)}</b><small>{c.kind === "senet" ? "Senet" : "Çek"}{c.serialNo ? " No " + c.serialNo : ""}{c.bankName ? " • " + c.bankName : ""}{c.quoteCode ? " • " + c.quoteCode : ""}</small><span className={"fx-tag is-" + c.status}>{CHEQUE_STATUS_LABELS[c.status]}{c.status === "endorsed" && c.endorsedPartyId ? " → " + partyName(c.endorsedPartyId) : ""}</span></span>
              <span className="fx-due-amt">{tl(c.amount)}</span>
              {c.status === "portfolio" && <span className="fx-cheque-actions">
                {c.direction === "in" ? <>
                  <button type="button" className="fx-btn is-sm is-primary is-in" onClick={() => setAction({ cheque: c, type: "collect" })}><CircleCheck className="w-4 h-4" /> Tahsil et</button>
                  <button type="button" className="fx-btn is-sm is-ghost" disabled={!extras.parties.some((p) => !p.isDeleted)} title={extras.parties.some((p) => !p.isDeleted) ? "" : "Önce Cariler sekmesinden tedarikçi ekleyin"} onClick={() => setAction({ cheque: c, type: "endorse" })}>Ciro et</button>
                  <button type="button" className="fx-btn is-sm is-ghost is-danger" onClick={() => setAction({ cheque: c, type: "bounce" })}><Undo2 className="w-4 h-4" /> Karşılıksız</button>
                </> : <button type="button" className="fx-btn is-sm is-primary is-out" onClick={() => setAction({ cheque: c, type: "pay" })}><CircleCheck className="w-4 h-4" /> Ödendi</button>}
              </span>}
            </li>
          );
        })}</ul> : <Empty icon={Banknote} title={live.length ? "Bu filtrede çek/senet yok" : "Henüz çek/senet yok"} text={live.length ? "Başka bir filtre seçin." : "Müşteriden çek veya senet aldığınızda “Para Geldi”de ödeme şekli olarak Çek/Senet seçin; burada vadesini ve durumunu izleyin."} />}
        <p className="fx-hint">Alınan çek, müşterinin borcundan hemen düşer ve “Çek/Senet Portföyü” hesabında bekler. Tahsil edince bankaya geçer; ciro edince tedarikçi borcunuzdan düşer; karşılıksız çıkarsa müşterinin borcu geri gelir.</p>
      </section>
      {action && <ChequeActionDialog {...props} cheque={action.cheque} type={action.type} onClose={() => setAction(null)} />}
    </div>
  );
}

function ChequeActionDialog(props: AdvancedProps & { cheque: FinanceCheque; type: "collect" | "endorse" | "bounce" | "pay"; onClose: () => void }) {
  const { cheque, type, accounts, extras, today } = props;
  const targets = accounts.filter((a) => a.id !== props.chequeAccountId && !a.isArchived && !a.isDeleted);
  const [accountId, setAccountId] = useState(targets.find((a) => a.type === "bank")?.id || targets[0]?.id || props.defaultAccountId);
  const parties = extras.parties.filter((p) => !p.isDeleted && !p.isArchived);
  const [partyId, setPartyId] = useState(cheque.partyId || parties[0]?.id || "");
  const [date, setDate] = useState(cheque.dueDate > today ? today : cheque.dueDate);
  const label = (cheque.kind === "senet" ? "Senet" : "Çek") + (cheque.serialNo ? " No " + cheque.serialNo : "");
  const titles = { collect: "Çeki tahsil et", endorse: "Çeki ciro et", bounce: "Karşılıksız / protestolu", pay: "Verilen çek ödendi" };
  const subtitles = { collect: "Para seçtiğiniz hesaba geçer (kâr değişmez).", endorse: "Çek tedarikçiye verilir; tedarikçi borcunuzdan düşer.", bounce: "Çek portföyden çıkar ve müşterinin borcu geri gelir.", pay: "Bankadan çıkış olarak kasaya yansır ve kâr-zararda gider olur." };
  const done = (msg: string) => { props.showToast(msg); props.onClose(); };
  const run = () => {
    if (isLocked(date, props.lockedUntil)) { props.showToast("Bu tarih kapanmış döneme ait. Ayarlar'dan dönem kilidini açın."); return; }
    const stamp = nowIso();
    if (type === "collect") {
      const transferId = crypto.randomUUID();
      props.onUpdateExtras((p) => ({ ...p, transfers: [...p.transfers, { id: transferId, fromAccountId: props.chequeAccountId, toAccountId: accountId, amount: cheque.amount, date, description: label + " tahsil edildi", updatedAt: stamp }], cheques: p.cheques.map((c) => (c.id === cheque.id ? { ...c, status: "collected", settleEntryId: transferId, updatedAt: stamp } : c)) }));
      return done(label + " tahsil edildi; " + tl(cheque.amount) + " " + (accounts.find((a) => a.id === accountId)?.name || "hesaba") + " geçti.");
    }
    if (type === "endorse") {
      if (!partyId) return;
      const entryId = crypto.randomUUID();
      props.onSaveEntry({ id: entryId, kind: "expense", amount: cheque.amount, date, paymentMethod: cheque.kind === "senet" ? "Senet" : "Çek", accountId: props.chequeAccountId, partyId, chequeId: cheque.id, customerName: parties.find((p) => p.id === partyId)?.name || "", category: "Tedarikçi ödemesi", description: label + " ciro edildi", updatedAt: stamp });
      props.onUpdateExtras((p) => ({ ...p, cheques: p.cheques.map((c) => (c.id === cheque.id ? { ...c, status: "endorsed", endorsedPartyId: partyId, settleEntryId: entryId, updatedAt: stamp } : c)) }));
      return done(label + " ciro edildi.");
    }
    if (type === "bounce") {
      const entryId = crypto.randomUUID();
      props.onSaveEntry({ id: entryId, kind: "refund", amount: cheque.amount, date, paymentMethod: cheque.kind === "senet" ? "Senet" : "Çek", accountId: props.chequeAccountId, chequeId: cheque.id, customerId: cheque.customerId, customerName: cheque.customerName, quoteId: cheque.quoteId, quoteCode: cheque.quoteCode, category: "Karşılıksız çek/senet", description: label + " karşılıksız çıktı", updatedAt: stamp });
      props.onUpdateExtras((p) => ({ ...p, cheques: p.cheques.map((c) => (c.id === cheque.id ? { ...c, status: "bounced", settleEntryId: entryId, updatedAt: stamp } : c)) }));
      return done(label + " karşılıksız olarak işlendi; müşterinin borcu geri geldi.");
    }
    const entry = props.entries.find((e) => e.id === cheque.entryId);
    if (entry) props.onSaveEntry({ ...entry, isClosed: true, dueDate: entry.dueDate || cheque.dueDate, accountId, date, updatedAt: stamp });
    props.onUpdateExtras((p) => ({ ...p, cheques: p.cheques.map((c) => (c.id === cheque.id ? { ...c, status: "paid", updatedAt: stamp } : c)) }));
    done(label + " ödendi olarak işaretlendi.");
  };
  return (
    <Sheet onClose={props.onClose} title={titles[type]} subtitle={subtitles[type]}
      footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={props.onClose}>Vazgeç</button><button type="button" className={"fx-btn is-primary " + (type === "bounce" ? "is-danger" : type === "pay" ? "is-out" : "is-in")} onClick={run}>Onayla</button></div>}>
      <div className="fx-stack">
        <div className="fx-context"><Banknote className="w-4 h-4" /><span>{label} • {tl(cheque.amount)} • vade {dateTR(cheque.dueDate)}</span></div>
        {(type === "collect" || type === "pay") && <Field label={type === "collect" ? "Hangi hesaba geçti?" : "Hangi hesaptan ödendi?"}><select className="fx-input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{targets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
        {type === "endorse" && <Field label="Kime ciro edildi?"><select className="fx-input" value={partyId} onChange={(e) => setPartyId(e.target.value)}>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        <Field label="Tarih"><input className="fx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}

// ================================================================== Gün sonu kasa sayımı
export function CashCountSection(props: AdvancedProps) {
  const [open, setOpen] = useState(false);
  const counts = props.extras.cashCounts.filter((c) => !c.isDeleted).sort((a, b) => b.date.localeCompare(a.date) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const name = (id: string) => props.accounts.find((a) => a.id === id)?.name || "Kasa";
  return (
    <section className="fx-panel">
      <header><h2><Calculator className="w-4 h-4" /> Gün sonu kasa sayımı</h2><button type="button" className="fx-btn is-primary is-sm" onClick={() => setOpen(true)}><Calculator className="w-4 h-4" /> Kasayı say</button></header>
      <p className="fx-hint">Akşam kasadaki parayı sayın; program olması gerekenle karşılaştırır. Fark varsa tek dokunuşla düzeltme kaydı oluşturabilirsiniz.</p>
      {counts.length ? <ul className="fx-simple">{counts.slice(0, 10).map((c) => <li key={c.id}><span>{dateTR(c.date)} • {name(c.accountId)} • sayılan {tl(c.counted)}{c.note ? " • " + c.note : ""}</span><b className={c.difference === 0 ? "is-in" : "is-out"}>{c.difference === 0 ? "Tuttu" : tl(c.difference, { sign: true })}</b></li>)}</ul>
        : <Empty icon={Calculator} title="Henüz sayım yok" text="İlk sayımınızı yaptığınızda geçmiş sayımlar burada listelenir." />}
      {open && <CashCountDialog {...props} onClose={() => setOpen(false)} />}
    </section>
  );
}
function CashCountDialog(props: AdvancedProps & { onClose: () => void }) {
  const cashAccounts = props.accounts.filter((a) => !a.isDeleted && !a.isArchived && a.id !== props.chequeAccountId);
  const [accountId, setAccountId] = useState(cashAccounts.find((a) => a.type === "cash")?.id || props.defaultAccountId);
  const [mode, setMode] = useState<"total" | "notes">("total");
  const [total, setTotal] = useState("");
  const [notes, setNotes] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [adjust, setAdjust] = useState(true);
  const balances = useMemo(() => accountBalances(props.accounts, props.entries, props.extras.transfers, props.defaultAccountId), [props.accounts, props.entries, props.extras.transfers, props.defaultAccountId]);
  const expected = balances.rows.find((r) => r.account.id === accountId)?.balance || 0;
  const counted = mode === "notes" ? countFromBreakdown(notes) : parseAmount(total);
  const diff = Number.isFinite(counted) ? round2(counted - expected) : NaN;
  const save = () => {
    if (!Number.isFinite(counted) || counted < 0) { props.showToast("Sayılan tutarı girin."); return; }
    const stamp = nowIso(); const id = crypto.randomUUID();
    let adjustmentEntryId = "";
    if (adjust && diff !== 0) {
      if (isLocked(props.today, props.lockedUntil)) { props.showToast("Bugün kapanmış döneme ait; düzeltme kaydı oluşturulamadı."); return; }
      adjustmentEntryId = crypto.randomUUID();
      props.onSaveEntry({ id: adjustmentEntryId, kind: diff > 0 ? "adjustment_in" : "adjustment_out", amount: Math.abs(diff), date: props.today, accountId, paymentMethod: "Nakit", category: "Kasa farkı", description: "Gün sonu sayım farkı" + (note ? " • " + note : ""), updatedAt: stamp });
    }
    props.onUpdateExtras((p) => ({ ...p, cashCounts: [...p.cashCounts, { id, date: props.today, accountId, expected: round2(expected), counted: round2(counted), difference: diff, breakdown: mode === "notes" ? notes : {}, note, adjustmentEntryId, updatedAt: stamp }] }));
    props.showToast(diff === 0 ? "Kasa tuttu. Sayım kaydedildi." : "Sayım kaydedildi" + (adjustmentEntryId ? "; fark düzeltme kaydı olarak işlendi." : "."));
    props.onClose();
  };
  return (
    <Sheet onClose={props.onClose} title="Gün sonu kasa sayımı" subtitle={dateTR(props.today) + " • kasadaki parayı sayın"}
      footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={props.onClose}>Vazgeç</button><button type="button" className="fx-btn is-primary" onClick={save}>Sayımı kaydet</button></div>}>
      <div className="fx-stack">
        {cashAccounts.length > 1 && <Field label="Hangi kasa?"><select className="fx-input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
        <div className="fx-context"><Calculator className="w-4 h-4" /><span>Programa göre olması gereken: <b>{tl(expected)}</b></span></div>
        <Segmented label="Sayım şekli" value={mode} onChange={(v) => setMode(v as "total" | "notes")} options={[{ value: "total", label: "Toplamı yaz" }, { value: "notes", label: "Banknot banknot say" }]} />
        {mode === "total" ? <label className="fx-amount"><span>Kasada sayılan</span><div><i>₺</i><input autoFocus inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0" aria-label="Sayılan tutar" /></div></label>
          : <div className="fx-notes">{TRY_DENOMINATIONS.map((d) => <label key={d}><span>{d >= 1 ? d + " ₺" : Math.round(d * 100) + " kr"}</span><input inputMode="numeric" value={notes[String(d)] || ""} onChange={(e) => setNotes({ ...notes, [String(d)]: Math.max(0, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 0)) })} placeholder="0" aria-label={d + " adet"} /></label>)}<div className="fx-notes-total">Toplam <b>{tl(countFromBreakdown(notes))}</b></div></div>}
        {Number.isFinite(diff) && <div className={"fx-diff " + (diff === 0 ? "is-ok" : diff > 0 ? "is-in" : "is-out")}>{diff === 0 ? <><CircleCheck className="w-5 h-5" /> Kasa tuttu</> : <><TriangleAlert className="w-5 h-5" /> {diff > 0 ? "Kasada fazla var: " : "Kasada eksik var: "}<b>{tl(Math.abs(diff))}</b></>}</div>}
        {Number.isFinite(diff) && diff !== 0 && <label className="fx-check"><input type="checkbox" checked={adjust} onChange={(e) => setAdjust(e.target.checked)} /> Farkı “Kasa farkı” düzeltme kaydı olarak işle (kasa bakiyesi sayılan tutara eşitlenir)</label>}
        <Field label="Not (isteğe bağlı)"><input className="fx-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Örn. bozuk para eksik" /></Field>
      </div>
    </Sheet>
  );
}

// ================================================================== Ayarlar: dönem kapama, içe aktarma, tüm veriler
export function PeriodLockCard({ lockedUntil, today, onChange, confirm }: { lockedUntil: string; today: string; onChange: (v: string) => void; confirm: Confirm }) {
  const [date, setDate] = useState(lockedUntil || "");
  return (
    <section className="fx-panel">
      <header><h2>{lockedUntil ? <Lock className="w-4 h-4" /> : <LockOpen className="w-4 h-4" />} Dönem kapama</h2></header>
      <p className="fx-hint">Muhasebecinize teslim ettiğiniz dönemi kilitleyin; o tarihe kadarki kayıtlar yanlışlıkla değiştirilemez veya silinemez. Gerekirse kilidi buradan açabilirsiniz.</p>
      <div className="fx-lock-row">
        <Field label="Bu tarih dahil öncesini kilitle"><input className="fx-input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></Field>
        <button type="button" className="fx-btn is-primary" disabled={!date || date === lockedUntil} onClick={() => confirm({ title: "Dönemi kapat", message: dateTR(date) + " ve öncesindeki kayıtlar kilitlenecek. Devam edilsin mi?", confirmLabel: "Evet, kilitle", onConfirm: () => onChange(date) })}><Lock className="w-4 h-4" /> Kilitle</button>
        {lockedUntil && <button type="button" className="fx-btn is-ghost" onClick={() => confirm({ title: "Kilidi aç", message: "Dönem kilidi kaldırılsın mı? Eski kayıtlar yeniden düzenlenebilir olur.", confirmLabel: "Evet, kilidi aç", onConfirm: () => { setDate(""); onChange(""); } })}><LockOpen className="w-4 h-4" /> Kilidi aç</button>}
      </div>
      {lockedUntil && <p className="fx-sub"><Lock className="w-3.5 h-3.5 inline" /> {dateTR(lockedUntil)} ve öncesi kilitli.</p>}
    </section>
  );
}

export function ImportCard({ today, lockedUntil, onImport, showToast }: { today: string; lockedUntil: string; onImport: (entries: FinanceEntry[]) => void; showToast: (m: string) => void }) {
  const [preview, setPreview] = useState<ReturnType<typeof importEntriesFromCsv> | null>(null);
  const [fileName, setFileName] = useState("");
  const template = () => exportCsv("hareket-sablonu", [IMPORT_TEMPLATE_HEADER, [dateTR(today), "Gelir", "15000", "Ahmet Yılmaz", "Kapora", "Kapora", "Havale/EFT", ""], [dateTR(today), "Gider", "2350,50", "Akaryakıt", "Araç yakıtı", "Yakıt / Ulaşım", "Kredi kartı", "FIS-001"]]);
  const read = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showToast("Dosya çok büyük (en fazla 2 MB)."); return; }
    if (/\.xlsx?$/i.test(file.name)) { showToast("Excel dosyasını önce “CSV UTF-8” olarak kaydedip yükleyin."); return; }
    const text = await file.text();
    setFileName(file.name);
    setPreview(importEntriesFromCsv(text, () => crypto.randomUUID()));
  };
  const ok = preview ? preview.entries.filter((e) => !isLocked(e.date, lockedUntil)) : [];
  const locked = preview ? preview.entries.length - ok.length : 0;
  const totals = ok.reduce((t, e) => { if (e.kind === "income") t.in += e.amount; else t.out += e.amount; return t; }, { in: 0, out: 0 });
  return (
    <section className="fx-panel">
      <header><h2><Upload className="w-4 h-4" /> Toplu içe aktarma (Excel / CSV)</h2><button type="button" className="fx-btn is-ghost is-sm" onClick={template}><Download className="w-4 h-4" /> Örnek şablon</button></header>
      <p className="fx-hint">Eski defterinizi veya başka programdan aldığınız listeyi aktarın. Excel'de “Farklı kaydet → CSV UTF-8” seçin. Sütunlar: Tarih, Tür (Gelir/Gider), Tutar, Kişi, Açıklama, Kategori, Ödeme şekli, Belge no.</p>
      <label className="fx-file"><input type="file" accept=".csv,text/csv,.xlsx,.xls" onChange={(e) => { void read(e.target.files?.[0]); e.currentTarget.value = ""; }} /><Upload className="w-4 h-4" /><span>{fileName || "CSV dosyası seçin"}</span></label>
      {preview && <div className="fx-import-preview">
        <div className="fx-kpis is-compact"><div><small>Aktarılacak</small><b>{ok.length} kayıt</b></div><div><small>Giren</small><b className="is-in">{tl(totals.in)}</b></div><div><small>Çıkan</small><b className="is-out">{tl(totals.out)}</b></div></div>
        {(preview.errors.length > 0 || locked > 0) && <ul className="fx-errors">{locked > 0 && <li>{locked} kayıt kapanmış döneme ait olduğu için atlanacak.</li>}{preview.errors.slice(0, 8).map((e, i) => <li key={i}>{e.line ? e.line + ". satır: " : ""}{e.message}</li>)}{preview.errors.length > 8 && <li>… ve {preview.errors.length - 8} hata daha</li>}</ul>}
        <div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={() => { setPreview(null); setFileName(""); }}>Vazgeç</button><button type="button" className="fx-btn is-primary" disabled={!ok.length} onClick={() => { onImport(ok.map((e) => ({ ...e, updatedAt: nowIso() }))); setPreview(null); setFileName(""); }}>{ok.length} kaydı aktar</button></div>
      </div>}
    </section>
  );
}

export function DataExportCard({ onExportAll, busy }: { onExportAll: () => void; busy?: boolean }) {
  return (
    <section className="fx-panel fx-export-all">
      <header><h2><HardDriveDownload className="w-4 h-4" /> Tüm verilerimi indir</h2></header>
      <p className="fx-hint">Müşteriler, teklifler, hareketler, alacaklar, vadeler, kasa/banka, cariler, çek/senet ve kasa sayımlarının hepsi tek Excel dosyasında (her biri ayrı sayfa) ve geri yüklenebilir JSON yedeğiyle birlikte iner.</p>
      <button type="button" className="fx-btn is-primary" disabled={busy} onClick={onExportAll}><HardDriveDownload className="w-4 h-4" /> {busy ? "Hazırlanıyor…" : "Tüm verilerimi indir (Excel + JSON)"}</button>
    </section>
  );
}
