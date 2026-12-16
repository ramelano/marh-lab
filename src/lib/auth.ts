// Supabase Auth for firms (one Auth user per firm) plus the local session marker
// that the route gate uses. Transition-friendly: in "hybrid" mode the old
// username/password check still works until the database lockdown (phase 2).
import { supabase } from "./supabase";

export type AuthMode = "hybrid" | "strict";
export const AUTH_MODE: AuthMode = String(import.meta.env.VITE_AUTH_MODE || "hybrid").trim() === "strict" ? "strict" : "hybrid";
export const TENANT_EMAIL_DOMAIN = String(import.meta.env.VITE_TENANT_EMAIL_DOMAIN || "tenants.marhlab.local").trim();
/** Never select("*") on tenants: after phase 2 the password column is not readable. */
export const TENANT_PUBLIC_COLUMNS = "id,username,company_name,owner_name,phone,city,plan,expires_at,is_active,created_at";

export function normalizeUsername(value: unknown) {
  return String(value || "").trim().toLowerCase();
}

export function usernameToEmail(username: string, domain = TENANT_EMAIL_DOMAIN) {
  return normalizeUsername(username) + "@" + domain;
}

export function emailToUsername(email: string | null | undefined, domain = TENANT_EMAIL_DOMAIN) {
  const value = String(email || "").toLowerCase();
  const suffix = "@" + domain.toLowerCase();
  return value.endsWith(suffix) ? value.slice(0, -suffix.length) : null;
}

export type TenantSignInResult =
  | { ok: true; tenant: Record<string, any> }
  | { ok: false; reason: "invalid" | "network" | "inactive" | "no_tenant" | "unavailable"; message?: string };

function isNetworkAuthError(error: any) {
  const name = String(error?.name || "");
  return name === "AuthRetryableFetchError" || error?.status === 0 || error instanceof TypeError || /fetch|network/i.test(String(error?.message || ""));
}

/** Signs a firm in with Supabase Auth and loads its own tenant row (RLS-scoped). */
export async function signInTenant(username: string, password: string): Promise<TenantSignInResult> {
  if (!supabase) return { ok: false, reason: "unavailable" };
  const normalized = normalizeUsername(username);
  if (!normalized || !password) return { ok: false, reason: "invalid" };
  let userId = "";
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(normalized), password });
    if (error) return { ok: false, reason: isNetworkAuthError(error) ? "network" : "invalid", message: error.message };
    userId = data.user?.id || "";
  } catch (error) {
    return { ok: false, reason: isNetworkAuthError(error) ? "network" : "invalid", message: String((error as any)?.message || error) };
  }
  try {
    let result: { data: any; error: any } = await supabase.from("tenants").select(TENANT_PUBLIC_COLUMNS).eq("auth_user_id", userId).maybeSingle();
    // Before phase 1 the auth_user_id column does not exist yet.
    if (result.error && result.error.code === "42703") result = await supabase.from("tenants").select(TENANT_PUBLIC_COLUMNS).eq("username", normalized).maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) { await signOutTenant(); return { ok: false, reason: "no_tenant" }; }
    if (result.data.is_active === false) { await signOutTenant(); return { ok: false, reason: "inactive" }; }
    return { ok: true, tenant: result.data };
  } catch (error) {
    await signOutTenant();
    return { ok: false, reason: isNetworkAuthError(error) ? "network" : "no_tenant", message: String((error as any)?.message || error) };
  }
}

export async function signOutTenant() {
  if (!supabase) return;
  try { await supabase.auth.signOut({ scope: "local" }); } catch { /* offline: local session is dropped anyway */ }
}

/** Shown on the login screen when a member page needs a fresh Supabase Auth login. */
export const SESSION_RENEW_MESSAGE = "Oturumunuz yenilenmeli, lütfen tekrar giriş yapın.";

export type AuthSessionInfo =
  | { status: "present"; username: string | null }
  | { status: "missing" }
  /** Offline / Supabase unreachable: we cannot tell, so nobody is logged out. */
  | { status: "unknown" };

/** Reads the persisted Supabase Auth session (refreshing it when needed). */
export async function readAuthSession(): Promise<AuthSessionInfo> {
  if (!supabase) return { status: "unknown" };
  try {
    const { data, error } = await supabase.auth.getSession();
    if (data.session) return { status: "present", username: emailToUsername(data.session.user?.email) };
    if (error && isNetworkAuthError(error)) return { status: "unknown" };
    return { status: "missing" };
  } catch (error) {
    return isNetworkAuthError(error) ? { status: "unknown" } : { status: "missing" };
  }
}

/**
 * Pure check (unit tested): the member page may stay open only when the Supabase Auth
 * session belongs to the same firm as the local session marker. "unknown" keeps the
 * user in, so an offline device is never logged out.
 */
export function authSessionMatches(session: AppSession | null, auth: AuthSessionInfo) {
  if (!session) return false;
  if (auth.status === "unknown") return true;
  return auth.status === "present" && Boolean(auth.username) && auth.username === normalizeUsername(session.username);
}

/** Username of the persisted Supabase Auth session (works offline from storage). */
export async function currentAuthUsername() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return emailToUsername(data.session?.user?.email);
  } catch { return null; }
}

// ---- Local session marker (route gate) ----
export type AppSession = { kind: "tenant"; username: string; via: "auth" | "legacy"; at: string };
const SESSION_KEY = "marhlab.session.v1";

export function readAppSession(): AppSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    return value && value.kind === "tenant" && typeof value.username === "string" && value.username ? value : null;
  } catch { return null; }
}

export function writeAppSession(username: string, via: AppSession["via"]) {
  const session: AppSession = { kind: "tenant", username: normalizeUsername(username), via, at: new Date().toISOString() };
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch { /* storage kapalı */ }
  return session;
}

export function clearAppSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch { /* storage kapalı */ }
}

/** Pure decision used by the route gate (unit tested). */
export function routeAllowed(viewMode: string, options: { tenantSession: AppSession | null; adminSession: boolean; supportSession: boolean; mode?: AuthMode }) {
  if (viewMode === "admin") return options.adminSession;
  if (viewMode === "member") {
    if (options.supportSession) return options.adminSession;
    if (!options.tenantSession) return false;
    if ((options.mode || AUTH_MODE) === "strict" && options.tenantSession.via !== "auth") return false;
    return true;
  }
  return true;
}
