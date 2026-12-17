import { describe, expect, it } from "vitest";
import { buildXlsx, columnName, crc32, toCsv } from "../xlsx";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
describe("xlsx / csv export", () => {
  it("computes crc32 and column names", () => {
    expect(crc32(new TextEncoder().encode("hello"))).toBe(0x3610a686);
    expect(columnName(0)).toBe("A");
    expect(columnName(25)).toBe("Z");
    expect(columnName(26)).toBe("AA");
    expect(columnName(27)).toBe("AB");
  });
  it("builds a zip with the workbook parts and escaped Turkish text", () => {
    const bytes = buildXlsx([{ name: "Giriş geçmişi", rows: [["Firma", "IP", "Sayı"], ["Örnek & <Cam>", "1.2.3.4", 3]] }]);
    expect(bytes[0]).toBe(0x50); expect(bytes[1]).toBe(0x4b); expect(bytes[2]).toBe(3); expect(bytes[3]).toBe(4);
    const body = text(bytes);
    expect(body).toContain("[Content_Types].xml");
    expect(body).toContain("xl/workbook.xml");
    expect(body).toContain("xl/worksheets/sheet1.xml");
    expect(body).toContain("Örnek &amp; &lt;Cam&gt;");
    expect(body).toContain("Giriş geçmişi");
    expect(body).toMatch(/<c r="C2"[^>]*><v>3<\/v>/);
  });
  it("writes Excel-friendly CSV with a formula-injection guard", () => {
    const csv = toCsv([["a", "b;c"], ["=HYPERLINK(1)", 'x"y'], [null, 5]]);
    expect(csv.startsWith("\ufeff")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe('a;"b;c"');
    expect(lines[1]).toBe("'=HYPERLINK(1);\"x\"\"y\"");
    expect(lines[2]).toBe(";5");
  });
});
