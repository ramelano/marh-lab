// Admin panel: sales (billing, demo inbox, announcements), security (login history, alerts,
// session revoke), usage insights and legal settings. Data comes only from the admin edge function.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Ban, Bell, CalendarClock, Check, CheckCircle2, CircleDollarSign, Download, FileSpreadsheet, Inbox, KeyRound, Layers, Package, Pencil, LogOut, Megaphone, MessageCircle, Palette, Phone, Plus, RefreshCw, Scale, Send, ShieldAlert, ShieldCheck, Trash2, TrendingUp, UserPlus, Wallet, X } from "lucide-react";
import { adminApi, type Announcement, type Branding, type ConsentRow, type DemoRequest, type Insights } from "../lib/admin-api";
import { formatTry, nextPaymentDraft, paymentStatus, reminderMessage, STATUS_LABELS, summarizeBilling, todayIso, whatsappUrl, type Payment, type Subscription } from "../lib/billing";
import { countThisWeek, growthByMonth, healthScore, inactiveFirms, lastDays, lastWeeks, lastWeeksFromDays, moduleName, HEALTH_MODULES } from "../lib/health";
import { detectSuspicious, loginEventLabel, type LoginEvent, type SecurityAlert } from "../lib/login-security";
import { buildXlsx, downloadBytes, toCsv, XLSX_MIME } from "../lib/xlsx";
import { DEMO_STATUS_LABELS } from "../lib/demo-request";
import { expiryStatus } from "../lib/admin-firms";
import { ACCENT_PRESETS, DEFAULT_ACCENT_ID, normalizeHexColor } from "../lib/brand";
import { DEFAULT_PACKAGES, FEATURE_KEYS, FEATURE_LABELS, effectiveFinance, planIdFromName, priceText, type PlanFeatures, type PlanPackage } from "../lib/plans";
import type { TenantFeatures } from "../lib/admin-api";
import { LEGAL_DEFAULTS, LEGAL_PLACEHOLDERS, LOGIN_LOG_RETENTION_DAYS, TERMS_VERSION, type LegalInfo } from "../config/legal";
import "./admin-extras.css";

export type ExtrasFirm = { id: string; username: string; companyName: string; ownerName?: string; phone?: string; isActive?: boolean; expiresAt?: string; plan?: string; hasLogin?: boolean };
type Toast = (message: string) => void;
export const PREFILL_FIRM_EVENT = "marhlab:admin-prefill-firm";
export type PrefillFirmDetail = { companyName: string; ownerName: string; phone: string; demoId: string };
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const errText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const dt = (value?: string | null) => (value ? new Date(value).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : "—");
const d = (value?: string | null) => (value ? new Date(String(value).length === 10 ? value + "T12:00:00" : value).toLocaleDateString("tr-TR") : "—");

function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await load()); } catch (e) { setError(errText(e)); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, loading, error, reload };
}

function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div className="ax-skeleton" aria-busy="true" aria-label="Yükleniyor">{Array.from({ length: rows }, (_, i) => <span key={i} />)}</div>;
}
function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="ax-error" role="alert"><AlertTriangle size={16} /><span>{message}</span><button className="admin-ghost" onClick={onRetry}><RefreshCw size={14} />Tekrar dene</button></div>;
}
function Empty({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return <div className="ax-empty"><span className="ax-empty-ic">{icon}</span><b>{title}</b><p>{text}</p>{action}</div>;
}
function Stat({ icon, label, value, note, tone = "blue" }: { icon: React.ReactNode; label: string; value: React.ReactNode; note?: string; tone?: string }) {
  return <div className={"ax-stat tone-" + tone}><span className="ax-stat-ic">{icon}</span><small>{label}</small><b>{value}</b>{note && <em>{note}</em>}</div>;
}
function Bars({ data, label, highlightLast = true, format = (n: number) => String(n) }: { data: { key: string; value: number; label: string }[]; label: string; highlightLast?: boolean; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div className="ax-bars" role="img" aria-label={label + ": " + data.map((item) => item.label + " " + format(item.value)).join(", ")}>
      {data.map((item, i) => (
        <div key={item.key} className={"ax-bar" + (highlightLast && i === data.length - 1 ? " is-now" : "")} title={item.label + ": " + format(item.value)}>
          <span style={{ height: Math.max(4, Math.round((item.value / max) * 100)) + "%" }} />
          <small>{item.label}</small>
        </div>
      ))}
    </div>
  );
}
function HealthBadge({ score, level, label }: { score: number; level: string; label: string }) {
  return <span className={"ax-health is-" + level} title={"Sağlık puanı " + score + "/100"}><i style={{ width: score + "%" }} />{score} · {label}</span>;
}
function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return <div className="admin-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className={"admin-confirm ax-modal" + (wide ? " is-wide" : "")} role="dialog" aria-modal="true" aria-label={title}><header className="ax-modal-head"><h3>{title}</h3><button className="icon-ghost" onClick={onClose} aria-label="Kapat"><X size={16} /></button></header>{children}</section></div>;
}

// ------------------------------------------------------------------ overview
export function OverviewExtras({ firms, onOpenFirm, navigate, lastLoginFallback, criticalCount, connectionIssue }: { firms: ExtrasFirm[]; onOpenFirm: (firm: ExtrasFirm) => void; navigate: (section: string) => void; lastLoginFallback: (firm: ExtrasFirm) => string | null; criticalCount: number; connectionIssue: boolean }) {
  const insights = useLoad(() => adminApi.insights());
  const demos = useLoad(() => adminApi.demos());
  const active = firms.filter(f => f.isActive !== false);
  const expiring = active.map(firm => ({ firm, expiry: expiryStatus(firm.expiresAt) })).filter(({ expiry }) => expiry.state === "soon" || expiry.state === "expired");
  const openDemos = demos.data?.filter(d => d.status === "new" || d.status === "contacted");
  const rows = active.map(firm => {
    const tenant = insights.data?.tenants[firm.id];
    const lastLoginAt = tenant?.last_login_at || lastLoginFallback(firm);
    return { firm, lastLoginAt, health: healthScore({ lastLoginAt, quotesThisWeek: countThisWeek(tenant?.quotes_by_day || {}), modules: tenant?.modules || [] }) };
  });
  const stale = inactiveFirms(rows, 7);
  const attention = [
    { label: "Üyelik yenilemeleri", value: expiring.length, detail: "Süresi biten veya 30 gün içinde bitecek aktif firmalar.", target: "sales-billing" },
    { label: "Açık demo talepleri", value: openDemos?.length ?? "—", detail: demos.error ? "Demo verisi alınamadı." : "Yeni veya iletişim kurulmuş talepler.", target: "sales-demos" },
    { label: "7+ gündür girmeyen firmalar", value: insights.error ? "—" : stale.length, detail: insights.error ? "Kullanım verisi alınamadı." : "Son giriş ve kullanım takibi.", target: "security-logins" },
    { label: "Sistem bağlantısı", value: connectionIssue ? "Kontrol" : "Hazır", detail: connectionIssue ? "Bağlantı ve denetim durumunu inceleyin." : "Kayıtlı bağlantı uyarısı yok.", target: "health" },
  ];
  return <>
    <section className="ax-stats" aria-label="Yönetim özeti">
      <Stat icon={<CheckCircle2 size={16} />} label="Aktif firmalar" value={active.length} note={firms.length + " toplam firma"} tone="emerald"/>
      <Stat icon={<CalendarClock size={16} />} label="Üyelik yenilemeleri" value={expiring.length} note="Biten / 30 gün içinde" tone={expiring.length ? "amber" : "blue"}/>
      <Stat icon={<Inbox size={16} />} label="Açık demo talepleri" value={openDemos?.length ?? "—"} note={demos.error ? "Yüklenemedi" : demos.loading ? "Yükleniyor" : "Takipte"} tone="blue"/>
      <Stat icon={<ShieldAlert size={16}/>} label="Önemli denetim işlemleri" value={criticalCount} note={connectionIssue ? "Bağlantı kontrol edilmeli" : "Silme / çıkarma kaydı"} tone={connectionIssue ? "amber" : "blue"}/>
    </section>
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>İlgilenilmesi gerekenler</h2><p>Ayrıntılar ilgili çalışma alanında.</p></div></div>
      <ul className="ax-list">{attention.map(item => <li key={item.target}><button type="button" className="ax-list-main" onClick={() => navigate(item.target)}><b>{item.label}</b><small>{item.detail}</small></button><strong>{item.value}</strong><button type="button" className="admin-ghost" onClick={() => navigate(item.target)} aria-label={item.label + " – aç"}>Aç</button></li>)}</ul>
      {demos.error && <ErrorBox message={demos.error} onRetry={demos.reload}/>}
      {insights.error && <ErrorBox message={insights.error} onRetry={insights.reload}/>}
    </section>
    {!insights.error && stale.length > 0 && <section className="admin-card"><div className="admin-card-head"><div><h2>Kullanım desteği gerekebilecek firmalar</h2><p>Son 7 günde giriş yapmayan firmalar.</p></div><button className="admin-text-button" onClick={() => navigate("security-logins")}>Girişler</button></div>
      <ul className="ax-list">{stale.slice(0, 5).map(({firm, health}) => <li key={firm.id}><button className="ax-list-main" onClick={() => onOpenFirm(firm)}><b>{firm.companyName}</b><small>{health.daysSinceLogin === null ? "Henüz giriş yok" : health.daysSinceLogin + " gündür giriş yok"}</small></button><HealthBadge {...health}/>{firm.phone && <a className="icon-ghost" href={whatsappUrl(firm.phone, "Merhaba " + firm.companyName + ", MARH-LAB tarafında yardımcı olabileceğimiz bir konu var mı? Kısa bir kullanım desteği için her zaman buradayız.")} target="_blank" rel="noreferrer" title="WhatsApp’tan yaz" aria-label={firm.companyName + " firmasına WhatsApp’tan yaz"}><MessageCircle size={15}/></a>}</li>)}</ul>
    </section>}
  </>;
}

