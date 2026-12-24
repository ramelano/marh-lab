// Cam siparişi yerel depolama + isteğe bağlı Supabase eşitlemesi.
// Migration henüz uygulanmadıysa tablolar yok sayılır; uygulama yerel çalışmaya devam eder.

import { supabase } from "./supabase";
import { queueUpsert } from "./cloud-sync";
import {
  normalizeGlassOrder,
  normalizeGlassPayment,
  normalizeSupplierPrice,
  starterSupplierPrices,
  type GlassOrder,
  type GlassOrderPayment,
  type GlassSupplierPrice,
} from "./glass-order";
import { normalizeWorkshopSettings, type WorkshopSettings } from "./workshop-settings";

export type GlassCloudBundle = {
  supported: boolean;
  prices: GlassSupplierPrice[];
  orders: GlassOrder[];
  payments: GlassOrderPayment[];
  workshop: WorkshopSettings | null;
};

const missingTable = (error: { code?: string } | null) => Boolean(error && ["PGRST205", "42P01", "42703"].includes(String(error.code || "")));

export function glassStoragePrefix(username: string) {
  return `marhlab.tenant.${String(username || "").toLowerCase()}.`;
}

function readJson(key: string) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* kota */ }
}

export function readLocalGlassBundle(username: string) {
  const prefix = glassStoragePrefix(username);
  const pricesRaw = readJson(prefix + "glass-prices");
  const ordersRaw = readJson(prefix + "glass-orders");
  const paymentsRaw = readJson(prefix + "glass-payments");
  const prices = Array.isArray(pricesRaw) && pricesRaw.length ? pricesRaw.map(normalizeSupplierPrice) : starterSupplierPrices();
  return {
    prices,
    orders: Array.isArray(ordersRaw) ? ordersRaw.map(normalizeGlassOrder) : [],
    payments: Array.isArray(paymentsRaw) ? paymentsRaw.map(normalizeGlassPayment) : [],
  };
}

export function writeLocalGlassBundle(username: string, bundle: { prices: GlassSupplierPrice[]; orders: GlassOrder[]; payments: GlassOrderPayment[] }) {
  const prefix = glassStoragePrefix(username);
  writeJson(prefix + "glass-prices", bundle.prices);
  writeJson(prefix + "glass-orders", bundle.orders);
  writeJson(prefix + "glass-payments", bundle.payments);
}

export function priceToRow(tenantId: string, row: GlassSupplierPrice) {
  return {
    id: row.id,
    tenant_id: tenantId,
    spec_key: row.specKey,
    label: row.label,
    glass_color: row.glassColor,
    glass_feature: row.glassFeature,
    price_per_m2: Number(row.pricePerM2) || 0,
    is_deleted: Boolean(row.isDeleted),
    updated_at: row.updatedAt || new Date().toISOString(),
  };
}

export function priceFromRow(row: any): GlassSupplierPrice {
  return normalizeSupplierPrice({
    id: row.id,
    specKey: row.spec_key,
    label: row.label,
    glassColor: row.glass_color,
    glassFeature: row.glass_feature,
    pricePerM2: row.price_per_m2,
    isDeleted: row.is_deleted,
    updatedAt: row.updated_at,
  });
}

export function orderToRow(tenantId: string, order: GlassOrder) {
  return {
    id: order.id,
    tenant_id: tenantId,
    order_code: order.orderCode,
    job_name: order.jobName,
    customer_id: /^[0-9a-f-]{36}$/i.test(order.customerId) ? order.customerId : null,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    customer_address: order.customerAddress,
    project_title: order.projectTitle,
    quote_id: order.quoteId || null,
    quote_code: order.quoteCode || null,
    delivery_date: /^\d{4}-\d{2}-\d{2}$/.test(order.deliveryDate) ? order.deliveryDate : null,
    order_status: order.orderStatus,
    unit_price_override: order.unitPriceOverride,
    vat_enabled: order.vatEnabled,
    vat_rate: order.vatRate,
    sale_price: order.salePrice,
    lines: order.lines,
    notes: order.notes,
    is_deleted: Boolean(order.isDeleted),
    updated_at: order.updatedAt || new Date().toISOString(),
  };
}

