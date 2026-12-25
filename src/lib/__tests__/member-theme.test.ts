import { describe, expect, it } from "vitest";
import { DEFAULT_MEMBER_THEME, normalizeMemberTheme } from "../member-theme";

describe("member theme defaults", () => {
  it("defaults first-time users to light", () => {
    expect(DEFAULT_MEMBER_THEME).toBe("light");
    expect(normalizeMemberTheme(undefined)).toBe("light");
    expect(normalizeMemberTheme(null)).toBe("light");
    expect(normalizeMemberTheme("")).toBe("light");
    expect(normalizeMemberTheme("auto")).toBe("light");
    expect(normalizeMemberTheme("light")).toBe("light");
  });

  it("keeps an explicit dark override", () => {
    expect(normalizeMemberTheme("dark")).toBe("dark");
  });
});
