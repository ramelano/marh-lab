import { glassPaymentAccountId, glassPaymentAccountNote } from "../lib/glass-finance";
import { isLocked, type FinanceAccount } from "../finance/model";
import { parseMoneyEntry, Sheet } from "../finance/ui";
import { glassLineFieldErrors } from "../lib/form-validation";
import { GlassMeasurementGuide } from "../components/GlassMeasurementGuide";
import React, { useEffect, useMemo, useState } from "react";
import { Copy, Download, MessageCircle, Plus, Printer, Share2, Trash2 } from "lucide-react";
import {
  GLASS_COLORS,
  GLASS_FEATURES,
  GLASS_ORDER_STATUS_LABELS,
  GLASS_PAYMENT_STATUS_LABELS,
  applyQuoteToGlassOrder,
  calcGlassOrderCost,
  compactTl,
  duplicateGlassOrder,
  emptyGlassLine,
  formatTl,
  glassSupplierOrderReady,
  glassOrderReviewFingerprint,
  glassOrderCanIssue,
  quoteGlassEstimates,
  glassLinesAreBlank,
  glassWhatsAppUrl,
  jobGlassProfit,
  lineM2,
  nextGlassOrderCode,
  normalizeGlassOrder,
  orderBalance,
  parseBulkMeasures,
  summarizeGlassLines,
  supplierPayableTotal,
  type GlassOrder,
  type GlassOrderPayment,
  type GlassOrderStatus,
  type GlassSupplierPrice,
  type QuoteGlassItem,
} from "../lib/glass-order";
import type { WorkshopSettings } from "../lib/workshop-settings";
import { persistPhone } from "../lib/phone";
import { sharePreparedFile, type PreparedShareResult } from "../lib/prepared-file-share";
import { downloadPdfFile } from "../lib/glass-order-pdf";

type CustomerLike = { id: string; name: string; phone?: string; address?: string; addresses?: string[] };
type QuoteLike = { id: string; orderCode?: string; customerName?: string; customerPhone?: string; customerAddress?: string; projectTitle?: string; status?: string; items?: QuoteGlassItem[]; salePrice?: number };

type Props = {
  companyName: string;
  companyEmail?: string;
  companyPhone?: string;
  contactName?: string;
  logoUrl?: string;
  customers: CustomerLike[];
  quotes: QuoteLike[];
  prices: GlassSupplierPrice[];
  orders: GlassOrder[];
  payments: GlassOrderPayment[];
  workshop: WorkshopSettings;
  cloudHint: string;
  openOrderId?: string | null;
  onOpenOrderConsumed?: () => void;
  onPrices: (next: GlassSupplierPrice[]) => void;
  onOrders: (next: GlassOrder[]) => void;
  onPayments: (next: GlassOrderPayment[]) => void;
  showToast: (msg: string) => void;
  accounts: FinanceAccount[];
  today: string;
  lockedUntil: string;
  confirm: (options: {title: string; message: string; confirmLabel: string; onConfirm: () => void}) => void;
};

const inputClass = "w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white";

function newOrder(existing: GlassOrder[], workshop: WorkshopSettings): GlassOrder {
  const now = new Date().toISOString();
  return normalizeGlassOrder({
    id: crypto.randomUUID(),
    orderCode: nextGlassOrderCode(existing),
    vatEnabled: workshop.vatOnGlass,
    vatRate: workshop.vatRate,
    createdAt: now,
    updatedAt: now,
    lines: [emptyGlassLine({ id: crypto.randomUUID() })],
  });
}

