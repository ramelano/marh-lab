import { describe, expect, it } from "vitest";
import {
  buildPdfFromJpegPages,
  formatGlassM2,
  formatGlassOrderDate,
  glassCamLines,
  glassOrderPdfFilename,
  sanitizeGlassOrderPdfFilename,
  splitGlassOrderLinesForPages,
  usableLogoUrl,
} from "../glass-order-pdf";

const TINY_JPEG = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDAQ4SERATGCgaGBYWGDejR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/wgARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xQAFQEAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AVN//2Q="), (ch) => ch.charCodeAt(0));

function latin1(bytes: Uint8Array) {
  return new TextDecoder("latin1").decode(bytes);
}

function xrefOffsets(bytes: Uint8Array) {
  const text = latin1(bytes);
  const start = Number(text.match(/startxref\s+(\d+)/)?.[1]);
  expect(text.slice(start, start + 4)).toBe("xref");
  const table = text.slice(start).split("trailer")[0].trim().split("\n").slice(3);
  return table.filter((line) => line.includes(" n ")).map((line) => Number(line.slice(0, 10)));
}

describe("cam siparişi PDF", () => {
  it("dosya adını güvenli CAM_SIPARISI biçimine çevirir", () => {
    expect(sanitizeGlassOrderPdfFilename("CAM00005")).toBe("CAM_SIPARISI_CAM00005.pdf");
    expect(sanitizeGlassOrderPdfFilename("")).toBe("CAM_SIPARISI_SIPARIS.pdf");
    expect(sanitizeGlassOrderPdfFilename("CAM 12/Şişli")).toBe("CAM_SIPARISI_CAM_12_Sisli.pdf");
    expect(glassOrderPdfFilename({ orderCode: "CAM00005" })).toBe("CAM_SIPARISI_CAM00005.pdf");
  });

  it("geçerli PDF 1.4 başlığı, xref ve %%EOF üretir", () => {
    const bytes = buildPdfFromJpegPages([{ bytes: TINY_JPEG, width: 1, height: 1 }]);
    const text = latin1(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Type /Catalog");
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("/Count 1");
    const offsets = xrefOffsets(bytes);
    offsets.forEach((offset, index) => {
      expect(latin1(bytes.slice(offset, offset + 12))).toMatch(new RegExp(`^${index + 1} 0 obj`));
    });
    const startxref = Number(text.match(/startxref\s+(\d+)/)?.[1]);
    expect(bytes[startxref]).toBe("xref".charCodeAt(0));
  });

  it("çok sayfalı PDF yapısını korur", () => {
    const bytes = buildPdfFromJpegPages([
      { bytes: TINY_JPEG, width: 1654, height: 2339 },
      { bytes: TINY_JPEG, width: 1654, height: 2339 },
    ]);
    const text = latin1(bytes);
    expect(text).toContain("/Count 2");
    expect(text.match(/\/Type \/Page /g)?.length).toBe(2);
    expect(text.match(/\/Subtype \/Image/g)?.length).toBe(2);
    const offsets = xrefOffsets(bytes);
    expect(offsets.length).toBeGreaterThan(6);
    offsets.forEach((offset, index) => {
      expect(latin1(bytes.slice(offset, offset + 16)).startsWith(`${index + 1} 0 obj`)).toBe(true);
    });
  });

  it("uzun sipariş satırlarını birden fazla sayfaya böler", () => {
    expect(splitGlassOrderLinesForPages(0, 10, 20)).toEqual([[]]);
    expect(splitGlassOrderLinesForPages(10, 10, 20)).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    const pages = splitGlassOrderLinesForPages(25, 10, 12);
    expect(pages).toHaveLength(3);
    expect(pages[0]).toHaveLength(10);
    expect(pages[1]).toHaveLength(12);
    expect(pages[2]).toEqual([22, 23, 24]);
  });

  it("tarihi GG.AA.YYYY ve m² değerini Türkçe virgülle yazar", () => {
    expect(formatGlassOrderDate("2026-12-24T00:00:00.000Z")).toBe("24.12.2026");
    expect(formatGlassOrderDate("2026-12-30")).toBe("30.12.2026");
    expect(formatGlassM2(4.59)).toBe("4,59");
    expect(formatGlassM2(12)).toBe("12,00");
  });

  it("CAM sütununda kalınlık, işlem ve satır notunu ayırır", () => {
    expect(glassCamLines({ glassFeature: "8mm Temperli + Rodaj", note: "Salon cephesi" })).toEqual([
      { text: "8 mm" },
      { text: "Temper+Rodaj" },
      { text: "Salon cephesi", muted: true },
    ]);
    expect(glassCamLines({ glassFeature: "4+12+4 Isıcam Temper+Rodaj", note: "" }).map((row) => row.text)).toEqual(["4+12+4 Cam", "Temper+Rodaj"]);
  });

  it("yalnızca kullanılabilir logo adreslerini kabul eder", () => {
    expect(usableLogoUrl("data:image/png;base64,abc")).toBe("data:image/png;base64,abc");
    expect(usableLogoUrl("https://cdn.ornekfirma.test/logo.png")).toBe("https://cdn.ornekfirma.test/logo.png");
    expect(usableLogoUrl("javascript:alert(1)")).toBe("");
    expect(usableLogoUrl("")).toBe("");
  });
});