function GrowthInsights() {
  const insights = useLoad(() => adminApi.insights());
  const growth = growthByMonth(insights.data?.global.tenant_created || [], 6);
  const weekly = lastWeeks(insights.data?.global.quotes_by_week || {}, 12);
  return <section className="admin-card"><div className="admin-card-head"><div><h2>Firma sayısı ve teklif hacmi</h2><p>Son 6 ay toplam firma · son 12 hafta tüm firmaların teklifleri.</p></div></div>
    {insights.loading ? <Skeleton rows={4}/> : insights.error ? <ErrorBox message={insights.error} onRetry={insights.reload}/> : <><Bars label="Toplam firma (ay)" data={growth.map(g => ({key:g.month,value:g.total,label:g.month.slice(5)+"/"+g.month.slice(2,4)}))}/><Bars label="Haftalık teklif" data={weekly.map(w => ({key:w.week,value:w.count,label:w.week.slice(8,10)+"."+w.week.slice(5,7)}))}/></>}
    </section>;
}

// ------------------------------------------------------------------ billing
export function BillingSection({ firms, showToast, serviceName }: { firms: ExtrasFirm[]; showToast: Toast; serviceName: string }) {
  const billing = useLoad(() => adminApi.billing());
  const [subEdit, setSubEdit] = useState<Subscription | null>(null);
  const [payEdit, setPayEdit] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [billingTab, setBillingTab] = useState("subscriptions");
  const today = todayIso();
  const subs = billing.data?.subscriptions || [];
  const payments = billing.data?.payments || [];
  const active = firms.filter((f) => f.isActive !== false);
  const summary = summarizeBilling(subs, payments, active.map((f) => f.id), today);
  const firmById = new Map(firms.map((f) => [f.id, f]));
  const save = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); showToast(ok); await billing.reload(); return true; } catch (e) { showToast("Kaydedilemedi: " + errText(e)); return false; } finally { setBusy(false); } };
  const expiring = firms.map((f) => ({ f, s: expiryStatus(f.expiresAt) })).filter(({ s }) => s.state === "soon" || s.state === "expired");
  if (billing.loading && !billing.data) return <section className="admin-card"><Skeleton rows={5} /></section>;
  if (billing.error && !billing.data) return <section className="admin-card"><ErrorBox message={billing.error} onRetry={billing.reload} /></section>;
  return (
    <>
      <section className="ax-stats">
        <Stat icon={<TrendingUp size={16} />} label="MRR" value={formatTry(summary.mrr)} note={summary.payingFirms + " ücretli aktif firma"} tone="emerald" />
        <Stat icon={<CheckCircle2 size={16} />} label={"Ödenen (" + summary.month + ")"} value={formatTry(summary.paidThisMonth.amount)} note={summary.paidThisMonth.count + " ödeme"} tone="blue" />
        <Stat icon={<CalendarClock size={16} />} label="Bu ay bekleyen" value={formatTry(summary.dueThisMonth.amount)} note={summary.dueThisMonth.count + " kayıt" + (summary.missingThisMonth.length ? " · " + summary.missingThisMonth.length + " firmaya kayıt açılmadı" : "")} tone="violet" />
        <Stat icon={<AlertTriangle size={16} />} label="Gecikmiş" value={formatTry(summary.overdue.amount)} note={summary.overdue.count + " kayıt"} tone={summary.overdue.count ? "rose" : "amber"} />
      </section>
      <div className="admin-section-tabs" role="group" aria-label="Abonelik bölümleri">{[["subscriptions","Abonelikler"],["renewals","Yenilemeler"],["payments","Ödeme geçmişi"],["growth","Büyüme"]].map(([id,label]) => <button key={id} type="button" aria-pressed={billingTab === id} onClick={() => setBillingTab(id)}>{label}</button>)}</div>
      {billingTab === "subscriptions" && <section className="admin-card">
        <div className="admin-card-head"><div><div className="admin-eyebrow">ABONELİK</div><h2>Firmalar ve ödemeler</h2><p>Paket ve aylık ücret firma başına tutulur. "Ödeme ekle" bir sonraki dönemi hazır doldurur.</p></div><button className="admin-ghost" onClick={billing.reload} disabled={billing.loading}><RefreshCw size={14} className={billing.loading ? "refresh-icon-spinning" : ""} />Yenile</button></div>
        {!firms.length ? <Empty icon={<Wallet size={20} />} title="Henüz firma yok" text="Firma açtığınızda abonelik ve ödemeleri buradan takip edebilirsiniz." /> : (
          <div className="ax-table-wrap" role="region" aria-label="Abonelik ve ödeme tablosu" tabIndex={0}><table className="ax-table">
            <thead><tr><th>Firma</th><th>Paket / ücret</th><th>Bu ay</th><th>Son ödeme</th><th aria-label="İşlemler" /></tr></thead>
            <tbody>{firms.map((firm) => {
              const sub = subs.find((s) => s.tenant_id === firm.id);
              const mine = payments.filter((p) => p.tenant_id === firm.id);
              const current = mine.find((p) => p.period.slice(0, 7) === today.slice(0, 7)) || mine.find((p) => paymentStatus(p, today) === "overdue");
              const status = current ? paymentStatus(current, today) : null;
              const lastPaid = mine.filter((p) => p.paid_at).sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)))[0];
              const remind = current && (status === "overdue" || status === "due_soon") ? reminderMessage({ kind: status === "overdue" ? "overdue" : "due_soon", companyName: firm.companyName, amount: current.amount, dueDate: current.due_date, serviceName }) : null;
              const cloud = isUuid(firm.id);
              return <tr key={firm.id}>
                <td data-label="Firma"><b>{firm.companyName}</b><small>{firm.username}{firm.isActive === false ? " · pasif" : ""}</small></td>
                <td data-label="Paket">{sub ? <><b>{sub.package || "Paket"}</b><small>{formatTry(sub.monthly_fee)}/ay · her ayın {sub.billing_day}. günü</small></> : <small className="ax-muted">Tanımlanmadı</small>}</td>
                <td data-label="Bu ay">{current ? <span className={"ax-pill is-" + status}>{STATUS_LABELS[status!]} · {formatTry(current.amount)}</span> : <small className="ax-muted">Kayıt yok</small>}{current && !current.paid_at && <small>Vade {d(current.due_date)}</small>}</td>
                <td data-label="Son ödeme">{lastPaid ? <><b>{formatTry(lastPaid.amount)}</b><small>{d(lastPaid.paid_at)}</small></> : <small className="ax-muted">—</small>}</td>
                <td className="ax-actions">
                  <button className="admin-ghost" disabled={!cloud} onClick={() => setSubEdit(sub || { tenant_id: firm.id, package: firm.plan || "", monthly_fee: 0, billing_day: 1, note: "" })}>Abonelik</button>
                  <button className="admin-ghost" disabled={!cloud} onClick={() => setPayEdit(sub ? nextPaymentDraft(sub, payments, today) : { tenant_id: firm.id, period: today.slice(0, 7) + "-01", amount: 0, due_date: today, paid_at: null, method: "", note: "" })}><Plus size={14} />Ödeme</button>
                  {current && !current.paid_at && <button className="admin-primary" disabled={busy} onClick={() => void save(() => adminApi.savePayment({ ...current, paid_at: today }), firm.companyName + " ödemesi alındı olarak işaretlendi.")}><Check size={14} />Ödendi</button>}
                  {remind && <a className="admin-ghost ax-wa" href={whatsappUrl(firm.phone, remind)} target="_blank" rel="noreferrer"><MessageCircle size={14} />Hatırlat</a>}
                </td>
              </tr>;
            })}</tbody>
          </table></div>
        )}
      </section>}
      {billingTab === "renewals" && <section className="admin-card">
          <div className="admin-card-head"><div><div className="admin-eyebrow">YENİLEME</div><h2>Süresi dolan / yaklaşan üyelikler</h2><p>Hazır WhatsApp hatırlatma metniyle.</p></div></div>
          {!expiring.length ? <Empty icon={<CheckCircle2 size={20} />} title="Yaklaşan yenileme yok" text="30 gün içinde süresi dolan firma bulunmuyor." /> : <ul className="ax-list">{expiring.map(({ f, s }) => (
            <li key={f.id}><div className="ax-list-main"><b>{f.companyName}</b><small>{s.label}</small></div><a className="admin-ghost ax-wa" href={whatsappUrl(f.phone, reminderMessage({ kind: s.state === "expired" ? "expired" : "expiring", companyName: f.companyName, expiresAt: f.expiresAt, serviceName }))} target="_blank" rel="noreferrer"><MessageCircle size={14} />Hatırlat</a></li>
          ))}</ul>}
        </section>}
        {billingTab === "payments" && <section className="admin-card">
          <div className="admin-card-head"><div><div className="admin-eyebrow">GEÇMİŞ</div><h2>Son ödeme kayıtları</h2></div></div>
          {!payments.length ? <Empty icon={<CircleDollarSign size={20} />} title="Ödeme kaydı yok" text="Firmanın satırındaki “Ödeme” ile ilk kaydı ekleyin." /> : <ul className="ax-list">{payments.slice(0, 12).map((p) => (
            <li key={p.id}><div className="ax-list-main"><b>{firmById.get(p.tenant_id)?.companyName || "Firma"} · {formatTry(p.amount)}</b><small>{p.period.slice(0, 7)} · vade {d(p.due_date)}{p.paid_at ? " · ödendi " + d(p.paid_at) : ""}{p.method ? " · " + p.method : ""}</small></div><span className={"ax-pill is-" + paymentStatus(p, today)}>{STATUS_LABELS[paymentStatus(p, today)]}</span><button className="icon-ghost" onClick={() => setPayEdit(p)} aria-label="Düzenle" title="Düzenle"><Wallet size={14} /></button></li>
          ))}</ul>}
        </section>}
      {billingTab === "growth" && <GrowthInsights/>}
      {subEdit && <SubscriptionDialog sub={subEdit} firm={firmById.get(subEdit.tenant_id)} busy={busy} onClose={() => setSubEdit(null)} onSave={async (next) => { if (await save(() => adminApi.saveSubscription(next), "Abonelik kaydedildi.")) setSubEdit(null); }} />}
      {payEdit && <PaymentDialog payment={payEdit} firm={firmById.get(payEdit.tenant_id)} busy={busy} onClose={() => setPayEdit(null)} onDelete={payEdit.id ? async () => { if (await save(() => adminApi.deletePayment(payEdit.id!), "Ödeme kaydı silindi.")) setPayEdit(null); } : undefined} onSave={async (next) => { if (await save(() => adminApi.savePayment(next), "Ödeme kaydedildi.")) setPayEdit(null); }} />}
    </>
  );
}

