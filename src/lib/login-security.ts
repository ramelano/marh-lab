// Suspicious-activity detection over a firm's login history (pure, unit tested).
export type LoginEvent = {
  id?: number | string;
  tenant_id: string | null;
  username?: string;
  event: "login_success" | "login_failed" | "session_resume" | "logout" | "sessions_revoked" | string;
  ip_address?: string | null;
  country?: string | null;
  city?: string | null;
  device?: string | null;
  browser?: string | null;
  os?: string | null;
  created_at: string;
};
export type SecurityAlert = {
  type: "new_ip" | "new_device" | "new_country" | "failed_burst";
  tenant_id: string;
  at: string;
  severity: "warning" | "danger";
  title: string;
  detail: string;
};

const SUCCESS = new Set(["login_success", "session_resume"]);
export const FAILED_BURST = { count: 5, windowMinutes: 15 };

function deviceKey(event: LoginEvent) { return [event.device || "?", event.browser || "?", event.os || "?"].join(" · "); }
function place(event: LoginEvent) { return [event.city, event.country].filter(Boolean).join(", "); }

/**
 * Alerts per tenant: a successful login from an IP, device or country not seen before
 * (only once the firm has some history), and bursts of failed logins.
 */
export function detectSuspicious(events: LoginEvent[]): SecurityAlert[] {
  const byTenant = new Map<string, LoginEvent[]>();
  for (const event of events) {
    if (!event.tenant_id) continue;
    const list = byTenant.get(event.tenant_id) || [];
    list.push(event);
    byTenant.set(event.tenant_id, list);
  }
  const alerts: SecurityAlert[] = [];
  for (const [tenantId, list] of byTenant) {
    const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const ips = new Set<string>(); const devices = new Set<string>(); const countries = new Set<string>();
    let successCount = 0;
    const failures: LoginEvent[] = [];
    let lastBurstAt = 0;
    for (const event of sorted) {
      if (event.event === "login_failed") {
        failures.push(event);
        const now = Date.parse(event.created_at);
        const recent = failures.filter((item) => now - Date.parse(item.created_at) <= FAILED_BURST.windowMinutes * 60_000);
        if (recent.length >= FAILED_BURST.count && now - lastBurstAt > FAILED_BURST.windowMinutes * 60_000) {
          lastBurstAt = now;
          const sourceIps = [...new Set(recent.map((item) => item.ip_address).filter(Boolean))];
          alerts.push({ type: "failed_burst", tenant_id: tenantId, at: event.created_at, severity: "danger", title: "Tekrarlanan hatalı giriş", detail: recent.length + " hatalı deneme / " + FAILED_BURST.windowMinutes + " dk" + (sourceIps.length ? " · IP: " + sourceIps.slice(0, 3).join(", ") : "") });
        }
        continue;
      }
      if (!SUCCESS.has(event.event)) continue;
      const hasHistory = successCount > 0;
      const ip = event.ip_address || "";
      const dev = deviceKey(event);
      const country = event.country || "";
      if (hasHistory && ip && !ips.has(ip)) alerts.push({ type: "new_ip", tenant_id: tenantId, at: event.created_at, severity: "warning", title: "Yeni IP adresinden giriş", detail: ip + (place(event) ? " · " + place(event) : "") });
      if (hasHistory && !devices.has(dev)) alerts.push({ type: "new_device", tenant_id: tenantId, at: event.created_at, severity: "warning", title: "Yeni cihaz / tarayıcı", detail: dev });
      if (hasHistory && country && countries.size && !countries.has(country)) alerts.push({ type: "new_country", tenant_id: tenantId, at: event.created_at, severity: "danger", title: "Yeni ülkeden giriş", detail: country + (ip ? " · " + ip : "") });
      if (ip) ips.add(ip);
      devices.add(dev);
      if (country) countries.add(country);
      successCount += 1;
    }
  }
  return alerts.sort((a, b) => b.at.localeCompare(a.at));
}

export function loginEventLabel(event: string) {
  return ({ login_success: "Giriş başarılı", login_failed: "Hatalı şifre", session_resume: "Oturum devam", logout: "Çıkış", sessions_revoked: "Oturumlar kapatıldı" } as Record<string, string>)[event] || event;
}
