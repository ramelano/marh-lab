import { describe, expect, it } from "vitest";
import { detectSuspicious, loginEventLabel, type LoginEvent } from "../login-security";
import { parseUserAgent } from "../user-agent";

const base = { tenant_id: "t1", device: "Masaüstü", browser: "Chrome", os: "Windows", country: "TR", city: "Konya" };
const ev = (at: string, event: string, ip: string, extra: Partial<LoginEvent> = {}): LoginEvent => ({ ...base, event, ip_address: ip, created_at: at, ...extra });

describe("suspicious activity", () => {
  it("does not alert on the first login", () => {
    expect(detectSuspicious([ev("2026-12-01T08:00:00Z", "login_success", "1.1.1.1")])).toEqual([]);
  });
  it("flags new IP, device and country after history exists", () => {
    const alerts = detectSuspicious([
      ev("2026-12-01T08:00:00Z", "login_success", "1.1.1.1"),
      ev("2026-12-02T08:00:00Z", "session_resume", "1.1.1.1"),
      ev("2026-12-03T08:00:00Z", "login_success", "9.9.9.9", { device: "Mobil", browser: "Safari", os: "iOS", country: "DE", city: "Berlin" }),
    ]);
    expect(alerts.map((a) => a.type).sort()).toEqual(["new_country", "new_device", "new_ip"]);
    expect(alerts.find((a) => a.type === "new_country")?.severity).toBe("danger");
    expect(alerts.find((a) => a.type === "new_ip")?.detail).toContain("Berlin, DE");
  });
  it("flags 5 failed logins within 15 minutes once", () => {
    const fails = [0, 2, 4, 6, 8, 9].map((m) => ev("2026-12-05T10:" + String(m).padStart(2, "0") + ":00Z", "login_failed", "5.5.5.5"));
    const alerts = detectSuspicious(fails);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].type).toBe("failed_burst");
    expect(alerts[0].detail).toContain("5.5.5.5");
    const spread = [0, 20, 40, 60, 80].map((m) => ev(new Date(Date.parse("2026-12-05T10:00:00Z") + m * 60000).toISOString(), "login_failed", "5.5.5.5"));
    expect(detectSuspicious(spread)).toEqual([]);
  });
  it("keeps tenants separate and labels events in Turkish", () => {
    const alerts = detectSuspicious([ev("2026-12-01T08:00:00Z", "login_success", "1.1.1.1"), ev("2026-12-02T08:00:00Z", "login_success", "2.2.2.2", { tenant_id: "t2" })]);
    expect(alerts).toEqual([]);
    expect(loginEventLabel("login_failed")).toBe("Hatalı şifre");
    expect(loginEventLabel("other")).toBe("other");
  });
  it("parses user agents coarsely", () => {
    expect(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toEqual({ device: "Mobil", browser: "Safari", os: "iOS" });
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Edg/120.0")).toEqual({ device: "Masaüstü", browser: "Edge", os: "Windows" });
    expect(parseUserAgent("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36")).toEqual({ device: "Mobil", browser: "Chrome", os: "Android" });
    expect(parseUserAgent("")).toEqual({ device: "Bilinmiyor", browser: "Bilinmiyor", os: "Bilinmiyor" });
  });
});
