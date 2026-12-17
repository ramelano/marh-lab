// Admin-only edge operations for sales, security and legal (admin session token required).
import { invokeAdminEdge } from "./cloud-sync";
import type { LegalInfo } from "../config/legal";
import type { Payment, Subscription } from "./billing";
import type { LoginEvent } from "./login-security";
import type { PlanFeatures, PlanPackage } from "./plans";

export type DemoRequest = { id: string; name: string; phone: string; company: string; note: string; status: "new" | "contacted" | "converted" | "dropped"; kvkk_consent: boolean; kvkk_version?: string | null; tenant_id?: string | null; created_at: string; updated_at?: string };
export type Announcement = { id: string; title: string; body: string; level: "info" | "success" | "warning"; target_all: boolean; is_active: boolean; expires_at?: string | null; created_at: string; tenant_ids: string[]; dismissed_count: number };
export type TenantInsight = { quotes_by_day: Record<string, number>; active_hours: number[]; modules: string[]; last_login_at: string | null };
export type Insights = { tenants: Record<string, TenantInsight>; global: { tenant_created: string[]; quotes_by_week: Record<string, number> } };
export type Branding = { tenant_id: string; brand_color: string; accent_preset: string; logo_url: string; has_logo: boolean };
export type ConsentRow = { tenant_id: string; document: string; version: string; accepted_at: string; ip_address?: string | null };

export type TenantFeatures = { tenant_id: string; finance_enabled: boolean; plan_id?: string | null; finance_override?: boolean | null; features?: PlanFeatures | null; updated_at?: string };

export const adminApi = {
  billing: async () => { const d = await invokeAdminEdge({ operation: "billing_overview" }); return { subscriptions: (d?.subscriptions || []) as Subscription[], payments: (d?.payments || []) as Payment[] }; },
  saveSubscription: (sub: Subscription) => invokeAdminEdge({ operation: "subscription_upsert", ...sub }),
  savePayment: async (payment: Payment) => (await invokeAdminEdge({ operation: "payment_upsert", ...payment }))?.payment as Payment,
  deletePayment: (id: string) => invokeAdminEdge({ operation: "payment_delete", id }),
  demos: async () => ((await invokeAdminEdge({ operation: "demo_list" }))?.requests || []) as DemoRequest[],
  updateDemo: (id: string, status: DemoRequest["status"], tenantId?: string) => invokeAdminEdge({ operation: "demo_update", id, status, ...(tenantId ? { tenant_id: tenantId } : {}) }),
  announcements: async () => ((await invokeAdminEdge({ operation: "announcements_list" }))?.announcements || []) as Announcement[],
  createAnnouncement: async (input: { title: string; body: string; level: string; target_all: boolean; tenant_ids: string[]; expires_at?: string }) => (await invokeAdminEdge({ operation: "announcement_create", ...input }))?.announcement as Announcement,
  setAnnouncementActive: (id: string, isActive: boolean) => invokeAdminEdge({ operation: "announcement_set_active", id, is_active: isActive }),
  loginEvents: async (tenantId?: string, limit = 500) => ((await invokeAdminEdge({ operation: "login_events", limit, ...(tenantId ? { tenant_id: tenantId } : {}) }))?.events || []) as LoginEvent[],
  revokeSessions: async (tenantId: string) => Number((await invokeAdminEdge({ operation: "tenant_revoke_sessions", tenant_id: tenantId }))?.revoked || 0),
  insights: async () => { const d = await invokeAdminEdge({ operation: "tenant_insights" }); return { tenants: d?.tenants || {}, global: d?.global || { tenant_created: [], quotes_by_week: {} } } as Insights; },
  branding: async () => ((await invokeAdminEdge({ operation: "branding_list" }))?.branding || []) as Branding[],
  saveBranding: (input: { tenant_id: string; brand_color: string; accent_preset: string; logo_url?: string }) => invokeAdminEdge({ operation: "tenant_branding_set", ...input }),
  consents: async () => ((await invokeAdminEdge({ operation: "consents_list" }))?.consents || []) as ConsentRow[],
  legal: async () => (await invokeAdminEdge({ operation: "legal_settings_get" }))?.legal as LegalInfo & { updated_at?: string },
  saveLegal: (legal: LegalInfo) => invokeAdminEdge({ operation: "legal_settings_set", legal }),
  /** Firma bazlı paket özellikleri (ör. muhasebe modülü). Satırı olmayan firma "açık" sayılır. */
  features: async () => ((await invokeAdminEdge({ operation: "features_list" }))?.features || []) as TenantFeatures[],
  setFeatures: (tenantId: string, financeEnabled: boolean) => invokeAdminEdge({ operation: "tenant_features_set", tenant_id: tenantId, finance_enabled: financeEnabled }),
  /** Muhasebe istisnası: true/false = yönetici kararı, null = pakete göre. */
  setFinanceOverride: async (tenantId: string, override: boolean | null) => (await invokeAdminEdge({ operation: "tenant_features_set", tenant_id: tenantId, finance_override: override }))?.features as TenantFeatures,
  packages: async () => ((await invokeAdminEdge({ operation: "packages_list" }))?.packages || []) as PlanPackage[],
  savePackage: async (pkg: PlanPackage) => (await invokeAdminEdge({ operation: "package_save", ...pkg })) as { package: PlanPackage; applied: number },
  setPlan: async (tenantId: string, planId: string) => (await invokeAdminEdge({ operation: "tenant_plan_set", tenant_id: tenantId, plan_id: planId })) as { features: TenantFeatures; plan: string },
  setExpiry: async (tenantId: string, expiresAt: string | null, reason = "") => (await invokeAdminEdge({ operation: "tenant_expiry_set", tenant_id: tenantId, expires_at: expiresAt, reason }))?.tenant as { id: string; plan: string | null; expires_at: string | null },
};
