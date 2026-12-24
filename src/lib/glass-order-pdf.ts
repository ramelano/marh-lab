// Cam siparişi A4 PDF: tarayıcı canvas'ında Türkçe gliflerle çizilir, JPEG sayfalar PDF 1.4'e gömülür.
// Ağır PDF kütüphanesi yok; bu modül yalnızca paylaşım/indirme anında lazy yüklenir.

import {
  calcGlassOrderCost,
  formatTl,
  lineM2,
  summarizeGlassLines,
  type GlassOrder,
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
  prices?: GlassSupplierPrice[];
  inkSaver?: boolean;
  includeSupplierCost?: boolean;
};

export type GlassOrderPdfResult = {
  blob: Blob;
  file: File;
  filename: string;
};

const encoder = new TextEncoder();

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

function formatTrDate(value: string | undefined): string {
  const raw = String(value || "").trim();
  if (!raw) return "—";
  const date = new Date(raw.length <= 10 ? `${raw}T00:00:00` : raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString("tr-TR");
}

function ellipsis(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const value = String(text || "");
  if (ctx.measureText(value).width <= maxWidth) return value;
  let cut = value;
  while (cut.length && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return cut ? `${cut}…` : "…";
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 2): string[] {
  const words = String(text || "—").split(/\s+/).filter(Boolean);
  if (!words.length) return ["—"];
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
  if (lines.length > maxLines) return lines.slice(0, maxLines);
  if (words.join(" ") !== lines.join(" ") && lines.length === maxLines) {
    lines[maxLines - 1] = ellipsis(ctx, lines[maxLines - 1], maxWidth);
  }
  return lines.length ? lines : ["—"];
}

type DrawTheme = {
  inkSaver: boolean;
  headerBg: string;
  headerFg: string;
  paneBg: string;
  rowAlt: string;
  line: string;
  muted: string;
  text: string;
};

function themeOf(inkSaver: boolean): DrawTheme {
  if (inkSaver) {
    return { inkSaver, headerBg: "#ffffff", headerFg: "#0f172a", paneBg: "#ffffff", rowAlt: "#ffffff", line: "#334155", muted: "#334155", text: "#0f172a" };
  }
  return { inkSaver, headerBg: "#0f172a", headerFg: "#f8fafc", paneBg: "#e0f2fe", rowAlt: "#f8fafc", line: "#94a3b8", muted: "#475569", text: "#0f172a" };
}

const TABLE_HEADERS = ["#", "EN (mm)", "BOY (mm)", "ADET", "M²", "CAM RENGİ", "ÖZELLİK", "DELİK", "NOT"];
const TABLE_WEIGHTS = [0.05, 0.1, 0.1, 0.07, 0.08, 0.13, 0.2, 0.12, 0.15];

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

function drawTableHeader(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, theme: DrawTheme) {
  const cols = tableColumns(width);
  const height = 46;
  ctx.fillStyle = theme.inkSaver ? "#ffffff" : "#e2e8f0";
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = theme.text;
  ctx.font = "700 20px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.textBaseline = "middle";
  let cursor = x;
  TABLE_HEADERS.forEach((label, index) => {
    ctx.strokeRect(cursor, y, cols[index], height);
    ctx.fillText(ellipsis(ctx, label, cols[index] - 12), cursor + 8, y + height / 2);
    cursor += cols[index];
  });
  return height;
}

function drawTableRow(
  ctx: CanvasRenderingContext2D,
  order: GlassOrder,
  lineIndex: number,
  x: number,
  y: number,
  width: number,
  theme: DrawTheme,
) {
  const line = order.lines[lineIndex];
  const cols = tableColumns(width);
  const height = 44;
  ctx.fillStyle = lineIndex % 2 === 0 ? "#ffffff" : theme.rowAlt;
  ctx.fillRect(x, y, width, height);
  const values = [
    String(lineIndex + 1),
    String(line?.widthMm || 0),
    String(line?.heightMm || 0),
    String(line?.quantity || 0),
    line ? lineM2(line).toFixed(2) : "0.00",
    line?.glassColor || "—",
    line?.glassFeature || "—",
    line?.holeNote || "—",
    line?.note || "—",
  ];
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = theme.text;
  ctx.font = "600 20px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.textBaseline = "middle";
  let cursor = x;
  values.forEach((value, index) => {
    if (index === 5) {
      ctx.fillStyle = theme.paneBg;
      ctx.fillRect(cursor, y, cols[index], height);
      ctx.fillStyle = theme.text;
    }
    ctx.strokeRect(cursor, y, cols[index], height);
    ctx.fillText(ellipsis(ctx, value, cols[index] - 12), cursor + 8, y + height / 2);
    cursor += cols[index];
  });
  return height;
}

function drawPageChrome(
  ctx: CanvasRenderingContext2D,
  order: GlassOrder,
  companyName: string,
  theme: DrawTheme,
  pageIndex: number,
  pageCount: number,
) {
  const margin = 72;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, A4_CANVAS_WIDTH, A4_CANVAS_HEIGHT);
  ctx.fillStyle = theme.headerBg;
  ctx.fillRect(0, 0, A4_CANVAS_WIDTH, 118);
  ctx.fillStyle = theme.headerFg;
  ctx.font = "800 22px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("CAM SİPARİŞİ", margin, 46);
  ctx.font = "800 36px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.fillText(ellipsis(ctx, companyName || "MARH-LAB Software", 980), margin, 92);
  ctx.font = "700 22px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(order.orderCode || "CAM00000", A4_CANVAS_WIDTH - margin, 52);
  ctx.font = "600 18px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.fillText(`Sayfa ${pageIndex + 1} / ${pageCount}`, A4_CANVAS_WIDTH - margin, 86);
  ctx.textAlign = "left";
  return margin;
}

function drawFirstPageMeta(
  ctx: CanvasRenderingContext2D,
  order: GlassOrder,
  theme: DrawTheme,
  margin: number,
) {
  let y = 150;
  ctx.fillStyle = theme.text;
  ctx.font = "700 22px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.fillText("Sipariş bilgileri", margin, y);
  y += 16;
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(A4_CANVAS_WIDTH - margin, y);
  ctx.stroke();
  y += 36;
  const left = [
    ["Sipariş kodu", order.orderCode || "—"],
    ["Tarih", formatTrDate(order.createdAt)],
    ["Teslim tarihi", order.deliveryDate ? formatTrDate(order.deliveryDate) : "—"],
    ["Teklif", order.quoteCode || "—"],
  ];
  const right = [
    ["Müşteri", order.customerName || "—"],
    ["Telefon", order.customerPhone || "—"],
    ["Proje / iş", order.projectTitle || order.jobName || "—"],
    ["Adres", order.customerAddress || "—"],
  ];
  ctx.font = "600 20px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  left.forEach((row, index) => {
    const top = y + index * 34;
    ctx.fillStyle = theme.muted;
    ctx.fillText(row[0], margin, top);
    ctx.fillStyle = theme.text;
    ctx.fillText(ellipsis(ctx, row[1], 520), margin + 170, top);
  });
  right.forEach((row, index) => {
    const top = y + index * 34;
    ctx.fillStyle = theme.muted;
    ctx.fillText(row[0], 860, top);
    ctx.fillStyle = theme.text;
    const wrapped = wrapText(ctx, row[1], 640, 1);
    ctx.fillText(wrapped[0], 1020, top);
  });
  return y + 150;
}

