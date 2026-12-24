// Cam siparişi A4 PDF: tarayıcı canvas'ında Türkçe gliflerle çizilir, JPEG sayfalar PDF 1.4'e gömülür.
// Ağır PDF kütüphanesi yok; bu modül yalnızca paylaşım/indirme anında lazy yüklenir.

import { firmInitials } from "./brand";
import {
  calcGlassOrderCost,
  formatTl,
  lineM2,
  summarizeGlassLines,
  type GlassOrder,
  type GlassOrderLine,
  type GlassSupplierPrice,
} from "./glass-order";

export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;
export const A4_CANVAS_WIDTH = 1654;
export const A4_CANVAS_HEIGHT = 2339;
export const GLASS_ORDER_PDF_DPI = 200;

export type JpegPdfPage = {
  bytes: Uint8Array;
  width: number;
  height: number;
};

export type GlassOrderPdfOptions = {
  companyName?: string;
  companyEmail?: string;
  companyPhone?: string;
  contactName?: string;
  logoUrl?: string;
  prices?: GlassSupplierPrice[];
  inkSaver?: boolean;
  includeSupplierCost?: boolean;
};

export type GlassOrderPdfResult = {
  blob: Blob;
  file: File;
  filename: string;
};

export type GlassCamLine = { text: string; muted?: boolean };

const encoder = new TextEncoder();
const FONT = "'Segoe UI', 'Noto Sans', Arial, sans-serif";
const MARGIN = 64;
const FOOTER_H = 46;
const TABLE_HEADERS = ["EN", "BOY", "ADET", "M2", "CAM RENGİ", "CAM", "DELİK"];
const TABLE_WEIGHTS = [0.11, 0.11, 0.09, 0.1, 0.16, 0.27, 0.16];

function ascii(text: string): Uint8Array {
  return encoder.encode(text);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function padOffset(value: number): string {
  return String(Math.max(0, Math.trunc(value))).padStart(10, "0");
}

export function sanitizeGlassOrderPdfFilename(orderCode?: string | null): string {
  const raw = String(orderCode || "").trim() || "SIPARIS";
  const safe = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 48) || "SIPARIS";
  return `CAM_SIPARISI_${safe}.pdf`;
}

export function glassOrderPdfFilename(order: Pick<GlassOrder, "orderCode"> | null | undefined): string {
  return sanitizeGlassOrderPdfFilename(order?.orderCode);
}

export function splitGlassOrderLinesForPages(lineCount: number, firstPageCapacity: number, nextPageCapacity: number): number[][] {
  const total = Math.max(0, Math.trunc(lineCount) || 0);
  const first = Math.max(1, Math.trunc(firstPageCapacity) || 1);
  const next = Math.max(1, Math.trunc(nextPageCapacity) || 1);
  if (total === 0) return [[]];
  const pages: number[][] = [];
  let index = 0;
  const take = (capacity: number) => {
    const slice: number[] = [];
    const end = Math.min(total, index + capacity);
    while (index < end) {
      slice.push(index);
      index += 1;
    }
    pages.push(slice);
  };
  take(first);
  while (index < total) take(next);
  return pages;
}

export function formatGlassOrderDate(value: string | undefined | null): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