export function orderFromRow(row: any): GlassOrder {
  return normalizeGlassOrder({
    id: row.id,
    orderCode: row.order_code,
    jobName: row.job_name,
    customerId: row.customer_id || "",
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerAddress: row.customer_address,
    projectTitle: row.project_title,
    quoteId: row.quote_id || "",
    quoteCode: row.quote_code || "",
    deliveryDate: row.delivery_date || "",
    orderStatus: row.order_status,
    unitPriceOverride: row.unit_price_override,
    vatEnabled: row.vat_enabled,
    vatRate: row.vat_rate,
    salePrice: row.sale_price,
    lines: row.lines,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isDeleted: row.is_deleted,
  });
}

export function paymentToRow(tenantId: string, payment: GlassOrderPayment) {
  return {
    id: payment.id,
    tenant_id: tenantId,
    order_id: payment.orderId,
    amount: Number(payment.amount) || 0,
    paid_at: payment.paidAt,
    method: payment.method,
    note: payment.note,
    is_deleted: Boolean(payment.isDeleted),
    updated_at: payment.updatedAt || new Date().toISOString(),
  };
}

export function paymentFromRow(row: any): GlassOrderPayment {
  return normalizeGlassPayment({
    id: row.id,
    orderId: row.order_id,
    amount: row.amount,
    paidAt: row.paid_at,
    method: row.method,
    note: row.note,
    isDeleted: row.is_deleted,
    updatedAt: row.updated_at,
  });
}

function mergeByUpdatedAt<T extends { id: string; updatedAt?: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const row of local) map.set(row.id, row);
  for (const row of remote) {
    const existing = map.get(row.id);
    if (!existing || String(row.updatedAt || "") >= String(existing.updatedAt || "")) map.set(row.id, row);
  }
  return [...map.values()];
}

export async function fetchGlassCloud(tenantId: string): Promise<GlassCloudBundle> {
  const empty: GlassCloudBundle = { supported: false, prices: [], orders: [], payments: [], workshop: null };
  if (!supabase || !tenantId) return empty;
  const optional = async (table: string) => {
    const result = await supabase!.from(table).select("*").eq("tenant_id", tenantId);
    if (result.error) { if (missingTable(result.error)) return null; throw result.error; }
    return result.data || [];
  };
  try {
    const [prices, orders, payments, workshop] = await Promise.all([
      optional("glass_supplier_prices"),
      optional("glass_orders"),
      optional("glass_order_payments"),
      optional("workshop_settings"),
    ]);
    if (prices === null && orders === null && payments === null && workshop === null) return empty;
    const workshopRow = Array.isArray(workshop) && workshop[0] ? workshop[0] : null;
    return {
      supported: true,
      prices: (prices || []).map(priceFromRow),
      orders: (orders || []).map(orderFromRow),
      payments: (payments || []).map(paymentFromRow),
      workshop: workshopRow ? normalizeWorkshopSettings(workshopRow.payload) : null,
    };
  } catch {
    return empty;
  }
}

export function mergeGlassCloud(local: { prices: GlassSupplierPrice[]; orders: GlassOrder[]; payments: GlassOrderPayment[] }, remote: GlassCloudBundle) {
  if (!remote.supported) return local;
  return {
    prices: remote.prices.length ? mergeByUpdatedAt(local.prices, remote.prices) : local.prices,
    orders: mergeByUpdatedAt(local.orders, remote.orders),
    payments: mergeByUpdatedAt(local.payments, remote.payments),
  };
}

export async function syncGlassCloud(tenantId: string, bundle: { prices: GlassSupplierPrice[]; orders: GlassOrder[]; payments: GlassOrderPayment[]; workshop: WorkshopSettings }) {
  if (!supabase || !tenantId) return false;
  const probe = await supabase.from("glass_orders").select("id").eq("tenant_id", tenantId).limit(1);
  if (probe.error && missingTable(probe.error)) return false;
  if (probe.error) return false;
  const prices = bundle.prices.filter((row) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id));
  if (prices.length) await queueUpsert("glass_supplier_prices", prices.map((row) => priceToRow(tenantId, row)), "id", false, { bestEffort: true });
  const orders = bundle.orders.filter((row) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id));
  if (orders.length) await queueUpsert("glass_orders", orders.map((row) => orderToRow(tenantId, row)), "id", false, { bestEffort: true });
  const payments = bundle.payments.filter((row) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id));
  if (payments.length) await queueUpsert("glass_order_payments", payments.map((row) => paymentToRow(tenantId, row)), "id", false, { bestEffort: true });
  await queueUpsert("workshop_settings", [{ tenant_id: tenantId, payload: bundle.workshop, updated_at: new Date().toISOString() }], "tenant_id", false, { bestEffort: true });
  return true;
}