function SubscriptionDialog({ sub, firm, busy, onClose, onSave }: { sub: Subscription; firm?: ExtrasFirm; busy: boolean; onClose: () => void; onSave: (s: Subscription) => void }) {
  const [form, setForm] = useState({ ...sub, monthly_fee: String(sub.monthly_fee ?? 0), billing_day: String(sub.billing_day ?? 1) });
  const fee = Number(String(form.monthly_fee).replace(",", "."));
  const day = Number(form.billing_day);
  const invalid = !(fee >= 0) || !(day >= 1 && day <= 28);
  return <Modal title={(firm?.companyName || "Firma") + " · abonelik"} onClose={onClose}>
    <div className="ax-form">
      <label>Paket adı<input value={form.package} maxLength={80} onChange={(e) => setForm({ ...form, package: e.target.value })} placeholder="Ör. Pro (aylık)" /></label>
      <label>Aylık ücret (TL)<input inputMode="decimal" value={form.monthly_fee} onChange={(e) => setForm({ ...form, monthly_fee: e.target.value })} /></label>
      <label>Ödeme günü (1-28)<input inputMode="numeric" value={form.billing_day} onChange={(e) => setForm({ ...form, billing_day: e.target.value })} /></label>
      <label className="ax-span">Not<textarea rows={2} maxLength={500} value={form.note || ""} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
      {invalid && <small className="admin-field-error ax-span">Ücret 0 veya üzeri, ödeme günü 1-28 arasında olmalı.</small>}
    </div>
    <div className="admin-form-actions"><button className="admin-ghost" onClick={onClose}>Vazgeç</button><button className="admin-primary" disabled={busy || invalid} onClick={() => onSave({ ...sub, package: form.package.trim(), monthly_fee: fee, billing_day: day, note: form.note || "" })}><Check size={14} />Kaydet</button></div>
  </Modal>;
}

function PaymentDialog({ payment, firm, busy, onClose, onSave, onDelete }: { payment: Payment; firm?: ExtrasFirm; busy: boolean; onClose: () => void; onSave: (p: Payment) => void; onDelete?: () => void }) {
  const [form, setForm] = useState({ ...payment, amount: String(payment.amount ?? 0), paid_at: payment.paid_at || "" });
  const amount = Number(String(form.amount).replace(",", "."));
  const invalid = !(amount >= 0) || !/^\d{4}-\d{2}/.test(form.period) || !/^\d{4}-\d{2}-\d{2}$/.test(form.due_date);
  return <Modal title={(firm?.companyName || "Firma") + " · ödeme"} onClose={onClose}>
    <div className="ax-form">
      <label>Dönem (ay)<input type="month" value={form.period.slice(0, 7)} onChange={(e) => setForm({ ...form, period: e.target.value + "-01" })} /></label>
      <label>Tutar (TL)<input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
      <label>Vade tarihi<input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></label>
      <label>Ödeme tarihi<input type="date" value={form.paid_at} onChange={(e) => setForm({ ...form, paid_at: e.target.value })} /><small className="admin-field-note">Boşsa “bekliyor” sayılır.</small></label>
      <label>Yöntem<input value={form.method || ""} maxLength={40} placeholder="Havale / EFT, nakit…" onChange={(e) => setForm({ ...form, method: e.target.value })} /></label>
      <label>Not<input value={form.note || ""} maxLength={500} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
    </div>
    <div className="admin-form-actions">{onDelete && <button className="admin-danger" disabled={busy} onClick={onDelete}><Trash2 size={14} />Sil</button>}<button className="admin-ghost" onClick={onClose}>Vazgeç</button><button className="admin-primary" disabled={busy || invalid} onClick={() => onSave({ ...payment, period: form.period, amount, due_date: form.due_date, paid_at: form.paid_at || null, method: form.method || "", note: form.note || "" })}><Check size={14} />Kaydet</button></div>
  </Modal>;
}

