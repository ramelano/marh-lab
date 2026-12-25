import { describe, expect, it } from "vitest";
import { formatPhoneDisplay, normalizePhone, persistPhone, telHref, whatsappDigits, whatsappHref } from "../phone";

describe("Turkish phone normalization", () => {
  it("adds the 90 country code for 10-digit mobile numbers starting with 5", () => {
    const phone = normalizePhone("505 276 69 69");
    expect(phone.whatsapp).toBe("905052766969");
    expect(phone.display).toBe("+90 505 276 69 69");
    expect(whatsappHref("505 276 69 69", "merhaba")).toBe("https://wa.me/905052766969?text=merhaba");
  });

  it("normalizes 11-digit numbers starting with 05", () => {
    expect(whatsappDigits("0505 276 69 69")).toBe("905052766969");
    expect(formatPhoneDisplay("05052766969")).toBe("+90 505 276 69 69");
  });

  it("keeps already international Turkish numbers", () => {
    expect(whatsappDigits("905052766969")).toBe("905052766969");
    expect(whatsappDigits("+90 505 276 69 69")).toBe("905052766969");
    expect(whatsappDigits("0090 505 276 69 69")).toBe("905052766969");
    expect(persistPhone("+90 505 276 69 69")).toBe("+90 505 276 69 69");
  });

  it("does not rewrite valid international numbers", () => {
    expect(whatsappDigits("+44 7700 900123")).toBe("447700900123");
    expect(whatsappDigits("447700900123")).toBe("447700900123");
    expect(formatPhoneDisplay("+44 7700 900123")).toBe("+447700900123");
    expect(telHref("+44 7700 900123")).toBe("tel:+447700900123");
  });

  it("returns an empty WhatsApp target when the phone is missing", () => {
    expect(whatsappHref("", "x")).toBe("https://wa.me/?text=x");
    expect(normalizePhone("").kind).toBe("empty");
  });
});
