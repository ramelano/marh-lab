// Public and firm-member calls to the admin-audit-log edge function.
// Public ops need no table grants (legal_info, demo_request, login_failed);
// member_* ops are verified server-side from the firm's Supabase Auth JWT.
import type { PlanPackage } from "./plans";
import { supabase } from "./supabase";
import { LEGAL_DEFAULTS, mergeLegalInfo, type LegalInfo } from "../config/legal";

async function call(body: Record<string, unknown>) {
  if (!supabase) throw new Error("Bulut bağlantısı yapılandırılmamış.");
  const { data, error } = await supabase.functions.invoke("admin-audit-log", { body });
  if (!error) return data;
  let payload: any = null;
  try { const ctx = (error as any)?.context; payload = ctx?.clone ? await ctx.clone().json() : null; } catch { /* JSON değil */ }
  const err = new Error(payload?.detail || payload?.error || "İstek başarısız oldu.") as Error & { code?: string; fields?: Record<string, string> };
  err.code = payload?.error; err.fields = payload?.fields;
  throw err;
}

let legalCache: { at: number; value: LegalInfo } | null = null;
export async function fetchLegalInfo(force = false): Promise<LegalInfo> {
  if (!force && legalCache && Date.now() - legalCache.at < 10 * 60_000) return legalCache.value;
  try {
    const data = await call({ operation: "legal_info" });
    const value = mergeLegalInfo(data?.legal);
    legalCache = { at: Date.now(), value };
    return value;
  } catch { return legalCache?.value || { ...LEGAL_DEFAULTS }; }
}

export async function submitDemoRequest(input: { name: string; phone: string; company: string; note?: string; kvkk: boolean; kvkk_version: string; website?: string }) {
  return call({ operation: "demo_request", ...input });
}

/** Fire-and-forget: the server records IP, coarse location and device from the request itself. */
export function reportLoginFailed(username: string) {
  void call({ operation: "login_failed", username }).catch(() => {});
}
export function recordMemberEvent(event: "login_success" | "session_resume" | "logout") {
  return call({ operation: "member_event", event }).catch(() => null);
}

export type MemberAnnouncement = { id: string; title: string; body: string; level: "info" | "success" | "warning"; created_at: string };
export type MemberBootstrap = { consent: { version: string; accepted_at: string } | null; announcements: MemberAnnouncement[] };
export async function memberBootstrap(): Promise<MemberBootstrap> {
  const data = await call({ operation: "member_bootstrap" });
  return { consent: data?.consent || null, announcements: Array.isArray(data?.announcements) ? data.announcements : [] };
}
export async function acceptTerms(version: string) { return call({ operation: "member_accept_terms", version }); }
export async function dismissAnnouncement(id: string) { return call({ operation: "member_dismiss_announcement", id }); }

/** Published package catalog; no member session needed. */
export async function fetchPublicPackages(): Promise<PlanPackage[]> {
  const data = await call({ operation: "packages_public" });
  if (!Array.isArray(data?.packages)) throw new Error("Paket kataloğu alınamadı.");
  return data.packages.filter((p: PlanPackage) => p.is_active !== false);
}