// ------------------------------------------------------------------ demo inbox
export function DemoSection({ firms, showToast }: { firms: ExtrasFirm[]; showToast: Toast }) {
  const demos = useLoad(() => adminApi.demos());
  const [filter, setFilter] = useState<"all" | DemoRequest["status"]>("all");
  const list = (demos.data || []).filter((row) => filter === "all" || row.status === filter);
  const count = (status: string) => (demos.data || []).filter((row) => status === "all" || row.status === status).length;
  const update = async (row: DemoRequest, status: DemoRequest["status"]) => {
    demos.setData((current) => (current || []).map((item) => item.id === row.id ? { ...item, status } : item));
    try { await adminApi.updateDemo(row.id, status); showToast(row.company + ": " + DEMO_STATUS_LABELS[status]); } catch (e) { showToast("Güncellenemedi: " + errText(e)); void demos.reload(); }
  };
  const openFirm = (row: DemoRequest) => {
    window.dispatchEvent(new CustomEvent<PrefillFirmDetail>(PREFILL_FIRM_EVENT, { detail: { companyName: row.company, ownerName: row.name, phone: row.phone, demoId: row.id } }));
  };
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><div className="admin-eyebrow">SATIŞ</div><h2>Demo talepleri</h2><p>Ana sayfadaki “Demo İste” formundan gelir. “Firma aç” yeni firma formunu doldurur.</p></div><button className="admin-ghost" onClick={demos.reload} disabled={demos.loading}><RefreshCw size={14} className={demos.loading ? "refresh-icon-spinning" : ""} />Yenile</button></div>
      <div className="admin-filter-chips" role="group" aria-label="Duruma göre süz">{(["all", "new", "contacted", "converted", "dropped"] as const).map((key) => <button key={key} className={"admin-chip" + (filter === key ? " active" : "")} aria-pressed={filter === key} onClick={() => setFilter(key)}>{key === "all" ? "Tümü" : DEMO_STATUS_LABELS[key]} <b>{count(key)}</b></button>)}</div>
      {demos.loading && !demos.data ? <Skeleton rows={4} /> : demos.error ? <ErrorBox message={demos.error} onRetry={demos.reload} /> : !list.length ? <Empty icon={<Inbox size={20} />} title={filter === "all" ? "Henüz demo talebi yok" : "Bu durumda talep yok"} text="Ana sayfadaki form doldurulduğunda talepler burada görünür." /> : (
        <div className="ax-cards">{list.map((row) => {
          const converted = firms.some((f) => f.companyName.toLocaleLowerCase("tr") === row.company.toLocaleLowerCase("tr"));
          return <article key={row.id} className={"ax-card is-" + row.status}>
            <header><b>{row.company}</b><span className={"ax-pill is-demo-" + row.status}>{DEMO_STATUS_LABELS[row.status]}</span></header>
            <p className="ax-card-meta">{row.name} · <a href={"tel:" + row.phone.replace(/\s/g, "")}>{row.phone}</a> · {dt(row.created_at)}</p>
            {row.note && <p className="ax-card-note">“{row.note}”</p>}
            <footer>
              <select aria-label="Durum" value={row.status} onChange={(e) => void update(row, e.target.value as DemoRequest["status"])}>{Object.entries(DEMO_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <a className="admin-ghost" href={"tel:" + row.phone.replace(/\s/g, "")}><Phone size={14} />Ara</a>
              <a className="admin-ghost ax-wa" href={whatsappUrl(row.phone, "Merhaba " + row.name + ", MARH-LAB demo talebiniz için yazıyorum. Size uygun bir gün ve saat var mı?")} target="_blank" rel="noreferrer"><MessageCircle size={14} />WhatsApp</a>
              <button className="admin-primary" onClick={() => openFirm(row)} disabled={row.status === "converted" && converted}><UserPlus size={14} />Firma aç</button>
            </footer>
          </article>;
        })}</div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ announcements
export function AnnouncementsSection({ firms, showToast }: { firms: ExtrasFirm[]; showToast: Toast }) {
  const list = useLoad(() => adminApi.announcements());
  const [form, setForm] = useState({ title: "", body: "", level: "info", targetAll: true, tenantIds: [] as string[], expires: "" });
  const [busy, setBusy] = useState(false);
  const cloudFirms = firms.filter((f) => isUuid(f.id));
  const nameOf = (id: string) => firms.find((f) => f.id === id)?.companyName || "Firma";
  const valid = form.title.trim() && form.body.trim() && (form.targetAll || form.tenantIds.length);
  const send = async () => {
    setBusy(true);
    try {
      const created = await adminApi.createAnnouncement({ title: form.title.trim(), body: form.body.trim(), level: form.level, target_all: form.targetAll, tenant_ids: form.tenantIds, ...(form.expires ? { expires_at: form.expires } : {}) });
      list.setData((current) => [created, ...(current || [])]);
      setForm({ title: "", body: "", level: "info", targetAll: true, tenantIds: [], expires: "" });
      showToast("Duyuru gönderildi.");
    } catch (e) { showToast("Gönderilemedi: " + errText(e)); } finally { setBusy(false); }
  };
  const toggle = async (row: Announcement) => {
    list.setData((current) => (current || []).map((item) => item.id === row.id ? { ...item, is_active: !row.is_active } : item));
    try { await adminApi.setAnnouncementActive(row.id, !row.is_active); } catch (e) { showToast("Güncellenemedi: " + errText(e)); void list.reload(); }
  };
  return (
    <section className="dashboard-grid ax-grid-2 ax-ann-grid">
      <div className="admin-card">
        <div className="admin-card-head"><div><div className="admin-eyebrow">YENİ DUYURU</div><h2>Firmalara uygulama içi mesaj</h2><p>Firma ana sayfasında kart olarak görünür; firma kapatabilir.</p></div></div>
        <div className="ax-form">
          <label className="ax-span">Başlık<input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ör. Yeni PDF şablonu yayında" /></label>
          <label className="ax-span">Mesaj<textarea rows={4} maxLength={2000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
          <label>Tür<select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}><option value="info">Bilgi</option><option value="success">Yenilik</option><option value="warning">Uyarı</option></select></label>
          <label>Bitiş (isteğe bağlı)<input type="date" value={form.expires} onChange={(e) => setForm({ ...form, expires: e.target.value })} /></label>
          <fieldset className="ax-span ax-targets"><legend>Alıcılar</legend>
            <label className="ax-radio"><input type="radio" checked={form.targetAll} onChange={() => setForm({ ...form, targetAll: true })} />Tüm firmalar</label>
            <label className="ax-radio"><input type="radio" checked={!form.targetAll} onChange={() => setForm({ ...form, targetAll: false })} />Seçili firmalar</label>
            {!form.targetAll && <div className="ax-target-list">{cloudFirms.map((f) => <label key={f.id} className="ax-check"><input type="checkbox" checked={form.tenantIds.includes(f.id)} onChange={(e) => setForm({ ...form, tenantIds: e.target.checked ? [...form.tenantIds, f.id] : form.tenantIds.filter((id) => id !== f.id) })} />{f.companyName}</label>)}{!cloudFirms.length && <small className="ax-muted">Bulutta kayıtlı firma yok.</small>}</div>}
          </fieldset>
        </div>
        <div className="admin-form-actions"><button className="admin-primary" disabled={!valid || busy} onClick={() => void send()}><Send size={14} />{busy ? "Gönderiliyor…" : "Duyuruyu gönder"}</button></div>
      </div>
      <div className="admin-card">
        <div className="admin-card-head"><div><div className="admin-eyebrow">GÖNDERİLENLER</div><h2>Duyurular</h2></div><button className="admin-ghost" onClick={list.reload} disabled={list.loading}><RefreshCw size={14} />Yenile</button></div>
        {list.loading && !list.data ? <Skeleton /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : !list.data?.length ? <Empty icon={<Megaphone size={20} />} title="Henüz duyuru yok" text="Soldaki formdan ilk duyurunuzu gönderin." /> : (
          <ul className="ax-list">{list.data.map((row) => <li key={row.id} className={row.is_active ? "" : "is-muted"}>
            <div className="ax-list-main"><b>{row.title}</b><small>{dt(row.created_at)} · {row.target_all ? "Tüm firmalar" : row.tenant_ids.map(nameOf).join(", ")} · {row.dismissed_count} firma kapattı{row.expires_at ? " · bitiş " + d(row.expires_at) : ""}</small></div>
            <button className={row.is_active ? "admin-ghost" : "admin-primary"} onClick={() => void toggle(row)}>{row.is_active ? "Yayından kaldır" : "Yeniden yayınla"}</button>
          </li>)}</ul>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ security
function exportLogins(events: LoginEvent[], firms: ExtrasFirm[], format: "xlsx" | "csv") {
  const name = (id: string | null) => firms.find((f) => f.id === id)?.companyName || "";
  const rows = [["Zaman", "Firma", "Kullanıcı", "Olay", "IP", "Şehir", "Ülke", "Cihaz", "Tarayıcı", "İşletim sistemi"], ...events.map((e) => [new Date(e.created_at).toLocaleString("tr-TR"), name(e.tenant_id), e.username || "", loginEventLabel(e.event), e.ip_address || "", e.city || "", e.country || "", e.device || "", e.browser || "", e.os || ""])];
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "xlsx") downloadBytes("marh-lab-giris-gecmisi-" + stamp + ".xlsx", buildXlsx([{ name: "Giriş geçmişi", rows }]), XLSX_MIME);
  else downloadBytes("marh-lab-giris-gecmisi-" + stamp + ".csv", toCsv(rows), "text/csv;charset=utf-8");
}

export function SecuritySection({ firms, showToast, mode }: { firms: ExtrasFirm[]; showToast: Toast; mode: "logins" | "alerts" }) {
  const events = useLoad(() => adminApi.loginEvents(undefined, 1000));
  const [firmFilter, setFirmFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [revoke, setRevoke] = useState<ExtrasFirm | null>(null);
  const name = (id: string | null) => firms.find((f) => f.id === id)?.companyName || "Bilinmeyen firma";
  const all = events.data || [];
  const alerts = useMemo(() => detectSuspicious(all), [all]);
  const filtered = all.filter((e) => (firmFilter === "all" || e.tenant_id === firmFilter) && (eventFilter === "all" || e.event === eventFilter) && (!query || [e.ip_address, e.city, e.country, e.browser, e.os, e.username].join(" ").toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr"))));
  const head = <div className="admin-card-head"><div><div className="admin-eyebrow">GÜVENLİK · {LOGIN_LOG_RETENTION_DAYS} GÜN SAKLANIR</div><h2>{mode === "logins" ? "Firma giriş geçmişi" : "Şüpheli etkinlik"}</h2><p>{mode === "logins" ? "IP adresi, yaklaşık konum (barındırma başlıklarından), cihaz ve tarayıcı. Kayıtlar " + LOGIN_LOG_RETENTION_DAYS + " gün sonra otomatik silinir." : "Yeni IP, cihaz veya ülkeden giriş ve tekrarlanan hatalı denemeler."}</p></div><div className="ax-head-actions">{mode === "logins" && <><button className="admin-ghost" disabled={!filtered.length} onClick={() => exportLogins(filtered, firms, "xlsx")}><FileSpreadsheet size={14} />Excel</button><button className="admin-ghost" disabled={!filtered.length} onClick={() => exportLogins(filtered, firms, "csv")}><Download size={14} />CSV</button></>}<button className="admin-ghost" onClick={events.reload} disabled={events.loading}><RefreshCw size={14} className={events.loading ? "refresh-icon-spinning" : ""} />Yenile</button></div></div>;
  return (
    <section className="admin-card">
      {head}
      {events.loading && !events.data ? <Skeleton rows={6} /> : events.error ? <ErrorBox message={events.error} onRetry={events.reload} /> : mode === "alerts" ? (
        !alerts.length ? <Empty icon={<ShieldCheck size={20} />} title="Şüpheli etkinlik yok" text="Son kayıtlarda yeni cihaz, IP veya hatalı giriş dalgası görülmedi." /> : (
          <ul className="ax-alerts">{alerts.slice(0, 60).map((a: SecurityAlert, i) => {
            const firm = firms.find((f) => f.id === a.tenant_id);
            return <li key={i} className={"is-" + a.severity}><span className="ax-alert-ic">{a.severity === "danger" ? <ShieldAlert size={17} /> : <AlertTriangle size={17} />}</span><div className="ax-list-main"><b>{a.title} · {name(a.tenant_id)}</b><small>{dt(a.at)} · {a.detail}</small></div>{firm && isUuid(firm.id) && <button className="admin-danger" onClick={() => setRevoke(firm)}><LogOut size={14} />Oturumları kapat</button>}</li>;
          })}</ul>
        )
      ) : (
        <>
          <div className="ax-filters">
            <input type="search" placeholder="IP, şehir, tarayıcı ara" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Giriş kayıtlarında ara" />
            <select value={firmFilter} onChange={(e) => setFirmFilter(e.target.value)} aria-label="Firma"><option value="all">Tüm firmalar</option>{firms.map((f) => <option key={f.id} value={f.id}>{f.companyName}</option>)}</select>
            <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} aria-label="Olay"><option value="all">Tüm olaylar</option>{["login_success", "login_failed", "session_resume", "logout", "sessions_revoked"].map((k) => <option key={k} value={k}>{loginEventLabel(k)}</option>)}</select>
          </div>
          {!filtered.length ? <Empty icon={<KeyRound size={20} />} title="Kayıt yok" text={all.length ? "Filtreyle eşleşen giriş kaydı yok." : "Firmalar giriş yaptıkça kayıtlar burada görünür."} /> : <LoginTable events={filtered.slice(0, 300)} nameOf={name} />}
        </>
      )}
      {revoke && <RevokeDialog firm={revoke} onClose={() => setRevoke(null)} onDone={(n) => { showToast(revoke.companyName + ": " + n + " oturum kapatıldı."); setRevoke(null); void events.reload(); }} />}
    </section>
  );
}

function LoginTable({ events, nameOf, compact = false }: { events: LoginEvent[]; nameOf?: (id: string | null) => string; compact?: boolean }) {
  return <div className="ax-table-wrap" role="region" aria-label="Firma giriş geçmişi tablosu" tabIndex={0}><table className={"ax-table ax-login-table" + (compact ? " is-compact" : "")}>
    <thead><tr><th>Zaman</th>{nameOf && <th>Firma</th>}<th>Olay</th><th>IP</th><th>Konum</th><th>Cihaz</th></tr></thead>
    <tbody>{events.map((e, i) => <tr key={String(e.id ?? i)} className={e.event === "login_failed" ? "is-failed" : ""}>
      <td data-label="Zaman">{dt(e.created_at)}</td>
      {nameOf && <td data-label="Firma">{nameOf(e.tenant_id)}</td>}
      <td data-label="Olay"><span className={"ax-pill is-ev-" + e.event}>{loginEventLabel(e.event)}</span></td>
      <td data-label="IP"><code>{e.ip_address || "—"}</code></td>
      <td data-label="Konum">{[e.city, e.country].filter(Boolean).join(", ") || "—"}</td>
      <td data-label="Cihaz">{[e.device, e.browser, e.os].filter((x) => x && x !== "Bilinmiyor").join(" · ") || "—"}</td>
    </tr>)}</tbody>
  </table></div>;
}

function RevokeDialog({ firm, onClose, onDone }: { firm: ExtrasFirm; onClose: () => void; onDone: (count: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <Modal title="Tüm oturumları kapat" onClose={onClose}>
    <p className="ax-modal-text"><b>{firm.companyName}</b> kullanıcısının bütün cihazlardaki oturumları ve yenileme anahtarları iptal edilir. Açık sekmeler en geç 1 saat içinde (erişim anahtarı süresi dolunca) girişe döner.</p>
    <p className="ax-modal-text">Şifrenin çalındığından şüpheleniyorsanız ardından <b>Şifreyi sıfırla</b> ile yeni şifre belirleyin.</p>
    {error && <p className="admin-field-error">{error}</p>}
    <div className="admin-form-actions"><button className="admin-ghost" onClick={onClose}>Vazgeç</button><button className="admin-danger" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { onDone(await adminApi.revokeSessions(firm.id)); } catch (e) { setError(errText(e)); } finally { setBusy(false); } }}><Ban size={14} />{busy ? "Kapatılıyor…" : "Oturumları kapat"}</button></div>
  </Modal>;
}

// ------------------------------------------------------------------ firm drawer
/** Paket özellikleri: muhasebe modülü firma bazında açılıp kapatılır. Kapatmak veriyi silmez, yalnızca gizler. */
type FinanceMode = "plan" | "on" | "off";
const modeOf = (override?: boolean | null): FinanceMode => (override === true ? "on" : override === false ? "off" : "plan");
/** Firma çekmecesi: paket seçimi + paketin özellikleri + muhasebe istisnası (Pakete göre / Açık / Kapalı). */
function PlanFeaturesBlock({ firm, features, packages, showToast, onSaved, onPlanChange }: { firm: ExtrasFirm; features: TenantFeatures | null; packages: PlanPackage[]; showToast: Toast; onSaved: () => void; onPlanChange?: (planName: string) => void }) {
  const [busy, setBusy] = useState(false);
  const list = packages.length ? packages : DEFAULT_PACKAGES;
  const planId = features?.plan_id || planIdFromName(firm.plan, list);
  const pkg = list.find((p) => p.id === planId);
  const planFeatures: PlanFeatures | null = (features?.features && Object.keys(features.features).length ? features.features : pkg?.features) || null;
  const mode = modeOf(features?.finance_override ?? (features && features.plan_id ? null : features && features.finance_enabled === false ? false : null));
  const financeOn = features ? (features.plan_id || features.finance_override !== undefined ? effectiveFinance(features.finance_override, planFeatures) : features.finance_enabled !== false) : true;
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); showToast(ok); onSaved(); } catch (error) { showToast("Kaydedilemedi: " + errText(error)); } finally { setBusy(false); } };
  const choosePlan = (id: string) => { const next = list.find((p) => p.id === id); if (!next) return; void run(async () => { const res = await adminApi.setPlan(firm.id, id); onPlanChange?.(res?.plan || next.name); }, firm.companyName + " paketi " + next.name + " olarak ayarlandı."); };
  const chooseMode = (next: FinanceMode) => void run(() => adminApi.setFinanceOverride(firm.id, next === "plan" ? null : next === "on"), next === "plan" ? "Muhasebe modülü pakete göre ayarlandı." : next === "on" ? "Muhasebe modülü açıldı (yönetici istisnası)." : "Muhasebe modülü kapatıldı (kayıtlar silinmez).");
  return (
    <section className="ax-firm-block">
      <header><h3><Package size={15} />Paket ve özellikler</h3>{pkg && <span className="ax-pill is-paid" title={priceText(pkg)}>{pkg.name}</span>}</header>
      {features === null ? <p className="admin-field-note">Özellik bilgisi okunamadı (sunucu güncel değil olabilir).</p> : (
        <>
          <label className="ax-field"><span>Abonelik paketi</span>
            <select value={planId} disabled={busy} onChange={(e) => choosePlan(e.target.value)}>
              {!planId && <option value="">Paket seçin…</option>}
              {list.filter((p) => p.is_active !== false || p.id === planId).map((p) => <option key={p.id} value={p.id}>{p.name} — {priceText(p)}</option>)}
            </select>
          </label>
          <ul className="ax-feature-chips" aria-label="Paket özellikleri">
            {FEATURE_KEYS.map((key) => { const on = key === "finance" ? financeOn : planFeatures ? planFeatures[key] !== false : true; return <li key={key} className={on ? "is-on" : ""} title={FEATURE_LABELS[key].hint}>{on ? <Check size={12} /> : <X size={12} />}{FEATURE_LABELS[key].label}</li>; })}
          </ul>
          <div className="ax-feature-row is-stacked">
            <span><b>Ön muhasebe modülü</b><small>Varsayılan olarak paketi izler. Gerekirse bu firma için açık veya kapalı istisna tanımlayın. Kapatmak kayıtları silmez, yalnızca gizler.</small></span>
            <div className="ax-segment" role="radiogroup" aria-label="Muhasebe modülü">
              {([["plan", "Pakete göre"], ["on", "Açık"], ["off", "Kapalı"]] as Array<[FinanceMode, string]>).map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={mode === value} className={mode === value ? "is-active" : ""} disabled={busy} onClick={() => mode !== value && chooseMode(value)}>{label}</button>)}
            </div>
            <small className="ax-feature-state">Şu an: <b>{financeOn ? "Açık" : "Kapalı"}</b>{mode === "plan" ? " (paketten)" : " (yönetici istisnası)"}</small>
          </div>
        </>
      )}
    </section>
  );
}

/** Yönetim › Satış › Paketler: paket listesi, özellik matrisi ve düzenleme. Fiyatlar yer tutucu; uydurma fiyat yok. */
export function PackagesSection({ firms, showToast }: { firms: ExtrasFirm[]; showToast: Toast }) {
  const data = useLoad(async () => { const [packages, features] = await Promise.all([adminApi.packages(), adminApi.features().catch(() => [] as TenantFeatures[])]); return { packages, features }; });
  const [edit, setEdit] = useState<PlanPackage | null>(null);
  const [busy, setBusy] = useState(false);
  const packages = data.data?.packages?.length ? data.data.packages : DEFAULT_PACKAGES;
  const usage = (id: string) => firms.filter((f) => { const tf = data.data?.features.find((x) => x.tenant_id === f.id); return (tf?.plan_id || planIdFromName(f.plan, packages)) === id; });
  const save = async (pkg: PlanPackage) => { setBusy(true); try { const res = await adminApi.savePackage(pkg); showToast(pkg.name + " kaydedildi" + (res?.applied ? "; " + res.applied + " firmaya uygulandı." : ".")); setEdit(null); await data.reload(); } catch (e) { showToast("Kaydedilemedi: " + errText(e)); } finally { setBusy(false); } };
  if (data.loading && !data.data) return <section className="admin-card"><Skeleton rows={5} /></section>;
  return (
    <>
      {data.error && <section className="admin-card"><ErrorBox message={data.error} onRetry={data.reload} /></section>}
      <section className="ax-packages" aria-label="Abonelik paketleri">
        {packages.map((p) => { const users = usage(p.id); return (
          <article key={p.id} className={"ax-package" + (p.id === "pro" ? " is-featured" : "") + (p.is_active === false ? " is-off" : "")}>
            <header><b title={p.name}>{p.name}</b>{p.id === "pro" && <span className="ax-pill is-paid">Önerilen</span>}{p.is_custom && <span className="ax-pill">Özel</span>}{p.is_active === false && <span className="ax-pill is-overdue">Satışta değil</span>}</header>
            <strong className={"ax-package-price" + (priceText(p) === "Fiyat belirlenecek" ? " is-placeholder" : "")}>{priceText(p)}</strong>
            <p title={p.description || ""}>{p.description || "Açıklama eklenmedi."}</p>
            <ul>{FEATURE_KEYS.filter((k) => p.features?.[k]).map((k) => <li key={k}><Check size={12} />{FEATURE_LABELS[k].label}</li>)}</ul>
            <footer><small>{users.length ? users.length + " firma: " + users.slice(0, 3).map((f) => f.companyName).join(", ") + (users.length > 3 ? "…" : "") : "Bu pakette firma yok"}</small><button className="admin-ghost" onClick={() => setEdit({ ...p, features: { ...p.features } })}><Pencil size={14} />Düzenle</button></footer>
          </article>
        ); })}
      </section>
      <section className="admin-card">
        <div className="admin-card-head"><div><div className="admin-eyebrow">ÖZELLİK MATRİSİ</div><h2>Hangi pakette ne var?</h2><p>Özellikler paketten gelir. Firma çekmecesinden tek firmaya muhasebe istisnası verilebilir.</p></div><div className="ax-head-actions"><button className="admin-ghost" onClick={data.reload} disabled={data.loading}><RefreshCw size={14} className={data.loading ? "refresh-icon-spinning" : ""} />Yenile</button><button className="admin-primary" onClick={() => setEdit({ id: "", name: "", description: "", price_label: "", monthly_price: null, yearly_price: null, features: { quotes: true, customers: true, pdf_share: true }, sort_order: (packages.length + 1) * 10, is_active: true })}><Plus size={14} />Yeni paket</button></div></div>
        <div className="ax-table-wrap" role="region" aria-label="Paket özellik matrisi" tabIndex={0}><table className="ax-table ax-matrix">
          <thead><tr><th>Özellik</th>{packages.map((p) => <th key={p.id} title={p.name}>{p.name}</th>)}</tr></thead>
          <tbody>
            {FEATURE_KEYS.map((k) => <tr key={k}><td><b>{FEATURE_LABELS[k].label}</b><small>{FEATURE_LABELS[k].hint}</small></td>{packages.map((p) => <td key={p.id} className={p.features?.[k] ? "is-yes" : "is-no"} aria-label={p.features?.[k] ? "Var" : "Yok"}>{p.features?.[k] ? <Check size={15} /> : <X size={14} />}</td>)}</tr>)}
            <tr className="is-price"><td><b>Fiyat</b><small>Yönetici tarafından belirlenir</small></td>{packages.map((p) => <td key={p.id}>{priceText(p)}</td>)}</tr>
          </tbody>
        </table></div>
      </section>
      {edit && <PackageDialog pkg={edit} busy={busy} isNew={!packages.some((p) => p.id === edit.id) || !edit.id} onClose={() => setEdit(null)} onSave={save} />}
    </>
  );
}

function PackageDialog({ pkg, busy, isNew, onClose, onSave }: { pkg: PlanPackage; busy: boolean; isNew: boolean; onClose: () => void; onSave: (p: PlanPackage) => void }) {
  const [form, setForm] = useState<PlanPackage>(pkg);
  const [error, setError] = useState("");
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\./g, "").replace(",", ".")));
  const submit = () => {
    const id = (form.id || "").trim().toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "");
    if (!form.name.trim()) return setError("Paket adı zorunlu.");
    if (!/^[a-z0-9_-]{2,30}$/.test(id)) return setError("Paket kodu 2-30 karakter olmalı (ör. pro, standart).");
    for (const v of [form.monthly_price, form.yearly_price]) if (v !== null && v !== undefined && (!Number.isFinite(Number(v)) || Number(v) < 0)) return setError("Fiyat geçersiz.");
    onSave({ ...form, id });
  };
  return (
    <Modal title={isNew ? "Yeni paket" : form.name + " paketini düzenle"} onClose={onClose} wide>
      <div className="ax-form">
        <div className="ax-form-grid">
          <label className="ax-field"><span>Paket adı</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, id: isNew && !pkg.id ? e.target.value : form.id })} placeholder="ör. Pro" /></label>
          <label className="ax-field"><span>Paket kodu</span><input value={form.id} disabled={!isNew} onChange={(e) => setForm({ ...form, id: e.target.value })} placeholder="ör. pro" /></label>
          <label className="ax-field"><span>Aylık fiyat (₺)</span><input inputMode="decimal" value={form.monthly_price ?? ""} onChange={(e) => setForm({ ...form, monthly_price: num(e.target.value) })} placeholder="Fiyat belirlenecek" /></label>
          <label className="ax-field"><span>Yıllık fiyat (₺)</span><input inputMode="decimal" value={form.yearly_price ?? ""} onChange={(e) => setForm({ ...form, yearly_price: num(e.target.value) })} placeholder="Fiyat belirlenecek" /></label>
          <label className="ax-field ax-span"><span>Fiyat etiketi (isteğe bağlı)</span><input value={form.price_label || ""} onChange={(e) => setForm({ ...form, price_label: e.target.value })} placeholder="Boş bırakılırsa fiyatlardan üretilir; fiyat yoksa “Fiyat belirlenecek” yazar" /></label>
          <label className="ax-field ax-span"><span>Açıklama</span><textarea rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        </div>
        <fieldset className="ax-feature-pick"><legend>Özellikler</legend>
          {FEATURE_KEYS.map((k) => <label key={k} className={form.features?.[k] ? "is-on" : ""}><input type="checkbox" checked={Boolean(form.features?.[k])} onChange={(e) => setForm({ ...form, features: { ...form.features, [k]: e.target.checked } })} /><span><b>{FEATURE_LABELS[k].label}</b><small>{FEATURE_LABELS[k].hint}</small></span></label>)}
        </fieldset>
        <div className="ax-form-grid">
          <label className="ax-check"><input type="checkbox" checked={form.is_active !== false} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />Satışta (yeni firmalara seçilebilir)</label>
          <label className="ax-check"><input type="checkbox" checked={Boolean(form.is_custom)} onChange={(e) => setForm({ ...form, is_custom: e.target.checked })} />Firmaya özel fiyatlandırma</label>
        </div>
        {error && <p className="ax-form-error" role="alert">{error}</p>}
        <p className="admin-field-note">Kaydettiğinizde bu paketi kullanan firmaların özellikleri hemen güncellenir (yönetici istisnaları korunur).</p>
        <div className="admin-form-actions"><button className="admin-ghost" onClick={onClose}>Vazgeç</button><button className="admin-primary" disabled={busy} onClick={submit}><Check size={16} />{busy ? "Kaydediliyor…" : "Kaydet"}</button></div>
      </div>
    </Modal>
  );
}

