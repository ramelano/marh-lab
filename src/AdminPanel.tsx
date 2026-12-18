import React, { useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertTriangle, BarChart3, Building2, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Edit3, Filter, Gauge, Globe2, LayoutDashboard, LogOut, Menu, Plus, RefreshCw, Search, Server, Settings, ShieldCheck, Trash2, UserPlus, Users, X, KeyRound, Copy, Eye, EyeOff, Wand2, MessageCircle, Archive, Wallet, FileSpreadsheet } from "lucide-react";
import { hasAdminAuditSession, subscribeToAdminAuditSession } from "./lib/cloud-sync";
import type { AdminFirmSummary, SiteAnalytics, SiteAnalyticsRange } from "./lib/cloud-sync";
import { auditFirmName, credentialsMessage, expiryStatus, generatePassword, matchesFirmFilter, moduleLabel, normalizeUsernameInput, passwordProblem, suggestUsername, validateFirmForm, type FirmFilter } from "./lib/admin-firms";
import { buildBackup } from "./lib/backup";
import "./admin-shadcn.css";
import { AnnouncementsSection, BillingSection, DemoSection, EXTRA_SECTIONS, FirmExtras, LegalSettingsCard, OverviewExtras, PREFILL_FIRM_EVENT, SecuritySection, type PrefillFirmDetail, PackagesSection } from "./admin/AdminExtras";
import { adminApi } from "./lib/admin-api";
import { daysUntil, extendExpiry, todayIstanbul, toIsoDate, trDateLabel } from "./lib/plans";
import { buildXlsx, downloadBytes, XLSX_MIME } from "./lib/xlsx";
import { useLegalInfo } from "./components/LegalPage";
import { GlassSettingsCard, type WallpaperSettingsProps } from "./components/GlassSettingsCard";
import type { GlassPrefs, SystemTransparency } from "./lib/glass-prefs";

export type AdminFirm = { id: string; username: string; hasLogin?: boolean; starterTemplate?: boolean; password?: string; companyName: string; ownerName?: string; phone?: string; city?: string; plan?: string; expiresAt?: string; isActive?: boolean; role?: string };
export type AdminFirmTombstone = { firm: AdminFirm; deletedAt: string };
export type AdminAudit = { id?: string; created_at?: string; actor?: string; action: string; module?: string; record_id?: string; tenant_id?: string | null; ip_address?: string | null; user_agent?: string | null; device_type?: string | null; before_data?: any; after_data?: any; source?: string; details?: string };
export type AdminBrandSettings = { displayName: string; title: string; subtitle: string; logoUrl: string };
export type AdminUiSettings = { mode: "light" | "dark" | "glass"; radius: "compact" | "rounded" | "soft"; density: "comfortable" | "compact"; contrast: "standard" | "high" };

type Props = {
  section?: string;
  onSectionChange?: (section: string) => void;
  drawerOpen?: boolean;
  onDrawerChange?: (open: boolean) => void;
  firmDrawerOpen?: boolean;
  onFirmDrawerChange?: (open: boolean) => void;
  firms: AdminFirm[];
  setFirms: React.Dispatch<React.SetStateAction<AdminFirm[]>>;
  firmTombstones: AdminFirmTombstone[];
  setFirmTombstones: React.Dispatch<React.SetStateAction<AdminFirmTombstone[]>>;
  audits: AdminAudit[];
  auditConfigured: boolean;
  auditLoading: boolean;
  auditError: string;
  onRefreshAudits: () => void;
  onRequestLogin: () => void;
  onAudit: (entry: Omit<AdminAudit, "id" | "created_at">) => void;
  onTenantMutation: (username: string, action: string) => void;
  onOpenMember: (firm: AdminFirm) => void;
  onExit: () => void;
  showToast: (message: string) => void;
  siteAnalytics: SiteAnalytics | null;
  siteAnalyticsLoading: boolean;
  siteAnalyticsError: string;
  siteAnalyticsRange: SiteAnalyticsRange;
  setSiteAnalyticsRange: (range: SiteAnalyticsRange) => void;
  onRefreshAnalytics: () => void;
  onClearAudits: (scope: "older_than_30_days" | "all") => Promise<number>;
  onRevokeSessions: () => Promise<void>;
  brandSettings: AdminBrandSettings;
  onBrandChange: (settings: AdminBrandSettings) => void;
  uiSettings: AdminUiSettings;
  onUiChange: (settings: AdminUiSettings) => void;
  glassPrefs?: GlassPrefs;
  glassSystem?: SystemTransparency;
  onGlassChange?: (patch: Partial<GlassPrefs>) => void;
  wallpaper?: WallpaperSettingsProps;
  firmSummaries: AdminFirmSummary[];
  syncState: string;
  syncMessage: string;
  onSetPassword?: (username: string, password: string) => Promise<void>;
  onExportFirmBackup?: (firm: AdminFirm) => Promise<void>;
  onRefreshFirms?: () => void;
};

const blankFirm: Partial<AdminFirm> = { companyName: "", ownerName: "", username: "", password: "", phone: "", city: "", plan: "7 Günlük Demo", isActive: true, role: "Üye", starterTemplate: true };
const actionLabels: Record<string, string> = { create: "Oluşturma", update: "Güncelleme", delete: "Silme", remove: "Çıkarma", login: "Giriş", logout: "Çıkış", sync: "Senkronizasyon", export: "Dışa aktarma" };
const navGroups = [
  { id: "members", label: "Üyeler / Firmalar", icon: Building2, items: [{ id: "members-all", label: "Tüm Firmalar" }, { id: "members-active", label: "Aktif" }, { id: "members-recovery", label: "Pasif / Kurtarma" }] },
  { id: "analytics", label: "Trafik & Analitik", icon: BarChart3, items: [{ id: "analytics-overview", label: "Genel Bakış" }, { id: "visits", label: "Ziyaret & Konum" }] },
  { id: "sales", label: "Satış & Abonelik", icon: Wallet, items: [{ id: "sales-billing", label: "Abonelik & Ödemeler" }, { id: "sales-packages", label: "Paketler" }, { id: "sales-demos", label: "Demo Talepleri" }, { id: "sales-announcements", label: "Duyurular" }] },
  { id: "security", label: "Sistem & Güvenlik", icon: ShieldCheck, items: [{ id: "security-logins", label: "Giriş Geçmişi" }, { id: "security-alerts", label: "Şüpheli Etkinlik" }, { id: "audit", label: "Denetim Günlüğü" }, { id: "health", label: "Sağlık Durumu" }] },
];

