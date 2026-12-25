// Drafts contain customer data. Store locally per authenticated firm, never in public demo
// or admin support. No session credentials or cross-company keys are stored.
export type QuoteDraft = { version: 1; username: string; savedAt: string; values: Record<string, any> };
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const key = (username: string) => "marhlab.tenant." + username.toLowerCase() + ".quote-draft.v1";
export function readQuoteDraft(storage: DraftStorage, username: string): QuoteDraft | null {
  try {
    const item = JSON.parse(storage.getItem(key(username)) || "null");
    if (item?.version !== 1 || item.username !== username.toLowerCase() || !item.values || typeof item.values !== "object" || Array.isArray(item.values)) return null;
    return item;
  } catch { return null; }
}
export function saveQuoteDraft(storage: DraftStorage, username: string, values: Record<string, any>, savedAt = new Date().toISOString()): boolean {
  if (!username) return false;
  try {
    storage.setItem(key(username), JSON.stringify({ version: 1, username: username.toLowerCase(), savedAt, values }));
    return true;
  } catch { return false; }
}
export function removeQuoteDraft(storage: DraftStorage, username: string) {
  if (!username) return false;
  try { storage.removeItem(key(username)); return true; } catch { return false; }
}
