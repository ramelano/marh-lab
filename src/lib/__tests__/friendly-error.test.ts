import { describe, expect, it } from "vitest";
import { friendlyErrorMessage } from "../friendly-error";

describe("friendlyErrorMessage", () => {
  it("maps network errors to plain Turkish", () => {
    expect(friendlyErrorMessage("Bulut firma verileri: TypeError: Failed to fetch")).toMatch(/İnternet bağlantısı/);
  });
  it("maps permission errors", () => {
    expect(friendlyErrorMessage("permission denied for table x (42501)")).toMatch(/izni/);
  });
  it("has a safe default", () => {
    expect(friendlyErrorMessage("??")).toMatch(/korunuyor/);
  });
});