function drawSummary(
  ctx: CanvasRenderingContext2D,
  order: GlassOrder,
  options: GlassOrderPdfOptions,
  theme: DrawTheme,
  y: number,
  margin: number,
) {
  const summary = summarizeGlassLines(order.lines || []);
  const width = A4_CANVAS_WIDTH - margin * 2;
  ctx.fillStyle = theme.inkSaver ? "#ffffff" : "#f1f5f9";
  ctx.fillRect(margin, y, width, options.includeSupplierCost ? 168 : 92);
  ctx.strokeStyle = theme.line;
  ctx.strokeRect(margin, y, width, options.includeSupplierCost ? 168 : 92);
  ctx.fillStyle = theme.text;
  ctx.font = "800 24px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.fillText(`TOPLAM ADET: ${summary.totalQty}`, margin + 20, y + 38);
  ctx.fillText(`TOPLAM M²: ${summary.totalM2.toFixed(2)}`, margin + 420, y + 38);
  ctx.font = "600 20px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
  ctx.fillStyle = theme.muted;
  const notes = String(order.notes || "").trim();
  ctx.fillText(ellipsis(ctx, notes ? `Not: ${notes}` : "Not: —", width - 40), margin + 20, y + 72);
  if (options.includeSupplierCost) {
    const cost = calcGlassOrderCost(order, options.prices || []);
    ctx.fillStyle = theme.text;
    ctx.font = "700 20px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
    ctx.fillText(`Camcı m² fiyatı: ${formatTl(cost.unitPrice)}`, margin + 20, y + 108);
    ctx.fillText(`Ara toplam: ${formatTl(cost.subtotal)}`, margin + 420, y + 108);
    ctx.fillText(order.vatEnabled ? `KDV (%${order.vatRate}): ${formatTl(cost.vatAmount)}` : "KDV: yok", margin + 820, y + 108);
    ctx.fillText(`Camcıya ödenecek: ${formatTl(cost.payable)}`, margin + 20, y + 144);
  }
}

