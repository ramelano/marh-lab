// Coarse device / browser / OS from a user agent (kept in sync with the edge function).
export function parseUserAgent(ua: string | null | undefined) {
  const value = ua || "";
  const device = /iPad|Tablet/i.test(value) ? "Tablet" : /Mobi|iPhone|Android/i.test(value) ? "Mobil" : value ? "Masaüstü" : "Bilinmiyor";
  const browser = /Edg\//.test(value) ? "Edge" : /OPR\//.test(value) ? "Opera" : /SamsungBrowser/.test(value) ? "Samsung Internet" : /Firefox\/|FxiOS/.test(value) ? "Firefox" : /CriOS|Chrome\//.test(value) ? "Chrome" : /Safari\//.test(value) ? "Safari" : value ? "Diğer" : "Bilinmiyor";
  const os = /iPhone|iPad|iPod/.test(value) ? "iOS" : /Android/.test(value) ? "Android" : /Windows/.test(value) ? "Windows" : /Mac OS X|Macintosh/.test(value) ? "macOS" : /Linux/.test(value) ? "Linux" : value ? "Diğer" : "Bilinmiyor";
  return { device, browser, os };
}