export function FirmExtras({ firm, showToast, onResetPassword, onPlanChange, tab }: { firm: ExtrasFirm; showToast: Toast; onResetPassword?: () => void; onPlanChange?: (planName: string) => void; tab: string }) {
  const cloud = isUuid(firm.id);
  const data = useLoad(async () => {
    if (!cloud) return null;
    const [insights, events, branding, consents, features, packages] = await Promise.all([adminApi.insights(), adminApi.loginEvents(firm.id, 50), adminApi.branding(), adminApi.consents(), adminApi.features().catch(() => null), adminApi.packages().catch(() => [] as PlanPackage[])]);
    return { insight: insights.tenants[firm.id], events, branding: branding.find((b) => b.tenant_id === firm.id), consent: consents.find((c) => c.tenant_id === firm.id), features: features === null ? null : (features.find((f) => f.tenant_id === firm.id) || { tenant_id: firm.id, finance_enabled: true }), packages };
  }, [firm.id]);
  const [revoke, setRevoke] = useState(false);
  if (!cloud) return <div className="ax-firm-extras" hidden={tab === "general"}><p className="admin-field-note">Bu firma buluta kaydedildikten sonra kullanım, giriş geçmişi ve marka ayarları burada görünür.</p></div>;
  if (data.loading && !data.data) return <div className="ax-firm-extras" hidden={tab === "general"}><Skeleton rows={4} /></div>;
  if (data.error) return <div className="ax-firm-extras" hidden={tab === "general"}><ErrorBox message={data.error} onRetry={data.reload} /></div>;
  const insight = data.data?.insight;
  const lastLogin = insight?.last_login_at || data.data?.events.find((e) => e.event === "login_success" || e.event === "session_resume")?.created_at || null;
  const health = healthScore({ lastLoginAt: lastLogin, quotesThisWeek: countThisWeek(insight?.quotes_by_day || {}), modules: insight?.modules || [] });
  const days = lastDays(insight?.quotes_by_day || {}, 14);
  const weeks = lastWeeksFromDays(insight?.quotes_by_day || {}, 8);
  const hours = insight?.active_hours || Array(24).fill(0);
  const alerts = detectSuspicious(data.data?.events || []);
  return (
    <div className="ax-firm-extras">
      <section className="ax-firm-block" hidden={tab !== "usage"}>
        <header><h3><Activity size={15} />Sağlık ve kullanım</h3><HealthBadge {...health} /></header>
        <p className="ax-reasons">{health.reasons.join(" · ")}</p>
        <div className="ax-modules">{HEALTH_MODULES.map((m) => <span key={m} className={(insight?.modules || []).includes(m) ? "is-on" : ""}>{moduleName(m)}</span>)}</div>
        <div className="ax-mini-charts">
          <div><small>Günlük teklif (14 gün)</small><Bars label="Günlük teklif" data={days.map((x) => ({ key: x.date, value: x.count, label: x.date.slice(8, 10) }))} /></div>
          <div><small>Haftalık teklif (8 hafta)</small><Bars label="Haftalık teklif" data={weeks.map((x) => ({ key: x.week, value: x.count, label: x.week.slice(8, 10) + "." + x.week.slice(5, 7) }))} /></div>
          <div className="ax-span"><small>Aktif saatler (son 30 gün, TSİ)</small><Bars highlightLast={false} label="Aktif saatler" data={hours.map((value: number, h: number) => ({ key: String(h), value, label: h % 3 === 0 ? String(h).padStart(2, "0") : "" }))} /></div>
        </div>
      </section>
      <section className="ax-firm-block" hidden={tab !== "security"}>
        <header><h3><ShieldCheck size={15} />Giriş güvenliği</h3><div className="ax-head-actions"><button className="admin-danger" onClick={() => setRevoke(true)} disabled={firm.hasLogin === false}><LogOut size={14} />Tüm oturumları kapat</button>{onResetPassword && <button className="admin-ghost" onClick={onResetPassword}><KeyRound size={14} />Şifreyi sıfırla</button>}</div></header>
        {alerts.length > 0 && <ul className="ax-alerts is-compact">{alerts.slice(0, 3).map((a, i) => <li key={i} className={"is-" + a.severity}><span className="ax-alert-ic">{a.severity === "danger" ? <ShieldAlert size={15} /> : <AlertTriangle size={15} />}</span><div className="ax-list-main"><b>{a.title}</b><small>{dt(a.at)} · {a.detail}</small></div></li>)}</ul>}
        {data.data?.events.length ? <LoginTable compact events={data.data.events.slice(0, 8)} /> : <p className="admin-field-note">Henüz giriş kaydı yok.</p>}
      </section>
      <div hidden={tab !== "subscription"}><PlanFeaturesBlock firm={firm} features={data.data?.features ?? null} packages={data.data?.packages || []} showToast={showToast} onSaved={data.reload} onPlanChange={onPlanChange} /></div>
      <div hidden={tab !== "brand"}><BrandingBlock firm={firm} branding={data.data?.branding} showToast={showToast} onSaved={data.reload} /> </div>
      <section className="ax-firm-block" hidden={tab !== "brand"}>
        <header><h3><Scale size={15} />Sözleşme onayı</h3></header>
        {data.data?.consent ? <p className="ax-consent"><span className={"ax-pill " + (data.data.consent.version === TERMS_VERSION ? "is-paid" : "is-due_soon")}>Sürüm {data.data.consent.version}{data.data.consent.version === TERMS_VERSION ? " (güncel)" : " (eski)"}</span> {dt(data.data.consent.accepted_at)}{data.data.consent.ip_address ? " · IP " + data.data.consent.ip_address : ""}</p> : <p className="admin-field-note">Henüz onay yok; firma ilk girişte sözleşmeyi onaylayacak.</p>}
      </section>
      {revoke && <RevokeDialog firm={firm} onClose={() => setRevoke(false)} onDone={(n) => { showToast(firm.companyName + ": " + n + " oturum kapatıldı."); setRevoke(false); void data.reload(); }} />}
    </div>
  );
}