export function formatGlassM2(value: number): string {
  return (Number(value) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function glassCamLines(line: Pick<GlassOrderLine, "glassFeature" | "note"> | null | undefined): GlassCamLine[] {
  const feature = String(line?.glassFeature || "").trim();
  const rows: GlassCamLine[] = [];
  const iso = feature.match(/(\d+\s*\+\s*\d+\s*\+\s*\d+)/);
  const mm = feature.match(/(\d+)\s*mm/i);
  if (iso) rows.push({ text: `${iso[1].replace(/\s+/g, "")} Cam` });
  else if (mm) rows.push({ text: `${mm[1]} mm` });
  else if (feature) rows.push({ text: feature });
  const process: string[] = [];
  if (/temper/i.test(feature)) process.push("Temper");
  if (/rodaj/i.test(feature)) process.push("Rodaj");
  if (process.length) rows.push({ text: process.join("+") });
  const note = String(line?.note || "").trim();
  if (note) rows.push({ text: note, muted: true });
  return rows.length ? rows : [{ text: "—" }];
}

export function usableLogoUrl(url: string | null | undefined): string {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^(data:image\/|blob:)/i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/") || value.startsWith("./")) return value;
  return "";
}

export function buildPdfFromJpegPages(pages: JpegPdfPage[]): Uint8Array {
  const safePages = (pages || []).filter((page) => page && page.bytes && page.bytes.length && page.width > 0 && page.height > 0);
  if (!safePages.length) throw new Error("PDF için en az bir sayfa gerekir.");

  const objects: Uint8Array[] = [];
  const addObject = (body: Uint8Array) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObject(ascii(""));
  const pagesId = addObject(ascii(""));
  const pageIds: number[] = [];

  for (const page of safePages) {
    const imageId = objects.length + 2;
    const contentId = objects.length + 3;
    const pageId = addObject(ascii(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    ));
    pageIds.push(pageId);

    const imageHeader = ascii(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(page.width)} /Height ${Math.round(page.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
    );
    addObject(concatBytes([imageHeader, page.bytes, ascii("\nendstream")]));

    const content = `q\n${A4_WIDTH_PT} 0 0 ${A4_HEIGHT_PT} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = ascii(content);
    addObject(concatBytes([
      ascii(`<< /Length ${contentBytes.length} >>\nstream\n`),
      contentBytes,
      ascii("endstream"),
    ]));
  }

  objects[catalogId - 1] = ascii(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objects[pagesId - 1] = ascii(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);

  const chunks: Uint8Array[] = [concatBytes([ascii("%PDF-1.4\n%"), new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3]), ascii("\n")])];
  let offset = chunks[0].length;
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(offset);
    const wrapped = concatBytes([ascii(`${index + 1} 0 obj\n`), body, ascii("\nendobj\n")]);
    chunks.push(wrapped);
    offset += wrapped.length;
  });

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) xref += `${padOffset(offsets[i])} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(ascii(xref));
  return concatBytes(chunks);
}

function ellipsis(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const value = String(text || "");
  if (ctx.measureText(value).width <= maxWidth) return value;
  let cut = value;
  while (cut.length && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return cut ? `${cut}…` : "…";
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 2): string[] {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines - 1) break;
  }
  if (lines.length < maxLines && current) lines.push(ellipsis(ctx, current, maxWidth));
  return lines.length ? lines : [""];
}

type DrawTheme = {
  inkSaver: boolean;
  banner: string;
  headerFill: string;
  totalFill: string;
  line: string;
  muted: string;
  text: string;
};

function themeOf(inkSaver: boolean): DrawTheme {
  if (inkSaver) {
    return { inkSaver, banner: "#ffffff", headerFill: "#ffffff", totalFill: "#ffffff", line: "#334155", muted: "#334155", text: "#0f172a" };
  }
  return { inkSaver, banner: "#E8ECF0", headerFill: "#F3F5F8", totalFill: "#EEF2F6", line: "#334155", muted: "#475569", text: "#0f172a" };
}

function tableColumns(width: number) {
  const cols: number[] = [];
  let used = 0;
  TABLE_WEIGHTS.forEach((weight, index) => {
    const col = index === TABLE_WEIGHTS.length - 1 ? width - used : Math.round(width * weight);
    cols.push(col);
    used += col;
  });
  return cols;
}

function companyLines(options: GlassOrderPdfOptions): string[] {
  return [options.companyName, options.contactName, options.companyPhone, options.companyEmail]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function loadLogo(url: string): Promise<HTMLImageElement | null> {
  const src = usableLogoUrl(url);
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    const timer = window.setTimeout(() => resolve(null), 2500);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image.naturalWidth > 0 ? image : null);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    if (/^https?:\/\//i.test(src)) image.crossOrigin = "anonymous";
    image.src = src;
  });
}

function rowHeight(line: GlassOrderLine | undefined): number {
  const cam = glassCamLines(line);
  return Math.max(50, 18 + cam.length * 20);
}

function drawHairline(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  order: GlassOrder,
  options: GlassOrderPdfOptions,
  logo: HTMLImageElement | null,
  theme: DrawTheme,
) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, A4_CANVAS_WIDTH, A4_CANVAS_HEIGHT);
  const left = companyLines({ ...options, companyName: options.companyName || "MARH-LAB Software" });
  ctx.fillStyle = theme.text;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  left.forEach((line, index) => {
    ctx.font = index === 0 ? `800 28px ${FONT}` : `600 18px ${FONT}`;
    ctx.fillStyle = index === 0 ? theme.text : theme.muted;
    ctx.fillText(ellipsis(ctx, line, 520), MARGIN, 58 + index * 26);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = theme.text;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText("CAM SİPARİŞİ", A4_CANVAS_WIDTH / 2, 78);
  ctx.font = `700 22px ${FONT}`;
  ctx.fillStyle = theme.muted;
  ctx.fillText(formatGlassOrderDate(order.createdAt) || formatGlassOrderDate(new Date().toISOString()), A4_CANVAS_WIDTH / 2, 112);

  const badge = 132;
  const badgeX = A4_CANVAS_WIDTH - MARGIN - badge;
  const badgeY = 36;
  if (logo) {
    const scale = Math.min((badge - 12) / logo.naturalWidth, (badge - 12) / logo.naturalHeight);
    const w = logo.naturalWidth * scale;
    const h = logo.naturalHeight * scale;
    ctx.drawImage(logo, badgeX + (badge - w) / 2, badgeY + (badge - h) / 2, w, h);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(badgeX, badgeY, badge, badge);
    drawHairline(ctx, badgeX, badgeY, badge, badge, theme.line);
    ctx.fillStyle = theme.text;
    ctx.font = `800 42px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(firmInitials(options.companyName || "MARH-LAB Software"), badgeX + badge / 2, badgeY + badge / 2 + 2);
  }

  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN, 188);
  ctx.lineTo(A4_CANVAS_WIDTH - MARGIN, 188);
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  return 210;
}

function drawMeta(ctx: CanvasRenderingContext2D, order: GlassOrder, theme: DrawTheme, y: number) {
  const left = [
    ["Ad Soyad", order.customerName],
    ["Telefon", order.customerPhone],
    ["Adres", order.customerAddress],
  ];
  const right = [
    ["Proje Adı", order.projectTitle || order.jobName],
    ["Sipariş Kodu", order.orderCode],
    ["Teslim Tarihi", formatGlassOrderDate(order.deliveryDate)],
  ];
  ctx.font = `800 18px ${FONT}`;
  ctx.fillStyle = theme.text;
  ctx.fillText("Müşteri Bilgileri", MARGIN, y);
  ctx.fillText("Proje Bilgileri", 860, y);
  y += 28;
  left.forEach((row, index) => {
    const top = y + index * 30;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText(row[0], MARGIN, top);
    ctx.fillStyle = theme.text;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(ellipsis(ctx, row[1] || "—", 500), MARGIN + 150, top);
  });
  right.forEach((row, index) => {
    const top = y + index * 30;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText(row[0], 860, top);
    ctx.fillStyle = theme.text;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(ellipsis(ctx, row[1] || "—", 500), 1040, top);
  });
  return y + 108;
}

function drawTableBanner(ctx: CanvasRenderingContext2D, y: number, width: number, theme: DrawTheme) {
  const height = 40;
  ctx.fillStyle = theme.banner;
  ctx.fillRect(MARGIN, y, width, height);
  drawHairline(ctx, MARGIN, y, width, height, theme.line);
  ctx.fillStyle = theme.text;
  ctx.font = `800 20px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CAM ÖLÇÜLERİ", MARGIN + width / 2, y + height / 2);
  ctx.textAlign = "left";
  return height;
}

function drawColumnHeaders(ctx: CanvasRenderingContext2D, y: number, width: number, theme: DrawTheme) {
  const cols = tableColumns(width);
  const height = 40;
  ctx.fillStyle = theme.headerFill;
  ctx.fillRect(MARGIN, y, width, height);
  ctx.fillStyle = theme.text;
  ctx.font = `800 17px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let cursor = MARGIN;
  TABLE_HEADERS.forEach((label, index) => {
    drawHairline(ctx, cursor, y, cols[index], height, theme.line);
    ctx.fillText(label, cursor + cols[index] / 2, y + height / 2);
    cursor += cols[index];
  });
  ctx.textAlign = "left";
  return height;
}

function drawDataRow(ctx: CanvasRenderingContext2D, line: GlassOrderLine | undefined, y: number, width: number, theme: DrawTheme) {
  const cols = tableColumns(width);
  const height = rowHeight(line);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(MARGIN, y, width, height);
  const values = [
    String(line?.widthMm || ""),
    String(line?.heightMm || ""),
    String(line?.quantity || ""),
    line ? formatGlassM2(lineM2(line)) : "",
    line?.glassColor || "",
  ];
  ctx.fillStyle = theme.text;
  ctx.font = `700 18px ${FONT}`;
  ctx.textBaseline = "middle";
  let cursor = MARGIN;
  values.forEach((value, index) => {
    drawHairline(ctx, cursor, y, cols[index], height, "#475569");
    ctx.textAlign = "center";
    ctx.fillText(ellipsis(ctx, value, cols[index] - 12), cursor + cols[index] / 2, y + height / 2);
    cursor += cols[index];
  });

  drawHairline(ctx, cursor, y, cols[5], height, "#475569");
  const cam = glassCamLines(line);
  const blockH = cam.length * 20;
  let textY = y + (height - blockH) / 2 + 10;
  cam.forEach((row) => {
    ctx.font = row.muted ? `600 15px ${FONT}` : `700 17px ${FONT}`;
    ctx.fillStyle = row.muted ? theme.muted : theme.text;
    ctx.textAlign = "center";
    ctx.fillText(ellipsis(ctx, row.text, cols[5] - 14), cursor + cols[5] / 2, textY);
    textY += 20;
  });
  cursor += cols[5];

  drawHairline(ctx, cursor, y, cols[6], height, "#475569");
  ctx.fillStyle = theme.text;
  ctx.font = `600 16px ${FONT}`;
  ctx.textAlign = "center";
  const hole = String(line?.holeNote || "").trim();
  if (hole) {
    wrapText(ctx, hole, cols[6] - 14, 2).forEach((part, index, arr) => {
      ctx.fillText(part, cursor + cols[6] / 2, y + height / 2 + (index - (arr.length - 1) / 2) * 18);
    });
  }
  ctx.textAlign = "left";
  return height;
}

function drawTotalRow(ctx: CanvasRenderingContext2D, order: GlassOrder, y: number, width: number, theme: DrawTheme) {
  const cols = tableColumns(width);
  const height = 48;
  const summary = summarizeGlassLines(order.lines || []);
  ctx.fillStyle = theme.totalFill;
  ctx.fillRect(MARGIN, y, width, height);
  let cursor = MARGIN;
  TABLE_HEADERS.forEach((_, index) => {
    drawHairline(ctx, cursor, y, cols[index], height, theme.line);
    cursor += cols[index];
  });
  ctx.fillStyle = theme.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 18px ${FONT}`;
  ctx.fillText("TOPLAM", MARGIN + cols[0] + cols[1] / 2, y + height / 2);
  ctx.fillText(`${summary.totalQty} Adet`, MARGIN + cols[0] + cols[1] + cols[2] / 2, y + height / 2);
  ctx.fillText(`${formatGlassM2(summary.totalM2)} m²`, MARGIN + cols[0] + cols[1] + cols[2] + cols[3] / 2, y + height / 2);
  ctx.textAlign = "left";
  return height;
}

function drawNote(ctx: CanvasRenderingContext2D, note: string, y: number, width: number, theme: DrawTheme) {
  const height = 56;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(MARGIN, y, width, height);
  drawHairline(ctx, MARGIN, y, width, height, theme.line);
  ctx.fillStyle = theme.muted;
  ctx.font = `700 15px ${FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText("Sipariş Notu", MARGIN + 14, y + 20);
  ctx.fillStyle = theme.text;
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText(ellipsis(ctx, note, width - 28), MARGIN + 14, y + 42);
  return height;
}

function drawCost(ctx: CanvasRenderingContext2D, order: GlassOrder, options: GlassOrderPdfOptions, y: number, theme: DrawTheme) {
  const cost = calcGlassOrderCost(order, options.prices || []);
  ctx.fillStyle = theme.text;
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText(`Camcı m²: ${formatTl(cost.unitPrice)}   Ödenecek: ${formatTl(cost.payable)}${order.vatEnabled ? `   KDV: ${formatTl(cost.vatAmount)}` : ""}`, MARGIN, y + 22);
  return 32;
}

function drawFooter(ctx: CanvasRenderingContext2D, companyName: string, pageIndex: number, pageCount: number, theme: DrawTheme) {
  const y = A4_CANVAS_HEIGHT - 36;
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN, y - 16);
  ctx.lineTo(A4_CANVAS_WIDTH - MARGIN, y - 16);
  ctx.stroke();
  ctx.fillStyle = theme.muted;
  ctx.font = `600 15px ${FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(ellipsis(ctx, companyName || "MARH-LAB Software", 900), MARGIN, y);
  ctx.textAlign = "right";
  ctx.fillText(`Sayfa ${pageIndex + 1} / ${pageCount}`, A4_CANVAS_WIDTH - MARGIN, y);
  ctx.textAlign = "left";
}

function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error("Sayfa görüntüsü alınamadı."));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/jpeg", 0.9);
  });
}

function createPageCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = A4_CANVAS_WIDTH;
  canvas.height = A4_CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas desteklenmiyor.");
  ctx.imageSmoothingEnabled = true;
  return { canvas, ctx };
}

function paginateByHeight(order: GlassOrder, firstAvail: number, nextAvail: number, lastReserve: number): number[][] {
  const lines = order.lines || [];
  if (!lines.length) return [[]];
  const pages: number[][] = [];
  let current: number[] = [];
  let used = 0;
  let avail = firstAvail;
  lines.forEach((line, index) => {
    const height = rowHeight(line);
    if (current.length && used + height > avail) {
      pages.push(current);
      current = [];
      used = 0;
      avail = nextAvail;
    }
    current.push(index);
    used += height;
  });
  if (current.length) pages.push(current);
  const last = pages[pages.length - 1];
  const lastUsed = last.reduce((sum, index) => sum + rowHeight(lines[index]), 0);
  const lastAvail = pages.length === 1 ? firstAvail : nextAvail;
  if (last.length > 1 && lastUsed + lastReserve > lastAvail) {
    const moved = last.pop() as number;
    pages.push([moved]);
  }
  return pages;
}

export async function renderGlassOrderJpegPages(order: GlassOrder, options: GlassOrderPdfOptions = {}): Promise<JpegPdfPage[]> {
  if (typeof document === "undefined") throw new Error("PDF üretimi tarayıcıda çalışır.");
  const theme = themeOf(Boolean(options.inkSaver));
  const companyName = String(options.companyName || "").trim() || "MARH-LAB Software";
  const logo = await loadLogo(options.logoUrl || "");
  const tableWidth = A4_CANVAS_WIDTH - MARGIN * 2;
  const tableChrome = 40 + 40;
  const firstTop = 210 + 28 + 108 + 18;
  const nextTop = 210 + 18;
  const note = String(order.notes || "").trim();
  const lastReserve = 48 + (note ? 68 : 0) + (options.includeSupplierCost ? 36 : 0);
  const firstAvail = A4_CANVAS_HEIGHT - firstTop - tableChrome - FOOTER_H;
  const nextAvail = A4_CANVAS_HEIGHT - nextTop - tableChrome - FOOTER_H;
  const pages = paginateByHeight(order, firstAvail, nextAvail, lastReserve);
  const jpegPages: JpegPdfPage[] = [];

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const { canvas, ctx } = createPageCanvas();
    let y = drawHeader(ctx, order, { ...options, companyName }, logo, theme);
    if (pageIndex === 0) y = drawMeta(ctx, order, theme, y + 8);
    else y += 8;
    y += drawTableBanner(ctx, y, tableWidth, theme);
    y += drawColumnHeaders(ctx, y, tableWidth, theme);
    for (const lineIndex of pages[pageIndex]) {
      y += drawDataRow(ctx, order.lines[lineIndex], y, tableWidth, theme);
    }
    if (pageIndex === pages.length - 1) {
      y += drawTotalRow(ctx, order, y, tableWidth, theme);
      if (note) y += 12 + drawNote(ctx, note, y + 12, tableWidth, theme);
      if (options.includeSupplierCost) drawCost(ctx, order, options, y + 8, theme);
    }
    drawFooter(ctx, companyName, pageIndex, pages.length, theme);
    jpegPages.push({
      bytes: await canvasToJpegBytes(canvas),
      width: canvas.width,
      height: canvas.height,
    });
  }
  return jpegPages;
}

export async function generateGlassOrderPdf(order: GlassOrder, options: GlassOrderPdfOptions = {}): Promise<GlassOrderPdfResult> {
  const pages = await renderGlassOrderJpegPages(order, options);
  const bytes = buildPdfFromJpegPages(pages);
  const filename = glassOrderPdfFilename(order);
  const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([payload], { type: "application/pdf" });
  const file = new File([blob], filename, { type: "application/pdf" });
  return { blob, file, filename };
}

export function downloadPdfFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
