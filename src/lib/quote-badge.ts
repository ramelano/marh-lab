export function pendingQuoteBadgeCount(quotes: Array<{ status?: unknown }> | null | undefined): number {
  return (quotes || []).filter((quote) => quote && quote.status === "pending").length;
}

export function formatTabBadge(count: number): string {
  const n = Math.max(0, Math.trunc(Number(count) || 0));
  if (n <= 0) return "";
  return n > 99 ? "99+" : String(n);
}