function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error("Sayfa görüntüsü alınamadı."));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/jpeg", 0.88);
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

export async function renderGlassOrderJpegPages(order: GlassOrder, options: GlassOrderPdfOptions = {}): Promise<JpegPdfPage[]> {
  if (typeof document === "undefined") throw new Error("PDF üretimi tarayıcıda çalışır.");
  const theme = themeOf(Boolean(options.inkSaver));
  const companyName = options.companyName || "MARH-LAB Software";
  const margin = 72;
  const tableWidth = A4_CANVAS_WIDTH - margin * 2;
  const firstTop = 150 + 16 + 36 + 150 + 28;
  const nextTop = 150;
  const footerReserve = options.includeSupplierCost ? 220 : 150;
  const rowH = 44;
  const headerH = 46;
  const firstCapacity = Math.max(1, Math.floor((A4_CANVAS_HEIGHT - firstTop - headerH - footerReserve - 36) / rowH));
  const nextCapacity = Math.max(1, Math.floor((A4_CANVAS_HEIGHT - nextTop - headerH - footerReserve - 36) / rowH));
  const pages = splitGlassOrderLinesForPages(order.lines?.length || 0, firstCapacity, nextCapacity);
  const jpegPages: JpegPdfPage[] = [];

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const { canvas, ctx } = createPageCanvas();
    drawPageChrome(ctx, order, companyName, theme, pageIndex, pages.length);
    let y = pageIndex === 0 ? drawFirstPageMeta(ctx, order, theme, margin) : nextTop;
    ctx.fillStyle = theme.text;
    ctx.font = "800 22px 'Segoe UI', 'Noto Sans', Arial, sans-serif";
    ctx.fillText(pageIndex === 0 ? "CAM ÖLÇÜLERİ" : "CAM ÖLÇÜLERİ (devam)", margin, y);
    y += 16;
    y += drawTableHeader(ctx, margin, y, tableWidth, theme);
    for (const lineIndex of pages[pageIndex]) {
      y += drawTableRow(ctx, order, lineIndex, margin, y, tableWidth, theme);
    }
    if (pageIndex === pages.length - 1) {
      drawSummary(ctx, order, options, theme, Math.min(y + 24, A4_CANVAS_HEIGHT - footerReserve), margin);
    }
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
