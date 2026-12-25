import { describe, expect, it } from "vitest";
import { formatTabBadge, pendingQuoteBadgeCount } from "../quote-badge";

describe("pending quote tab badge", () => {
  it("counts only pending quotes and formats a readable badge", () => {
    const quotes = [
      { status: "pending" },
      { status: "pending" },
      { status: "approved" },
    ];
    expect(pendingQuoteBadgeCount(quotes)).toBe(2);
    expect(formatTabBadge(2)).toBe("2");
    expect(formatTabBadge(1)).toBe("1");
    expect(formatTabBadge(120)).toBe("99+");
    expect(formatTabBadge(0)).toBe("");
  });
});
