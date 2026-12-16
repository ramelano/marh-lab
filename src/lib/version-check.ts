// Build stamp watcher: the deploy writes version.json; an open tab that still runs an
// older build reloads itself so every device uses the current sync and login code.

declare const __BUILD_ID__: string;

export const VERSION_POLL_MS = 3 * 60 * 1000;
export const RELOAD_COOLDOWN_MS = 10 * 60 * 1000;
const RELOAD_KEY = "marhlab.build-reload.v1";

export type ReloadAttempt = { build: string; at: number } | null;

export function currentBuildId() {
  try { return typeof __BUILD_ID__ === "string" && __BUILD_ID__ ? __BUILD_ID__ : "dev"; } catch { return "dev"; }
}

/** Pure decision (unit tested). Never reloads in dev, and at most once per build per cooldown. */
export function shouldReloadForBuild(current: string, remote: unknown, lastAttempt: ReloadAttempt, now: number, cooldownMs = RELOAD_COOLDOWN_MS) {
  if (!current || current.startsWith("dev")) return false;
  if (typeof remote !== "string" || !remote.trim() || remote === current) return false;
  if (lastAttempt && lastAttempt.build === remote && now - lastAttempt.at < cooldownMs) return false;
  return true;
}

function readLastAttempt(): ReloadAttempt {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(RELOAD_KEY) || "null");
    return value && typeof value.build === "string" && typeof value.at === "number" ? value : null;
  } catch { return null; }
}

export function reloadForBuild(build: string) {
  try { window.sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ build, at: Date.now() })); } catch { /* storage kapalı */ }
  window.location.reload();
}

/** Polls ./version.json; calls onNewBuild when a different build is live. Returns a stop function. */
export function startVersionWatch(onNewBuild: (build: string) => void, intervalMs = VERSION_POLL_MS) {
  const current = currentBuildId();
  if (typeof window === "undefined" || current.startsWith("dev")) return () => {};
  let stopped = false;
  const check = async () => {
    if (stopped || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
    try {
      const response = await fetch("./version.json?ts=" + Date.now(), { cache: "no-store" });
      if (!response.ok) return;
      const body = await response.json();
      if (!stopped && shouldReloadForBuild(current, body?.build, readLastAttempt(), Date.now())) onNewBuild(String(body.build));
    } catch { /* çevrimdışı veya dosya yok: sonraki denemede bakılır */ }
  };
  const timer = window.setInterval(check, intervalMs);
  const first = window.setTimeout(check, 20_000);
  const onVisible = () => { if (document.visibilityState === "visible") void check(); };
  document.addEventListener("visibilitychange", onVisible);
  return () => { stopped = true; window.clearInterval(timer); window.clearTimeout(first); document.removeEventListener("visibilitychange", onVisible); };
}