export function GlassOrderModule({ companyName, companyEmail, companyPhone, contactName, logoUrl, customers, quotes, prices, orders, payments, workshop, cloudHint, openOrderId, onOpenOrderConsumed, onPrices, onOrders, onPayments, showToast, accounts, today, lockedUntil, confirm }: Props) {
  const liveOrders = orders.filter((row) => !row.isDeleted);
  const livePrices = prices.filter((row) => !row.isDeleted);
  const [view, setView] = useState<"orders" | "prices" | "debt">("orders");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [debtTab, setDebtTab] = useState<"pending" | "issued">("issued");
  const [priceDraft, setPriceDraft] = useState<GlassSupplierPrice | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [inkSaver, setInkSaver] = useState(workshop.pdfGlassWhite);
  const [includeSupplierCost, setIncludeSupplierCost] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [preparedPdf, setPreparedPdf] = useState<{ key: string; file: File } | null>(null);
  const [approvedFingerprint, setApprovedFingerprint] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payOrderId, setPayOrderId] = useState("");
  const [payAccount, setPayAccount] = useState("");
  const [payAttempt, setPayAttempt] = useState(false);
  const editing = liveOrders.find((row) => row.id === editingId) || null;
  const reviewContext = JSON.stringify([editingId, view, editing ? glassOrderReviewFingerprint(editing) : null, workshop.cutAllowanceMm, quotes.find(q => q.id === editing?.quoteId)?.items]);
  useEffect(() => setApprovedFingerprint(null), [reviewContext]);
  useEffect(() => {
    if (editingId && (view === "orders" || view === "debt")) {
      document.getElementById("glass-order-editor")?.scrollIntoView({ block: "start", behavior: "auto" });
    }
  }, [editingId, view]);
  const payable = supplierPayableTotal(liveOrders, livePrices, payments);
  const pendingOrders = liveOrders.filter(order => order.orderStatus === "draft");
  const issuedOrders = liveOrders.filter(order => order.orderStatus !== "draft");
  const openDebtReview = (id: string) => { setView("debt"); setEditingId(id); setApprovedFingerprint(null); };
  const switchView = (next: "orders" | "prices" | "debt") => {
    setEditingId(null); setView(next); setPayOrderId(""); setPriceDraft(null);
    if (next === "debt") setDebtTab(pendingOrders.length ? "pending" : "issued");
  };
  const startPrice = () => setPriceDraft({ id: crypto.randomUUID(), specKey: "", label: "Yeni cam", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 0, updatedAt: new Date().toISOString() });
  const savePrice = () => {
    if (!priceDraft) return;
    const row = {...priceDraft, updatedAt: new Date().toISOString()};
    onPrices(prices.some(item => item.id === row.id) ? prices.map(item => item.id === row.id ? row : item) : [...prices, row]);
    setPriceDraft(null);
  };

  useEffect(() => {
    if (!openOrderId) return;
    setView("orders");
    setEditingId(openOrderId);
    onOpenOrderConsumed?.();
  }, [openOrderId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return liveOrders.filter((order) => !q || `${order.orderCode} ${order.customerName} ${order.projectTitle} ${order.jobName} ${order.quoteCode}`.toLocaleLowerCase("tr").includes(q));
  }, [liveOrders, search]);

  const saveOrder = (order: GlassOrder) => {
    if (editing && order.id === editing.id && order.orderStatus !== editing.orderStatus && order.orderStatus !== "draft"
      && !glassOrderCanIssue(order, approvedFingerprint)) { showToast("Önce üretim ölçülerini onaylayın."); return; }
    if (approvedFingerprint !== glassOrderReviewFingerprint(order)) setApprovedFingerprint(null);
    const next = { ...order, updatedAt: new Date().toISOString() };
    onOrders(orders.some((row) => row.id === next.id) ? orders.map((row) => row.id === next.id ? next : row) : [next, ...orders]);
  };

  const markOrdered = (order: GlassOrder) => {
    if (!glassOrderCanIssue(order, approvedFingerprint)) { showToast("Önce üretim ölçülerini onaylayın."); return; }
    const cost = calcGlassOrderCost(order, livePrices);
    const needsExplicitPrice = order.unitPriceOverride == null && (order.lines.some(l=>!livePrices.some(p=>p.glassColor===l.glassColor && p.glassFeature===l.glassFeature && p.pricePerM2>0)) || new Set(order.lines.map(l=>l.glassColor+"|"+l.glassFeature)).size>1);
    if (needsExplicitPrice || !(cost.unitPrice > 0) || !(cost.payable > 0)) {
      showToast("Camcıya ödenecek gerçek birim m² fiyatını girin; fiyat tahmini ile borç oluşturulmaz.");
      const field = document.getElementById("glass-unit-price");
      field?.scrollIntoView({block:"center",behavior:"smooth"}); field?.focus({preventScroll:true});
      field?.setAttribute("aria-invalid","true");
      return;
    }
    confirm({title:"Cam siparişi verildi mi?", message: formatTl(cost.payable) + " camcı borcu ana ekrana ve ön muhasebe özetine yansıyacak. Kasadan para çıkmayacak. Yalnızca siparişi gerçekten verdiyseniz onaylayın.", confirmLabel:"Sipariş verildi", onConfirm:()=>{
      saveOrder({...order, orderStatus:"ordered", unitPriceOverride:cost.unitPrice});
      showToast("Cam siparişi verildi; camcı borcu ana ekran ve muhasebeye işlendi.");
    }});
  };

  const startNew = () => {
    const order = newOrder(liveOrders, workshop);
    onOrders([order, ...orders]);
    setEditingId(order.id);
    setView("orders");
  };

  const applyPaste = () => {
    if (!editing) return;
    const parsed = parseBulkMeasures(pasteText);
    if (!parsed.length) { showToast("Yapıştırılan metinde ölçü bulunamadı."); return; }
    const lines = parsed.map((row) => emptyGlassLine({ id: crypto.randomUUID(), widthMm: row.widthMm, heightMm: row.heightMm, quantity: row.quantity, glassColor: editing.lines[0]?.glassColor, glassFeature: editing.lines[0]?.glassFeature }));
    saveOrder({ ...editing, lines: [...editing.lines.filter((line) => line.widthMm || line.heightMm), ...lines] });
    setPasteOpen(false);
    setPasteText("");
    showToast(parsed.length + " ölçü satırı eklendi.");
  };

  const pdfOptions = { companyName, companyEmail, companyPhone, contactName, logoUrl, prices: livePrices, inkSaver, includeSupplierCost };
  const pdfKey = (order: GlassOrder) => JSON.stringify([glassOrderReviewFingerprint(order), order, pdfOptions]);
  const currentPdfKey = editing && glassOrderCanIssue(editing, approvedFingerprint) ? pdfKey(editing) : "";
  const readyPdf = preparedPdf?.key === currentPdfKey ? preparedPdf.file : null;
  useEffect(() => { if (preparedPdf && preparedPdf.key !== currentPdfKey) setPreparedPdf(null); }, [currentPdfKey, preparedPdf]);
  // Open within the click gesture so Edge/Chrome do not block the window.
  // The dedicated document is outside the application's .no-print ancestor.
  const printNow = async (order: GlassOrder) => {
    if (!glassOrderCanIssue(order, approvedFingerprint)) { showToast("Önce geçerli ölçüleri kontrol edip onaylayın."); return; }
    const target = window.open("", "_blank");
    if (!target) { showToast("Yazdırma penceresi engellendi. Açılır pencerelere izin verin veya PDF indirin."); return; }
    target.opener = null;
    target.document.title = "Cam siparişi hazırlanıyor";
    target.document.body.textContent = "Cam siparişi hazırlanıyor…";
    setPdfBusy(true);
    try {
      const { renderGlassOrderJpegPages, showGlassOrderPrintPreview } = await import("../lib/glass-order-pdf");
      const pages = await renderGlassOrderJpegPages(order, pdfOptions);
      if (!target.closed) await showGlassOrderPrintPreview(target, pages, order.orderCode);
    } catch {
      if (!target.closed) target.close();
      showToast("Yazdırma ön izlemesi hazırlanamadı. PDF indirmeyi deneyin.");
    } finally { setPdfBusy(false); }
  };
  const buildPdf = async (order: GlassOrder) => {
    if (!glassOrderCanIssue(order, approvedFingerprint)) throw new Error("Önce cam ölçülerini onaylayın.");
    const { generateGlassOrderPdf } = await import("../lib/glass-order-pdf");
    return generateGlassOrderPdf(order, pdfOptions);
  };

  // PDF generation is asynchronous, but Web Share requires a recent user gesture.
  // Prepare once; the next tap shares the exact file synchronously, or downloads it.
  const preparePdf = async (order: GlassOrder) => {
    if (!glassOrderCanIssue(order, approvedFingerprint) || pdfBusy) return;
    setPdfBusy(true);
    try {
      const pdf = await buildPdf(order);
      setPreparedPdf({ key: pdfKey(order), file: pdf.file });
      showToast("PDF hazır. Paylaş veya İndir düğmesine dokunun.");
    } catch {
      showToast("PDF oluşturulamadı. Tekrar deneyin veya Yazdır seçeneğini kullanın.");
    } finally { setPdfBusy(false); }
  };
  const downloadPdf = (order: GlassOrder) => {
    if (!readyPdf) { void preparePdf(order); return; }
    downloadPdfFile(readyPdf);
    showToast("PDF indirme başlatıldı. Dosyayı camcı sohbetine ekleyebilirsiniz.");
  };
  const sharePdf = (order: GlassOrder) => {
    if (!readyPdf) { void preparePdf(order); return; }
    const file = readyPdf;
    // Do not await anything before invoking native share.
    const result = sharePreparedFile(navigator, file, `${companyName || "MARH-LAB"} ${order.orderCode} CAM SİPARİŞİ`);
    void result.then((status: PreparedShareResult) => {
      if (status === "unsupported" || status === "failed") {
        showToast("Dosya paylaşımı açılamadı. Hazır PDF’yi İndir ile alıp WhatsApp’a ekleyin.");
      }
    });
  };

  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 space-y-4">
      <header className="glass-module-header">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-white">Cam siparişleri</h1>
          <p className="text-xs text-slate-400 mt-1">{cloudHint}</p>
        </div>
        {view === "orders" && !editing && <button type="button" onClick={startNew} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950"><Plus className="w-4 h-4" aria-hidden="true" /> Yeni cam siparişi</button>}
        {view === "prices" && !priceDraft && <button type="button" onClick={startPrice} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950"><Plus className="w-4 h-4" aria-hidden="true" /> Fiyat ekle</button>}
      </header>
      <nav aria-label="Cam siparişi bölümleri" className="glass-module-nav">
        <button type="button" aria-pressed={view === "orders"} onClick={() => switchView("orders")} className={view === "orders" ? "is-active" : ""}>Siparişler</button>
        <button type="button" aria-pressed={view === "prices"} onClick={() => switchView("prices")} className={view === "prices" ? "is-active" : ""}>m² fiyat listesi</button>
        <button type="button" aria-pressed={view === "debt"} onClick={() => switchView("debt")} className={view === "debt" ? "is-active" : ""}>Camcı borç{pendingOrders.length > 0 && <span className="glass-pending-count" aria-label={pendingOrders.length + " onay bekleyen"}>{pendingOrders.length}</span>}</button>
      </nav>

      {view === "prices" && (
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3" aria-label="Camcı alış fiyatları">
          <h2 className="text-base font-bold text-white">Camcı m² alış fiyatları <span className="text-xs text-slate-400 font-normal">· {livePrices.length} kalem</span></h2>
          {priceDraft && <form className="glass-price-editor" onSubmit={e => {e.preventDefault(); savePrice();}}>
            <label>Fiyat adı<input className={inputClass} value={priceDraft.label} onChange={e=>setPriceDraft({...priceDraft,label:e.target.value})}/></label>
            <label>Cam rengi<select className={inputClass} value={priceDraft.glassColor} onChange={e=>setPriceDraft({...priceDraft,glassColor:e.target.value})}>{(GLASS_COLORS.includes(priceDraft.glassColor) ? GLASS_COLORS : [priceDraft.glassColor,...GLASS_COLORS]).map(color=><option key={color}>{color}</option>)}</select></label>
            <label>Cam özelliği<select className={inputClass} value={priceDraft.glassFeature} onChange={e=>setPriceDraft({...priceDraft,glassFeature:e.target.value})}>{(GLASS_FEATURES.includes(priceDraft.glassFeature) ? GLASS_FEATURES : [priceDraft.glassFeature,...GLASS_FEATURES]).map(feature=><option key={feature}>{feature}</option>)}</select></label>
            <label>m² fiyatı (₺)<input className={inputClass} type="number" min="0" step="any" value={priceDraft.pricePerM2} onChange={e=>setPriceDraft({...priceDraft,pricePerM2:Number(e.target.value)||0})}/></label>
            <div className="flex flex-wrap gap-2"><button type="submit" className="rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950">Kaydet</button><button type="button" className="rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold" onClick={()=>setPriceDraft(null)}>Vazgeç</button></div>
          </form>}
          <ul className="glass-price-list">
            {livePrices.map(row=><li key={row.id}>
              <div className="min-w-0"><strong>{row.label}</strong><small>{row.glassColor} · {row.glassFeature}</small></div>
              <strong className="glass-money">{formatTl(row.pricePerM2)} / m²</strong>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold" disabled={!!priceDraft} onClick={()=>setPriceDraft({...row})} aria-label={row.label + " fiyatını düzenle"}>Düzenle</button>
                <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-rose-300" disabled={!!priceDraft} onClick={()=>confirm({title:"Fiyat kaydını sil",message:row.label+" fiyat listesinde artık görünmeyecek. Devam edilsin mi?",confirmLabel:"Fiyatı sil",onConfirm:()=>onPrices(prices.map(item=>item.id===row.id?{...item,isDeleted:true,updatedAt:new Date().toISOString()}:item))})} aria-label={row.label + " fiyatını sil"}><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
              </div>
            </li>)}
          </ul>
          {!livePrices.length && !priceDraft && <p className="text-sm text-slate-400">Henüz fiyat kaydı yok.</p>}
        </section>
      )}

      {view === "debt" && !editing && (
        <div className="space-y-3">
          <div className="glass-debt-summary"><span>Açık camcı borcu</span><strong className="glass-money">{formatTl(payable)}</strong></div>
          <nav className="glass-module-nav" aria-label="Camcı borç bölümleri">
            <button type="button" className={debtTab === "pending" ? "is-active" : ""} aria-pressed={debtTab === "pending"} onClick={()=>{setDebtTab("pending");setPayOrderId("");}}>Onay bekleyen ({pendingOrders.length})</button>
            <button type="button" className={debtTab === "issued" ? "is-active" : ""} aria-pressed={debtTab === "issued"} onClick={()=>{setDebtTab("issued");setPayOrderId("");}}>Verilen siparişler ({issuedOrders.length})</button>
          </nav>
          {debtTab === "pending" && <section className="glass-pending-panel" aria-label="Onay bekleyen cam siparişleri">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">Onay bekleyen siparişler</h3>
              <span className="glass-pending-count">{pendingOrders.length}</span>
            </div>
            <p className="text-xs">Taslaklar henüz borç değildir. Camcıya gerçekten verilen siparişi inceleyip onaylayın.</p>
            {pendingOrders.length === 0 && <p className="text-xs">Bekleyen sipariş yok.</p>}
            {pendingOrders.map(order => {
              const cost = calcGlassOrderCost(order, livePrices);
              return <article key={order.id} className="glass-pending-row">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                  <div className="text-sm font-bold">{order.customerName || order.jobName || "Taslak sipariş"}</div>
                  <div className="text-xs text-slate-400">{order.projectTitle || order.quoteCode || "Bağımsız iş"} · {cost.totalQty} adet</div>
                  <div className="text-xs font-bold mt-1">{glassSupplierOrderReady(order) ? "Ölçü onayı gerekli" : "Eksik / hatalı ölçü var"}</div>
                </div>
                <div className="text-right min-w-0"><div className="text-xs text-slate-400">Taslak tutarı</div><div className="glass-money text-sm font-black">{formatTl(cost.payable)}</div></div>
                <button type="button" className="glass-pending-action rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={() => openDebtReview(order.id)}>İncele ve siparişi onayla</button>
              </article>;
            })}
          </section>}
          {debtTab === "issued" && <><h2 className="text-base font-bold px-1">Verilen siparişler ve ödemeler</h2>
          {issuedOrders.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">Sipariş verildi olarak işaretlenen cam işleri burada cari borç olarak görünür.</div>
          ) : issuedOrders.map((order) => {
            const balance = orderBalance(order, livePrices, payments);
            const profit = jobGlassProfit(order, livePrices);
            return (
              <div key={order.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                    <div className="text-sm font-bold text-white truncate">{order.customerName || order.jobName || "İsimsiz iş"}</div>
                    <div className="text-[11px] text-slate-400">{GLASS_ORDER_STATUS_LABELS[order.orderStatus]} • {GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]}</div>
                  </div>
                  <div className="text-right min-w-0">
                    <div className="glass-money text-sm font-black text-amber-300">Kalan {formatTl(balance.remaining)}</div>
                    <div className="glass-money text-[11px] text-slate-400">Ödenen {formatTl(balance.paid)} / {formatTl(balance.payable)}</div>
                  </div>
                </div>
                <details className="glass-detail"><summary>Maliyet ve kâr ayrıntısı</summary><div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Cam maliyeti</div><div className="glass-money font-bold text-white">{compactTl(profit.cost)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Satış</div><div className="glass-money font-bold text-white">{compactTl(profit.sale)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Net kâr</div><div className="glass-money font-bold text-emerald-300">{compactTl(profit.net)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Marj</div><div className="glass-money font-bold text-emerald-300">%{profit.marginPct.toLocaleString("tr-TR")}</div></div>
                </div></details>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={() => { setPayOrderId(order.id); setPayAmount(""); setPayAccount(""); setPayAttempt(false); }}>Ödeme kaydet</button>
                    <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white" onClick={() => openDebtReview(order.id)}>Siparişi aç</button>
                  </div>
                  {payOrderId === order.id && <div className="space-y-2 rounded-xl border border-slate-700 p-3">
                    <label className="block text-xs font-bold">Ödenen tutar (₺)
                      <input className={inputClass + " mt-1"} inputMode="decimal" value={payAmount} aria-invalid={payAttempt && (!(parseMoneyEntry(payAmount)>0) || parseMoneyEntry(payAmount)>balance.remaining)} onChange={e=>setPayAmount(e.target.value)} placeholder="Örn. 5.000,00"/>
                    </label>
                    {payAttempt && (!(parseMoneyEntry(payAmount)>0) || parseMoneyEntry(payAmount)>balance.remaining) && <p className="ml-field-error">Tutar sıfırdan büyük ve kalan borcu aşmamalı.</p>}
                    <label className="block text-xs font-bold">Muhasebeye işlensin mi?
                      <select className={inputClass + " mt-1"} value={payAccount} aria-invalid={payAttempt && !payAccount} onChange={e=>setPayAccount(e.target.value)}>
                        <option value="">Seçin…</option>
                        {accounts.map(a=><option key={a.id} value={a.id}>{a.name} — muhasebeye işle</option>)}
                        <option value="already">Sadece cam borcunu düş (muhasebede zaten kayıtlı / ayrı takip)</option>
                      </select>
                    </label>
                    <p className="text-xs text-slate-400">Hesap seçerseniz ödeme otomatik olarak Para Çıktı hareketi olur. Daha önce işlediyseniz ikinci kez işlemeyin.</p>
                    <button type="button" className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={()=>{
                      setPayAttempt(true);
                      const amount = parseMoneyEntry(payAmount);
                      if (!(amount>0) || amount>balance.remaining) { showToast("Geçerli ödeme tutarı girin; kalan borcu aşmayın."); return; }
                      if (!payAccount) { showToast("Muhasebeye işlenecek hesabı veya sadece borç düşme seçeneğini seçin."); return; }
                      const account = accounts.find(a=>a.id===payAccount);
                      if (payAccount!=="already" && !account) { showToast("Geçerli bir hesap seçin."); return; }
                      if (account && isLocked(today,lockedUntil)) { showToast("Bu tarih kapanmış döneme ait; ödeme kaydedilmedi."); return; }
                      const payment:GlassOrderPayment = {id:crypto.randomUUID(),orderId:order.id,amount,paidAt:today,method:account?.type==="bank"?"Havale/EFT":account?.type==="cash"?"Nakit":"Belirtilmemiş",note:glassPaymentAccountNote(account?.id||""),updatedAt:new Date().toISOString()};
                      confirm({title:"Camcı ödemesini kaydet",message:formatTl(amount)+(account?" • "+account.name+" hesabından düşülecek; cam borcu da azalacak.":" • Yalnızca cam borcu azalacak. Muhasebeye ikinci bir hareket eklenmeyecek."),confirmLabel:"Ödemeyi kaydet",onConfirm:()=>{
                        onPayments([payment,...payments]); setPayOrderId(""); setPayAmount(""); setPayAccount(""); setPayAttempt(false); showToast(account?"Camcı ödemesi kaydedildi; kasa/banka ve cam borcu güncellendi.":"Camcı ödemesi kaydedildi; cam borcu güncellendi.");
                      }});
                    }}>Ödemeyi onayla</button>
                    <button type="button" className="ml-2 text-xs font-bold" onClick={()=>setPayOrderId("")}>Vazgeç</button>
                  </div>}
                  {payments.some(p=>p.orderId===order.id&&!p.isDeleted) && <details className="glass-detail"><summary>Ödeme geçmişi ({payments.filter(p=>p.orderId===order.id&&!p.isDeleted).length})</summary>{payments.filter(p=>p.orderId===order.id&&!p.isDeleted).map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-700 pt-2"><span>{p.paidAt} · {formatTl(p.amount)} · {glassPaymentAccountId(p)?"Muhasebeye bağlı":"Cam borcu kaydı"}</span>{glassPaymentAccountId(p)&&<button type="button" className="text-rose-300 font-bold" onClick={()=>{
                    if(isLocked(p.paidAt,lockedUntil)){showToast("Bu ödeme kapanmış döneme ait; silinemez.");return;}
                    confirm({title:"Camcı ödemesini geri al",message:"Bu ödeme kaydı iptal edilecek; camcı borcu ve kasa bakiyesi yeniden hesaplanacak.",confirmLabel:"Ödemeyi geri al",onConfirm:()=>{onPayments(payments.map(x=>x.id===p.id?{...x,isDeleted:true,updatedAt:new Date().toISOString()}:x));showToast("Camcı ödemesi geri alındı; bakiyeler güncellendi.");}});
                  }}>Geri al</button>}</div>)}</details>}
                </div>
              </div>
            );
          })}</>}
        </div>
      )}

      {view === "orders" && !editing && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 justify-between"><h2 className="text-base font-bold">Siparişler <span className="text-xs text-slate-400 font-normal">· {filtered.length} / {liveOrders.length}</span></h2><input className={inputClass + " glass-order-search"} aria-label="Cam siparişlerini ara" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Sipariş kodu, müşteri veya proje ara" /></div>
          {filtered.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">Henüz cam siparişi yok. Ölçüleri yapıştırarak hızlıca başlayın.</div>
          ) : (
            <div className="glass-order-list">
              {filtered.map((order) => {
                const cost = calcGlassOrderCost(order, livePrices);
                const balance = orderBalance(order, livePrices, payments);
                return (
                  <button key={order.id} type="button" onClick={() => setEditingId(order.id)} className="text-left bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                        <div className="text-sm font-bold text-white truncate">{order.customerName || order.jobName || "Taslak sipariş"}</div>
                        <div className="text-[11px] text-slate-400 truncate">{order.projectTitle || order.quoteCode || "Proje bağlanmadı"}{order.deliveryDate ? " · Teslim: " + order.deliveryDate : ""}</div>
                      </div>
                      <div className="text-right min-w-0">
                        <div className="glass-money text-sm font-black text-white">{compactTl(cost.payable)}</div>
                        <div className="text-[11px] text-slate-400">{cost.totalM2.toFixed(2)} m² • {cost.totalQty} adet</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-200">{GLASS_ORDER_STATUS_LABELS[order.orderStatus]}</span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">{order.orderStatus === "draft" ? "Onay bekliyor · borç değil" : GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {(view === "orders" || view === "debt") && editing && (
        <OrderEditor
          order={editing}
          prices={livePrices}
          customers={customers}
          quotes={quotes}
          payments={payments}
          workshop={workshop}
          inkSaver={inkSaver}
          onInkSaver={setInkSaver}
          includeSupplierCost={includeSupplierCost}
          onIncludeSupplierCost={setIncludeSupplierCost}
          pdfBusy={pdfBusy}
          pdfReady={Boolean(readyPdf)}
          approved={glassOrderCanIssue(editing, approvedFingerprint)}
          onApprove={checked => setApprovedFingerprint(checked && glassSupplierOrderReady(editing) ? glassOrderReviewFingerprint(editing) : null)}
          onSharePdf={() => sharePdf(editing)}
          onDownloadPdf={() => downloadPdf(editing)}
          onChange={saveOrder}
          onMarkOrdered={() => markOrdered(editing)}
          onReturnDraft={() => {
            if (payments.some(p=>p.orderId===editing.id&&!p.isDeleted)) { showToast("Ödemesi bulunan sipariş taslağa dönemez; önce ödeme kayıtlarını kontrol edin."); return; }
            confirm({title:"Siparişi taslağa döndür",message:"Camcıya gerçekten verilen sipariş iptal edildiyse veya yanlış işaretlendiyse taslağa döndürebilirsiniz. Açık camcı borcu özetlerden kaldırılır.",confirmLabel:"Taslağa döndür",onConfirm:()=>{setApprovedFingerprint(null);saveOrder({...editing,orderStatus:"draft"});showToast("Sipariş taslağa döndü; camcı borcu güncellendi.");}});
          }}
          showToast={showToast}
          onBack={() => setEditingId(null)}
          backLabel={view === "debt" ? "Camcı Borç listesi" : "Sipariş listesi"}
          onOpenDebt={() => {switchView("debt");setDebtTab("issued");}}
          onPaste={() => setPasteOpen(true)}
          onDuplicate={() => {
            const copy = duplicateGlassOrder(editing, liveOrders);
            onOrders([copy, ...orders]);
            setEditingId(copy.id);
            showToast(copy.orderCode + " olarak çoğaltıldı.");
          }}
          onPrint={() => printNow(editing)}
          onDelete={() => { if (editing.orderStatus !== "draft" || payments.some(p=>p.orderId===editing.id&&!p.isDeleted)) { showToast("Borç veya ödemenin kaybolmaması için verilmiş sipariş silinemez."); return; } saveOrder({ ...editing, isDeleted: true }); setEditingId(null); showToast("Cam siparişi silindi."); }}
          companyName={companyName}
        />
      )}

      {pasteOpen && <Sheet title="Toplu ölçü yapıştır" subtitle="Her satıra 2794 822 2 veya 2794x822x2 yazın. Excel, not veya WhatsApp’tan kopyalayabilirsiniz." onClose={()=>setPasteOpen(false)} footer={<div className="fx-foot-row"><button type="button" className="fx-btn is-ghost" onClick={()=>setPasteOpen(false)}>Vazgeç</button><button type="button" className="fx-btn is-primary" onClick={applyPaste}>Satırları ekle</button></div>}>
        <label className="fx-field"><span>Cam ölçü satırları</span><textarea className="fx-input min-h-[160px]" value={pasteText} onChange={e=>setPasteText(e.target.value)} placeholder={"2794 822 2\n1500x900x1"} /></label>
      </Sheet>}


    </section>
  );
}

function OrderEditor({ order, prices, customers, quotes, payments, workshop, inkSaver, onInkSaver, includeSupplierCost, onIncludeSupplierCost, pdfBusy, pdfReady, approved, onApprove, onSharePdf, onDownloadPdf, onChange, onMarkOrdered, onReturnDraft, onBack, backLabel, onOpenDebt, onPaste, onDuplicate, onPrint, onDelete, companyName, showToast }: {
  order: GlassOrder;
  prices: GlassSupplierPrice[];
  customers: CustomerLike[];
  quotes: QuoteLike[];
  payments: GlassOrderPayment[];
  workshop: WorkshopSettings;
  inkSaver: boolean;
  onInkSaver: (value: boolean) => void;
  includeSupplierCost: boolean;
  onIncludeSupplierCost: (value: boolean) => void;
  pdfBusy: boolean;
  pdfReady: boolean;
  approved: boolean;
  onApprove: (checked: boolean) => void;
  onSharePdf: () => void;
  onDownloadPdf: () => void;
  onChange: (order: GlassOrder) => void;
  onMarkOrdered: () => void;
  onReturnDraft: () => void;
  onBack: () => void;
  backLabel: string;
  onOpenDebt: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onPrint: () => void;
  onDelete: () => void;
  companyName: string;
  showToast: (msg: string) => void;
}) {
  const cost = calcGlassOrderCost(order, prices);
  const balance = orderBalance(order, prices, payments);
  const profit = jobGlassProfit(order, prices);
  const measuresValid = glassSupplierOrderReady(order);
  const lineMeasureProps = (line: GlassOrder["lines"][number], field: "widthMm" | "heightMm" | "quantity", surface: string) => {
    const message = glassLineFieldErrors(line)[field];
    return { "aria-label": field === "widthMm" ? "En (mm)" : field === "heightMm" ? "Boy (mm)" : "Adet", "aria-required": true,
      "aria-invalid": Boolean(message), "aria-describedby": message ? `glass-error-${surface}-${line.id}-${field}` : undefined };
  };
  const lineMeasureError = (line: GlassOrder["lines"][number], field: "widthMm" | "heightMm" | "quantity", surface: string) => {
    const message = glassLineFieldErrors(line)[field];
    return message ? <span className="ml-field-error" id={`glass-error-${surface}-${line.id}-${field}`}>{message}</span> : null;
  };
  const documentReady = measuresValid && approved;
  const [reviewAttempt, setReviewAttempt] = useState(false);
  const requireReview = (action: () => void) => {
    if (documentReady) { action(); return; }
    showToast(measuresValid ? "Önce üretim ölçülerini onaylayın." : "Önce eksik veya hatalı cam ölçülerini düzeltin.");
    setReviewAttempt(true);
    const invalid = !measuresValid && Array.from(document.querySelectorAll<HTMLElement>('.glass-line-cards [aria-invalid="true"], .glass-order-table [aria-invalid="true"]')).find(el=>el.getClientRects().length>0);
    const target = invalid || document.getElementById("glass-measure-review");
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.focus({ preventScroll: true });
  };
  const patchLine = (id: string, patch: Partial<GlassOrder["lines"][number]>) => onChange({ ...order, lines: order.lines.map((line) => line.id === id ? { ...line, ...patch } : line) });
  const linkedQuote = quotes.find((row) => String(row.id) === String(order.quoteId)) || null;
  const fillFromQuote = (quote: QuoteLike | null, force: boolean) => {
    if (!quote) { showToast("Önce bağlı teklifi seçin."); return; }
    const shouldFill = force || glassLinesAreBlank(order.lines);
    const estimates = quoteGlassEstimates(quote.items, workshop.cutAllowanceMm);
    if (shouldFill && (!estimates.length || estimates.some(row => !row.valid))) {
      // Link a blank draft to its source so the user can see the error, but preserve existing measurements.
      if (!force) onChange({ ...order, quoteId: quote.id, quoteCode: quote.orderCode || "" });
      showToast("Teklifte eksik/geçersiz ölçü veya adet var; mevcut cam satırları değiştirilmedi."); return;
    }
    const filled = applyQuoteToGlassOrder(order, quote, workshop, { fillLines: force || glassLinesAreBlank(order.lines), prices, salePrice: quote.salePrice });
    const matchedCustomer = customers.find((row) => String(row.name || "").toLocaleLowerCase("tr") === String(quote.customerName || "").toLocaleLowerCase("tr"));
    if (matchedCustomer) {
      filled.customerId = matchedCustomer.id;
      filled.customerPhone = filled.customerPhone || matchedCustomer.phone || "";
      filled.customerAddress = filled.customerAddress || matchedCustomer.address || matchedCustomer.addresses?.[0] || "";
    }
    if ((force || glassLinesAreBlank(order.lines)) && glassLinesAreBlank(filled.lines)) {
      showToast("Teklifte cam ölçüsü bulunamadı.");
    } else if (force || glassLinesAreBlank(order.lines)) {
      showToast("Tahmini cam ölçüleri aktarıldı. Üretici ölçüleriyle kontrol edin.");
    }
    onChange(filled);
  };

  return (
    <div id="glass-order-editor" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="text-xs font-bold text-sky-300">← {backLabel}</button>
        <details className="glass-detail">
          <summary>Diğer işlemler</summary><div className="flex flex-wrap gap-2">
          <button type="button" onClick={onPaste} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white">Toplu Ölçü Yapıştır</button>
          <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white"><Copy className="w-3.5 h-3.5" aria-hidden="true" /> Çoğalt</button>
        </div></details>
      </div>
      <div className="glass-supplier-banner">
        <div><h3>Camcı sipariş formu</h3><p>Yalnızca tedarikçiye gönderilecek ölçü, renk, cam özelliği ve teslim bilgileri.</p></div>
        <span>Müşteri teklifinden ayrı</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="text-[11px] text-slate-400">Sipariş kodu<input className={inputClass + " mt-1"} value={order.orderCode} onChange={(e) => onChange({ ...order, orderCode: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">İş / proje adı<input className={inputClass + " mt-1"} value={order.jobName} onChange={(e) => onChange({ ...order, jobName: e.target.value, projectTitle: order.projectTitle || e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Müşteri
          <select className={inputClass + " mt-1"} value={order.customerId} onChange={(e) => {
            const customer = customers.find((row) => row.id === e.target.value);
            onChange({ ...order, customerId: e.target.value, customerName: customer?.name || order.customerName, customerPhone: customer?.phone || order.customerPhone, customerAddress: customer?.address || customer?.addresses?.[0] || order.customerAddress });
          }}>
            <option value="">Bağımsız iş / seçilmedi</option>
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Müşteri adı<input className={inputClass + " mt-1"} value={order.customerName} onChange={(e) => onChange({ ...order, customerName: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Müşteri telefon<input className={inputClass + " mt-1"} value={order.customerPhone} inputMode="tel" onChange={(e) => onChange({ ...order, customerPhone: e.target.value })} onBlur={() => onChange({ ...order, customerPhone: persistPhone(order.customerPhone) || order.customerPhone })} /></label>
        <label className="text-[11px] text-slate-400">Bağlı teklif
          <select className={inputClass + " mt-1"} value={order.quoteId} onChange={(e) => {
            const quote = quotes.find((row) => String(row.id) === e.target.value) || null;
            if (!quote) {
              onChange({ ...order, quoteId: "", quoteCode: "" });
              return;
            }
            fillFromQuote(quote, false);
          }}>
            <option value="">Teklif bağlama</option>
            {quotes.map((quote) => <option key={quote.id} value={quote.id}>{quote.orderCode} • {quote.customerName}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Teslim tarihi<input className={inputClass + " mt-1"} type="date" value={order.deliveryDate} onChange={(e) => onChange({ ...order, deliveryDate: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Sipariş durumu
          <select className={inputClass + " mt-1"} value={order.orderStatus} onChange={(e) => requireReview(()=>onChange({ ...order, orderStatus: e.target.value as GlassOrderStatus }))} disabled={order.orderStatus==="draft"}>
            {Object.entries(GLASS_ORDER_STATUS_LABELS).filter(([id])=>order.orderStatus==="draft"?id==="draft":id!=="draft").map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Müşteri satış tutarı (₺) · yalnızca firma içi<input className={inputClass + " mt-1"} type="number" value={order.salePrice} onChange={(e) => onChange({ ...order, salePrice: Number(e.target.value) || 0 })} /></label>
      </div>

      {linkedQuote && <GlassMeasurementGuide items={linkedQuote.items} allowanceMm={workshop.cutAllowanceMm} />}
      {order.unitPriceOverride == null && order.lines.some(line => !prices.some(price => !price.isDeleted && price.glassColor === line.glassColor && price.glassFeature === line.glassFeature)) &&
        <p className="ml-field-error">Bazı camların tam özelliği için fiyat kaydı yok. Maliyet tahminini kullanmadan önce uygun m² fiyatını doğrulayın; cam özelliği fiyat listesine uydurulmaz.</p>}
      {linkedQuote && <p className="text-xs text-slate-400">Yukarıdaki değerler teklif tahminidir. Aşağıdaki cam sipariş satırları gerçek üretici ölçüsüne göre düzenlenebilir; belge yalnızca aşağıdaki satırları kullanır.</p>}
      <div className="glass-line-cards">
        {order.lines.map((line, index) => (
          <div key={line.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Cam {index + 1}</span><span className="glass-money text-sky-300 font-bold">{lineM2(line).toFixed(2)} m²</span></div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-slate-400">EN (mm)<input className={inputClass + " mt-1"} type="number" {...lineMeasureProps(line, "widthMm", "mobile")} value={line.widthMm || ""} onChange={(e) => patchLine(line.id, { widthMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "widthMm", "mobile")}</label>
              <label className="text-[11px] text-slate-400">BOY (mm)<input className={inputClass + " mt-1"} type="number" {...lineMeasureProps(line, "heightMm", "mobile")} value={line.heightMm || ""} onChange={(e) => patchLine(line.id, { heightMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "heightMm", "mobile")}</label>
              <label className="text-[11px] text-slate-400">ADET<input className={inputClass + " mt-1"} type="number" {...lineMeasureProps(line, "quantity", "mobile")} value={line.quantity || ""} onChange={(e) => patchLine(line.id, { quantity: Number(e.target.value) || 0 })} />{lineMeasureError(line, "quantity", "mobile")}</label>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <select aria-label={"Cam rengi, " + (index+1) + ". satır"} className={inputClass} value={line.glassColor} onChange={(e) => patchLine(line.id, { glassColor: e.target.value })}>{(GLASS_COLORS.includes(line.glassColor) ? GLASS_COLORS : [line.glassColor, ...GLASS_COLORS]).map((color) => <option key={color}>{color}</option>)}</select>
              <select aria-label={"Cam özelliği, " + (index+1) + ". satır"} className={inputClass} value={line.glassFeature} onChange={(e) => patchLine(line.id, { glassFeature: e.target.value })}>{(GLASS_FEATURES.includes(line.glassFeature) ? GLASS_FEATURES : [line.glassFeature, ...GLASS_FEATURES]).map((feature) => <option key={feature}>{feature}</option>)}</select>
              <input aria-label={"Cephe veya not, " + (index+1) + ". satır"} className={inputClass} value={line.note} onChange={(e) => patchLine(line.id, { note: e.target.value })} placeholder="Cephe / not (opsiyonel)" />
              <input aria-label={"Delik, " + (index+1) + ". satır"} className={inputClass} value={line.holeNote} onChange={(e) => patchLine(line.id, { holeNote: e.target.value })} placeholder="Delik (opsiyonel)" />
            </div>
            <button type="button" className="text-xs font-bold text-rose-300" onClick={() => onChange({ ...order, lines: order.lines.filter((row) => row.id !== line.id) })}>Satırı sil</button>
          </div>
        ))}
      </div>
      <div className="glass-order-table-wrap overflow-x-auto">
        <table className="glass-order-table text-xs">
          <thead>
            <tr className="text-slate-400">
              <th>EN (mm)</th><th>BOY (mm)</th><th>ADET</th><th>M2</th><th>CAM RENGİ</th><th>CAM ÖZELLİK</th><th>CEPHE</th><th>DELİK</th><th></th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line, index) => (
              <tr key={line.id}>
                <td><input type="number" {...lineMeasureProps(line, "widthMm", "desktop")} value={line.widthMm || ""} onChange={(e) => patchLine(line.id, { widthMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "widthMm", "desktop")}</td>
                <td><input type="number" {...lineMeasureProps(line, "heightMm", "desktop")} value={line.heightMm || ""} onChange={(e) => patchLine(line.id, { heightMm: Number(e.target.value) || 0 })} />{lineMeasureError(line, "heightMm", "desktop")}</td>
                <td><input type="number" {...lineMeasureProps(line, "quantity", "desktop")} value={line.quantity || ""} onChange={(e) => patchLine(line.id, { quantity: Number(e.target.value) || 0 })} />{lineMeasureError(line, "quantity", "desktop")}</td>
                <td className="glass-money text-sky-300 font-bold">{lineM2(line).toFixed(2)}</td>
                <td><select aria-label={"Cam rengi, " + (index+1) + ". satır"} value={line.glassColor} onChange={(e) => patchLine(line.id, { glassColor: e.target.value })}>{(GLASS_COLORS.includes(line.glassColor) ? GLASS_COLORS : [line.glassColor, ...GLASS_COLORS]).map((color) => <option key={color}>{color}</option>)}</select></td>
                <td><select aria-label={"Cam özelliği, " + (index+1) + ". satır"} value={line.glassFeature} onChange={(e) => patchLine(line.id, { glassFeature: e.target.value })}>{(GLASS_FEATURES.includes(line.glassFeature) ? GLASS_FEATURES : [line.glassFeature, ...GLASS_FEATURES]).map((feature) => <option key={feature}>{feature}</option>)}</select></td>
                <td><input aria-label={"Cephe veya not, " + (index+1) + ". satır"} value={line.note} onChange={(e) => patchLine(line.id, { note: e.target.value })} placeholder="cephe" /></td>
                <td><input aria-label={"Delik, " + (index+1) + ". satır"} value={line.holeNote} onChange={(e) => patchLine(line.id, { holeNote: e.target.value })} placeholder="opsiyonel" /></td>
                <td><button type="button" className="text-rose-300" onClick={() => onChange({ ...order, lines: order.lines.filter((row) => row.id !== line.id) })} aria-label="Satırı sil"><Trash2 className="w-4 h-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onChange({ ...order, lines: [...order.lines, emptyGlassLine({ id: crypto.randomUUID(), glassColor: order.lines[0]?.glassColor, glassFeature: order.lines[0]?.glassFeature })] })} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white">+ Satır ekle</button>
        {linkedQuote && (
          <button type="button" onClick={() => fillFromQuote(linkedQuote, true)} className="rounded-xl bg-sky-500/20 border border-sky-500/30 px-3 py-2 text-xs font-bold text-sky-200">Ölçüleri Tekliften Doldur</button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">TOPLAM ADET</div><div className="glass-money font-black text-white">{cost.totalQty}</div></div>
        <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">TOPLAM M2</div><div className="glass-money font-black text-white">{cost.totalM2.toFixed(2)}</div></div>
        <label className="rounded-xl bg-slate-950 p-3 min-w-0 text-[11px] text-slate-500">Birim m² fiyat
          <input id="glass-unit-price" aria-invalid={reviewAttempt && !(cost.unitPrice>0)} className={inputClass + " mt-1"} type="number" value={order.unitPriceOverride ?? cost.unitPrice} onChange={(e) => {e.currentTarget.removeAttribute("aria-invalid"); onChange({ ...order, unitPriceOverride: e.target.value === "" ? null : Number(e.target.value) });}} />
        </label>
        <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">Camcıya ödenecek</div><div className="glass-money font-black text-amber-300">{formatTl(cost.payable)}</div></div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={order.vatEnabled} onChange={(e) => onChange({ ...order, vatEnabled: e.target.checked })} /> Cama KDV ekle (%{order.vatRate})</label>


        <span className="text-xs text-slate-400">Ödeme: {order.orderStatus === "draft" ? "Henüz borç oluşmadı" : GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]} • Net kâr {formatTl(profit.net)} • Marj %{profit.marginPct}</span>
      </div>
      <section className="glass-workflow" aria-label="Cam siparişini onayla ve gönder">
        <h3 className="text-base font-extrabold">Onay ve gönderim</h3>
        <section id="glass-measure-review" tabIndex={-1} className="ml-measure-review" data-approved={approved} data-invalid={reviewAttempt && !documentReady} aria-label="Üretim öncesi ölçü onayı">
          <strong>{approved ? "✓ Ölçüler bu oturumda onaylandı" : "Üretim öncesi ölçü onayı gerekli"}</strong>
          <p>Camcıya göndermeden önce en, boy, adet, renk, cam özelliği ve delikleri üretici teknik ölçüleri ile karşılaştırın. Tahmini değerler otomatik olarak doğru kabul edilmez.</p>
          <label><input type="checkbox" checked={approved} disabled={!measuresValid} onChange={e => onApprove(e.target.checked)} /> Bu siparişin tüm ölçülerini ve cam özelliklerini kontrol ettim, camcıya gönderilmesini onaylıyorum.</label>
          <p>Onay yalnızca bu oturum içindir; ölçü, sipariş veya bağlı teklif değişirse ve ekran yeniden açılırsa tekrar gerekir.</p>
        </section>
        <details className="glass-detail"><summary>Belge seçenekleri</summary><div className="glass-document-options">
          <label><input type="checkbox" checked={includeSupplierCost} onChange={e => onIncludeSupplierCost(e.target.checked)}/> Camcı maliyetini belgeye ekle</label>
          <label><input type="checkbox" checked={inkSaver} onChange={e => onInkSaver(e.target.checked)}/> Az mürekkepli belge</label>
        </div></details>
        {!documentReady && <p role="status" className="glass-document-warning">{measuresValid ? "Belge oluşturmak için üretim öncesi ölçüleri onaylayın." : order.lines.length ? "Belge oluşturmak için yukarıdaki kırmızı işaretli cam ölçülerini düzeltin." : "Belge oluşturmak için en az bir cam satırı ekleyin."}</p>}
        <div className="glass-share-actions">
          <button type="button" disabled={pdfBusy} onClick={() => requireReview(onSharePdf)} className="glass-share-primary inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-60">
            <Share2 className="w-4 h-4" /> {pdfBusy ? "PDF hazırlanıyor…" : pdfReady ? "Hazır PDF’yi paylaş" : "Camcı PDF’sini hazırla"}
          </button>
          <details className="glass-detail"><summary>Diğer belge işlemleri</summary><div className="flex flex-wrap gap-2 mt-2"><button type="button" disabled={pdfBusy} onClick={() => requireReview(onDownloadPdf)} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-60">
            <Download className="w-4 h-4" /> {pdfReady ? "Hazır PDF indir" : "PDF hazırla / indir"}
          </button>
          <button type="button" disabled={pdfBusy} onClick={() => requireReview(onPrint)} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-800 px-4 py-3 text-sm font-bold text-white">
            <Printer className="w-4 h-4" /> Yazdır
          </button>
          <a href={documentReady ? glassWhatsAppUrl(order, prices, companyName, workshop.supplierWhatsapp) : undefined} role="button" tabIndex={0} onClick={e=>{if(!documentReady){e.preventDefault();requireReview(()=>{});}}} onKeyDown={e=>{if(!documentReady&&(e.key==="Enter"||e.key===" ")){e.preventDefault();requireReview(()=>{});}}} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 px-4 py-3 text-sm font-bold text-emerald-300">
            <MessageCircle className="w-4 h-4" /> Camcıya WhatsApp
          </a></div></details>
        </div>
        {documentReady && <p role="status" className="text-xs text-sky-300">{pdfReady ? "PDF hazır. Paylaş’a dokunarak dosyayı gönderin veya İndir’i seçin." : "Telefon ve tablet için önce PDF’yi hazırlayın; hazır olduğunda paylaşın ya da indirin."}</p>}
        <div className="glass-order-confirmation">
          <strong className="text-sm">{order.orderStatus==="draft"?"Taslak kaydedildi · borç henüz oluşmadı":"Sipariş verildi · borç muhasebe özetinde"}</strong>
          <p className="text-xs text-slate-400">{order.orderStatus === "draft" ? "PDF paylaşımı borç oluşturmaz. Camcıya gerçekten sipariş verdiğinizde aşağıdaki düğmeyi kullanın." : "Sipariş kaydı ön muhasebe ve ana ekranla eşleşir. Ödemeleri Camcı Borç bölümünden takip edin."}</p>
          {order.orderStatus==="draft" && <button type="button" onClick={()=>requireReview(onMarkOrdered)} className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950">Cam siparişi verildi · {formatTl(cost.payable)}</button>}
          {order.orderStatus!=="draft" && <button type="button" onClick={onOpenDebt} className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950">Camcı Borç ve ödemeleri aç</button>}
          {order.orderStatus!=="draft" && <button type="button" onClick={onReturnDraft} className="text-xs font-bold text-rose-300">Yanlış işaretlendi / sipariş iptal edildi</button>}
        </div>
        <p className="text-[11px] text-slate-400">Müşteri adı, telefonu, adresi ve satış tutarı camcı belgesine eklenmez. WhatsApp metni Ayarlar’daki camcı numarasına açılır{workshop.supplierWhatsapp ? "." : " — numara yoksa sohbet seçilir."}</p>

      </section>
      <button type="button" onClick={onDelete} className="text-xs font-bold text-rose-300">Siparişi sil</button>
    </div>
  );
}
