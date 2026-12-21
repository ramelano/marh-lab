import { describe, expect, it } from "vitest";
import { REMEMBER_LOGIN_KEY, hasRememberedUsername, migrateRememberedLogin, readRememberedUsername, writeRememberedUsername } from "../remember-login";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => { data[key] = value; },
    removeItem: (key: string) => { delete data[key]; },
    data,
  };
}

describe("remember login", () => {
  it("stores only the username when the box is checked", () => {
    const storage = memoryStorage();
    writeRememberedUsername("  ornek-cam  ", true, storage);
    expect(JSON.parse(storage.data[REMEMBER_LOGIN_KEY])).toEqual({ username: "ornek-cam" });
    expect(readRememberedUsername(storage)).toBe("ornek-cam");
    expect(hasRememberedUsername(storage)).toBe(true);
    expect(storage.data[REMEMBER_LOGIN_KEY]).not.toContain("password");
  });

  it("clears the remembered username when the box is unchecked", () => {
    const storage = memoryStorage({ [REMEMBER_LOGIN_KEY]: JSON.stringify({ username: "ornek-cam" }) });
    writeRememberedUsername("ornek-cam", false, storage);
    expect(readRememberedUsername(storage)).toBe("");
    expect(storage.data[REMEMBER_LOGIN_KEY]).toBeUndefined();
  });

  it("strips a leftover password from older saved logins", () => {
    const storage = memoryStorage({ [REMEMBER_LOGIN_KEY]: JSON.stringify({ username: "ornek-cam", password: "secret" }) });
    expect(migrateRememberedLogin(storage)).toBe("ornek-cam");
    expect(JSON.parse(storage.data[REMEMBER_LOGIN_KEY])).toEqual({ username: "ornek-cam" });
  });
});
