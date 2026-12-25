// Custom wallpaper for Liquid Glass. The compressed image lives in IndexedDB on this device only.
// It is never written to localStorage (the 5 MB quota is reserved for app data) and never sent to Supabase.

export const WALLPAPER_MAX_EDGE = 1920;
export const WALLPAPER_QUALITY = 0.82;
export const WALLPAPER_MIME_CANDIDATES = ["image/webp", "image/jpeg"] as const;
export const DEFAULT_WALLPAPER_SCRIM = 12;
export const WALLPAPER_SCRIM_MAX = 65;
/** Custom photo fallback colours. Never flat black: a failed image must still show a lit field. */
export const WALLPAPER_FALLBACK_LIGHT = "#efe8dc";
export const WALLPAPER_FALLBACK_DARK = "#161c2c";
const DB_NAME = "marhlab.wallpaper.v1";
const STORE = "wallpapers";

export type WallpaperSnapshot = { image: Blob | null; mime: string; scrim: number };

export function emptyWallpaper(): WallpaperSnapshot {
  return { image: null, mime: "", scrim: DEFAULT_WALLPAPER_SCRIM };
}

/** 0–65. Missing or invalid values fall back to the default dark scrim (28). */
export function clampScrim(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_WALLPAPER_SCRIM;
  return Math.min(WALLPAPER_SCRIM_MAX, Math.max(0, Math.round(n)));
}

/** Light mode uses a softer white veil. A 12% dark scrim maps to a 10% light veil. */
export function lightVeilForScrim(scrim: number): number {
  return Math.round(clampScrim(scrim) * (10 / 12));
}

/** Scale so the longer edge is at most maxEdge, never upscaling. */
export function fitWithin(width: number, height: number, maxEdge = WALLPAPER_MAX_EDGE) {
  const w = Math.max(1, Math.round(Number(width) || 1));
  const h = Math.max(1, Math.round(Number(height) || 1));
  const edge = Math.max(1, maxEdge);
  const scale = Math.min(1, edge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
}

export function normalizeWallpaper(value: unknown): WallpaperSnapshot {
  const src = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const image = typeof Blob !== "undefined" && src.image instanceof Blob ? src.image : null;
  const mime = image && typeof src.mime === "string" ? src.mime : "";
  return { image, mime, scrim: clampScrim(src.scrim) };
}

export function memberWallpaperKey(username: string) {
  return "member:" + String(username || "").trim().toLowerCase();
}
export function adminWallpaperKey() {
  return "admin";
}

/**
 * Landing (and the login overlay on it) always uses Aurora.
 * Member and admin keep their own IndexedDB keys so a custom photo stays inside that panel.
 */
export function wallpaperKeyForView(viewMode: string, username = ""): string | null {
  if (viewMode === "admin") return adminWallpaperKey();
  if (viewMode === "member") return memberWallpaperKey(username);
  return null;
}

export interface WallpaperBackend {
  read(key: string): Promise<WallpaperSnapshot | null>;
  write(key: string, value: WallpaperSnapshot): Promise<void>;
  remove(key: string): Promise<void>;
}

export function memoryWallpaperBackend(): WallpaperBackend {
  const rows = new Map<string, WallpaperSnapshot>();
  return {
    async read(key) {
      const row = rows.get(key);
      return row ? { ...row } : null;
    },
    async write(key, value) {
      rows.set(key, { ...value });
    },
    async remove(key) {
      rows.delete(key);
    },
  };
}

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined" || typeof indexedDB.open !== "function") {
      reject(new Error("indexeddb-unavailable"));
      return;
    }
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open(DB_NAME, 1); }
    catch (error) { reject(error instanceof Error ? error : new Error("indexeddb-unavailable")); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("indexeddb-open"));
    request.onblocked = () => reject(new Error("indexeddb-blocked"));
  });
}

function indexedDbBackend(db: IDBDatabase): WallpaperBackend {
  const requestResult = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("indexeddb-request"));
  });
  const finish = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("indexeddb-tx"));
    tx.onabort = () => reject(tx.error || new Error("indexeddb-abort"));
  });
  return {
    async read(key) {
      const tx = db.transaction(STORE, "readonly");
      const value = await requestResult(tx.objectStore(STORE).get(key));
      await finish(tx);
      return value ? normalizeWallpaper(value) : null;
    },
    async write(key, value) {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(normalizeWallpaper(value), key);
      await finish(tx);
    },
    async remove(key) {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      await finish(tx);
    },
  };
}

async function openIndexedDbBackend(): Promise<WallpaperBackend> {
  return indexedDbBackend(await openIndexedDb());
}

type BackendHandle = { db: WallpaperBackend; persistent: boolean };

let openerOverride: (() => Promise<WallpaperBackend>) | null = null;
let backendPromise: Promise<BackendHandle> | null = null;

