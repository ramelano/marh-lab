// Hash routing for the GitHub Pages SPA. Pure helpers so opening, deep links
// and the signed-in bare-URL redirect can be unit tested without mounting App.

export type MarhLabRoute = {
  viewMode: "landing" | "member" | "admin";
  memberTab: string;
  adminSection: string;
  overlay: "login" | "pdf" | "finance" | "cutting" | "onboarding" | "logout" | "member-menu" | null;
  adminDrawer: boolean;
};

export const MEMBER_TABS = new Set(["home", "studio", "pending", "approved", "archive", "accounting", "glass", "settings", "stats", "calendar"]);
export const ADMIN_SECTIONS = new Set(["overview", "members-all", "members-active", "members-recovery", "analytics-overview", "visits", "audit", "health", "profile", "sales-billing", "sales-packages", "sales-demos", "sales-announcements", "security-logins", "security-alerts"]);

export function defaultMarhLabRoute(): MarhLabRoute {
  return { viewMode: "landing", memberTab: "home", adminSection: "overview", overlay: null, adminDrawer: false };
}

/** Bare site URL: no hash (or only "#/" ) and no query string. */
export function isBareSiteLocation(locationLike: Pick<Location, "hash" | "search">): boolean {
  const rawHash = String(locationLike.hash || "").replace(/^#/, "");
  return (!rawHash || rawHash === "/") && !locationLike.search;
}

export function parseMarhLabRoute(locationLike: Pick<Location, "hash" | "search"> = window.location): MarhLabRoute {
  const fallback = defaultMarhLabRoute();
  const rawHash = String(locationLike.hash || "").replace(/^#/, "");
  const hashUrl = rawHash.startsWith("/") ? new URL(rawHash, "https://marhlab.local") : null;
  const path = hashUrl?.pathname || "/";
  const params = hashUrl?.searchParams || new URLSearchParams(locationLike.search);
  const segments = path.split("/").filter(Boolean);
  const viewMode = segments[0] === "member" || segments[0] === "admin" ? segments[0] : "landing";
  const route: MarhLabRoute = { ...fallback, viewMode };
  if (viewMode === "member") route.memberTab = MEMBER_TABS.has(segments[1]) ? segments[1] : "home";
  if (viewMode === "admin") route.adminSection = ADMIN_SECTIONS.has(segments[1]) ? segments[1] : "overview";
  const overlay = params.get("overlay");
  if (["login", "pdf", "finance", "cutting", "onboarding", "logout", "member-menu"].includes(overlay || "")) route.overlay = overlay as MarhLabRoute["overlay"];
  route.adminDrawer = params.get("drawer") === "1" || (viewMode === "admin" && Boolean(segments[2]?.startsWith("drawer")));
  return route;
}

export function serializeMarhLabRoute(route: MarhLabRoute) {
  const path = route.viewMode === "member" ? `/member/${route.memberTab}` : route.viewMode === "admin" ? `/admin/${route.adminSection}` : "/landing";
  const params = new URLSearchParams();
  if (route.overlay) params.set("overlay", route.overlay);
  if (route.adminDrawer) params.set("drawer", "1");
  const query = params.toString();
  return `#${path}${query ? `?${query}` : ""}`;
}

export type OpeningSession = {
  tenantAllowed: boolean;
  adminAllowed: boolean;
};

/**
 * Opening policy for the bare URL. Logged-out visitors see the landing page.
 * A still-valid firm session goes to member home; a signed-in admin goes to
 * the admin panel. Deep links, legal hashes and explicit #/landing stay as parsed.
 */
export function resolveOpeningRoute(locationLike: Pick<Location, "hash" | "search">, session: OpeningSession): MarhLabRoute {
  const parsed = parseMarhLabRoute(locationLike);
  if (!isBareSiteLocation(locationLike)) return parsed;
  if (session.adminAllowed) return { ...defaultMarhLabRoute(), viewMode: "admin", adminSection: "overview" };
  if (session.tenantAllowed) return { ...defaultMarhLabRoute(), viewMode: "member", memberTab: "home" };
  return defaultMarhLabRoute();
}
