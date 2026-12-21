// "Beni hatırla": only the username is stored on this device, never the password.

export const REMEMBER_LOGIN_KEY = "marhlab.remember.login";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function readRaw(storage: StorageLike) {
  try {
    return JSON.parse(storage.getItem(REMEMBER_LOGIN_KEY) || "null");
  } catch {
    return null;
  }
}

/** Username remembered on this device, or empty when the box was left unchecked. */
export function readRememberedUsername(storage: StorageLike = localStorage): string {
  const saved = readRaw(storage);
  return saved && typeof saved.username === "string" ? saved.username.trim() : "";
}

export function hasRememberedUsername(storage: StorageLike = localStorage): boolean {
  return Boolean(readRememberedUsername(storage));
}

/** Persist or clear the remembered username after a successful login. */
export function writeRememberedUsername(username: string, remember: boolean, storage: StorageLike = localStorage) {
  const value = String(username || "").trim();
  try {
    if (remember && value) storage.setItem(REMEMBER_LOGIN_KEY, JSON.stringify({ username: value }));
    else storage.removeItem(REMEMBER_LOGIN_KEY);
  } catch { /* storage kapalı olabilir */ }
}

/** Drop a leftover password from older builds; keep only the username. */
export function migrateRememberedLogin(storage: StorageLike = localStorage) {
  const saved = readRaw(storage);
  if (!saved || typeof saved !== "object" || !("password" in saved)) return readRememberedUsername(storage);
  const username = typeof saved.username === "string" ? saved.username.trim() : "";
  writeRememberedUsername(username, Boolean(username), storage);
  return username;
}
