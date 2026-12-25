import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_WALLPAPER_SCRIM,
  WALLPAPER_FALLBACK_DARK,
  WALLPAPER_FALLBACK_LIGHT,
  WALLPAPER_MAX_EDGE,
  WALLPAPER_QUALITY,
  WALLPAPER_SCRIM_MAX,
  probeWallpaperBlob,
  wallpaperBlobLooksPresent,
  adminWallpaperKey,
  clampScrim,
  emptyWallpaper,
  fitWithin,
  lightVeilForScrim,
  memberWallpaperKey,
  memoryWallpaperBackend,
  readWallpaper,
  resetWallpaper,
  saveWallpaperImage,
  saveWallpaperScrim,
  setWallpaperOpenerForTests,
  wallpaperKeyForView,
} from "../wallpaper";

beforeEach(() => {
  setWallpaperOpenerForTests(async () => memoryWallpaperBackend());
});
afterEach(() => setWallpaperOpenerForTests(null));

describe("wallpaper settings", () => {
  it("never uses pitch-black fallback colours", () => {
    expect(WALLPAPER_FALLBACK_LIGHT.toLowerCase()).not.toBe("#000000");
    expect(WALLPAPER_FALLBACK_DARK.toLowerCase()).not.toBe("#000000");
    expect(WALLPAPER_FALLBACK_LIGHT.toLowerCase()).not.toBe("#000");
    expect(WALLPAPER_FALLBACK_DARK.toLowerCase()).not.toBe("#000");
    expect(wallpaperBlobLooksPresent(null)).toBe(false);
    expect(wallpaperBlobLooksPresent(new Blob([]))).toBe(false);
    expect(wallpaperBlobLooksPresent(new Blob(["ok"]))).toBe(true);
  });

  it("rejects an empty blob so the default backdrop stays visible", async () => {
    await expect(probeWallpaperBlob(null)).resolves.toBe(false);
    await expect(probeWallpaperBlob(new Blob([]))).resolves.toBe(false);
  });

  it("clamps the contrast scrim and maps the light veil", () => {
    expect(clampScrim(undefined)).toBe(DEFAULT_WALLPAPER_SCRIM);
    expect(clampScrim("nope")).toBe(12);
    expect(clampScrim(-4)).toBe(0);
    expect(clampScrim(12.6)).toBe(13);
    expect(clampScrim("40")).toBe(40);
    expect(clampScrim(90)).toBe(WALLPAPER_SCRIM_MAX);
    expect(lightVeilForScrim(12)).toBe(10);
    expect(lightVeilForScrim(0)).toBe(0);
    expect(lightVeilForScrim(65)).toBe(54);
  });

  it("fits phone photos inside 1920px without upscaling", () => {
    expect(WALLPAPER_MAX_EDGE).toBe(1920);
    expect(WALLPAPER_QUALITY).toBe(0.82);
    expect(fitWithin(4000, 2000)).toEqual({ width: 1920, height: 960, scale: 0.48 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600, scale: 1 });
    expect(fitWithin(0, 0).width).toBe(1);
  });

  it("keeps landing on Aurora and scopes custom photos to member or admin", () => {
    expect(wallpaperKeyForView("landing", "kondes_metal")).toBeNull();
    expect(wallpaperKeyForView("landing")).toBeNull();
    expect(wallpaperKeyForView("member", "kondes_metal")).toBe(memberWallpaperKey("kondes_metal"));
    expect(wallpaperKeyForView("member", "Ornek")).toBe("member:ornek");
    expect(wallpaperKeyForView("admin", "kondes_metal")).toBe(adminWallpaperKey());
    expect(wallpaperKeyForView("admin")).not.toBe(wallpaperKeyForView("member", "kondes_metal"));
  });

  it("keeps image and scrim per key, then reset restores Aurora", async () => {
    const image = new Blob(["sample"], { type: "image/webp" });
    const saved = await saveWallpaperImage(memberWallpaperKey("Ornek"), image, "image/webp");
    expect(saved.persistent).toBe(true);
    expect(saved.snapshot.scrim).toBe(12);
    await saveWallpaperScrim(memberWallpaperKey("ornek"), 90);
    await saveWallpaperScrim(adminWallpaperKey(), 10);
    const member = await readWallpaper("member:ornek");
    expect(member.image).toBeInstanceOf(Blob);
    expect(member.mime).toBe("image/webp");
    expect(member.scrim).toBe(65);
    expect((await readWallpaper(adminWallpaperKey())).scrim).toBe(10);
    expect((await readWallpaper(adminWallpaperKey())).image).toBeNull();
    expect(await resetWallpaper("member:ornek")).toEqual(emptyWallpaper());
    expect(await readWallpaper("member:ornek")).toEqual({ image: null, mime: "", scrim: 12 });
    expect((await readWallpaper(adminWallpaperKey())).scrim).toBe(10);
  });

  it("falls back when IndexedDB cannot be opened and still round-trips this session", async () => {
    setWallpaperOpenerForTests(async () => { throw new Error("indexeddb-unavailable"); });
    const saved = await saveWallpaperScrim("member:ornek", 44);
    expect(saved.persistent).toBe(false);
    expect((await readWallpaper("member:ornek")).scrim).toBe(44);
    await resetWallpaper("member:ornek");
    expect(await readWallpaper("member:ornek")).toEqual(emptyWallpaper());
  });

  it("does not throw when a later read fails", async () => {
    setWallpaperOpenerForTests(async () => ({
      read: async () => { throw new Error("quota"); },
      write: async () => { throw new Error("quota"); },
      remove: async () => { throw new Error("quota"); },
    }));
    await expect(readWallpaper("member:ornek")).resolves.toEqual(emptyWallpaper());
    await expect(saveWallpaperScrim("member:ornek", 15)).resolves.toMatchObject({ persistent: false, snapshot: { scrim: 15, image: null } });
  });
});
