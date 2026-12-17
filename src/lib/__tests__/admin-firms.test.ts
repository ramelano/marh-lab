import { describe, expect, it } from "vitest";
import { auditFirmName, credentialsMessage, expiryStatus, generatePassword, matchesFirmFilter, moduleLabel, normalizeUsernameInput, parseExpiry, passwordProblem, suggestUsername, validateFirmForm } from "../admin-firms";

describe("username helpers", () => {
  it("normalizes and suggests usernames", () => {
    expect(normalizeUsernameInput("  Kondes_Metal ")).toBe("kondes_metal");
    expect(suggestUsername("Örnek Cam Balkon")).toBe("ornek_cam_balkon");
    expect(suggestUsername("Şişli & Işık A.Ş.")).toBe("sisli_isik_a_s");
    expect(suggestUsername("ab")).toBe("");
  });
});

describe("generatePassword", () => {
  it("creates readable strong passwords", () => {
    for (let i = 0; i < 50; i += 1) {
      const pw = generatePassword();
      expect(pw).toHaveLength(12);
      expect(pw).toMatch(/[a-z]/); expect(pw).toMatch(/[A-Z]/); expect(pw).toMatch(/[2-9]/); expect(pw).toMatch(/[!#%*+\-?]/);
      expect(pw).not.toMatch(/[0O1lI]/);
      expect(passwordProblem(pw)).toBe("");
    }
  });
  it("validates length and confirmation", () => {
    expect(passwordProblem("short")).toContain("en az 8");
    expect(passwordProblem("12345678", "12345679")).toBe("Şifreler eşleşmiyor.");
    expect(passwordProblem("12345678", "12345678")).toBe("");
  });
});

describe("validateFirmForm", () => {
  it("requires a password for new firms", () => {
    expect(validateFirmForm({ companyName: "A Cam", username: "a_cam", password: "", isNew: true, existingUsernames: [] }).password).toBeTruthy();
    expect(validateFirmForm({ companyName: "A Cam", username: "a_cam", password: "", isNew: false, existingUsernames: [] })).toEqual({});
  });
  it("rejects duplicates and invalid usernames", () => {
    expect(validateFirmForm({ companyName: "A", username: "kondes_metal", password: "abcdefgh", isNew: true, existingUsernames: ["KONDES_METAL"] }).username).toContain("zaten");
    expect(validateFirmForm({ companyName: "A", username: "ab", password: "abcdefgh", isNew: true, existingUsernames: [] }).username).toBeTruthy();
    expect(validateFirmForm({ companyName: "", username: "abc", password: "abcdefgh", isNew: true, existingUsernames: [] }).companyName).toBeTruthy();
  });
});

describe("expiry", () => {
  const now = new Date(2026, 11, 17, 10);
  it("parses stored formats", () => {
    expect(parseExpiry("01 Haz 2027")?.getMonth()).toBe(5);
    expect(parseExpiry("2027-01-06")?.getDate()).toBe(6);
    expect(parseExpiry("")).toBeNull();
  });
  it("classifies expiry", () => {
    expect(expiryStatus("01 Haz 2027", now).state).toBe("ok");
    expect(expiryStatus("05 Oca 2027", now).state).toBe("soon");
    expect(expiryStatus("2026-12-01", now)).toMatchObject({ state: "expired", days: -16 });
    expect(expiryStatus("", now).state).toBe("none");
  });
  it("filters firms", () => {
    expect(matchesFirmFilter({ isActive: true, expiresAt: "05 Oca 2027" }, "expiring", now)).toBe(true);
    expect(matchesFirmFilter({ isActive: false, expiresAt: "05 Oca 2027" }, "expiring", now)).toBe(false);
    expect(matchesFirmFilter({ hasLogin: false }, "no-login", now)).toBe(true);
    expect(matchesFirmFilter({ hasLogin: true }, "no-login", now)).toBe(false);
  });
});

describe("audit helpers", () => {
  const firms = [{ id: "7f874bf9-7c55-4989-bd22-2602801b3fde", username: "kondes_metal", companyName: "KON-DES METAL" }];
  it("labels modules in Turkish", () => {
    expect(moduleLabel("support_session")).toBe("Teknik destek oturumu");
    expect(moduleLabel("other")).toBe("other");
  });
  it("maps audits to firms", () => {
    expect(auditFirmName({ tenant_id: firms[0].id }, firms)).toBe("KON-DES METAL");
    expect(auditFirmName({ details: "Yönetici teknik destek oturumu açtı: KON-DES METAL." }, firms)).toBe("KON-DES METAL");
    expect(auditFirmName({ details: "Yönetici girişi" }, firms)).toBe("");
  });
  it("builds a credentials message", () => {
    const msg = credentialsMessage({ companyName: "A Cam", username: "a_cam", password: "Xy12!abc", appUrl: "https://example.com/" });
    expect(msg).toContain("Kullanıcı adı: a_cam");
    expect(msg).toContain("Şifre: Xy12!abc");
  });
});
