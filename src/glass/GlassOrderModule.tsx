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
import { OutputModeToggle } from "../components/OutputModeToggle";
import type { OutputMode } from "../lib/site-output";
import { persistPhone } from "../lib/phone";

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

export function GlassOrderModule({ companyName, companyEmail, companyPhone, contactName, logoUrl, customers, quotes, prices, orders, payments, workshop, cloudHint, openOrderId, onOpenOrderConsumed, onPrices, onOrders, onPayments, showToast }: Props) {
  const liveOrders = orders.filter((row) => !row.isDeleted);
  const livePrices = prices.filter((row) => !row.isDeleted);
  const [view, setView] = useState<"orders" | "prices" | "debt">("orders");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [printId, setPrintId] = useState<string | null>(null);
  const [inkSaver, setInkSaver] = useState(workshop.pdfGlassWhite);
  const [includeSupplierCost, setIncludeSupplierCost] = useState(false);
  const [outputMode, setOutputMode] = useState<OutputMode>("customer");
  const hideOutputPrices = outputMode === "site";
  const [pdfBusy, setPdfBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const editing = liveOrders.find((row) => row.id === editingId) || null;
  const printOrder = liveOrders.find((row) => row.id === printId) || null;
  const payable = supplierPayableTotal(liveOrders, livePrices, payments);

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
    const next = { ...order, updatedAt: new Date().toISOString() };
    onOrders(orders.some((row) => row.id === next.id) ? orders.map((row) => row.id === next.id ? next : row) : [next, ...orders]);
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

  const printNow = (order: GlassOrder) => {
    setPrintId(order.id);
    document.body.classList.add("glass-print-mode");
    document.body.classList.toggle("glass-ink-saver", inkSaver);
    window.setTimeout(() => {
      window.print();
      document.body.classList.remove("glass-print-mode", "glass-ink-saver");
    }, 50);
  };

  const buildPdf = async (order: GlassOrder) => {
    const { generateGlassOrderPdf } = await import("../lib/glass-order-pdf");
    return generateGlassOrderPdf(order, {
      companyName,
      companyEmail,
      companyPhone,
      contactName,
      logoUrl,
      prices: livePrices,
      inkSaver,
      includeSupplierCost: hideOutputPrices ? false : includeSupplierCost,
    });
  };

  const downloadPdf = async (order: GlassOrder) => {
    setPdfBusy(true);
    try {
      const { downloadPdfFile } = await import("../lib/glass-order-pdf");
      const pdf = await buildPdf(order);
      downloadPdfFile(pdf.file);
      showToast("PDF indirildi.");
    } catch {
      printNow(order);
      showToast("PDF oluşturulamadı; yazdırma penceresi açıldı.");
    } finally {
      setPdfBusy(false);
    }
  };

  const sharePdf = async (order: GlassOrder) => {
    setPdfBusy(true);
    try {
      const pdf = await buildPdf(order);
      const shareData = {
        files: [pdf.file],
        title: `${companyName || "MARH-LAB"} ${order.orderCode} CAM SİPARİŞİ`,
        text: `${order.orderCode} cam siparişi PDF`,
      };
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [pdf.file] }) && typeof navigator.share === "function") {
        try {
          await navigator.share(shareData);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
          throw error;
        }
        return;
      }
      const { downloadPdfFile } = await import("../lib/glass-order-pdf");
      downloadPdfFile(pdf.file);
      showToast("PDF indirildi — WhatsApp'ta dosya olarak paylaşabilirsiniz.");
    } catch {
      showToast("PDF paylaşımı tamamlanamadı.");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 py-6 space-y-4">
      <div className="bg-slate-900/90 border border-sky-500/25 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">Cam siparişi ve camcı cari</div>
          <h2 className="text-lg font-bold text-white">Ölçü, m² maliyet ve borç takibi</h2>
          <p className="text-xs text-slate-400 mt-1">{cloudHint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setView("orders")} className={`rounded-xl px-3 py-2 text-xs font-bold ${view === "orders" ? "bg-sky-500 text-slate-950" : "bg-slate-800 text-slate-200"}`}>Siparişler</button>
          <button type="button" onClick={() => setView("prices")} className={`rounded-xl px-3 py-2 text-xs font-bold ${view === "prices" ? "bg-sky-500 text-slate-950" : "bg-slate-800 text-slate-200"}`}>m² Fiyat Listesi</button>
          <button type="button" onClick={() => setView("debt")} className={`rounded-xl px-3 py-2 text-xs font-bold ${view === "debt" ? "bg-sky-500 text-slate-950" : "bg-slate-800 text-slate-200"}`}>Camcı Borç</button>
          <button type="button" onClick={startNew} className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950"><Plus className="w-4 h-4" /> Yeni Cam Siparişi</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 min-w-0"><div className="text-[11px] font-bold uppercase text-slate-400">Açık camcı borcu</div><div className="glass-money text-xl font-black text-amber-300 mt-1">{formatTl(payable)}</div></div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 min-w-0"><div className="text-[11px] font-bold uppercase text-slate-400">Sipariş sayısı</div><div className="glass-money text-xl font-black text-white mt-1">{liveOrders.length}</div></div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 min-w-0"><div className="text-[11px] font-bold uppercase text-slate-400">Fiyat kalemi</div><div className="glass-money text-xl font-black text-white mt-1">{livePrices.length}</div></div>
      </div>

      {view === "prices" && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Camcı m² alış fiyatları</h3>
            <button type="button" onClick={() => onPrices([...prices, { id: crypto.randomUUID(), specKey: "", label: "Yeni cam", glassColor: "Şeffaf", glassFeature: "8mm Temperli", pricePerM2: 0, updatedAt: new Date().toISOString() }])} className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950">+ Fiyat ekle</button>
          </div>
          <div className="space-y-2">
            {livePrices.map((row) => (
              <div key={row.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input className={inputClass + " sm:col-span-4"} value={row.label} onChange={(e) => onPrices(prices.map((item) => item.id === row.id ? { ...item, label: e.target.value, updatedAt: new Date().toISOString() } : item))} />
                <select className={inputClass + " sm:col-span-2"} value={row.glassColor} onChange={(e) => onPrices(prices.map((item) => item.id === row.id ? { ...item, glassColor: e.target.value, updatedAt: new Date().toISOString() } : item))}>{GLASS_COLORS.map((color) => <option key={color}>{color}</option>)}</select>
                <select className={inputClass + " sm:col-span-3"} value={row.glassFeature} onChange={(e) => onPrices(prices.map((item) => item.id === row.id ? { ...item, glassFeature: e.target.value, updatedAt: new Date().toISOString() } : item))}>{GLASS_FEATURES.map((feature) => <option key={feature}>{feature}</option>)}</select>
                <input className={inputClass + " sm:col-span-2"} type="number" value={row.pricePerM2} onChange={(e) => onPrices(prices.map((item) => item.id === row.id ? { ...item, pricePerM2: Number(e.target.value) || 0, updatedAt: new Date().toISOString() } : item))} />
                <button type="button" className="sm:col-span-1 rounded-lg bg-rose-500/15 text-rose-300" onClick={() => onPrices(prices.map((item) => item.id === row.id ? { ...item, isDeleted: true, updatedAt: new Date().toISOString() } : item))} aria-label="Fiyatı sil"><Trash2 className="w-4 h-4 mx-auto" /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {view === "debt" && (
        <div className="space-y-3">
          {liveOrders.filter((order) => order.orderStatus !== "draft").length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">Sipariş verildi olarak işaretlenen cam işleri burada cari borç olarak görünür.</div>
          ) : liveOrders.filter((order) => order.orderStatus !== "draft").map((order) => {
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Cam maliyeti</div><div className="glass-money font-bold text-white">{compactTl(profit.cost)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Satış</div><div className="glass-money font-bold text-white">{compactTl(profit.sale)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Net kâr</div><div className="glass-money font-bold text-emerald-300">{compactTl(profit.net)}</div></div>
                  <div className="rounded-xl bg-slate-950 p-2 min-w-0"><div className="text-slate-500">Marj</div><div className="glass-money font-bold text-emerald-300">%{profit.marginPct.toLocaleString("tr-TR")}</div></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input className={inputClass + " max-w-[140px]"} type="number" placeholder="Ödeme ₺" value={editingId === order.id ? payAmount : ""} onFocus={() => setEditingId(order.id)} onChange={(e) => { setEditingId(order.id); setPayAmount(e.target.value); }} />
                  <button type="button" className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={() => {
                    const amount = Number(payAmount);
                    if (!(amount > 0)) { showToast("Ödeme tutarı girin."); return; }
                    onPayments([{ id: crypto.randomUUID(), orderId: order.id, amount, paidAt: new Date().toISOString().slice(0, 10), method: "Nakit", note: "", updatedAt: new Date().toISOString() }, ...payments]);
                    setPayAmount("");
                    showToast("Camcı ödemesi kaydedildi.");
                  }}>Ödeme kaydet</button>
                  <button type="button" className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white" onClick={() => { setView("orders"); setEditingId(order.id); }}>Siparişi aç</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === "orders" && !editing && (
        <div className="space-y-3">
          <input className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Sipariş kodu, müşteri veya proje ara" />
          {filtered.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">Henüz cam siparişi yok. Ölçüleri yapıştırarak hızlıca başlayın.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((order) => {
                const cost = calcGlassOrderCost(order, livePrices);
                const balance = orderBalance(order, livePrices, payments);
                return (
                  <button key={order.id} type="button" onClick={() => setEditingId(order.id)} className="text-left bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-sky-300">{order.orderCode}</div>
                        <div className="text-sm font-bold text-white truncate">{order.customerName || order.jobName || "Taslak sipariş"}</div>
                        <div className="text-[11px] text-slate-400 truncate">{order.projectTitle || order.quoteCode || "Proje bağlanmadı"}</div>
                      </div>
                      <div className="text-right min-w-0">
                        <div className="glass-money text-sm font-black text-white">{compactTl(cost.payable)}</div>
                        <div className="text-[11px] text-slate-400">{cost.totalM2.toFixed(2)} m² • {cost.totalQty} adet</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-200">{GLASS_ORDER_STATUS_LABELS[order.orderStatus]}</span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">{GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {view === "orders" && editing && (
        <OrderEditor
          order={editing}
          prices={livePrices}
          customers={customers}
          quotes={quotes}
          payments={payments}
          workshop={workshop}
          inkSaver={inkSaver}
          onInkSaver={setInkSaver}
          includeSupplierCost={hideOutputPrices ? false : includeSupplierCost}
          onIncludeSupplierCost={setIncludeSupplierCost}
          outputMode={outputMode}
          onOutputMode={setOutputMode}
          pdfBusy={pdfBusy}
          onSharePdf={() => sharePdf(editing)}
          onDownloadPdf={() => downloadPdf(editing)}
          onChange={saveOrder}
          showToast={showToast}
          onBack={() => setEditingId(null)}
          onPaste={() => setPasteOpen(true)}
          onDuplicate={() => {
            const copy = duplicateGlassOrder(editing, liveOrders);
            onOrders([copy, ...orders]);
            setEditingId(copy.id);
            showToast(copy.orderCode + " olarak çoğaltıldı.");
          }}
          onPrint={() => printNow(editing)}
          onDelete={() => { saveOrder({ ...editing, isDeleted: true }); setEditingId(null); showToast("Cam siparişi silindi."); }}
          companyName={companyName}
        />
      )}

      {pasteOpen && (
        <div className="no-print fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Toplu ölçü yapıştır</h3>
            <p className="text-xs text-slate-400">Her satıra `2794 822 2` veya `2794x822x2` yazın. Excel, not veya WhatsApp’tan kopyalayabilirsiniz.</p>
            <textarea className={inputClass + " min-h-[160px]"} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={"2794 822 2\n1500x900x1"} />
            <div className="flex justify-end gap-2">
              <button type="button" className="rounded-lg bg-slate-800 px-3 py-2 text-xs text-slate-300" onClick={() => setPasteOpen(false)}>Vazgeç</button>
              <button type="button" className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950" onClick={applyPaste}>Satırları ekle</button>
            </div>
          </div>
        </div>
      )}

      {printOrder && (
        <div className="glass-print-root">
          <article className="glass-print-sheet">
            <header className="glass-print-head">
              <div className="glass-print-brand">
                <b>{companyName || "MARH-LAB Software"}</b>
                {contactName ? <div>{contactName}</div> : null}
                {companyPhone ? <div>{companyPhone}</div> : null}
                {companyEmail ? <div>{companyEmail}</div> : null}
              </div>
              <div className="glass-print-title">
                <div>{hideOutputPrices ? "ŞANTİYE / ÜRETİM ÇIKTISI" : "CAM SİPARİŞİ"}</div>
                <span>{printOrder.createdAt ? new Date(printOrder.createdAt).toLocaleDateString("tr-TR") : ""}</span>
              </div>
              <div className="glass-print-logo">
                {logoUrl ? <img src={logoUrl} alt="" /> : <span>{(companyName || "ML").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("tr-TR")}</span>}
              </div>
            </header>
            <section className="glass-print-meta">
              <div>
                <h2>Müşteri Bilgileri</h2>
                <div><span>Ad Soyad</span><b>{printOrder.customerName || "—"}</b></div>
                <div><span>Telefon</span><b>{printOrder.customerPhone || "—"}</b></div>
                <div><span>Adres</span><b>{printOrder.customerAddress || "—"}</b></div>
              </div>
              <div>
                <h2>Proje Bilgileri</h2>
                <div><span>Proje Adı</span><b>{printOrder.projectTitle || printOrder.jobName || "—"}</b></div>
                <div><span>Sipariş Kodu</span><b>{printOrder.orderCode}</b></div>
                <div><span>Teslim Tarihi</span><b>{printOrder.deliveryDate ? printOrder.deliveryDate.split("-").reverse().join(".") : "—"}</b></div>
              </div>
            </section>
            <table className="glass-print-table">
              <thead>
                <tr><th colSpan={7} className="glass-print-banner">CAM ÖLÇÜLERİ</th></tr>
                <tr>
                  {["EN", "BOY", "ADET", "M2", "CAM RENGİ", "CAM", "DELİK"].map((h) => <th key={h}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {printOrder.lines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.widthMm}</td>
                    <td>{line.heightMm}</td>
                    <td>{line.quantity}</td>
                    <td>{lineM2(line).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td>{line.glassColor}</td>
                    <td>
                      <div>{line.glassFeature}</div>
                      {line.note ? <small>{line.note}</small> : null}
                    </td>
                    <td>{line.holeNote || ""}</td>
                  </tr>
                ))}
                <tr className="glass-print-total">
                  <td></td>
                  <td>TOPLAM</td>
                  <td>{summarizeGlassLines(printOrder.lines).totalQty} Adet</td>
                  <td>{summarizeGlassLines(printOrder.lines).totalM2.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²</td>
                  <td></td>
                  <td></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
            {printOrder.notes ? <div className="glass-print-note"><b>Sipariş Notu</b><div>{printOrder.notes}</div></div> : null}
            {!hideOutputPrices && includeSupplierCost ? <p className="glass-print-cost">Camcıya ödenecek: {formatTl(calcGlassOrderCost(printOrder, livePrices).payable)}</p> : null}
            <footer className="glass-print-foot">{companyName || "MARH-LAB Software"}</footer>
          </article>
        </div>
      )}
    </section>
  );
}

function OrderEditor({ order, prices, customers, quotes, payments, workshop, inkSaver, onInkSaver, includeSupplierCost, onIncludeSupplierCost, outputMode, onOutputMode, pdfBusy, onSharePdf, onDownloadPdf, onChange, onBack, onPaste, onDuplicate, onPrint, onDelete, companyName, showToast }: {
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
  outputMode: OutputMode;
  onOutputMode: (value: OutputMode) => void;
  pdfBusy: boolean;
  onSharePdf: () => void;
  onDownloadPdf: () => void;
  onChange: (order: GlassOrder) => void;
  onBack: () => void;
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
  const patchLine = (id: string, patch: Partial<GlassOrder["lines"][number]>) => onChange({ ...order, lines: order.lines.map((line) => line.id === id ? { ...line, ...patch } : line) });
  const linkedQuote = quotes.find((row) => String(row.id) === String(order.quoteId)) || null;
  const fillFromQuote = (quote: QuoteLike | null, force: boolean) => {
    if (!quote) { showToast("Önce bağlı teklifi seçin."); return; }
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
      showToast("Cam ölçüleri tekliften dolduruldu.");
    }
    onChange(filled);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="text-xs font-bold text-sky-300">← Sipariş listesi</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onPaste} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white">Toplu Ölçü Yapıştır</button>
          <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white"><Copy className="w-3.5 h-3.5" /> Çoğalt</button>
        </div>
      </div>
      <OutputModeToggle value={outputMode} onChange={(mode) => { onOutputMode(mode); if (mode === "site") onIncludeSupplierCost(false); }} />
      <div className="glass-share-actions">
        <button type="button" disabled={pdfBusy} onClick={onSharePdf} className="glass-share-primary inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-60">
          <Share2 className="w-4 h-4" /> {pdfBusy ? "PDF hazırlanıyor…" : "PDF Paylaş (WhatsApp)"}
        </button>
        <button type="button" disabled={pdfBusy} onClick={onDownloadPdf} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-60">
          <Download className="w-4 h-4" /> PDF İndir
        </button>
        <button type="button" onClick={onPrint} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-800 px-4 py-3 text-sm font-bold text-white">
          <Printer className="w-4 h-4" /> Yazdır
        </button>
        <a href={glassWhatsAppUrl(order, prices, companyName, workshop.supplierWhatsapp)} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 px-4 py-3 text-sm font-bold text-emerald-300">
          <MessageCircle className="w-4 h-4" /> WhatsApp Metin
        </a>
      </div>
      <p className="text-[11px] text-slate-400">Cam siparişi camcıya gider. Tekliften otomatik oluşan siparişte müşteri telefonu fişte durur; WhatsApp hedefi Ayarlar’daki camcı numarasıdır{workshop.supplierWhatsapp ? "." : " — numara yoksa sohbet seçilir."}</p>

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
        {linkedQuote && !glassLinesAreBlank(order.lines) && (
          <div className="flex items-end">
            <button type="button" onClick={() => fillFromQuote(linkedQuote, true)} className="w-full rounded-xl bg-sky-500/20 border border-sky-500/30 px-3 py-2 text-xs font-bold text-sky-200">Ölçüleri Tekliften Doldur</button>
          </div>
        )}
        <label className="text-[11px] text-slate-400">Teslim tarihi<input className={inputClass + " mt-1"} type="date" value={order.deliveryDate} onChange={(e) => onChange({ ...order, deliveryDate: e.target.value })} /></label>
        <label className="text-[11px] text-slate-400">Sipariş durumu
          <select className={inputClass + " mt-1"} value={order.orderStatus} onChange={(e) => onChange({ ...order, orderStatus: e.target.value as GlassOrderStatus })}>
            {Object.entries(GLASS_ORDER_STATUS_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-slate-400">Müşteri satış tutarı (₺)<input className={inputClass + " mt-1"} type="number" value={order.salePrice} onChange={(e) => onChange({ ...order, salePrice: Number(e.target.value) || 0 })} /></label>
      </div>

      <div className="glass-line-cards">
        {order.lines.map((line, index) => (
          <div key={line.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Cam {index + 1}</span><span className="glass-money text-sky-300 font-bold">{lineM2(line).toFixed(2)} m²</span></div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-slate-400">EN (mm)<input className={inputClass + " mt-1"} type="number" value={line.widthMm || ""} onChange={(e) => patchLine(line.id, { widthMm: Number(e.target.value) || 0 })} /></label>
              <label className="text-[11px] text-slate-400">BOY (mm)<input className={inputClass + " mt-1"} type="number" value={line.heightMm || ""} onChange={(e) => patchLine(line.id, { heightMm: Number(e.target.value) || 0 })} /></label>
              <label className="text-[11px] text-slate-400">ADET<input className={inputClass + " mt-1"} type="number" value={line.quantity || ""} onChange={(e) => patchLine(line.id, { quantity: Number(e.target.value) || 1 })} /></label>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <select className={inputClass} value={line.glassColor} onChange={(e) => patchLine(line.id, { glassColor: e.target.value })}>{GLASS_COLORS.map((color) => <option key={color}>{color}</option>)}</select>
              <select className={inputClass} value={line.glassFeature} onChange={(e) => patchLine(line.id, { glassFeature: e.target.value })}>{GLASS_FEATURES.map((feature) => <option key={feature}>{feature}</option>)}</select>
              <input className={inputClass} value={line.note} onChange={(e) => patchLine(line.id, { note: e.target.value })} placeholder="Cephe / not (opsiyonel)" />
              <input className={inputClass} value={line.holeNote} onChange={(e) => patchLine(line.id, { holeNote: e.target.value })} placeholder="Delik (opsiyonel)" />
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
            {order.lines.map((line) => (
              <tr key={line.id}>
                <td><input type="number" value={line.widthMm || ""} onChange={(e) => patchLine(line.id, { widthMm: Number(e.target.value) || 0 })} /></td>
                <td><input type="number" value={line.heightMm || ""} onChange={(e) => patchLine(line.id, { heightMm: Number(e.target.value) || 0 })} /></td>
                <td><input type="number" value={line.quantity || ""} onChange={(e) => patchLine(line.id, { quantity: Number(e.target.value) || 1 })} /></td>
                <td className="glass-money text-sky-300 font-bold">{lineM2(line).toFixed(2)}</td>
                <td><select value={line.glassColor} onChange={(e) => patchLine(line.id, { glassColor: e.target.value })}>{GLASS_COLORS.map((color) => <option key={color}>{color}</option>)}</select></td>
                <td><select value={line.glassFeature} onChange={(e) => patchLine(line.id, { glassFeature: e.target.value })}>{GLASS_FEATURES.map((feature) => <option key={feature}>{feature}</option>)}</select></td>
                <td><input value={line.note} onChange={(e) => patchLine(line.id, { note: e.target.value })} placeholder="cephe" /></td>
                <td><input value={line.holeNote} onChange={(e) => patchLine(line.id, { holeNote: e.target.value })} placeholder="opsiyonel" /></td>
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
          <input className={inputClass + " mt-1"} type="number" value={order.unitPriceOverride ?? cost.unitPrice} onChange={(e) => onChange({ ...order, unitPriceOverride: e.target.value === "" ? null : Number(e.target.value) })} />
        </label>
        <div className="rounded-xl bg-slate-950 p-3 min-w-0"><div className="text-[11px] text-slate-500">Camcıya ödenecek</div><div className="glass-money font-black text-amber-300">{formatTl(cost.payable)}</div></div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={order.vatEnabled} onChange={(e) => onChange({ ...order, vatEnabled: e.target.checked })} /> Cama KDV ekle (%{order.vatRate})</label>
        <label className="inline-flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={inkSaver} onChange={(e) => onInkSaver(e.target.checked)} /> PDF’te camları beyaz göster</label>
        {outputMode !== "site" && <label className="inline-flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={includeSupplierCost} onChange={(e) => onIncludeSupplierCost(e.target.checked)} /> PDF’te camcı maliyetini göster</label>}
        {outputMode !== "site" && <span className="text-xs text-slate-400">Ödeme: {GLASS_PAYMENT_STATUS_LABELS[balance.paymentStatus]} • Net kâr {formatTl(profit.net)} • Marj %{profit.marginPct}</span>}
      </div>
      <button type="button" onClick={onDelete} className="text-xs font-bold text-rose-300">Siparişi sil</button>
    </div>
  );
}
