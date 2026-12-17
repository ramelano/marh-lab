// Subscription and payment tracking helpers (pure, unit tested).
export type Subscription = { tenant_id: string; package: string; monthly_fee: number; currency?: string; billing_day: number; note?: string; updated_at?: string };
export type Payment = { id?: string; tenant_id: string; period: string; amount: number; due_date: string; paid_at?: string | null; method?: string; note?: string };
export type PaymentStatus = "paid" | "overdue" | "due_soon" | "upcoming";

export function todayIso(now = new Date()) {
  const local = new Date(now.getTime() + 3 * 3_600_000); // Europe/Istanbul (UTC+3, no DST)
  return local.toISOString().slice(0, 10);
}
export function monthOf(date: string) { return String(date || "").slice(0, 7); }

export function paymentStatus(payment: Payment, today: string, soonDays = 5): PaymentStatus {
  if (payment.paid_at) return "paid";
  if (payment.due_date < today) return "overdue";
  const diff = (Date.parse(payment.due_date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86_400_000;
  return diff <= soonDays ? "due_soon" : "upcoming";
}
export const STATUS_LABELS: Record<PaymentStatus, string> = { paid: "Ödendi", overdue: "Gecikmiş", due_soon: "Vadesi yaklaşıyor", upcoming: "Bekleniyor" };

export function formatTry(value: number) {
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(Number(value || 0));
}

export type BillingSummary = {
  mrr: number;
  payingFirms: number;
  month: string;
  paidThisMonth: { count: number; amount: number };
  overdue: { count: number; amount: number; tenantIds: string[] };
  dueThisMonth: { count: number; amount: number };
  missingThisMonth: string[];
};

/** MRR counts active firms with a monthly fee; "missing" = active paying firm without a payment row this month. */
export function summarizeBilling(subs: Subscription[], payments: Payment[], activeTenantIds: string[], today: string): BillingSummary {
  const active = new Set(activeTenantIds);
  const month = monthOf(today);
  const paying = subs.filter((sub) => active.has(sub.tenant_id) && Number(sub.monthly_fee) > 0);
  const mrr = paying.reduce((sum, sub) => sum + Number(sub.monthly_fee || 0), 0);
  const thisMonth = payments.filter((p) => monthOf(p.period) === month || monthOf(p.due_date) === month);
  const paid = thisMonth.filter((p) => p.paid_at);
  const overdueRows = payments.filter((p) => paymentStatus(p, today) === "overdue");
  const due = thisMonth.filter((p) => !p.paid_at);
  const withRow = new Set(thisMonth.map((p) => p.tenant_id));
  return {
    mrr,
    payingFirms: paying.length,
    month,
    paidThisMonth: { count: paid.length, amount: paid.reduce((s, p) => s + Number(p.amount || 0), 0) },
    overdue: { count: overdueRows.length, amount: overdueRows.reduce((s, p) => s + Number(p.amount || 0), 0), tenantIds: [...new Set(overdueRows.map((p) => p.tenant_id))] },
    dueThisMonth: { count: due.length, amount: due.reduce((s, p) => s + Number(p.amount || 0), 0) },
    missingThisMonth: paying.map((sub) => sub.tenant_id).filter((id) => !withRow.has(id)),
  };
}

/** Next payment draft for a subscription: this month's billing day, or next month's if already recorded. */
export function nextPaymentDraft(sub: Subscription, payments: Payment[], today: string): Payment {
  const [y, m] = today.split("-").map(Number);
  const has = (month: string) => payments.some((p) => p.tenant_id === sub.tenant_id && monthOf(p.period) === month);
  let year = y; let mon = m;
  if (has(String(y) + "-" + String(m).padStart(2, "0"))) { mon += 1; if (mon > 12) { mon = 1; year += 1; } }
  const month = String(year) + "-" + String(mon).padStart(2, "0");
  const day = String(Math.min(Math.max(Number(sub.billing_day || 1), 1), 28)).padStart(2, "0");
  return { tenant_id: sub.tenant_id, period: month + "-01", amount: Number(sub.monthly_fee || 0), due_date: month + "-" + day, paid_at: null, method: "", note: "" };
}

function trDate(iso: string) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-");
  return y && m && d ? d + "." + m + "." + y : iso;
}

export function reminderMessage(input: { kind: "overdue" | "due_soon" | "expiring" | "expired"; companyName: string; amount?: number; dueDate?: string; expiresAt?: string; serviceName?: string }) {
  const service = input.serviceName || "MARH-LAB";
  const hello = "Merhaba " + input.companyName + ",";
  if (input.kind === "overdue") return hello + "\n\n" + service + " aboneliğinizin " + (input.dueDate ? trDate(input.dueDate) + " vadeli " : "") + (input.amount ? formatTry(input.amount) + " tutarındaki " : "") + "ödemesi henüz görünmüyor. Ödemeyi yaptıysanız bu mesajı dikkate almayın; dekontu iletirseniz kaydınızı hemen güncelleriz.\n\nTeşekkürler.";
  if (input.kind === "due_soon") return hello + "\n\n" + service + " aboneliğinizin " + (input.amount ? formatTry(input.amount) + " tutarındaki " : "") + "ödemesinin vadesi " + (input.dueDate ? trDate(input.dueDate) : "yaklaşıyor") + ". Hatırlatmak istedik.\n\nTeşekkürler.";
  if (input.kind === "expired") return hello + "\n\n" + service + " üyeliğinizin süresi " + (input.expiresAt ? trDate(input.expiresAt) + " tarihinde " : "") + "doldu. Tekliflerinize ve verilerinize kesintisiz erişmek için yenileme yapmak isterseniz bu mesaja yanıt verebilirsiniz.\n\nTeşekkürler.";
  return hello + "\n\n" + service + " üyeliğiniz " + (input.expiresAt ? trDate(input.expiresAt) + " tarihinde " : "yakında ") + "sona eriyor. Kesinti yaşamamak için yenilemeyi şimdiden planlayabiliriz; uygun olduğunuzda dönüş yapmanız yeterli.\n\nTeşekkürler.";
}

export function whatsappUrl(phone: string | null | undefined, message: string) {
  const digits = String(phone || "").replace(/\D/g, "");
  const normalized = digits.startsWith("90") ? digits : digits.startsWith("0") ? "9" + digits : digits.length === 10 ? "90" + digits : digits;
  return "https://wa.me/" + (normalized.length >= 11 ? normalized : "") + "?text=" + encodeURIComponent(message);
}