function dateLabel(value?: string | null) { return value ? new Date(value).toLocaleString("tr-TR") : "—"; }
function deviceLabel(value?: string | null) { return value || "Belirlenemedi"; }
function redactSensitive(value: any): any {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !/password|pass|secret|token/i.test(key)).map(([key, item]) => [key, redactSensitive(item)]));
}
function csvCell(value: unknown) {
  const text = value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
  return `"${text.replace(/"/g, '""')}"`;
}
function downloadFile(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
function shortDay(date: string) { return new Date(`${date}T00:00:00`).toLocaleDateString("tr-TR", { day: "2-digit", month: "short" }); }
function analyticsRangeLabel(range: SiteAnalyticsRange) { return range.allTime ? "Tüm zamanlar" : range.startDate || range.endDate ? `${range.startDate || "…"} – ${range.endDate || "…"}` : `Son ${range.days || 7} gün`; }
function toDateInput(value?: string | null) {
  if (!value) return "";
  // ISO tarih: saat dilimine çevirmeden ilk 10 karakter (UTC kayması 1 gün geri gösteriyordu).
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  const match = value.match(/^(\d{1,2})\s+([\p{L}.]+)\s+(\d{4})$/u);
  if (!match) return "";
  const months: Record<string, string> = { oca:"01", şub:"02", mar:"03", nis:"04", may:"05", haz:"06", tem:"07", ağu:"08", agu:"08", eyl:"09", eki:"10", kas:"11", ara:"12" };
  const month = months[match[2].toLocaleLowerCase("tr").replace(/\.$/, "")];
  return month ? `${match[3]}-${month}-${match[1].padStart(2,"0")}` : "";
}
function countText(value?: number) { return Number.isFinite(value) ? value!.toLocaleString("tr-TR") : "—"; }
function safeText(value: unknown, fallback = "Belirtilmedi") { return typeof value === "string" && value.trim() ? value : fallback; }
function safeUsername(value: unknown) { return safeText(value, "").toLocaleLowerCase("tr"); }

function ActivityChart({ analytics }: { analytics: SiteAnalytics | null }) {
  const data = analytics?.daily || [];
  const max = Math.max(1, ...data.flatMap((day) => [day.views, day.operations]));
  const peakIndex = data.reduce((best, day, index) => day.views > (data[best]?.views || -1) ? index : best, 0);
  if (!data.length) return <div className="admin-empty">Dönem için grafik verisi bulunmuyor.</div>;
  return <div className="activity-chart" role="img" aria-label="Ziyaretçi ve denetim işlemleri günlük sütun grafiği">
    <div className="chart-legend"><span><i className="legend-visit" /> Ziyaret</span><span><i className="legend-operation" /> İşlem</span><small>En hareketli gün yeşil vurgulanır</small></div>
    <div className="chart-scroll"><div className="chart-bars" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(16px, 1fr))`, minWidth: `${Math.max(420, data.length * 22)}px` }}>{data.map((day, index) => <div className={`chart-day ${index === peakIndex && day.views > 0 ? "peak" : ""}`} key={day.date}>
      <div className="chart-columns"><div className="chart-bar visit-bar" style={{ height: `${Math.max(day.views ? 5 : 2, day.views / max * 100)}%` }} title={`${day.date}: ${day.views} ziyaret, ${day.uniqueVisitors} tekil oturum/gün`} /><div className="chart-bar operation-bar" style={{ height: `${Math.max(day.operations ? 5 : 2, day.operations / max * 100)}%` }} title={`${day.date}: ${day.operations} işlem`} /></div>
      <span>{shortDay(day.date)}</span>
    </div>)}</div></div>
  </div>;
}

function RingGauge({ percent, label, detail }: { percent: number; label: string; detail: string }) {
  const normalized = Math.max(0, Math.min(100, percent));
  const circumference = 2 * Math.PI * 44;
  return <div className="ring-wrap"><div className="ring-chart"><svg viewBox="0 0 120 120" aria-label={`${label}: ${Math.round(normalized)}%`}><circle className="ring-track" cx="60" cy="60" r="44" /><circle className="ring-value" cx="60" cy="60" r="44" strokeDasharray={`${circumference * normalized / 100} ${circumference}`} /></svg><div className="ring-center"><strong>{Math.round(normalized)}%</strong><span>{label}</span></div></div><p>{detail}</p></div>;
}

export default function AdminPanel({ section: controlledSection, onSectionChange, drawerOpen, onDrawerChange, firmDrawerOpen, onFirmDrawerChange, firms, setFirms, firmTombstones, setFirmTombstones, audits, auditConfigured, auditLoading, auditError, onRefreshAudits, onRequestLogin, onAudit, onTenantMutation, onOpenMember, onExit, showToast, siteAnalytics, siteAnalyticsLoading, siteAnalyticsError, siteAnalyticsRange, setSiteAnalyticsRange, onRefreshAnalytics, onClearAudits, onRevokeSessions, brandSettings, onBrandChange, uiSettings, onUiChange, glassPrefs, glassSystem, onGlassChange, wallpaper, firmSummaries, syncState, syncMessage, onSetPassword, onExportFirmBackup, onRefreshFirms }: Props) {
  const [localSection, setLocalSection] = useState("overview");
  const section = controlledSection || localSection;
  const setSection = (next: string) => { setLocalSection(next); onSectionChange?.(next); };
  const [localDrawer, setLocalDrawer] = useState(false);
  const drawer = drawerOpen ?? localDrawer;
  const setDrawer = (open: boolean) => { setLocalDrawer(open); onDrawerChange?.(open); };
  const [collapsed, setCollapsed] = useState(false);
  const [openGroup, setOpenGroup] = useState("members");
  const [query, setQuery] = useState("");
  const [auditQuery, setAuditQuery] = useState("");
  const [auditAction, setAuditAction] = useState("all");
  const [auditStart, setAuditStart] = useState("");
  const [auditEnd, setAuditEnd] = useState("");
  const [form, setForm] = useState<Partial<AdminFirm>>(blankFirm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<AdminFirm | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<AdminFirmTombstone | null>(null);
  const [selectedFirm, setSelectedFirm] = useState<AdminFirm | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [auditClearConfirm, setAuditClearConfirm] = useState<"older_than_30_days" | "all" | null>(null);
  const [firmFilter, setFirmFilter] = useState<FirmFilter>("all");
  const [formErrors, setFormErrors] = useState<{ companyName?: string; username?: string; password?: string }>({});
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<AdminFirm | null>(null);
  const [credentials, setCredentials] = useState<{ firm: AdminFirm; password: string; reset: boolean } | null>(null);
  const [auditFirm, setAuditFirm] = useState("all");
  const [auditLimit, setAuditLimit] = useState(50);
  const [backupBusy, setBackupBusy] = useState<string | null>(null);
  const [statusConfirm, setStatusConfirm] = useState<{ firm: AdminFirm; active: boolean } | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [auditSessionAvailable, setAuditSessionAvailable] = useState(() => hasAdminAuditSession());
  const previousAuditSession = useRef(auditSessionAvailable);
  const drawerClosingRef = useRef(false);
  const closeFirmDrawer = () => { drawerClosingRef.current = true; setSelectedFirm(null); };
  useEffect(() => {
    // Kapatma sırasında adres henüz güncellenmemişken çekmecenin ilk firmayla yeniden açılmasını engelle.
    if (firmDrawerOpen === false) { drawerClosingRef.current = false; if (selectedFirm) setSelectedFirm(null); return; }
    if (firmDrawerOpen && !selectedFirm && !drawerClosingRef.current) setSelectedFirm(firms[0] || { id: "fallback-firm-summary", username: "", companyName: "Firma özeti", ownerName: "", isActive: true, role: "Üye" });
  }, [firmDrawerOpen, selectedFirm, firms]);
  useEffect(() => { onFirmDrawerChange?.(Boolean(selectedFirm)); }, [selectedFirm, onFirmDrawerChange]);
  // Çekmece açıkken arka plan kaymasın: kaydırma kilitlenir, kaydırma çubuğu boşluğu (scrollbar-gutter) korunur → içerik sağa/sola zıplamaz.
  useEffect(() => {
    if (!selectedFirm) return;
    const root = document.documentElement;
    root.classList.add("mh-scroll-locked");
    return () => root.classList.remove("mh-scroll-locked");
  }, [selectedFirm]);
  useEffect(() => subscribeToAdminAuditSession(setAuditSessionAvailable), []);
  useEffect(() => {
    if (auditSessionAvailable && !previousAuditSession.current) {
      onRefreshAudits();
      onRefreshAnalytics();
    }
    previousAuditSession.current = auditSessionAvailable;
  }, [auditSessionAvailable, onRefreshAnalytics, onRefreshAudits]);
  const activeFirms = firms.filter((firm) => firm.isActive !== false);
  const activeCount = activeFirms.length;
  const filteredFirms = useMemo(() => firms.filter((firm) => {
    const matches = `${firm.companyName} ${firm.username} ${firm.ownerName || ""} ${firm.city || ""}`.toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr"));
    if (!matches) return false;
    if (section === "members-active") return firm.isActive !== false;
    if (section === "members-recovery") return firm.isActive === false;
    if (section === "members-all" && !matchesFirmFilter(firm, firmFilter)) return false;
    return true;
  }), [firms, query, section, firmFilter]);
  const auditFirmOf = (item: AdminAudit) => auditFirmName(item, firms);
  const filteredAudits = useMemo(() => audits.filter((item) => {
    const text = `${item.actor || ""} ${item.action} ${item.module || ""} ${item.record_id || ""} ${item.ip_address || ""} ${item.device_type || ""} ${item.details || ""}`.toLocaleLowerCase("tr");
    const date = item.created_at ? item.created_at.slice(0, 10) : "";
    return (!auditQuery || text.includes(auditQuery.toLocaleLowerCase("tr"))) && (auditAction === "all" || item.action === auditAction) && (!auditStart || date >= auditStart) && (!auditEnd || date <= auditEnd)
      && (auditFirm === "all" || (auditFirm === "none" ? !auditFirmName(item, firms) : auditFirmName(item, firms) === auditFirm));
  }), [audits, auditQuery, auditAction, auditStart, auditEnd, auditFirm, firms]);
  const auditFirmOptions = useMemo(() => [...new Set(audits.map((item) => auditFirmName(item, firms)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [audits, firms]);
  const recoverableFirms = [...firmTombstones, ...firms.filter((firm) => firm.isActive === false && !firmTombstones.some((item) => item.firm.id === firm.id || safeUsername(item.firm.username) === safeUsername(firm.username))).map((firm) => ({ firm, deletedAt: "" }))];
  const criticalCount = audits.filter((item) => ["delete", "remove"].includes(item.action)).length;
  const syncPercent = syncState === "synced" ? 100 : syncState === "syncing" ? 68 : syncState === "queued" ? 42 : syncState === "local" ? 100 : 20;
  const syncLabel = syncState === "synced" ? "Bulut bağlantısı hazır" : syncState === "syncing" ? "Senkronizasyon sürüyor" : syncState === "queued" ? "Bekleyen işlemler var" : syncState === "local" ? "Yerel mod" : "Bağlantı kontrol edilmeli";
  const analyticsOperationCount = siteAnalytics?.daily.reduce((total, day) => total + day.operations, 0) || 0;
  const refreshBusy = auditLoading || siteAnalyticsLoading;
  const connectionDetail = auditLoading ? "audit_logs: Yenileniyor..." : siteAnalyticsLoading ? "site_analytics: Yenileniyor..." : auditError ? `audit_logs: ${auditError}` : siteAnalyticsError ? `site_analytics: ${siteAnalyticsError}` : auditConfigured && audits.length === 0 ? "audit_logs: çağrı başarılı; sonuç boş (0 kayıt)." : siteAnalytics && siteAnalytics.totalViews === 0 && analyticsOperationCount === 0 ? "site_analytics: çağrı başarılı; seçilen aralıkta 0 ziyaret/işlem." : syncState === "error" && syncMessage ? syncMessage : auditConfigured ? "Audit Edge Function erişilebilir" : "Audit bağlantısı kontrol edilmeli";
  const navigate = (next: string) => { setSection(next); setDrawer(false); };
  const legalInfo = useLegalInfo();
  const pendingDemoId = useRef<string | null>(null);
  useEffect(() => {
    const onPrefill = (event: Event) => {
      const detail = (event as CustomEvent<PrefillFirmDetail>).detail;
      if (!detail) return;
      pendingDemoId.current = detail.demoId || null;
      setEditingId(null); setFormErrors({}); setUsernameTouched(false);
      setForm({ ...blankFirm, companyName: detail.companyName, ownerName: detail.ownerName, phone: detail.phone, username: suggestUsername(detail.companyName), password: generatePassword() });
      setShowFormPassword(true); setShowForm(true); navigate("members-all");
    };
    window.addEventListener(PREFILL_FIRM_EVENT, onPrefill);
    return () => window.removeEventListener(PREFILL_FIRM_EVENT, onPrefill);
  });
  const exportAudits = (format: "csv" | "json" | "xlsx") => {
    const safeRows = filteredAudits.map((item) => redactSensitive(item));
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    if (format === "xlsx") {
      const header = ["Zaman", "Kim", "İşlem", "Modül", "Firma", "IP", "Cihaz", "Kaynak", "Ayrıntı"];
      const rows = safeRows.map((row: AdminAudit) => [row.created_at ? new Date(row.created_at).toLocaleString("tr-TR") : "", row.actor || "", row.action, moduleLabel(row.module), auditFirmOf(row) || "", row.ip_address || "", row.device_type || "", row.source || "", row.details || ""]);
      downloadBytes("marh-lab-denetim-" + stamp + ".xlsx", buildXlsx([{ name: "Denetim günlüğü", rows: [header, ...rows] }]), XLSX_MIME);
    } else if (format === "json") downloadFile(JSON.stringify(safeRows, null, 2), "application/json;charset=utf-8", `marh-lab-denetim-${stamp}.json`);
    else {
      const fields: Array<keyof AdminAudit> = ["id", "created_at", "actor", "action", "module", "record_id", "tenant_id", "ip_address", "user_agent", "device_type", "source", "details", "before_data", "after_data"];
      const csv = [fields.join(","), ...safeRows.map((row) => fields.map((field) => csvCell(row[field])).join(","))].join("\r\n");
      downloadFile(`\uFEFF${csv}`, "text/csv;charset=utf-8", `marh-lab-denetim-${stamp}.csv`);
    }
    onAudit({ actor: "marhlab-admin", action: "export", module: "audit_logs", details: `Denetim günlüğü ${format.toUpperCase()} olarak dışa aktarıldı (${safeRows.length} kayıt; etkin arama, işlem ve tarih filtreleri uygulandı).`, after_data: { format, record_count: safeRows.length, filters: { query: auditQuery, action: auditAction, start: auditStart, end: auditEnd } } });
    showToast(`${safeRows.length} denetim kaydı ${format.toUpperCase()} olarak indirildi; dışa aktarma audit kaydı oluşturuldu.`);
  };
  const openCreate = () => { setEditingId(null); setForm(blankFirm); setFormErrors({}); setShowFormPassword(false); setUsernameTouched(false); setShowForm(true); navigate("members-all"); };
  const openEdit = (firm: AdminFirm) => { setEditingId(firm.id); setForm({ ...firm, password: "" }); setFormErrors({}); setShowFormPassword(false); setUsernameTouched(true); setShowForm(true); navigate("members-all"); };
  const saveFirm = () => {
    const errors = validateFirmForm({ companyName: form.companyName, username: form.username, password: form.password, isNew: !editingId, existingUsernames: [...firms.map((f) => f.username), ...firmTombstones.map((t) => t.firm.username)] });
    setFormErrors(errors);
    if (Object.keys(errors).length) return showToast(Object.values(errors)[0] || "Formu kontrol edin.");
    const typedPassword = String(form.password || "");
    const previousFirm = editingId ? firms.find((firm) => firm.id === editingId) : undefined;
    const next = { ...form, id: editingId || `firm-${Date.now()}`, companyName: String(form.companyName).trim(), username: editingId && previousFirm ? previousFirm.username : normalizeUsernameInput(form.username), ...(typedPassword && !editingId ? { hasLogin: true } : {}) } as AdminFirm;
    if (editingId) {
      const previous = firms.find((firm) => firm.id === editingId);
      setFirms((current) => current.map((firm) => firm.id === editingId ? next : firm));
      onTenantMutation(next.username, "update");
      onAudit({ actor: "marhlab-admin", action: "update", module: "tenants", record_id: next.id, before_data: previous, after_data: next, details: `${next.companyName} firma kaydı güncellendi.` });
      if (typedPassword && onSetPassword) {
        onSetPassword(next.username, typedPassword).then(() => setCredentials({ firm: next, password: typedPassword, reset: true })).catch((error) => showToast("Şifre değiştirilemedi: " + (error instanceof Error ? error.message : String(error))));
      }
      showToast("Firma kaydı güncellendi.");
    } else {
      setFirms((current) => [...current, next]);
      onTenantMutation(next.username, "create");
      onAudit({ actor: "marhlab-admin", action: "create", module: "tenants", record_id: next.id, after_data: next, details: `${next.companyName} firma kaydı oluşturuldu.` });
      if (typedPassword) setCredentials({ firm: next, password: typedPassword, reset: false });
      if (pendingDemoId.current) { const demoId = pendingDemoId.current; pendingDemoId.current = null; void adminApi.updateDemo(demoId, "converted").catch(() => {}); }
      showToast(next.starterTemplate ? "Firma kaydı oluşturuldu; başlangıç şablonu ekleniyor." : "Firma kaydı oluşturuldu.");
    }
    setShowForm(false); setForm(blankFirm);
  };
  const toggleFirm = (firm: AdminFirm) => {
    const next = { ...firm, isActive: firm.isActive === false };
    setFirms((current) => current.map((item) => item.id === firm.id ? next : item));
    onTenantMutation(firm.username, "status");
    onAudit({ actor: "marhlab-admin", action: "update", module: "tenants", record_id: firm.id, before_data: firm, after_data: next, details: `${firm.companyName} hesabı ${next.isActive ? "aktif" : "pasif"} yapıldı.` });
  };
  const removeFirm = () => {
    if (!confirmRemove) return;
    const firm = confirmRemove;
    const tombstone = { firm, deletedAt: new Date().toISOString() };
    setFirms((current) => current.filter((item) => item.id !== firm.id));
    setFirmTombstones((current) => [tombstone, ...current.filter((item) => item.firm.id !== firm.id && safeUsername(item.firm.username) !== safeUsername(firm.username))]);
    onTenantMutation(firm.username, "remove");
    onAudit({ actor: "marhlab-admin", action: "remove", module: "tenants", record_id: firm.id, before_data: firm, details: `${firm.companyName} tenant listeden çıkarıldı. Bağlı müşteriler, teklifler ve mali kayıtlar Supabase CASCADE/RLS politikasına bağlıdır; bu panel fiziksel bağlı veri silinmesini varsaymaz.` });
    setConfirmRemove(null); showToast("Firma listeden çıkarıldı. Firma kurtarma kaydı oluşturuldu.");
  };
  const restoreFirm = () => {
    if (!confirmRestore) return;
    const { firm } = confirmRestore;
    const restored = { ...firm, isActive: true };
    setFirms((current) => [...current.filter((item) => item.id !== firm.id && safeUsername(item.username) !== safeUsername(firm.username)), restored]);
    setFirmTombstones((current) => current.filter((item) => item.firm.id !== firm.id && safeUsername(item.firm.username) !== safeUsername(firm.username)));
    onTenantMutation(restored.username, "update");
    onAudit({ actor: "marhlab-admin", action: "update", module: "tenants", record_id: restored.id, before_data: { ...firm, isActive: false, tombstone: Boolean(confirmRestore.deletedAt), deleted_at: confirmRestore.deletedAt || null }, after_data: { ...restored, tombstone: false }, details: `${restored.companyName} firması ${confirmRestore.deletedAt ? "tombstone listesinden geri yüklendi" : "pasif durumdan yeniden aktifleştirildi"}.` });
    setConfirmRestore(null); showToast(`${restored.companyName} geri yüklendi ve aktifleştirildi.`);
  };
  const firmSummary = (firm: AdminFirm) => firmSummaries.find((entry) => entry.id === firm.id || (safeUsername(entry.username) && safeUsername(entry.username) === safeUsername(firm.username)));
  // Çekmece her zaman listedeki güncel firma kaydını gösterir (tek doğruluk kaynağı: tenants satırı).
  const liveSelectedFirm = selectedFirm ? (firms.find((item) => item.id === selectedFirm.id) || selectedFirm) : null;
  /** Sunucuda zaten kaydedilmiş bir değişikliği yerel listeye yansıtır (tekrar senkron kuyruğuna koymaz; audit sunucuda yazıldı). */
  const applyServerFirmChange = (firm: AdminFirm, next: AdminFirm) => {
    setFirms((current) => current.map((item) => item.id === firm.id || safeUsername(item.username) === safeUsername(firm.username) ? next : item));
    setSelectedFirm(next);
    onRefreshFirms?.();
  };
  const recordFirmChange = (firm: AdminFirm, next: AdminFirm, details: string) => {
    setFirms((current) => current.map((item) => item.id === firm.id || safeUsername(item.username) === safeUsername(firm.username) ? next : item));
    onTenantMutation(next.username, "update");
    const cloudId = firmSummaries.find((entry) => entry.id === firm.id || safeUsername(entry.username) === safeUsername(firm.username))?.id;
    const tenantId = /^[0-9a-f-]{36}$/i.test(String(cloudId || "")) ? String(cloudId) : /^[0-9a-f-]{36}$/i.test(firm.id) ? firm.id : null;
    onAudit({ actor: "marhlab-admin", action: "update", module: "tenants", record_id: tenantId || firm.username, tenant_id: tenantId, before_data: firm, after_data: next, details });
    setSelectedFirm(next);
  };
  const updateFirmStatus = () => {
    if (!statusConfirm) return;
    const { firm, active } = statusConfirm;
    recordFirmChange(firm, { ...firm, isActive: active }, `${firm.companyName} hesabı ${active ? "yeniden aktifleştirildi" : "askıya alındı/iptal edildi"}.`);
    setStatusConfirm(null);
    showToast(active ? "Firma yeniden aktifleştirildi." : "Firma üyeliği askıya alındı.");
  };
  const extraMeta = EXTRA_SECTIONS[section];
  const title = extraMeta ? extraMeta.title : section.startsWith("members") ? "Üye ve firma yönetimi" : section === "analytics-overview" ? "Trafik & Analitik Genel Bakış" : section === "visits" ? "Ziyaret & yaklaşık konum" : section === "audit" ? "Denetim günlüğü" : section === "health" ? "Sistem sağlığı" : section === "profile" ? "Admin Profil & Marka Ayarları" : "Kontrol kulesi";
  const subtitle = extraMeta ? extraMeta.subtitle : section === "analytics-overview" ? "Ana ekran trafiği, dönem eğilimi ve cihaz dağılımı" : section === "visits" ? "Kişi profili çıkarmadan toplulaştırılmış ana ekran trafiği" : section.startsWith("members") ? "Operasyonel firma bilgileri ve yalnızca sayısal kullanım özeti" : section === "profile" ? "Yönetici kimliği, uygulama markası ve oturum kontrolü" : "MARH-LAB operasyonları, firma sağlığı ve ziyaret eğilimleri";

  const adminUiStyle = { "--admin-radius": uiSettings.radius === "compact" ? "10px" : uiSettings.radius === "soft" ? "22px" : "15px", "--admin-density": uiSettings.density === "compact" ? ".86" : "1", "--admin-contrast": uiSettings.contrast === "high" ? "1" : "0" } as React.CSSProperties;
  return <div className={`admin-shell ui-mode-${uiSettings.mode} ui-density-${uiSettings.density} ${uiSettings.contrast === "high" ? "ui-contrast-high" : ""} ${collapsed ? "sidebar-collapsed" : ""} ${drawer ? "drawer-open" : ""}`} style={adminUiStyle}>
    <aside className={`admin-sidebar ${drawer ? "open" : ""}`}>
      <div className="admin-brand"><div className="admin-mark">{String(brandSettings.logoUrl || "") ? <img src={String(brandSettings.logoUrl || "")} alt="" /> : "ML"}</div><div className="admin-brand-copy"><strong>{brandSettings.title || "MARH-LAB"}</strong><span>{brandSettings.subtitle || "CONTROL TOWER"}</span></div><button className="admin-collapse" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Menüyü genişlet" : "Menüyü daralt"}>{collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</button><button className="admin-mobile-close" onClick={() => setDrawer(false)} aria-label="Menüyü kapat"><X size={18} /></button></div>
      <button className={`admin-overview-link ${section === "overview" ? "active" : ""}`} title="Genel Bakış" onClick={() => navigate("overview")}><LayoutDashboard size={17} /><span>Genel Bakış</span></button>
      <button className={`admin-overview-link admin-settings-link ${section === "profile" ? "active" : ""}`} title="Ayarlar" onClick={() => navigate("profile")}><Settings size={17} /><span>Ayarlar</span></button>
      <nav className="admin-nav-groups" aria-label="Yönetim menüsü">{navGroups.map(({ id, label, icon: Icon, items }) => {
        const groupOpen = openGroup === id;
        return <div className={`admin-nav-group ${groupOpen ? "expanded" : ""}`} key={id}>
          <button className={`admin-nav-group-trigger ${items.some((item) => item.id === section) ? "active" : ""}`} title={label} aria-expanded={groupOpen} onClick={() => { setOpenGroup(groupOpen ? "" : id); if (collapsed) setCollapsed(false); }}><Icon size={17} /><span>{label}</span><ChevronDown className="nav-chevron" size={14} /></button>
          <div className="admin-subnav">{items.map((item) => <button key={item.id} className={section === item.id ? "active" : ""} onClick={() => navigate(item.id)} title={item.label}><i />{item.label}</button>)}</div>
        </div>;
      })}</nav>
      <div className="admin-sidebar-foot"><div className="admin-connection-card"><div className="connection-title"><span className={`status-dot ${syncState === "synced" ? "green" : syncState === "error" ? "red" : "amber"}`} />Sistem bağlantısı</div><strong>{syncLabel}</strong><small title={connectionDetail}>{connectionDetail}</small><div className="connection-status-line"><span>Bulut / Audit</span><span>{auditConfigured ? "Aktif" : "Kontrol"}</span></div></div><div className="admin-profile"><button className="profile-settings-trigger" title="Admin profil ve marka ayarları" onClick={() => navigate("profile")}><div className="profile-avatar">{safeText(brandSettings.displayName, "ML").slice(0, 2).toUpperCase()}</div><div className="profile-copy"><strong>{safeText(brandSettings.displayName, "MARH-LAB Admin")}</strong><span>Profil & marka ayarları</span></div></button><button title="Çıkış" onClick={onExit}><LogOut size={16} /></button></div></div>
    </aside>
    {drawer && <button className="admin-drawer-backdrop" onClick={() => setDrawer(false)} aria-label="Menüyü kapat" />}
    <main className="admin-main">
      <header className="admin-topbar"><button className="admin-menu-button" onClick={() => setDrawer(true)} aria-label="Menüyü aç"><Menu size={19} /></button><div className="admin-heading"><div className="admin-eyebrow">CONTROL TOWER <span>•</span> MARH-LAB</div><h1>{title}</h1><p>{subtitle}</p></div><div className="admin-top-actions">{(section === "overview" || section === "visits" || section === "analytics-overview") && <div className="period-picker"><CalendarDays size={15} /><select value={siteAnalyticsRange.allTime ? "all" : siteAnalyticsRange.startDate || siteAnalyticsRange.endDate ? "custom" : String(siteAnalyticsRange.days || 7)} onChange={(event) => { const value = event.target.value; setSiteAnalyticsRange(value === "all" ? { allTime: true } : value === "custom" ? { startDate: new Date().toISOString().slice(0,10), endDate: new Date().toISOString().slice(0,10) } : { days: Number(value) as 7 | 30 }); }}><option value="7">Son 7 gün</option><option value="30">Son 30 gün</option><option value="all">Tüm Zamanlar</option><option value="custom">Özel Tarih Aralığı</option></select>{!siteAnalyticsRange.allTime && (siteAnalyticsRange.startDate || siteAnalyticsRange.endDate) && <><input aria-label="Başlangıç tarihi" type="date" value={siteAnalyticsRange.startDate || ""} onChange={(event) => setSiteAnalyticsRange({ ...siteAnalyticsRange, startDate: event.target.value || undefined })} /><span>–</span><input aria-label="Bitiş tarihi" type="date" value={siteAnalyticsRange.endDate || ""} onChange={(event) => setSiteAnalyticsRange({ ...siteAnalyticsRange, endDate: event.target.value || undefined })} /></>}</div>}<button className="admin-ghost" disabled={refreshBusy} onClick={() => { onRefreshAudits(); onRefreshAnalytics(); }}><RefreshCw className={refreshBusy ? "refresh-icon-spinning" : ""} size={15} /><span>{refreshBusy ? "Yenileniyor..." : "Yenile"}</span></button>{(section.startsWith("members") || section === "overview") && <button className="admin-primary" onClick={openCreate}><Plus size={16} /> Yeni firma</button>}</div></header>
      {section === "overview" && <>
        <section className="admin-kpis dashboard-kpis"><Kpi icon={<Building2 size={16} />} label="Toplam firma" value={firms.length} note={`${activeCount} aktif · ${recoverableFirms.length} pasif / kurtarma`} tone="emerald" /><Kpi icon={<Users size={16} />} label="Tekil ziyaretçi / gün" value={siteAnalytics?.uniqueVisitorDays ?? "—"} note="Günlük anonim oturum kimlikleri toplamı" tone="blue" /><Kpi icon={<Activity size={16} />} label="Ana ekran görüntüleme" value={siteAnalytics?.totalViews ?? "—"} note={analyticsRangeLabel(siteAnalyticsRange)} tone="violet" /><Kpi icon={<ShieldCheck size={16} />} label="Denetim / senkron işlemi" value={audits.length} note={`${criticalCount} kritik hareket · ${auditConfigured ? "Edge bağlı" : "Yerel kayıt"}`} tone="amber" /></section>
        <OverviewExtras firms={firms} onOpenFirm={(firm) => { const match = firms.find((f) => f.id === firm.id); if (match) setSelectedFirm(match); }} navigate={navigate} lastLoginFallback={(firm) => { const match = firms.find((f) => f.id === firm.id); return (match && firmSummary(match)?.lastLoginAt) || null; }} />
        <section className="dashboard-grid"><div className="admin-card chart-card"><div className="admin-card-head"><div><div className="admin-eyebrow">TRAFİK & OPERASYON</div><h2>Günlük ziyaret ve işlem hareketi</h2><p>{analyticsRangeLabel(siteAnalyticsRange)} · En yüksek ziyaret günü yeşil vurgulanır.</p></div><button className="admin-ghost" disabled={siteAnalyticsLoading} onClick={onRefreshAnalytics} title="Analitiği yenile"><RefreshCw className={siteAnalyticsLoading ? "refresh-icon-spinning" : ""} size={14} />{siteAnalyticsLoading ? "Yenileniyor..." : "Analitiği yenile"}</button></div>{siteAnalyticsError && <AdminRequestError message={siteAnalyticsError} onRelogin={onRequestLogin} sessionAvailable={auditSessionAvailable} className="analytics-state-error" />}{siteAnalytics && !siteAnalyticsError && siteAnalytics.totalViews === 0 && analyticsOperationCount === 0 && <div className="analytics-empty-state" role="status">site_analytics: çağrı başarılı; seçilen aralıkta 0 ziyaret/işlem.</div>}{siteAnalyticsLoading ? <div className="admin-empty">Ziyaret analitiği yenileniyor…</div> : <ActivityChart analytics={siteAnalytics} />}</div><div className="admin-card gauge-card"><div className="admin-card-head"><div><div className="admin-eyebrow">AKTİF FİRMA & BULUT</div><h2>Operasyon sağlığı</h2><p>Firma aktifliği ve bulut bağlantısının anlık durumu.</p></div><span className="glass-pill"><span className={`status-dot ${syncState === "synced" ? "green" : "amber"}`} />{syncLabel}</span></div><RingGauge percent={firms.length ? activeCount / firms.length * 100 : 0} label="aktif firma" detail={`${activeCount} / ${firms.length} kayıt aktif · ${auditConfigured ? "Audit Edge bağlantısı hazır" : "Audit bağlantısı bekleniyor"}`} /><div className="gauge-foot"><span>Bulut bağlantısı</span><b className={syncState === "synced" || syncState === "local" ? "text-green" : "text-amber"}>{syncLabel}</b></div></div></section>
        <section className="dashboard-grid lower-grid"><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">FİRMA PORTFÖYÜ</div><h2>Üye / firma özeti</h2></div><button className="admin-text-button" onClick={() => navigate("members-all")}>Tüm firmalar <ChevronRight size={14} /></button></div><div className="mini-firm-list">{firms.slice(0, 5).map((firm) => <FirmMini key={firm.id} firm={firm} summary={firmSummary(firm)} onOpen={() => setSelectedFirm(firm)} />)}{!firms.length && <div className="admin-empty">Firma kaydı bulunmuyor.</div>}</div></div><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">YAKLAŞIK KONUM</div><h2>En yoğun şehirler</h2><p>Konum, yalnız hosting proxy başlığı sunuyorsa yaklaşık il/ülke bilgisidir.</p></div><button className="icon-ghost" onClick={() => navigate("visits")} title="Ziyaret detayları"><Globe2 size={16} /></button></div><RankList items={siteAnalytics?.cities.map((item) => ({ name: item.name, detail: item.country || "Ülke belirtilmedi", count: item.count })) || []} empty="Henüz yaklaşık konum verisi yok." /></div></section>
        <section className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">SON HAREKETLER</div><h2>Denetim akışı</h2></div><button className="admin-text-button" onClick={() => navigate("audit")}>Denetim günlüğü <ChevronRight size={14} /></button></div><AuditRows items={audits.slice(0, 5)} firmOf={auditFirmOf} /></section>
      </>}
      {section === "analytics-overview" && <section className="analytics-overview-page">
        {siteAnalyticsError && <AdminRequestError message={siteAnalyticsError} onRelogin={onRequestLogin} sessionAvailable={auditSessionAvailable} className="analytics-state-error" />}
        {siteAnalytics && !siteAnalyticsError && siteAnalytics.totalViews === 0 && analyticsOperationCount === 0 && <div className="analytics-empty-state" role="status">site_analytics: çağrı başarılı; seçilen aralıkta ziyaret ve işlem kaydı yok (0 kayıt).</div>}
        <div className="traffic-summary-grid analytics-overview-kpis">
          <Kpi icon={<Globe2 size={15} />} label="Ana ekran ziyaretleri" value={siteAnalytics?.totalViews ?? "—"} note={analyticsRangeLabel(siteAnalyticsRange)} tone="emerald" />
          <Kpi icon={<Users size={15} />} label="Tekil oturum / gün" value={siteAnalytics?.uniqueVisitorDays ?? "—"} note="Günlük anonim kimlik toplamı" tone="blue" />
          <Kpi icon={<Activity size={15} />} label="Denetim işlemleri" value={siteAnalytics ? analyticsOperationCount : "—"} note="Seçili analitik dönemi" tone="violet" />
        </div>
        <div className="dashboard-grid analytics-overview-grid">
          <div className="admin-card chart-card analytics-trend-card"><div className="admin-card-head"><div><div className="admin-eyebrow">SON DÖNEM EĞİLİMİ</div><h2>Ziyaret ve işlem hareketi</h2><p>{analyticsRangeLabel(siteAnalyticsRange)} · Günlük anonim ziyaretler ve denetim işlemleri.</p></div><button className="admin-ghost" disabled={siteAnalyticsLoading} onClick={onRefreshAnalytics}><RefreshCw className={siteAnalyticsLoading ? "refresh-icon-spinning" : ""} size={14} />{siteAnalyticsLoading ? "Yenileniyor..." : "Analitiği yenile"}</button></div>{siteAnalyticsLoading ? <div className="admin-empty">Trafik verileri yenileniyor…</div> : <ActivityChart analytics={siteAnalytics} />}</div>
          <div className="admin-card analytics-device-card"><div className="admin-card-head"><div><div className="admin-eyebrow">CİHAZ DAĞILIMI</div><h2>Ziyaretçi cihazları</h2><p>Seçili dönem içindeki cihaz türlerine göre dağılım.</p></div><BarChart3 size={17} /></div><RankList items={siteAnalytics?.devices || []} empty={siteAnalyticsError ? "Cihaz dağılımı yüklenemedi; yukarıdaki hata kodunu kontrol edin." : "Henüz cihaz verisi yok (0 kayıt)."} /></div>
          <div className="admin-card analytics-quick-card"><div className="analytics-quick-icon"><Globe2 size={19} /></div><div><div className="admin-eyebrow">DETAYLI TRAFİK RAPORU</div><h2>Ziyaret & Konum</h2><p>Ülke/şehir sıralaması, cihaz dağılımı ve ziyaret grafiğinin ayrıntılarına geçin.</p></div><button className="admin-primary" onClick={() => navigate("visits")}>Ziyaret & Konum detayına git <ChevronRight size={15} /></button></div>
        </div>
      </section>}
      {section === "visits" && <section className="traffic-page"><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">ANA EKRAN · {analyticsRangeLabel(siteAnalyticsRange)}</div><h2>Ziyaret & yaklaşık konum analitiği</h2><p>Konum bilgisi proxy başlığı veya sunucuda kısa zaman aşımıyla sorgulanan GeoIP üzerinden yaklaşık şehir/ülke bilgisidir. Ham IP, tam user-agent ve doğrudan tanımlayıcılar site_visits tablosuna yazılmaz.</p></div><button className="admin-primary" disabled={siteAnalyticsLoading} onClick={onRefreshAnalytics}><RefreshCw className={siteAnalyticsLoading ? "refresh-icon-spinning" : ""} size={15} /> {siteAnalyticsLoading ? "Yenileniyor..." : "Analitiği yenile"}</button></div>{siteAnalyticsError && <AdminRequestError message={siteAnalyticsError} onRelogin={onRequestLogin} sessionAvailable={auditSessionAvailable} className="analytics-state-error" />}{siteAnalyticsLoading && <div className="admin-empty">Trafik verileri yenileniyor…</div>}{siteAnalytics && !siteAnalyticsError && siteAnalytics.totalViews === 0 && analyticsOperationCount === 0 && <div className="analytics-empty-state" role="status">site_analytics: çağrı başarılı; seçilen aralıkta ziyaret ve işlem kaydı yok (0 kayıt).</div>}<div className="traffic-summary-grid"><Kpi label="Toplam görüntüleme" value={siteAnalytics?.totalViews ?? "—"} note="Tekilleştirilmiş oturum / yol / gün" tone="emerald" /><Kpi label="Tekil oturum / gün" value={siteAnalytics?.uniqueVisitorDays ?? "—"} note="Günler arası kimlik ilişkilendirilmez" tone="blue" /><Kpi label="Ölçüm dönemi" value={siteAnalytics?.allTime ? "Tüm Zamanlar" : siteAnalytics?.startDate && siteAnalytics?.endDate ? `${siteAnalytics.startDate} – ${siteAnalytics.endDate}` : `Son ${siteAnalyticsRange.days || 7} gün`} note="UTC takvim günleri" tone="violet" /></div><ActivityChart analytics={siteAnalytics} /></div><div className="dashboard-grid"><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">CİHAZ DAĞILIMI</div><h2>Cihaz türleri</h2></div></div><RankList items={siteAnalytics?.devices || []} empty="Henüz cihaz verisi yok." /></div><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">ÜLKE DAĞILIMI</div><h2>En çok ziyaret gelen ülkeler</h2></div></div><RankList items={siteAnalytics?.countries || []} empty="Ülke başlığı sağlanmadı veya henüz veri yok." /></div></div><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">İL / ŞEHİR DAĞILIMI</div><h2>En çok ziyaret gelen şehirler</h2><p>Şehir bilgisi proxy başlığı veya sunucu tarafı yaklaşık GeoIP yanıtından gelir; yanıt yoksa boş kalır.</p></div></div><RankList items={siteAnalytics?.cities.map((item) => ({ name: item.name, detail: item.country || "Ülke belirtilmedi", count: item.count })) || []} empty="Yaklaşık şehir verisi henüz yok." /></div><div className="privacy-note"><ShieldCheck size={16} /><span>Gizlilik sınırı: Bu rapor günlük tuzlanmış anonim oturum hash'lerini, cihaz türünü, yolu ve varsa yaklaşık konum başlıklarını kullanır. Ham IP, kullanıcı adı, parola, müşteri/teklif içeriği veya tam tarayıcı user-agent'ı site ziyaret tablosuna yazılmaz. Günlük hash'ler farklı tarihler arasında eşleştirilemez.</span></div></section>}
      {section.startsWith("members") && <section className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">TENANTS · SAYISAL ÖZET</div><h2>{section === "members-active" ? "Aktif firmalar" : section === "members-recovery" ? "Pasif / kurtarılabilir firmalar" : "Tüm üyeler ve firmalar"}</h2><p>İçerik ve kimlik bilgileri gösterilmez. Firma detayında yalnız plan, durum, tarih, cihaz özeti ve kayıt adetleri yer alır.</p></div><button className="admin-primary" onClick={openCreate}><Plus size={16} /> Yeni firma</button></div><div className="admin-toolbar"><label className="admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Firma, kullanıcı, yetkili veya şehir ara" /></label><span>{filteredFirms.length} firma</span></div>{section === "members-all" && <div className="admin-filter-chips" role="group" aria-label="Firma filtresi">{([["all", "Tümü"], ["active", "Aktif"], ["inactive", "Pasif"], ["expiring", "Süresi yaklaşan"], ["expired", "Süresi dolan"], ["no-login", "Girişi olmayan"]] as Array<[FirmFilter, string]>).map(([id, label]) => { const count = firms.filter((firm) => matchesFirmFilter(firm, id)).length; return <button key={id} type="button" className={"admin-chip" + (firmFilter === id ? " active" : "")} aria-pressed={firmFilter === id} onClick={() => setFirmFilter(id)}>{label}<b>{count}</b></button>; })}</div>}{showForm && <div className="admin-form admin-firm-form"><h3>{editingId ? "Firma kaydını düzenle" : "Yeni firma / kullanıcı"}</h3>
{!editingId && <p className="admin-form-hint">Demo sonrası firmaya hesap açmak için bilgileri girin. Kaydedince giriş bilgilerini kopyalayıp firmaya iletebileceğiniz bir pencere açılır.</p>}
<div className="admin-form-grid">
<label>Firma adı *<input value={form.companyName || ""} aria-invalid={Boolean(formErrors.companyName)} onChange={(event) => { const companyName = event.target.value; setForm((current) => ({ ...current, companyName, ...(!editingId && !usernameTouched ? { username: suggestUsername(companyName) } : {}) })); }} />{formErrors.companyName && <small className="admin-field-error">{formErrors.companyName}</small>}</label>
<label>Yetkili / kullanıcı<input value={form.ownerName || ""} onChange={(event) => setForm({ ...form, ownerName: event.target.value })} /></label>
<label>Kullanıcı adı *<input value={form.username || ""} readOnly={Boolean(editingId)} aria-readonly={Boolean(editingId)} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={Boolean(formErrors.username)} onChange={(event) => { setUsernameTouched(true); setForm({ ...form, username: event.target.value }); }} />{editingId ? <small className="admin-field-note">Kullanıcı adı giriş hesabına bağlıdır, sonradan değiştirilemez.</small> : <small className="admin-field-note">Küçük harf, rakam, nokta, tire, alt çizgi.</small>}{formErrors.username && <small className="admin-field-error">{formErrors.username}</small>}</label>
<label>{editingId ? "Yeni şifre (isteğe bağlı)" : "Giriş şifresi *"}<span className="admin-password-field"><input type={showFormPassword ? "text" : "password"} autoComplete="new-password" value={form.password || ""} aria-invalid={Boolean(formErrors.password)} placeholder={editingId ? "Boş bırakılırsa değişmez" : "En az 8 karakter"} onChange={(event) => setForm({ ...form, password: event.target.value })} /><button type="button" className="icon-ghost" aria-label={showFormPassword ? "Şifreyi gizle" : "Şifreyi göster"} onClick={() => setShowFormPassword((v) => !v)}>{showFormPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button><button type="button" className="admin-ghost admin-generate" onClick={() => { setForm({ ...form, password: generatePassword() }); setShowFormPassword(true); }}><Wand2 size={14} /> Üret</button></span>{formErrors.password && <small className="admin-field-error">{formErrors.password}</small>}</label>
<label>Telefon<input type="tel" value={form.phone || ""} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
<label>Şehir<input value={form.city || ""} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
<label>Plan<select value={form.plan || "7 Günlük Demo"} onChange={(event) => setForm({ ...form, plan: event.target.value })}>{!([ "7 Günlük Demo", "1 Ay", "12 Ay", "Enterprise (12 Ay)" ].includes(form.plan || "7 Günlük Demo")) && <option>{form.plan}</option>}<option>7 Günlük Demo</option><option>1 Ay</option><option>12 Ay</option><option>Enterprise (12 Ay)</option></select></label>
<label>Rol<select value={form.role || "Üye"} onChange={(event) => setForm({ ...form, role: event.target.value })}><option>Üye</option><option>Firma yöneticisi</option><option>Operatör</option></select></label>
{!editingId && <label className="admin-starter-toggle"><span><input type="checkbox" checked={form.starterTemplate !== false} onChange={(event) => setForm({ ...form, starterTemplate: event.target.checked })} /> Başlangıç şablonunu ekle</span><small className="admin-field-note">Örnek fiyat listesi (il/ilçe birim fiyatları), PDF ayarları (teklif öneki, KDV, kâr oranı, “ÖRNEK” filigranı) ve silinebilir bir örnek müşteri. Hepsi “örnek” olarak işaretlidir ve firma düzenleyebilir.</small></label>}
</div><div className="admin-form-actions"><button className="admin-ghost" onClick={() => setShowForm(false)}>Vazgeç</button><button className="admin-primary" onClick={saveFirm}><Check size={16} /> {editingId ? "Değişiklikleri kaydet" : "Firmayı oluştur"}</button></div></div>}<div className="admin-table-wrap"><table className="admin-table member-table"><thead><tr><th>Firma / kullanıcı</th><th>Plan / durum</th><th>Oluşturulma / güncelleme</th><th>Kayıt özeti</th><th>İşlemler</th></tr></thead><tbody>{filteredFirms.map((firm) => { const summary = firmSummary(firm); return <tr key={firm.id}><td><button className="firm-name-button" onClick={() => setSelectedFirm(firm)}><b>{firm.companyName}</b><small>{firm.username} · {firm.role || "Üye"}</small></button></td><td><span className={`admin-badge ${firm.isActive === false ? "danger" : "success"}`}>{firm.isActive === false ? "Pasif" : "Aktif"}</span><small>{firm.plan || summary?.plan || "Plan belirtilmedi"} · {trDateLabel(firm.expiresAt || summary?.expiresAt) || "Süre belirtilmedi"}</small><ExpiryBadge value={firm.expiresAt || summary?.expiresAt} />{firm.hasLogin === false && <span className="admin-badge warn">Giriş hesabı yok</span>}</td><td><span>{dateLabel(summary?.createdAt)}</span><small>Son güncelleme: {dateLabel(summary?.lastUpdatedAt)}</small></td><td><span>{countText(summary?.customerCount)} müşteri · {countText(summary?.quoteCount)} teklif</span><small>{summary?.lastLoginAt ? "Son giriş: " + dateLabel(summary.lastLoginAt) : "Son giriş: —"}</small></td><td><div className="admin-row-actions"><button title="Özet detayını aç" aria-label="Özet detayını aç" onClick={() => setSelectedFirm(firm)}><Gauge size={15} /></button><button title="Düzenle" aria-label="Düzenle" onClick={() => openEdit(firm)}><Edit3 size={15} /></button>{onSetPassword && <button title="Şifre sıfırla" aria-label="Şifre sıfırla" onClick={() => setPasswordTarget(firm)}><KeyRound size={15} /></button>}<button aria-label={firm.isActive === false ? "Yeniden aktifleştir" : "Askıya al"} title={firm.isActive === false ? "Yeniden aktifleştir" : "Askıya al"} onClick={() => setStatusConfirm({ firm, active: firm.isActive === false })}><ShieldCheck size={15} /></button><button aria-label="Firma panelini aç" title="Firma panelini aç" onClick={() => onOpenMember(firm)}><ChevronRight size={15} /></button><button aria-label="Listeden çıkar" title="Listeden çıkar" className="danger-action" onClick={() => setConfirmRemove(firm)}><Trash2 size={15} /></button></div></td></tr>; })}</tbody></table><div className="admin-firm-cards">{filteredFirms.map((firm) => { const summary = firmSummary(firm); return <article className="admin-firm-card" key={"card-" + firm.id}>
<button type="button" className="firm-name-button" onClick={() => setSelectedFirm(firm)}><b>{firm.companyName}</b><small>{firm.username}</small></button>
<div className="admin-firm-card-badges"><span className={`admin-badge ${firm.isActive === false ? "danger" : "success"}`}>{firm.isActive === false ? "Pasif" : "Aktif"}</span><ExpiryBadge value={firm.expiresAt || summary?.expiresAt} />{firm.hasLogin === false && <span className="admin-badge warn">Giriş hesabı yok</span>}</div>
<small className="admin-firm-card-meta">{firm.plan || summary?.plan || "Plan belirtilmedi"} · {countText(summary?.customerCount)} müşteri · {countText(summary?.quoteCount)} teklif</small>
<div className="admin-row-actions admin-firm-card-actions"><button type="button" onClick={() => setSelectedFirm(firm)}><Gauge size={15} /> Detay</button><button type="button" onClick={() => openEdit(firm)}><Edit3 size={15} /> Düzenle</button>{onSetPassword && <button type="button" onClick={() => setPasswordTarget(firm)}><KeyRound size={15} /> Şifre</button>}<button type="button" onClick={() => setStatusConfirm({ firm, active: firm.isActive === false })}><ShieldCheck size={15} /> {firm.isActive === false ? "Aktifleştir" : "Askıya al"}</button><button type="button" onClick={() => onOpenMember(firm)}><ChevronRight size={15} /> Panele git</button></div>
</article>; })}</div>{!filteredFirms.length && <div className="admin-empty admin-empty-firms">{query || firmFilter !== "all" ? "Arama veya filtreyle eşleşen firma yok." : section === "members-recovery" ? "Bu listede pasif firma yok." : "Henüz firma kaydı yok."}{!firms.length && section !== "members-recovery" && <button type="button" className="admin-primary" onClick={openCreate}><Plus size={15} /> İlk firmayı oluştur</button>}</div>}</div>
        {section === "members-recovery" && <div className="admin-restore-section"><div className="admin-card-head"><div><div className="admin-eyebrow">KURTARMA / TOMBSTONE</div><h2>Pasif veya listeden çıkarılan firmalar</h2><p>Geri yükleme tombstone kaydını temizler veya pasif kaydı aktif eder.</p></div><span className="admin-badge neutral">{recoverableFirms.length} kayıt</span></div>{recoverableFirms.length ? <div className="recovery-list">{recoverableFirms.map((entry) => <div className="recovery-item" key={`${entry.firm.id}-${entry.deletedAt || "inactive"}`}><div><b>{entry.firm.companyName}</b><small>{entry.firm.username} · {entry.deletedAt ? `Çıkarılma: ${dateLabel(entry.deletedAt)}` : "Pasif kayıt"}</small></div><button className="admin-primary" onClick={() => setConfirmRestore(entry)}><RefreshCw size={14} /> Geri Yükle / Yeniden Aktifleştir</button></div>)}</div> : <div className="admin-empty">Kurtarılabilir firma kaydı bulunmuyor.</div>}</div>}
      </section>}
      {section === "audit" && <section className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">KİM · NE ZAMAN · NEREDEN · NE YAPTI?</div><h2>Denetim günlüğü</h2><p>IP, cihaz veya değişiklik özeti kaydedilemediyse boş gösterilir; sentetik veri üretilmez.</p></div><div className="audit-head-actions"><span className="admin-badge neutral"><Filter size={13} /> {filteredAudits.length} kayıt</span><button className="admin-ghost" onClick={() => exportAudits("csv")}><Download size={15} /> CSV İndir</button><button className="admin-ghost" onClick={() => exportAudits("xlsx")}><FileSpreadsheet size={15} /> Excel İndir</button><button className="admin-ghost" onClick={() => exportAudits("json")}><Download size={15} /> JSON İndir</button><button className="admin-ghost" onClick={() => setAuditClearConfirm("older_than_30_days")}><Trash2 size={14} /> 30 Günden Eskileri Temizle</button><button className="admin-danger" onClick={() => setAuditClearConfirm("all")}><Trash2 size={14} /> Günlüğü Temizle</button></div></div><div className="audit-filters"><label className="admin-search"><Search size={15} /><input value={auditQuery} onChange={(event) => setAuditQuery(event.target.value)} placeholder="Kullanıcı, IP, cihaz, modül, kayıt ara" /></label><select value={auditAction} onChange={(event) => setAuditAction(event.target.value)}><option value="all">Tüm işlemler</option>{Object.entries(actionLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select><select aria-label="Firmaya göre filtrele" value={auditFirm} onChange={(event) => { setAuditFirm(event.target.value); setAuditLimit(50); }}><option value="all">Tüm firmalar</option>{auditFirmOptions.map((name) => <option key={name} value={name}>{name}</option>)}<option value="none">Firmaya bağlı olmayan</option></select><input aria-label="Başlangıç tarihi" type="date" value={auditStart} onChange={(event) => setAuditStart(event.target.value)} /><input aria-label="Bitiş tarihi" type="date" value={auditEnd} onChange={(event) => setAuditEnd(event.target.value)} /></div>{auditError && <AdminRequestError message={auditError} onRelogin={onRequestLogin} sessionAvailable={auditSessionAvailable} />}{!auditConfigured && !auditError && <div className="admin-warning"><AlertTriangle size={17} /><span>audit_logs bağlantısı yapılandırılmadı; aşağıdaki kayıtlar yalnızca bu tarayıcıdaki yerel olayları temsil edebilir.</span></div>}{!auditLoading && auditConfigured && audits.length === 0 && <div className="analytics-empty-state" role="status">audit_logs: çağrı başarılı; sonuç boş (0 kayıt).</div>}{auditLoading ? <div className="admin-empty">Audit kayıtları yükleniyor…</div> : <><AuditRows items={filteredAudits.slice(0, auditLimit)} detailed firmOf={auditFirmOf} />{filteredAudits.length > auditLimit && <div className="admin-load-more"><button type="button" className="admin-ghost" onClick={() => setAuditLimit((n) => n + 50)}>Daha fazla göster ({filteredAudits.length - auditLimit} kayıt daha)</button></div>}</>}</section>}
      {section === "sales-billing" && <BillingSection firms={firms} showToast={showToast} serviceName={legalInfo.service_name} />}
      {section === "sales-packages" && <PackagesSection firms={firms} showToast={showToast} />}
      {section === "sales-demos" && <DemoSection firms={firms} showToast={showToast} />}
      {section === "sales-announcements" && <AnnouncementsSection firms={firms} showToast={showToast} />}
      {section === "security-logins" && <SecuritySection firms={firms} showToast={showToast} mode="logins" />}
      {section === "security-alerts" && <SecuritySection firms={firms} showToast={showToast} mode="alerts" />}
      {section === "profile" && <section className="admin-profile-settings">
        <header className="admin-card profile-settings-intro"><div><div className="admin-eyebrow">HESAP · MARKA · OTURUM</div><h2>Admin Profil & Marka Ayarları</h2><p>Ayarlar yalnızca bu yönetici tarayıcısında saklanır; admin paneli ve giriş ekranı markalamasını günceller.</p></div></header>
        <section className="admin-card profile-settings-card"><div className="profile-section-heading"><div className="profile-section-icon"><Users size={16} /></div><div><div className="admin-eyebrow">HESAP</div><h2>Yönetici Kimliği</h2><p>Admin panelinde görünecek isim ve unvan.</p></div></div><div className="admin-form-grid profile-identity-grid"><label>Admin görünen adı / unvanı<input value={brandSettings.displayName} onChange={(e) => onBrandChange({ ...brandSettings, displayName: e.target.value })} /></label></div></section>
        <section className="admin-card profile-settings-card"><div className="profile-section-heading"><div className="profile-section-icon"><LayoutDashboard size={16} /></div><div><div className="admin-eyebrow">MARKALAMA</div><h2>Admin Paneli & Giriş Markalaması</h2><p>Başlık, alt başlık ve logo önizlemesi hem admin panelinde hem giriş ekranında kullanılır.</p></div></div><div className="admin-form-grid profile-brand-grid"><label>MARH-LAB marka başlığı<input value={brandSettings.title} onChange={(e) => onBrandChange({ ...brandSettings, title: e.target.value })} /></label><label>Marka alt başlığı<input value={brandSettings.subtitle} onChange={(e) => onBrandChange({ ...brandSettings, subtitle: e.target.value })} /></label><label>Logo URL (SVG/PNG)<input value={String(brandSettings.logoUrl || "").startsWith("data:") ? "" : String(brandSettings.logoUrl || "")} onChange={(e) => onBrandChange({ ...brandSettings, logoUrl: e.target.value })} placeholder="https://..." /></label><label>Logo dosyası (PNG/SVG)<input type="file" accept="image/png,image/svg+xml" onChange={(e) => { const file=e.target.files?.[0]; if(!file) return; if(file.size>1024*1024){showToast("Logo 1 MB altında olmalıdır.");return;} const reader=new FileReader(); reader.onload=()=>onBrandChange({ ...brandSettings, logoUrl:String(reader.result||"") }); reader.readAsDataURL(file); }} /></label></div>{String(brandSettings.logoUrl || "") && <div className="brand-preview"><img src={String(brandSettings.logoUrl || "")} alt="Logo önizleme" /><span>Admin paneli, giriş ekranı ve ana site header logosu</span></div>}</section>
        <section className="admin-card profile-settings-card visual-settings-card"><div className="profile-section-heading"><div className="profile-section-icon"><Settings size={16} /></div><div><div className="admin-eyebrow">GÖRSEL SİSTEM</div><h2>Görsel Arayüz Ayarları</h2><p>Yüzey modu, kart köşeleri, içerik yoğunluğu ve metin kontrastı anında admin arayüzüne uygulanır.</p></div></div><div className="admin-form-grid profile-brand-grid"><label>Yüzey modu<select value={uiSettings.mode} onChange={(e) => onUiChange({ ...uiSettings, mode: e.target.value as AdminUiSettings["mode"] })}><option value="dark">Koyu</option><option value="glass">Cam yüzey</option><option value="light">Açık</option></select></label><label>Kart köşe yuvarlaklığı<select value={uiSettings.radius} onChange={(e) => onUiChange({ ...uiSettings, radius: e.target.value as AdminUiSettings["radius"] })}><option value="compact">Kompakt</option><option value="rounded">Yuvarlak</option><option value="soft">Yumuşak</option></select></label><label>İçerik yoğunluğu<select value={uiSettings.density} onChange={(e) => onUiChange({ ...uiSettings, density: e.target.value as AdminUiSettings["density"] })}><option value="comfortable">Rahat</option><option value="compact">Yoğun</option></select></label><label>Metin kontrastı<select value={uiSettings.contrast} onChange={(e) => onUiChange({ ...uiSettings, contrast: e.target.value as AdminUiSettings["contrast"] })}><option value="standard">Standart</option><option value="high">Yüksek kontrast</option></select></label></div></section>
        {glassPrefs && glassSystem && onGlassChange && <GlassSettingsCard variant="admin" prefs={glassPrefs} system={glassSystem} onChange={onGlassChange} wallpaper={wallpaper} />}
        <section className="admin-card profile-settings-card"><div className="profile-section-heading"><div className="profile-section-icon"><ShieldCheck size={16} /></div><div><div className="admin-eyebrow">GÜVENLİK</div><h2>Oturum & Güvenlik</h2><p>Oturum süresi ve tüm cihazlardaki admin oturumlarını geçersiz kılma.</p></div></div><div className="profile-session-card"><div><b>Aktif admin oturum süresi: 8 saat</b><small>Oturum imzalıdır; süre dolunca yeniden giriş gerekir. Tüm oturumları sonlandırma sunucu epoch değerini artırarak mevcut cihazlar dahil oturumları geçersiz kılar.</small></div><button className="admin-danger" onClick={() => setProfileSaving(true)}><LogOut size={14} /> Tüm oturumları sonlandır</button></div></section>
        <LegalSettingsCard firms={firms} showToast={showToast} />
      </section>}
      {section === "health" && <section className="dashboard-grid health-grid"><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">BAĞLANTI</div><h2>Sistem ve bulut sağlığı</h2></div><span className="glass-pill"><span className={`status-dot ${syncState === "synced" ? "green" : "amber"}`} />{syncLabel}</span></div><div className="health-checks"><HealthCheck label="Supabase proje yapılandırması" ok={syncState !== "error"} detail={syncMessage || "Uygulama bulut senkronizasyon durumunu bildirir."} /><HealthCheck label="Admin audit Edge Function" ok={auditConfigured} detail={auditConfigured ? "Yönetici audit oturumu etkin." : "Audit verisine erişim bulunamadı; yerel auditler korunur."} /><HealthCheck label="site_visits istatistik uçları" ok={Boolean(siteAnalytics)} detail={siteAnalytics ? "Özet admin oturumu ile okunabildi." : "SQL migration ve Edge Function deploy edildikten sonra kullanılabilir."} /></div></div><div className="admin-card"><div className="admin-card-head"><div><div className="admin-eyebrow">GİZLİLİK TASARIMI</div><h2>Veri minimizasyonu</h2></div><ShieldCheck size={18} className="text-green" /></div><ul className="privacy-list"><li>Ziyaret bildirimi tarayıcı oturumunda bir kez gönderilir.</li><li>Anonim oturum ID'si sunucuda günlük HMAC-SHA256 hash'e dönüştürülür.</li><li>Ziyaret tablosuna ham IP veya tam user-agent yazılmaz.</li><li>Proxy konumu yoksa yalnız sunucu belleğinde 2 saniyelik yaklaşık GeoIP sorgusu yapılır; ham IP site_visits tablosuna yazılmaz.</li><li>Firma özetlerinde müşteri ve teklif içerikleri yer almaz.</li></ul><p className="privacy-disclaimer">Bu teknik gizlilik önlemleri tek başına hukuki KVKK uyum değerlendirmesi değildir; site aydınlatma metni, saklama süresi ve hukuki dayanak ayrıca gözden geçirilmelidir.</p></div></section>}
    </main>
    {passwordTarget && onSetPassword && <PasswordResetDialog firm={passwordTarget} hasLogin={passwordTarget.hasLogin} onCancel={() => setPasswordTarget(null)} onSubmit={async (password) => { const firm = passwordTarget; await onSetPassword(firm.username, password); setPasswordTarget(null); setCredentials({ firm, password, reset: firm.hasLogin !== false }); setFirms((current) => current.map((item) => item.username.toLowerCase() === firm.username.toLowerCase() ? { ...item, hasLogin: true, password: "" } : item)); onAudit({ actor: "marhlab-admin", action: "update", module: "tenants", record_id: firm.id, details: `${firm.companyName} giriş şifresi yönetici tarafından ${firm.hasLogin === false ? "belirlendi" : "sıfırlandı"}.` }); }} />}
      {credentials && <CredentialsDialog firm={credentials.firm} password={credentials.password} reset={credentials.reset} onClose={() => setCredentials(null)} showToast={showToast} />}
      {confirmRemove && <div className="admin-modal-backdrop"><div className="admin-confirm"><div className="admin-danger-icon"><Trash2 size={19} /></div><h3>Firmayı listeden çıkar?</h3><p><b>{confirmRemove.companyName}</b> ({confirmRemove.username}) pasif yapmak yerine tenant listesinden çıkarılacak. Fiziksel bağlı veri silinmesi garanti edilmez. Kayıt kurtarılabilir tombstone listesine eklenir.</p><div className="admin-form-actions"><button className="admin-ghost" onClick={() => setConfirmRemove(null)}>Vazgeç</button><button className="admin-danger" onClick={removeFirm}>Çıkar ve logla</button></div></div></div>}
    {confirmRestore && <div className="admin-modal-backdrop"><div className="admin-confirm" role="dialog" aria-modal="true" aria-labelledby="restore-title"><div className="admin-restore-icon"><RefreshCw size={19} /></div><h3 id="restore-title">Firmayı geri yükle ve aktifleştir?</h3><p><b>{confirmRestore.firm.companyName}</b> ({confirmRestore.firm.username}) aktif firma listesine alınacak, tombstone kaydı temizlenecek ve işlem audit günlüğüne yazılacak.</p><div className="admin-form-actions"><button className="admin-ghost" onClick={() => setConfirmRestore(null)}>Vazgeç</button><button className="admin-primary" onClick={restoreFirm}><RefreshCw size={15} /> Onayla ve geri yükle</button></div></div></div>}
    {liveSelectedFirm && <FirmSummaryModal firm={liveSelectedFirm} summary={firmSummary(liveSelectedFirm)} onClose={closeFirmDrawer} onChange={(next, message) => recordFirmChange(liveSelectedFirm, next, message)} onServerChange={(next) => applyServerFirmChange(liveSelectedFirm, next)} onStatusChange={(active) => setStatusConfirm({ firm: selectedFirm, active })} onSupport={() => onOpenMember(selectedFirm)} onResetPassword={onSetPassword ? () => { setPasswordTarget(selectedFirm); } : undefined} onExportBackup={onExportFirmBackup ? () => { const firm = selectedFirm; setBackupBusy(firm.id); void onExportFirmBackup(firm).catch((error) => showToast("Yedek alınamadı: " + (error instanceof Error ? error.message : String(error)))).finally(() => setBackupBusy(null)); } : undefined} backupBusy={backupBusy === selectedFirm.id} showToast={showToast} />}
    {auditClearConfirm && <ConfirmAction title={auditClearConfirm === "all" ? "Tüm denetim günlüğü silinsin mi?" : "30 günden eski kayıtlar silinsin mi?"} message={auditClearConfirm === "all" ? "Audit kayıtları kalıcı olarak temizlenecek. İşlemin özeti yeni bir audit kaydı olarak eklenecek." : "30 günden eski audit kayıtları silinecek. İşlemin özeti yeni bir audit kaydı olarak eklenecek."} confirmLabel="Temizle ve logla" onCancel={() => setAuditClearConfirm(null)} onConfirm={async () => { const scope=auditClearConfirm; setAuditClearConfirm(null); try { const count=await onClearAudits(scope); showToast(`${count} audit kaydı temizlendi; işlem günlüğe yazıldı.`); } catch (error) { showToast(error instanceof Error ? error.message : "Audit temizliği başarısız."); } }} />}
    {statusConfirm && <ConfirmAction title={statusConfirm.active ? "Firma yeniden aktifleştirilsin mi?" : "Üyelik askıya alınsın/iptal edilsin mi?"} message={`${statusConfirm.firm.companyName} (${statusConfirm.firm.username}) durumu değiştirilecek ve buluta/audit günlüğüne işlenecek.`} confirmLabel="Onayla" onCancel={() => setStatusConfirm(null)} onConfirm={updateFirmStatus} />}
    {profileSaving && <ConfirmAction title="Tüm admin oturumları sonlandırılsın mı?" message="Sunucu tarafındaki oturum epoch değeri artırılır. Bu cihaz dahil mevcut tüm admin oturumları derhal geçersiz olur." confirmLabel="Tümünü sonlandır" onCancel={() => setProfileSaving(false)} onConfirm={async () => { setProfileSaving(false); try { await onRevokeSessions(); } catch (error) { showToast(error instanceof Error ? error.message : "Oturumlar sonlandırılamadı."); } }} />}

  </div>;
}

function Kpi({ icon, label, value, note, tone }: { icon?: React.ReactNode; label: string; value: React.ReactNode; note: string; tone: string }) {
  return <div className={`kpi-card tone-${tone}`}><div className="kpi-top"><span>{icon && <i className={`kpi-icon tone-${tone}`}>{icon}</i>}{label}</span><span className="kpi-indicator"><i />{tone === "emerald" ? "CANLI" : "RAPOR"}</span></div><strong>{typeof value === "number" ? value.toLocaleString("tr-TR") : value}</strong><small>{note}</small></div>;
}
function RankList({ items, empty }: { items: Array<{ name: string; detail?: string; count: number }>; empty: string }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return items.length ? <div className="rank-list">{items.slice(0, 8).map((item, index) => <div className="rank-item" key={`${item.name}-${index}`}><div className="rank-heading"><span><i>{index + 1}</i><b>{item.name}</b>{item.detail && <small>{item.detail}</small>}</span><strong>{countText(item.count)}</strong></div><div className="rank-track"><i style={{ width: `${item.count / max * 100}%` }} /></div></div>)}</div> : <div className="admin-empty">{empty}</div>;
}
function FirmMini({ firm, summary, onOpen }: { firm: AdminFirm; summary?: AdminFirmSummary; onOpen: () => void }) {
  return <button className="mini-firm-row" onClick={onOpen}><span className="firm-mini-mark">{safeText(firm.companyName, "F").slice(0, 1).toUpperCase()}</span><span className="mini-firm-copy"><b>{safeText(firm.companyName)}</b><small>{safeText(firm.username, "Kullanıcı belirtilmedi")} · {summary ? `${summary.customerCount} müşteri / ${summary.quoteCount} teklif` : "Sayısal özet yükleniyor"}</small></span><span className={`status-dot ${firm.isActive === false ? "amber" : "green"}`} /></button>;
}
function HealthCheck({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return <div className="health-check"><span className={`status-dot ${ok ? "green" : "amber"}`} /><div><b>{label}</b><small>{detail}</small></div><strong>{ok ? "Hazır" : "Kontrol"}</strong></div>;
}
function FirmSummaryModal({ firm, summary, onClose, onChange, onServerChange, onStatusChange, onSupport, onResetPassword, onExportBackup, backupBusy, showToast }: { showToast: (message: string) => void; firm: AdminFirm; summary?: AdminFirmSummary; onClose: () => void; onChange: (next: AdminFirm, details: string) => void; onServerChange?: (next: AdminFirm) => void; onStatusChange: (active: boolean) => void; onSupport: () => void; onResetPassword?: () => void; onExportBackup?: () => void; backupBusy?: boolean }) {
  const companyName = safeText(firm.companyName, "Firma bilgisi bulunamadı");
  const username = safeText(firm.username, "Kullanıcı bilgisi bulunamadı");
  const role = safeText(firm.role, "Üye");
  // Tek kaynak: firma kaydındaki (tenants.expires_at) bitiş tarihi. Özet verisi yalnızca kayıt yoksa yedek.
  const expiryValue = firm.expiresAt || summary?.expiresAt;
  const expiryInput = toIsoDate(expiryValue) || toDateInput(expiryValue);
  const [customExpiry, setCustomExpiry] = useState(expiryInput);
  useEffect(() => { setCustomExpiry(expiryInput); }, [expiryInput, firm.id]);
  const [expiryBusy, setExpiryBusy] = useState(false);
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }; window.addEventListener("keydown", onKey, true); return () => window.removeEventListener("keydown", onKey, true); }, [onClose]);
  const today = todayIstanbul();
  const left = expiryInput ? daysUntil(expiryInput, today) : null;
  const remainingText = left === null ? "Sınırsız / belirtilmedi" : left < 0 ? "Süresi " + Math.abs(left) + " gün önce doldu" : left === 0 ? "Bugün bitiyor" : left + " gün";
  const isCloudTenant = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(firm.id);
  const saveExpiry = async (next: string, message: string) => {
    if (expiryBusy) return;
    if (!isCloudTenant) { onChange({ ...firm, expiresAt: next }, message); showToast(message); return; }
    setExpiryBusy(true);
    try {
      const tenant = await adminApi.setExpiry(firm.id, next, message);
      const stored = toIsoDate(tenant?.expires_at) || next;
      onServerChange ? onServerChange({ ...firm, expiresAt: stored }) : onChange({ ...firm, expiresAt: stored }, message);
      showToast(message.replace(next, trDateLabel(stored)));
    } catch (error) {
      showToast("Bitiş tarihi kaydedilemedi: " + (error instanceof Error ? error.message : String(error)));
    } finally { setExpiryBusy(false); }
  };
  const fields = [
    ["Üyelik / paket", firm.plan || summary?.plan || "Belirtilmedi"],
    ["Durum", firm.isActive !== undefined ? (firm.isActive ? "Aktif" : "Pasif") : (summary?.isActive ? "Aktif" : "Pasif")],
    ["Bitiş tarihi", trDateLabel(expiryInput) || "Belirtilmedi"],
    ["Kalan süre", remainingText],
    ["Oluşturulma", dateLabel(summary?.createdAt)], ["Son işlem", dateLabel(summary?.lastUpdatedAt)], ["Son giriş", dateLabel(summary?.lastLoginAt)], ["Son senkron", dateLabel(summary?.lastSyncAt)],
    ["Cihaz", deviceLabel(summary?.deviceSummary)], ["Tarayıcı", deviceLabel(summary?.browserSummary)], ["Aktif müşteri", countText(summary?.customerCount)], ["Teklif", countText(summary?.quoteCount)],
  ];
  const extend = (months: number) => { const next = extendExpiry(expiryInput, months, today); const label = months === 12 ? "1 yıl" : months + " ay"; void saveExpiry(next, `${companyName} üyeliği ${label} uzatıldı; yeni bitiş ${next}.`); };
  return <div className="admin-modal-backdrop firm-summary-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="firm-summary-modal firm-detail-drawer" role="dialog" aria-modal="true" aria-labelledby="firm-summary-title"><header><div className="summary-avatar"><Building2 size={18} /></div><div><span className="admin-eyebrow">FİRMA OPERASYONLARI</span><h2 id="firm-summary-title">{companyName}</h2><p>{username} · {role}</p></div><button className="icon-ghost" onClick={onClose} aria-label="Kapat"><X size={18} /></button></header><div className="firm-summary-grid">{fields.map(([label, value]) => <div className="summary-field" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="admin-form firm-admin-actions"><p className="admin-field-note firm-plan-note">Paket ve özellikler aşağıdaki <b>Paket ve özellikler</b> bölümünden değiştirilir.</p><div className="firm-action-row firm-extend-row" aria-busy={expiryBusy}><button className="admin-ghost" disabled={expiryBusy} onClick={() => extend(1)}>+1 Ay Uzat</button><button className="admin-ghost" disabled={expiryBusy} onClick={() => extend(6)}>+6 Ay Uzat</button><button className="admin-ghost" disabled={expiryBusy} onClick={() => extend(12)}>+1 Yıl Uzat</button></div><p className="admin-field-note">{left !== null && left >= 0 ? "Uzatma mevcut bitiş tarihinden (" + trDateLabel(expiryInput) + ") itibaren eklenir." : "Süre dolmuş veya tanımsız: uzatma bugünden itibaren eklenir."}</p><label>Özel bitiş tarihi<input type="date" value={customExpiry} onChange={(e) => setCustomExpiry(e.target.value)} /></label><button className="admin-primary" disabled={expiryBusy || !customExpiry || customExpiry === expiryInput} onClick={() => { if (!customExpiry) return; void saveExpiry(customExpiry, `${companyName} üyelik bitiş tarihi ${customExpiry} olarak kaydedildi.`); }}>{expiryBusy ? "Kaydediliyor…" : "Bitiş Tarihini Kaydet"}</button><div className="firm-action-row"><button className={firm.isActive === false ? "admin-primary" : "admin-danger"} onClick={() => onStatusChange(firm.isActive === false)}>{firm.isActive === false ? "Yeniden Aktifleştir" : "Askıya Al / İptal Et"}</button><button className="admin-primary" onClick={onSupport}>Firmaya Bağlan</button></div>{(onResetPassword || onExportBackup) && <div className="firm-action-row firm-account-row">{onResetPassword && <button type="button" className="admin-ghost" onClick={onResetPassword}><KeyRound size={15} /> {firm.hasLogin === false ? "Giriş şifresi belirle" : "Şifreyi sıfırla"}</button>}{onExportBackup && <button type="button" className="admin-ghost" disabled={backupBusy} onClick={onExportBackup}><Archive size={15} /> {backupBusy ? "Yedek hazırlanıyor…" : "Firma yedeğini indir (JSON)"}</button>}</div>}{firm.hasLogin === false && <p className="admin-field-note">Bu firmanın giriş hesabı yok; firma şu an giriş yapamaz.</p>}</div><div className="firm-recent-activity"><h3>Son 10 işlem</h3>{summary?.recentActivity?.length ? summary.recentActivity.slice(0,10).map((item,index)=><div key={`${item.createdAt}-${index}`}><b>{safeText(item.action, "İşlem")} · {safeText(item.module, "İşlem")}</b><small>{dateLabel(item.createdAt)}</small><p>{safeText(item.details, "Detay belirtilmedi")}</p></div>) : <p className="admin-empty">Bu firmayla eşleşen audit etkinliği bulunamadı.</p>}</div><FirmExtras firm={firm} showToast={showToast} onResetPassword={onResetPassword} onPlanChange={(plan) => { if (onServerChange) onServerChange({ ...firm, plan }); else onChange({ ...firm, plan }, `${companyName} paketi ${plan} olarak değiştirildi.`); }} /><div className="summary-privacy"><ShieldCheck size={15} /> Parola, token, müşteri bilgisi ve ticari teklif içeriği bu özette gösterilmez. Yönetim değişiklikleri buluta ve audit günlüğüne kaydedilir.</div></section></div>;
}
function ExpiryBadge({ value }: { value?: string | null }) {
  const status = expiryStatus(value);
  if (status.state === "ok" || status.state === "none") return null;
  return <span className={`admin-badge ${status.state === "expired" ? "danger" : "warn"}`}>{status.state === "expired" ? "Süresi doldu" : "Süresi yaklaşıyor"} · {status.label}</span>;
}

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try { const area = document.createElement("textarea"); area.value = text; area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.opacity = "0"; document.body.appendChild(area); area.select(); const ok = document.execCommand("copy"); area.remove(); return ok; } catch { return false; }
  }
}

function PasswordResetDialog({ firm, hasLogin, onCancel, onSubmit }: { firm: AdminFirm; hasLogin?: boolean; onCancel: () => void; onSubmit: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    setBusy(true); setError("");
    try { await onSubmit(password); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return <div className="admin-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
    <section className="admin-confirm admin-password-dialog" role="dialog" aria-modal="true" aria-labelledby="pw-reset-title">
      <div className="admin-dialog-icon"><KeyRound size={19} /></div>
      <h3 id="pw-reset-title">{hasLogin === false ? "Giriş şifresi belirle" : "Şifreyi sıfırla"}</h3>
      <p><b>{firm.companyName}</b> ({firm.username}) için yeni giriş şifresi. {hasLogin === false ? "Bu firmanın henüz giriş hesabı yok; şifre belirlenince oluşturulur." : "Eski şifre hemen geçersiz olur."} Şifre hiçbir yerde saklanmaz; kaydettikten sonra firmaya siz iletirsiniz.</p>
      <div className="admin-form admin-dialog-form">
        <label>Yeni şifre<span className="admin-password-field"><input type={visible ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="En az 8 karakter" /><button type="button" className="icon-ghost" aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"} onClick={() => setVisible((v) => !v)}>{visible ? <EyeOff size={15} /> : <Eye size={15} />}</button></span></label>
        <label>Yeni şifre (tekrar)<input type={visible ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
        <button type="button" className="admin-ghost admin-generate" onClick={() => { const pw = generatePassword(); setPassword(pw); setConfirm(pw); setVisible(true); setError(""); }}><Wand2 size={14} /> Güçlü şifre üret</button>
      </div>
      {error && <div className="admin-warning" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      <div className="admin-form-actions"><button className="admin-ghost" disabled={busy} onClick={onCancel}>Vazgeç</button><button className="admin-primary" disabled={busy} onClick={() => void submit()}>{busy ? "Kaydediliyor…" : "Şifreyi kaydet"}</button></div>
    </section>
  </div>;
}

function CredentialsDialog({ firm, password, reset, onClose, showToast }: { firm: AdminFirm; password: string; reset: boolean; onClose: () => void; showToast: (m: string) => void }) {
  const appUrl = typeof window === "undefined" ? "" : window.location.origin + window.location.pathname;
  const message = credentialsMessage({ companyName: firm.companyName, username: firm.username, password, appUrl });
  const copy = async (text: string, label: string) => showToast((await copyText(text)) ? label + " kopyalandı." : "Kopyalanamadı; metni elle seçip kopyalayın.");
  return <div className="admin-modal-backdrop">
    <section className="admin-confirm admin-credentials-dialog" role="dialog" aria-modal="true" aria-labelledby="cred-title">
      <div className="admin-dialog-icon ok"><Check size={19} /></div>
      <h3 id="cred-title">{reset ? "Şifre güncellendi" : "Firma hesabı oluşturuldu"}</h3>
      <p>Giriş bilgilerini şimdi firmaya iletin. Güvenlik için şifre bu pencere kapandıktan sonra tekrar gösterilmez.</p>
      <dl className="admin-credentials">
        <div><dt>Giriş adresi</dt><dd>{appUrl}</dd></div>
        <div><dt>Kullanıcı adı</dt><dd>{firm.username}</dd></div>
        <div><dt>Şifre</dt><dd><code>{password}</code></dd></div>
      </dl>
      <div className="admin-credentials-actions">
        <button type="button" className="admin-ghost" onClick={() => void copy(message, "Giriş bilgileri")}><Copy size={15} /> Bilgileri kopyala</button>
        <a className="admin-primary" href={"https://wa.me/?text=" + encodeURIComponent(message)} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp ile gönder</a>
      </div>
      <div className="admin-form-actions"><button className="admin-primary" onClick={onClose}>Tamam, kapattım</button></div>
    </section>
  </div>;
}

function ConfirmAction({ title, message, confirmLabel, onCancel, onConfirm }: { title: string; message: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void | Promise<void> }) {
  return <div className="admin-modal-backdrop"><section className="admin-confirm" role="dialog" aria-modal="true"><div className="admin-danger-icon"><AlertTriangle size={19} /></div><h3>{title}</h3><p>{message}</p><div className="admin-form-actions"><button className="admin-ghost" onClick={onCancel}>Vazgeç</button><button className="admin-danger" onClick={() => void onConfirm()}>{confirmLabel}</button></div></section></div>;
}

function AdminRequestError({ message, onRelogin, sessionAvailable, className = "" }: { message: string; onRelogin: () => void; sessionAvailable: boolean; className?: string }) {
  const sessionMissing = /admin.*audit.*oturum|admin_session_required/i.test(message);
  if (sessionMissing && sessionAvailable) return null;
  if (sessionMissing) return <button type="button" className={`admin-ghost admin-session-relogin ${className}`.trim()} onClick={onRelogin}>Oturumu aç</button>;
  return <div className={`admin-warning ${className}`.trim()} role="status"><AlertTriangle size={16} /><span>{sessionMissing ? "8 saatlik admin audit oturumu bulunamadı veya süresi doldu. Bu raporlar için yeniden admin girişi yapın." : message}</span>{sessionMissing && <button type="button" className="admin-ghost admin-session-relogin" onClick={onRelogin}>Yeniden giriş yap</button>}</div>;
}

function AuditRows({ items, detailed = false, firmOf }: { items: AdminAudit[]; detailed?: boolean; firmOf?: (item: AdminAudit) => string }) {
  return items.length ? <div className={`audit-list ${detailed ? "detailed" : ""}`}>{items.map((item, index) => <div className="audit-row" key={item.id || `${item.created_at}-${index}`}><span className={`audit-icon ${["delete", "remove"].includes(item.action) ? "danger" : item.action === "update" ? "warn" : "ok"}`}><Activity size={15} /></span><div className="audit-main"><div><b>{actionLabels[item.action] || item.action}</b><span>{moduleLabel(item.module)}</span>{firmOf && firmOf(item) && <span className="audit-firm"><Building2 size={11} /> {firmOf(item)}</span>}<small>{dateLabel(item.created_at)}</small></div><p>{item.details || `${item.record_id || "Kayıt belirtilmedi"} üzerinde işlem yapıldı.`}</p>{detailed && <div className="audit-meta"><span>Kullanıcı: {item.actor || "Belirlenemedi"}</span><span>IP: {item.ip_address || "Belirlenemedi"}</span><span>Cihaz: {deviceLabel(item.device_type)}</span><span>Kaynak: {item.source || "Belirtilmedi"}</span></div>}</div></div>)}</div> : <div className="admin-empty">Gösterilecek denetim kaydı bulunmuyor.</div>;
}
