// "Para Geldi" / "Para Çıktı": kısa, adım adım, Türkçe ve teknik olmayan form.
import React, { useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, Briefcase, Camera, Check, ChevronLeft, Coins, Fuel, Hammer, House, Lock, Package, Paperclip, Percent, Receipt, Truck, Undo2, User, Users, Wallet, Wrench, Zap } from "lucide-react";
import { DOCUMENT_TYPES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, VAT_RATES, addDays, isLocked, nextDocumentNo, round2, type CustomerLike, type FinanceAccount, type FinanceCheque, type FinanceEntry, type FinanceInstallment, type FinanceParty, type JobStatus } from "./model";
import { Field, Sheet, MoneyAmountInput, formatMoneyEntry, parseMoneyEntry, tl, dateTR } from "./ui";
import type { ReceiptApi } from "./receipts";

export type MoneyIntent = { direction: "in" | "out"; entry?: FinanceEntry; quoteId?: string; customerKey?: string; installment?: FinanceInstallment; amount?: number; partyId?: string; method?: string; category?: string };
export type MoneyExtra = { cheque?: FinanceCheque };
const CHEQUE_METHODS = ["Çek", "Senet"];
type Target = { type: "job"; jobId: string } | { type: "customer"; key: string } | { type: "none" };

const EXPENSE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "Malzeme": Package, "İşçilik": Hammer, "Kira": House, "Yakıt / Ulaşım": Fuel, "Fatura (elektrik, su, internet)": Zap, "Vergi / SGK": Percent, "Maaş": Users, "Ekipman": Wrench, "Tedarikçi ödemesi": Truck, "Diğer gider": Coins,
};
const lower = (v: unknown) => String(v || "").trim().toLocaleLowerCase("tr");

