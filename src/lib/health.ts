// Firm health score (pure, unit tested).
// 40 pts last login, 35 pts quotes this week, 25 pts modules used in the last 30 days.
export type HealthInput = { lastLoginAt?: string | null; quotesThisWeek: number; modules: string[] };
export type HealthResult = { score: number; level: "good" | "medium" | "risk"; label: string; daysSinceLogin: number | null; reasons: string[] };
export const HEALTH_MODULES = ["quotes", "customers", "finance", "settings"] as const;
const MODULE_LABELS: Record<string, string> = { quotes: "Teklif", customers: "Müşteri", finance: "Muhasebe", settings: "Ayarlar / PDF" };
export function moduleName(id: string) { return MODULE_LABELS[id] || id; }

export function daysSince(value: string | null | undefined, now: Date) {
  if (!value) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((now.getTime() - time) / 86_400_000));
}

export function healthScore(input: HealthInput, now = new Date()): HealthResult {
  const days = daysSince(input.lastLoginAt, now);
  const loginPts = days === null ? 0 : days <= 1 ? 40 : days <= 3 ? 30 : days <= 7 ? 20 : days <= 14 ? 10 : 0;
  const quotes = Math.max(0, Math.trunc(input.quotesThisWeek || 0));
  const quotePts = Math.min(quotes, 5) * 7;
  const used = HEALTH_MODULES.filter((id) => input.modules.includes(id));
  const modulePts = Math.round((used.length / HEALTH_MODULES.length) * 25);
  const score = Math.min(100, loginPts + quotePts + modulePts);
  const level = score >= 70 ? "good" : score >= 40 ? "medium" : "risk";
  const reasons: string[] = [];
  reasons.push(days === null ? "Hiç giriş kaydı yok" : days === 0 ? "Bugün giriş yaptı" : days + " gün önce giriş");
  reasons.push(quotes ? "Bu hafta " + quotes + " teklif" : "Bu hafta teklif yok");
  reasons.push(used.length ? "Kullanılan: " + used.map(moduleName).join(", ") : "Modül kullanımı yok");
  return { score, level, label: level === "good" ? "Sağlıklı" : level === "medium" ? "İzlenmeli" : "Riskli", daysSinceLogin: days, reasons };
}

/** Firms whose last login is older than the given number of days (or that never logged in). */
export function inactiveFirms<T extends { lastLoginAt?: string | null }>(firms: T[], days = 7, now = new Date()) {
  return firms.filter((firm) => { const d = daysSince(firm.lastLoginAt, now); return d === null || d >= days; })
    .sort((a, b) => (daysSince(b.lastLoginAt, now) ?? 99999) - (daysSince(a.lastLoginAt, now) ?? 99999));
}

/** Monday-based ISO week start (YYYY-MM-DD, UTC). */
export function weekStart(date: Date) {
  const day = (date.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day)).toISOString().slice(0, 10);
}

/** Sum of per-day counts within the current week. */
export function countThisWeek(byDay: Record<string, number>, now = new Date()) {
  const start = weekStart(now);
  return Object.entries(byDay).reduce((sum, [day, count]) => (day >= start ? sum + Number(count || 0) : sum), 0);
}

/** Last N days as [{date, count}] (oldest first). */
export function lastDays(byDay: Record<string, number>, days: number, now = new Date()) {
  const out: { date: string; count: number }[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset)).toISOString().slice(0, 10);
    out.push({ date, count: Number(byDay[date] || 0) });
  }
  return out;
}

/** Last N weeks from a per-day map (oldest first). */
export function lastWeeksFromDays(byDay: Record<string, number>, weeks: number, now = new Date()) {
  const byWeek: Record<string, number> = {};
  Object.entries(byDay).forEach(([day, count]) => { const k = weekStart(new Date(day + "T12:00:00Z")); byWeek[k] = (byWeek[k] || 0) + Number(count || 0); });
  return lastWeeks(byWeek, weeks, now);
}
export function lastWeeks(byWeek: Record<string, number>, weeks: number, now = new Date()) {
  const current = new Date(weekStart(now) + "T00:00:00Z");
  const out: { week: string; count: number }[] = [];
  for (let offset = weeks - 1; offset >= 0; offset -= 1) {
    const week = new Date(current.getTime() - offset * 7 * 86_400_000).toISOString().slice(0, 10);
    out.push({ week, count: Number(byWeek[week] || 0) });
  }
  return out;
}

/** Cumulative firm count per month for the last N months. */
export function growthByMonth(createdAt: (string | null | undefined)[], months = 6, now = new Date()) {
  const out: { month: string; total: number; added: number }[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset + 1, 1));
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const times = createdAt.map((value) => Date.parse(String(value || ""))).filter((time) => !Number.isNaN(time));
    out.push({ month: start.toISOString().slice(0, 7), total: times.filter((t) => t < end.getTime()).length, added: times.filter((t) => t >= start.getTime() && t < end.getTime()).length });
  }
  return out;
}