/** Tests inject a backend. Pass null to restore the IndexedDB opener. */
export function setWallpaperOpenerForTests(next: (() => Promise<WallpaperBackend>) | null) {
  openerOverride = next;
  backendPromise = null;
}

function getBackend(): Promise<BackendHandle> {
  if (!backendPromise) {
    const open = openerOverride ?? openIndexedDbBackend;
    backendPromise = open()
      .then((db) => ({ db, persistent: true }))
      .catch(() => ({ db: memoryWallpaperBackend(), persistent: false }));
  }
  return backendPromise;
}

function pinMemory(db: WallpaperBackend) {
  backendPromise = Promise.resolve({ db, persistent: false });
}

export async function readWallpaper(key: string): Promise<WallpaperSnapshot> {
  try {
    const { db } = await getBackend();
    return normalizeWallpaper(await db.read(key));
  } catch {
    return emptyWallpaper();
  }
}

export async function saveWallpaper(key: string, patch: Partial<WallpaperSnapshot>): Promise<{ persistent: boolean; snapshot: WallpaperSnapshot }> {
  const current = await readWallpaper(key);
  const next = normalizeWallpaper({
    image: patch.image !== undefined ? patch.image : current.image,
    mime: patch.mime !== undefined ? patch.mime : current.mime,
    scrim: patch.scrim !== undefined ? patch.scrim : current.scrim,
  });
  try {
    const { db, persistent } = await getBackend();
    await db.write(key, next);
    return { persistent, snapshot: next };
  } catch {
    const db = memoryWallpaperBackend();
    try { await db.write(key, next); } catch { /* session memory is best-effort */ }
    pinMemory(db);
    return { persistent: false, snapshot: next };
  }
}

export function saveWallpaperImage(key: string, image: Blob, mime: string) {
  return saveWallpaper(key, { image, mime });
}

export function saveWallpaperScrim(key: string, scrim: number) {
  return saveWallpaper(key, { scrim: clampScrim(scrim) });
}

/** True when a stored blob is large enough to be a real image. */
export function wallpaperBlobLooksPresent(image: Blob | null | undefined): image is Blob {
  return Boolean(image && typeof image.size === "number" && image.size > 0);
}

/** Decode the blob so a corrupt IndexedDB photo cannot leave a pitch-black custom layer. */
export async function probeWallpaperBlob(image: Blob | null | undefined): Promise<boolean> {
  if (!wallpaperBlobLooksPresent(image)) return false;
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(image);
      const ok = bitmap.width > 0 && bitmap.height > 0;
      bitmap.close?.();
      return ok;
    } catch {
      return false;
    }
  }
  if (typeof document === "undefined") return true;
  const url = URL.createObjectURL(image);
  try {
    await new Promise<void>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve();
      el.onerror = () => reject(new Error("wallpaper-decode"));
      el.src = url;
    });
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Drop the custom image and restore the default scrim (built-in backdrop). */
export async function resetWallpaper(key: string): Promise<WallpaperSnapshot> {
  const next = emptyWallpaper();
  try {
    const { db } = await getBackend();
    await db.remove(key);
  } catch {
    const db = memoryWallpaperBackend();
    try { await db.write(key, next); } catch { /* ignore */ }
    pinMemory(db);
  }
  return next;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob && blob.size > 0 ? blob : null), type, quality);
  });
}

async function decodeWallpaper(file: Blob) {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw(ctx: CanvasRenderingContext2D, w: number, h: number) { ctx.drawImage(bitmap, 0, 0, w, h); },
      close() { bitmap.close?.(); },
    };
  }
  if (typeof document === "undefined") throw new Error("wallpaper-decode");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("wallpaper-decode"));
      el.src = url;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw(ctx: CanvasRenderingContext2D, w: number, h: number) { ctx.drawImage(img, 0, 0, w, h); },
      close() { URL.revokeObjectURL(url); },
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/** Resize on an offscreen canvas and encode WebP, falling back to JPEG. */
export async function compressWallpaperFile(file: Blob, quality = WALLPAPER_QUALITY): Promise<{ blob: Blob; mime: string }> {
  if (typeof document === "undefined") throw new Error("wallpaper-canvas");
  const decoded = await decodeWallpaper(file);
  try {
    const { width, height } = fitWithin(decoded.width, decoded.height, WALLPAPER_MAX_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("wallpaper-canvas");
    decoded.draw(ctx, width, height);
    for (const mime of WALLPAPER_MIME_CANDIDATES) {
      const blob = await canvasToBlob(canvas, mime, quality);
      if (blob) return { blob, mime: blob.type || mime };
    }
    throw new Error("wallpaper-encode");
  } finally {
    decoded.close();
  }
}