function BrandingBlock({ firm, branding, showToast, onSaved }: { firm: ExtrasFirm; branding?: Branding; showToast: Toast; onSaved: () => void }) {
  const [color, setColor] = useState(branding?.brand_color || "");
  const [preset, setPreset] = useState(branding?.accent_preset || "");
  const [logo, setLogo] = useState(branding?.logo_url || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setColor(branding?.brand_color || ""); setPreset(branding?.accent_preset || ""); setLogo(branding?.logo_url || ""); }, [branding?.brand_color, branding?.accent_preset, branding?.logo_url]);
  const logoInvalid = Boolean(logo) && !/^https:\/\//i.test(logo);
  const preview = normalizeHexColor(color) || ACCENT_PRESETS[preset]?.color || ACCENT_PRESETS[DEFAULT_ACCENT_ID].color;
  return (
    <section className="ax-firm-block">
      <header><h3><Palette size={15} />Firma markası</h3><span className="ax-brand-preview" style={{ background: preview }} aria-label={"Önizleme rengi " + preview} /></header>
      <p className="admin-field-note">Firmanın uygulamasında her cihazda görünür. Firma da kendi ayarlarından değiştirebilir.</p>
      <div className="ax-swatches" role="group" aria-label="Hazır renkler">{Object.entries(ACCENT_PRESETS).map(([id, p]) => <button key={id} type="button" className={!color && preset === id ? "active" : ""} aria-pressed={!color && preset === id} onClick={() => { setPreset(id); setColor(""); }} title={p.label}><i style={{ background: p.color }} />{p.label}</button>)}</div>
      <div className="ax-form">
        <label>Özel renk<span className="ax-color-row"><input type="color" value={normalizeHexColor(color) || preview} onChange={(e) => setColor(e.target.value)} aria-label="Özel marka rengi" /><input value={color} placeholder="#0a84ff" maxLength={7} onChange={(e) => setColor(e.target.value)} /></span></label>
        <label>Logo adresi (https)<input value={logo} placeholder={branding?.has_logo && !branding.logo_url ? "Firma kendi logosunu yükledi" : "https://…"} onChange={(e) => setLogo(e.target.value)} />{logoInvalid && <small className="admin-field-error">https:// ile başlamalı.</small>}</label>
      </div>
      <div className="admin-form-actions"><button className="admin-primary" disabled={busy || logoInvalid || (Boolean(color) && !normalizeHexColor(color))} onClick={async () => { setBusy(true); try { await adminApi.saveBranding({ tenant_id: firm.id, brand_color: normalizeHexColor(color) || "", accent_preset: preset, ...(logo || branding?.logo_url ? { logo_url: logo } : {}) }); showToast(firm.companyName + " markası kaydedildi."); onSaved(); } catch (e) { showToast("Kaydedilemedi: " + errText(e)); } finally { setBusy(false); } }}><Check size={14} />Markayı kaydet</button></div>
    </section>
  );
}