export function MoneyDialog({ intent, jobs, customers, accounts, defaultAccountId, vatEnabled, defaultVatRate, today, receipts, onSave, onClose, showToast, parties = [], chequeAccountId = "", lockedUntil = "", receiptPrefix = "MKB", existingDocNos = [] }: {
  intent: MoneyIntent; jobs: JobStatus[]; customers: CustomerLike[]; accounts: FinanceAccount[]; defaultAccountId: string; vatEnabled: boolean; defaultVatRate: number; today: string;
  receipts: ReceiptApi | null; onSave: (entry: FinanceEntry, extra?: MoneyExtra) => void; onClose: () => void; showToast: (m: string) => void;
  parties?: FinanceParty[]; chequeAccountId?: string; lockedUntil?: string; receiptPrefix?: string; existingDocNos?: string[];
}) {
  const editing = intent.entry;
  const isIn = intent.direction === "in";
  const idRef = useRef(editing?.id || crypto.randomUUID());
  const jobByQuote = (quoteId?: string, quoteCode?: string) => jobs.find((j) => (quoteId && j.job.id === quoteId) || (quoteCode && lower(j.job.orderCode) === lower(quoteCode)));
  const initialTarget = (): Target => {
    const qid = intent.installment?.quoteId || intent.quoteId || editing?.quoteId;
    const job = jobByQuote(qid, intent.installment?.quoteCode || editing?.quoteCode);
    if (isIn && job) return { type: "job", jobId: job.job.id };
    const key = intent.customerKey || lower(editing?.customerName || intent.installment?.customerName);
    if (isIn && key) return { type: "customer", key };
    return { type: "none" };
  };
  const [target, setTarget] = useState<Target>(initialTarget);
  const [step, setStep] = useState(() => (editing || intent.quoteId || intent.installment || (intent.partyId && !isIn) ? 2 : 1));
  const [kind, setKind] = useState<string>(editing?.kind || (isIn ? "income" : "expense"));
  const [category, setCategory] = useState(editing?.category || intent.category || (intent.partyId && !isIn ? "Tedarikçi ödemesi" : ""));
  const liveParties = parties.filter((p) => !p.isDeleted && (!p.isArchived || p.id === (intent.partyId || editing?.partyId)));
  const [partyId, setPartyId] = useState(intent.partyId || editing?.partyId || "");
  const editingCheque = Boolean(editing?.chequeId);
  const [chequeNo, setChequeNo] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeDrawer, setChequeDrawer] = useState("");
  const [chequeDue, setChequeDue] = useState(addDays(today, 30));
  const [docType, setDocType] = useState(editing ? editing.documentType || "" : isIn ? "makbuz" : "");
  const [docNo, setDocNo] = useState(editing ? editing.documentNo || "" : isIn ? nextDocumentNo(existingDocNos, receiptPrefix, Number(today.slice(0, 4)) || new Date().getFullYear()) : "");
  const presetJob = target.type === "job" ? jobs.find((j) => j.job.id === target.jobId) : undefined;
  const [amountText, setAmountText] = useState(() => {
    const v = editing?.amount ?? intent.installment?.amount ?? intent.amount ?? (presetJob && !presetJob.done ? presetJob.remaining : undefined);
    return v ? formatMoneyEntry(v) : "";
  });
  const [method, setMethod] = useState(editing ? editing.paymentMethod || "" : intent.method || "Nakit");
  const [accountId, setAccountId] = useState(editing?.accountId || defaultAccountId || accounts[0]?.id || "");
  const [date, setDate] = useState(editing?.date || today);
  const [vatRate, setVatRate] = useState<number | null>(editing ? (editing.vatRate ?? null) : intent.category === "Maaş" ? null : vatEnabled ? defaultVatRate : null);
  const [description, setDescription] = useState(editing?.description && editing.description !== "Açıklama eklenmedi" ? editing.description : intent.installment?.description || "");
  const [payee, setPayee] = useState(!isIn ? editing?.customerName || "" : "");
  const [costJobId, setCostJobId] = useState(() => (!isIn ? jobByQuote(editing?.quoteId, editing?.quoteCode)?.job.id || "" : ""));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [jobSearch, setJobSearch] = useState("");

  const amount = parseMoneyEntry(amountText);
  const openJobs = useMemo(() => jobs.filter((j) => !j.done).sort((a, b) => b.remaining - a.remaining), [jobs]);
  const filteredJobs = openJobs.filter((j) => lower(j.job.customerName + " " + j.job.orderCode + " " + (j.job.projectTitle || "")).includes(lower(jobSearch)));
  const selectedJob = target.type === "job" ? jobs.find((j) => j.job.id === target.jobId) : undefined;
  const customerName = target.type === "job" ? selectedJob?.job.customerName || "" : target.type === "customer" ? (customers.find((c) => lower(c.name) === target.key)?.name || editing?.customerName || intent.installment?.customerName || target.key) : "";
  const customerId = customers.find((c) => lower(c.name) === lower(customerName))?.id || "";
  const isRefund = kind === "refund";
  const accent = isIn ? "is-in" : "is-out";

  const isCheque = CHEQUE_METHODS.includes(method) && !isRefund;
  const newCheque = isCheque && !editingCheque;
  const save = async () => {
    setAttempted(true);
    if (isIn && target.type === "none" && category !== "Diğer gelir") { showToast("Müşteri, iş veya diğer gelir seçin."); setStep(1); return; }
    if (!isIn && !category && !isRefund) { showToast("Gider kategorisini seçin."); setStep(1); return; }
    if (!Number.isFinite(amount) || amount <= 0) { showToast("Tutar sıfırdan büyük olmalıdır."); setStep(2); return; }
    if (!date) { showToast("Tarih seçin."); setStep(2); return; }
    if (isLocked(date, lockedUntil) || (editing && isLocked(editing.date, lockedUntil))) { showToast("Bu tarih kapanmış döneme ait (" + lockedUntil.split("-").reverse().join(".") + " ve öncesi). Ayarlar'dan dönem kilidini açabilirsiniz."); return; }
    if (newCheque && !chequeDue) { showToast("Çek/senet vade tarihini girin."); setStep(2); return; }
    if ((category === "Tedarikçi ödemesi" || category === "Maaş") && !partyId && !payee.trim()) { showToast("Kime ödendiğini seçin."); setStep(3); return; }
    if (isRefund && !customerName) { showToast("İade için müşteri seçin."); setStep(1); return; }
    setBusy(true);
    let attachmentPath = editing?.attachmentPath || "";
    if (file) {
      if (!receipts) showToast("Belge yalnızca bulut bağlantısı varken eklenebilir; kayıt belgesiz kaydedildi.");
      else {
        try { attachmentPath = await receipts.upload(idRef.current, file); }
        catch (error) { showToast("Belge yüklenemedi (" + (error instanceof Error ? error.message : "bağlantı") + "); kayıt belgesiz kaydedildi."); }
      }
    }
    const costJob = !isIn && !isRefund && costJobId ? jobs.find((j) => j.job.id === costJobId) : undefined;
    const refundJob = isRefund ? selectedJob : undefined;
    const job = isIn ? selectedJob : costJob || refundJob;
    const party = !isIn && !isRefund ? liveParties.find((p) => p.id === partyId) : undefined;
    const chequeId = editing?.chequeId || (newCheque ? crypto.randomUUID() : "");
    const outCheque = newCheque && !isIn;
    const entry: FinanceEntry = {
      ...(editing || {}),
      id: idRef.current,
      kind,
      amount: round2(amount),
      date,
      paymentMethod: method,
      accountId,
      vatRate: vatEnabled || (editing && editing.vatRate != null) ? vatRate : null,
      description: description.trim() || (isIn ? (selectedJob ? selectedJob.job.orderCode + " tahsilatı" : "Gelir") : isRefund ? "Müşteriye iade" : category || "Gider"),
      category: isIn ? category || (selectedJob ? "Tahsilat" : "Diğer gelir") : isRefund ? "Müşteriye iade" : category || "Diğer gider",
      customerName: isIn || isRefund ? customerName : party ? party.name : payee.trim(),
      customerId: isIn || isRefund ? customerId : "",
      quoteId: job ? job.job.id : "",
      quoteCode: job ? job.job.orderCode : "",
      installmentId: intent.installment?.id || editing?.installmentId || "",
      attachmentPath,
      dueDate: outCheque ? chequeDue : editing?.dueDate || "",
      isClosed: outCheque ? false : editing?.isClosed || false,
      partyId: party ? party.id : "",
      documentType: docNo.trim() ? docType || "diger" : "",
      documentNo: docNo.trim(),
      chequeId,
      updatedAt: new Date().toISOString(),
    };
    if (newCheque && isIn && chequeAccountId) entry.accountId = chequeAccountId;
    const cheque: FinanceCheque | undefined = newCheque ? {
      id: chequeId, kind: method === "Senet" ? "senet" : "cek", direction: isIn ? "in" : "out", serialNo: chequeNo.trim(), bankName: method === "Senet" ? "" : chequeBank.trim(), drawerName: isIn ? chequeDrawer.trim() || customerName : "",
      partyId: party ? party.id : "", customerId: isIn ? customerId : "", customerName: isIn ? customerName : "", quoteId: job ? job.job.id : "", quoteCode: job ? job.job.orderCode : "",
      amount: round2(amount), issueDate: date, dueDate: chequeDue, status: "portfolio", entryId: entry.id, updatedAt: entry.updatedAt,
    } : undefined;
    setBusy(false);
    onSave(entry, cheque ? { cheque } : undefined);
  };

  const steps = isIn ? ["Kimden?", "Ne kadar?", "Not / belge"] : ["Ne için?", "Ne kadar?", "Not / belge"];
  const canNext = step === 1 ? (isIn ? target.type !== "none" || category === "Diğer gelir" : Boolean(category) || isRefund) : step === 2 ? Number.isFinite(amount) && amount > 0 : true;

  const next = () => {
    setAttempted(true);
    if (!canNext) { showToast(step === 2 ? "Geçerli bir tutar girin." : isIn ? "Müşteri, iş veya diğer gelir seçin." : "Gider kategorisini seçin."); return; }
    setAttempted(false); setStep(step+1);
  };
  const footer = (
    <div className="fx-foot-row">
      {step > 1 ? <button type="button" className="fx-btn is-ghost" onClick={() => setStep(step - 1)}><ChevronLeft className="w-4 h-4" /> Geri</button> : <button type="button" className="fx-btn is-ghost" onClick={onClose}>Vazgeç</button>}
      {step < 3 ? (
        <div className="fx-foot-actions">
          {step === 2 && <button type="button" className="fx-btn is-ghost" disabled={busy} onClick={save}>Not eklemeden kaydet</button>}
          <button type="button" className={"fx-btn is-primary " + accent} disabled={busy} onClick={next}>{step === 2 ? "Not / belge ekle" : "Devam"}</button>
        </div>
      ) : (
        <button type="button" className={"fx-btn is-primary " + accent} disabled={busy} onClick={save}><Check className="w-4 h-4" /> {busy ? "Kaydediliyor…" : "Kaydet"}</button>
      )}
    </div>
  );

  return (
    <Sheet onClose={onClose} labelledBy="fx-money-title" footer={footer}
      title={<span className={"fx-money-title " + accent}>{isIn ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}{editing ? "Kaydı düzenle" : isIn ? "Para Geldi" : "Para Çıktı"}</span>}
      subtitle={isIn ? "Müşteriden ya da başka bir yerden gelen parayı kaydedin." : "Yaptığınız ödemeyi veya harcamayı kaydedin."}>
      <ol className="fx-steps" aria-label="Adımlar">
        {steps.map((label, i) => <li key={label} className={(step === i + 1 ? "is-current " : "") + (step > i + 1 ? "is-done" : "")}><button type="button" aria-current={step === i+1 ? "step" : undefined} disabled={i+1>step+1} onClick={() => { if(i+1<step) setStep(i+1); else if(i+1===step+1) next(); }}><b>{step > i + 1 ? <Check className="w-3 h-3" /> : i + 1}</b>{label}</button></li>)}
      </ol>

      {step===1&&attempted&&!canNext&&<p className="ml-field-error" role="alert">{isIn?"Müşteri, iş veya diğer gelir seçin.":"Gider kategorisini seçin."}</p>}
      {step === 1 && isIn && (
        <div className="fx-stack">
          {openJobs.length > 0 && <>
            <p className="fx-q">Hangi işin parası geldi?</p>
            {openJobs.length > 5 && <input className="fx-input" value={jobSearch} onChange={(e) => setJobSearch(e.target.value)} placeholder="Müşteri veya iş ara" aria-label="İş ara" />}
            <div className="fx-pick-list">
              {filteredJobs.map((j) => (
                <button key={j.job.id} type="button" className={"fx-pick" + (target.type === "job" && target.jobId === j.job.id ? " is-selected" : "")} onClick={() => { setTarget({ type: "job", jobId: j.job.id }); setCategory("Tahsilat"); if (!editing) setAmountText(String(j.remaining).replace(".", ",")); setStep(2); }}>
                  <span className="fx-pick-ic"><Briefcase className="w-4 h-4" /></span>
                  <span className="fx-pick-main"><b>{j.job.customerName}</b><small>{j.job.orderCode}{j.job.projectTitle ? " • " + j.job.projectTitle : ""}</small></span>
                  <span className="fx-pick-amt"><small>Kalan</small><b>{tl(j.remaining)}</b></span>
                </button>
              ))}
            </div>
          </>}
          <p className="fx-q">{openJobs.length ? "Ya da" : "Kimden geldi?"}</p>
          <div className="fx-choice-row">
            <label className={"fx-choice" + (target.type === "customer" ? " is-selected" : "")}>
              <User className="w-4 h-4" /><span>Bir müşteriden (işe bağlamadan)</span>
              <select value={target.type === "customer" ? target.key : ""} onChange={(e) => { if (e.target.value) { setTarget({ type: "customer", key: e.target.value }); setCategory("Tahsilat"); } }} aria-label="Müşteri seç">
                <option value="">Müşteri seçin…</option>
                {customers.map((c) => <option key={c.id} value={lower(c.name)}>{c.name}</option>)}
              </select>
            </label>
            <button type="button" className={"fx-choice" + (target.type === "none" && category === "Diğer gelir" ? " is-selected" : "")} onClick={() => { setTarget({ type: "none" }); setCategory("Diğer gelir"); setStep(2); }}><Coins className="w-4 h-4" /><span>Diğer gelir (müşterisiz)</span></button>
          </div>
          <p className="fx-hint">İşe bağlamadığınız müşteri ödemeleri, o müşterinin en eski açık işinden başlayarak düşülür.</p>
        </div>
      )}

      {step === 1 && !isIn && (
        <div className="fx-stack">
          <p className="fx-q">Para ne için çıktı?</p>
          <div className="fx-tiles">
            {EXPENSE_CATEGORIES.map((c) => { const Icon = EXPENSE_ICONS[c] || Receipt; return (
              <button key={c} type="button" className={"fx-tile" + (category === c && !isRefund ? " is-selected" : "")} onClick={() => { setKind("expense"); setCategory(c); setStep(2); }}><Icon className="w-5 h-5" /><span>{c}</span></button>
            ); })}
            <button type="button" className={"fx-tile is-refund" + (isRefund ? " is-selected" : "")} onClick={() => { setKind("refund"); setCategory("Müşteriye iade"); }}><Undo2 className="w-5 h-5" /><span>Müşteriye iade</span></button>
          </div>
          {isRefund && (
            <Field label="Hangi müşteriye / işe iade?">
              <select className="fx-input" value={target.type === "job" ? "job:" + target.jobId : target.type === "customer" ? "c:" + target.key : ""} onChange={(e) => { const v = e.target.value; setTarget(v.startsWith("job:") ? { type: "job", jobId: v.slice(4) } : v.startsWith("c:") ? { type: "customer", key: v.slice(2) } : { type: "none" }); }}>
                <option value="">Seçin…</option>
                <optgroup label="İşler">{jobs.map((j) => <option key={j.job.id} value={"job:" + j.job.id}>{j.job.customerName} — {j.job.orderCode}</option>)}</optgroup>
                <optgroup label="Müşteriler">{customers.map((c) => <option key={c.id} value={"c:" + lower(c.name)}>{c.name}</option>)}</optgroup>
              </select>
            </Field>
          )}
          <p className="fx-hint">Giderler müşteri alacağını etkilemez; yalnızca kasayı ve kârı etkiler.</p>
        </div>
      )}

      {step === 2 && (
        <div className="fx-stack">
          {(selectedJob || customerName || category) && <div className="fx-context">{isIn ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}<span>{selectedJob ? selectedJob.job.customerName + " • " + selectedJob.job.orderCode + " (kalan " + tl(selectedJob.remaining) + ")" : customerName || category}</span></div>}
          <MoneyAmountInput value={amountText} onChange={setAmountText} autoFocus attempted={attempted} />
          {isIn && selectedJob && selectedJob.remaining > 0 && !editing && (
            <div className="fx-chips">
              <button type="button" onClick={() => setAmountText(formatMoneyEntry(selectedJob.remaining))}>Kalanın tamamı</button>
              <button type="button" onClick={() => setAmountText(formatMoneyEntry(round2(selectedJob.remaining / 2)))}>Yarısı</button>
            </div>
          )}
          <div className="fx-field"><span>Nasıl {isIn ? "ödendi" : "ödediniz"}?</span>
            <div className="fx-chips is-select">
              {PAYMENT_METHODS.map((m) => <button key={m} type="button" className={method === m ? "is-active" : ""} onClick={() => setMethod(m)}>{m}</button>)}
              {editing && !editing.paymentMethod && <button type="button" className={method === "" ? "is-active" : ""} onClick={() => setMethod("")}>Belirtilmemiş</button>}
            </div>
          </div>
          {isCheque && (editingCheque ? <p className="fx-hint"><Banknote className="w-3.5 h-3.5 inline" /> Bu kayıt bir çek/senede bağlı; durumunu Çek/Senet sekmesinden yönetin.</p> : (
            <div className="fx-cheque-box">
              <p className="fx-q"><Banknote className="w-4 h-4 inline" /> {method} bilgileri</p>
              <div className="fx-grid2">
                <Field label="Vade tarihi"><input className="fx-input" type="date" aria-invalid={attempted&&!chequeDue} value={chequeDue} onChange={(e) => setChequeDue(e.target.value)} /></Field>
                <Field label={method + " no (isteğe bağlı)"}><input className="fx-input" value={chequeNo} maxLength={40} onChange={(e) => setChequeNo(e.target.value)} /></Field>
                {method === "Çek" && <Field label="Banka (isteğe bağlı)"><input className="fx-input" value={chequeBank} maxLength={60} onChange={(e) => setChequeBank(e.target.value)} placeholder="Örn. Ziraat Bankası" /></Field>}
                {isIn && <Field label="Keşideci (isteğe bağlı)"><input className="fx-input" value={chequeDrawer} maxLength={120} onChange={(e) => setChequeDrawer(e.target.value)} placeholder={customerName || "Çeki yazan kişi/firma"} /></Field>}
              </div>
              <p className="fx-hint">{isIn ? "Müşterinin borcundan hemen düşer; para “Çek/Senet Portföyü”nde bekler. Vadesinde Çek/Senet sekmesinden tahsil edin veya ciro edin." : "Vade gününe kadar kasadan düşmez; Vadeler'de görünür. Ödenince Çek/Senet sekmesinden “Ödendi” deyin."}</p>
            </div>))}
          <div className="fx-grid2">
            {accounts.length > 1 && !(newCheque && isIn) && <Field label={isIn ? "Hangi hesaba girdi?" : (newCheque && !isIn) ? "Hangi hesaptan ödenecek?" : "Hangi hesaptan çıktı?"}>
              <select className="fx-input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.filter((a) => !a.isArchived || a.id === accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            </Field>}
            <Field label="Tarih"><input className="fx-input" type="date" aria-invalid={attempted&&(!date||isLocked(date,lockedUntil))} value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value)} /></Field>
            {(vatEnabled || (editing && editing.vatRate != null)) && <Field label="KDV oranı" hint={vatRate ? "İçindeki KDV: " + tl(Number.isFinite(amount) ? round2(amount * vatRate / (100 + vatRate)) : 0) : undefined}>
              <select className="fx-input" value={vatRate == null ? "" : String(vatRate)} onChange={(e) => setVatRate(e.target.value === "" ? null : Number(e.target.value))}>
                <option value="">KDV yok / takip etme</option>
                {VAT_RATES.map((r) => <option key={r} value={r}>%{r}</option>)}
              </select>
            </Field>}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="fx-stack">
          <Field label="Kısa not (isteğe bağlı)"><input className="fx-input" value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} placeholder={isIn ? "Örn. 2. taksit, havale ile" : "Örn. 10 adet profil"} /></Field>
          {!isIn && !isRefund && <>
            {liveParties.length > 0 && <Field label={category === "Tedarikçi ödemesi" ? "Hangi cariye ödendi?" : "Bir cariye mi ödendi? (isteğe bağlı)"} hint="Seçerseniz o tedarikçinin/ustanın borcundan düşer.">
              <select className="fx-input" value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                <option value="">Cari seçmeden (elle yaz)</option>
                {liveParties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>}
            {!partyId && <Field label="Kime ödendi? (isteğe bağlı)"><input className="fx-input" aria-invalid={attempted&&(category==="Tedarikçi ödemesi"||category==="Maaş")&&!partyId&&!payee.trim()} value={payee} maxLength={120} onChange={(e) => setPayee(e.target.value)} placeholder="Tedarikçi / usta adı" /></Field>}
            {jobs.length > 0 && <Field label="Bir işin maliyeti mi? (isteğe bağlı)" hint="Seçerseniz iş kârlılığı raporunda bu işin maliyetine yazılır; müşteri alacağını değiştirmez.">
              <select className="fx-input" value={costJobId} onChange={(e) => setCostJobId(e.target.value)}>
                <option value="">Hiçbir işe bağlama</option>
                {jobs.map((j) => <option key={j.job.id} value={j.job.id}>{j.job.customerName} — {j.job.orderCode}</option>)}
              </select>
            </Field>}
          </>}
          {isIn && <Field label="Kategori"><select className="fx-input" value={category || (selectedJob ? "Tahsilat" : "Diğer gelir")} onChange={(e) => setCategory(e.target.value)}>{INCOME_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>}
          {!isIn && !isRefund && <Field label="Kategori"><select className="fx-input" value={category || "Diğer gider"} onChange={(e) => setCategory(e.target.value)}>{[...new Set([...EXPENSE_CATEGORIES, category].filter(Boolean))].map((c) => <option key={c}>{c}</option>)}</select></Field>}
          <div className="fx-grid2 fx-money-document-grid">
            <Field label="Belge türü"><select className="fx-input" value={docType} onChange={(e) => { setDocType(e.target.value); if (e.target.value === "makbuz" && !docNo) setDocNo(nextDocumentNo(existingDocNos, receiptPrefix, Number(date.slice(0, 4)))); }}><option value="">Belge yok</option>{DOCUMENT_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select></Field>
            <Field label="Belge no" hint={docType === "makbuz" ? "Otomatik verildi; değiştirebilirsiniz." : undefined}><input className="fx-input" value={docNo} maxLength={60} onChange={(e) => setDocNo(e.target.value)} placeholder={docType ? "Örn. ABC2026000123" : ""} disabled={!docType} /></Field>
          </div>
          <div className="fx-field"><span>Fiş / fatura fotoğrafı (isteğe bağlı)</span>
            {receipts ? (
              <label className="fx-file">
                <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                {file ? <><Paperclip className="w-4 h-4" /><span>{file.name}</span></> : editing?.attachmentPath ? <><Paperclip className="w-4 h-4" /><span>Belge ekli • değiştirmek için dokunun</span></> : <><Camera className="w-4 h-4" /><span>Fotoğraf çek veya dosya seç</span></>}
              </label>
            ) : <small className="fx-hint">Belge eklemek için bulut bağlantısı gerekir.</small>}
            <small className="fx-hint">Fotoğraf otomatik küçültülür (en fazla 2 MB). Yalnızca firmanız görebilir.</small>
          </div>
          <div className="fx-summary">
            <div><small>Tutar</small><b>{Number.isFinite(amount) ? "₺"+formatMoneyEntry(amount) : "—"}</b></div>
            <div><small>Tarih</small><b>{dateTR(date)}</b></div>
            <div><small>Ödeme</small><b>{method || "Belirtilmemiş"}</b></div>
            {accounts.length > 1 && <div><small>Hesap</small><b><Wallet className="w-3.5 h-3.5 inline" /> {newCheque && isIn ? "Çek/Senet Portföyü" : accounts.find((a) => a.id === accountId)?.name || "—"}</b></div>}
            {newCheque && <div><small>Vade</small><b>{dateTR(chequeDue)}</b></div>}
            {lockedUntil && isLocked(date, lockedUntil) && <div className="is-warn"><small>Dönem</small><b><Lock className="w-3.5 h-3.5 inline" /> Kilitli</b></div>}
          </div>
        </div>
      )}
    </Sheet>
  );
}
