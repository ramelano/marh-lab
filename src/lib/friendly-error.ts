/** Maps technical error text to a short, plain Turkish message. The raw text is shown separately under "Ayrıntı". */
export function friendlyErrorMessage(raw: unknown) {
  const text = String(raw ?? "").toLocaleLowerCase("tr");
  if (!text.trim()) return "Beklenmeyen bir sorun oluştu. Kayıtlarınız bu cihazda korunuyor.";
  if (text.includes("failed to fetch") || text.includes("network") || text.includes("load failed") || text.includes("internet") || text.includes("bağlantı")) {
    return "İnternet bağlantısı kurulamadı. Kayıtlarınız bu cihazda güvende; bağlantı gelince otomatik eşitlenecek.";
  }
  if (text.includes("42501") || text.includes("permission") || text.includes("izin") || text.includes("row-level")) {
    return "Buluta kaydetme izni alınamadı. Kayıtlarınız bu cihazda saklanıyor; sorun sürerse yöneticinize bildirin.";
  }
  if (text.includes("pgrst205") || text.includes("42p01") || text.includes("tablo") || text.includes("does not exist")) {
    return "Bulut kurulumu tamamlanmamış görünüyor. Kayıtlarınız bu cihazda saklanıyor.";
  }
  if (text.includes("yedek")) return "Yedek dosyası okunamadı. Dosyanın MARH-LAB yedeği olduğundan emin olun.";
  if (text.includes("oturum") || text.includes("session")) return "Oturum süresi doldu. Lütfen yeniden giriş yapın.";
  return "Bir şeyler ters gitti, ancak kayıtlarınız bu cihazda korunuyor.";
}