// ------------------------------------------------------------------ legal settings (Ayarlar)
export function LegalSettingsCard({ firms, showToast }: { firms: ExtrasFirm[]; showToast: Toast }) {
  const legal = useLoad(() => adminApi.legal());
  const consents = useLoad(() => adminApi.consents());
  const [form, setForm] = useState<LegalInfo>(LEGAL_DEFAULTS);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (legal.data) setForm({ ...LEGAL_DEFAULTS, ...legal.data }); }, [legal.data]);
  const emailInvalid = Boolean(form.contact_email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email);
  const field = (key: keyof LegalInfo, label: string, opts: { textarea?: boolean; hint?: string; max?: number } = {}) => (
    <label className={opts.textarea ? "ax-span" : ""}>{label}
      {opts.textarea ? <textarea rows={2} maxLength={opts.max || 400} value={form[key]} placeholder={LEGAL_PLACEHOLDERS[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /> : <input value={form[key]} maxLength={opts.max || 160} placeholder={LEGAL_PLACEHOLDERS[key] || "İsteğe bağlı"} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
      {opts.hint && <small className="admin-field-note">{opts.hint}</small>}
    </label>
  );
  return (
    <section className="admin-card profile-settings-card ax-legal-card">
      <div className="profile-section-heading"><div className="profile-section-icon"><Scale size={16} /></div><div><div className="admin-eyebrow">YASAL</div><h2>Yasal bilgiler ve veri sorumlusu</h2><p>Kullanıcı Sözleşmesi, KVKK ve Gizlilik sayfaları ile alt bilgiler bu alanları okur. Değiştirmek yeniden onay istemez; yalnız sözleşme sürümü ({TERMS_VERSION}) değişince firmalar yeniden onaylar.</p></div></div>
      {legal.loading && !legal.data ? <Skeleton rows={4} /> : legal.error ? <ErrorBox message={legal.error} onRetry={legal.reload} /> : <>
        <div className="ax-form">
          {field("service_name", "Hizmet adı", { max: 120 })}
          {field("controller_name", "Veri sorumlusu adı / unvanı", { max: 200, hint: "Boş bırakılırsa metinlerde “" + LEGAL_PLACEHOLDERS.controller_name + "” görünür." })}
          {field("contact_email", "İletişim e-postası")}
          {field("phone", "Telefon (isteğe bağlı)", { max: 40 })}
          {field("address", "Adres", { textarea: true })}
          {field("kep", "KEP adresi (isteğe bağlı)")}
          {field("mersis", "MERSİS no (isteğe bağlı)", { max: 40 })}
          {emailInvalid && <small className="admin-field-error ax-span">Geçerli bir e-posta girin.</small>}
        </div>
        <div className="admin-form-actions"><a className="admin-ghost" href="#/yasal/kvkk" target="_blank" rel="noreferrer">Metinleri önizle</a><button className="admin-primary" disabled={busy || emailInvalid} onClick={async () => { setBusy(true); try { await adminApi.saveLegal(form); showToast("Yasal bilgiler kaydedildi."); void legal.reload(); } catch (e) { showToast("Kaydedilemedi: " + errText(e)); } finally { setBusy(false); } }}><Check size={14} />Kaydet</button></div>
      </>}
      <div className="ax-consent-list">
        <h3>Sözleşme onayları</h3>
        {consents.loading && !consents.data ? <Skeleton rows={2} /> : consents.error ? <ErrorBox message={consents.error} onRetry={consents.reload} /> : (
          <ul className="ax-list">{firms.map((f) => { const c = (consents.data || []).find((row: ConsentRow) => row.tenant_id === f.id); return <li key={f.id}><div className="ax-list-main"><b>{f.companyName}</b><small>{c ? "Sürüm " + c.version + " · " + dt(c.accepted_at) : "Henüz onaylamadı"}</small></div>{c ? <span className={"ax-pill " + (c.version === TERMS_VERSION ? "is-paid" : "is-due_soon")}>{c.version === TERMS_VERSION ? "Güncel" : "Eski sürüm"}</span> : <span className="ax-pill is-upcoming">Bekliyor</span>}</li>; })}{!firms.length && <li className="ax-muted">Firma yok.</li>}</ul>
        )}
      </div>
    </section>
  );
}

export const EXTRA_SECTIONS: Record<string, { title: string; subtitle: string }> = {
  "sales-billing": { title: "Abonelik ve ödemeler", subtitle: "Paketler, aylık gelir, geciken ödemeler ve hatırlatmalar" },
  "sales-packages": { title: "Abonelik paketleri", subtitle: "Paket içerikleri, özellik matrisi ve fiyat yer tutucuları" },
  "sales-demos": { title: "Demo talepleri", subtitle: "Ana sayfa formundan gelen satış fırsatları" },
  "sales-announcements": { title: "Duyurular", subtitle: "Firmalara uygulama içi mesaj gönderin" },
  "security-logins": { title: "Giriş geçmişi", subtitle: "Firma girişleri: IP, yaklaşık konum, cihaz ve tarayıcı" },
  "security-alerts": { title: "Şüpheli etkinlik", subtitle: "Yeni IP/cihaz/ülke ve tekrarlanan hatalı girişler" },
};
export const ExtraIcons = { Bell };
