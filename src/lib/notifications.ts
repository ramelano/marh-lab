// Explicit severity is preferred; older callers still get meaningful feedback.
export type NoticeTone = "success" | "warning" | "info";
export function noticeTone(message: string): NoticeTone {
  if (/hata|başarısız|olmalı|bırakılamaz|geçersiz|kaydedilemedi|saklanamadı|işlenemedi|erişilemedi|ayarlı değil|kullanılmış|hâlâ|bulunamadı|eksik|onaylayın|seçin|girin|düzeltin|engellendi|açılamadı|yüklenemedi|oluşturulamadı|hazırlanamadı|kapanmış|kontrol edin|gereklidir|gerekli|çok büyük|yalnızca|belgesiz|izin verin|olamaz|silinemez|dönemez|zorunlu/i.test(message)) return "warning";
  if (/kaydedildi|eklendi|güncellendi|silindi|indirildi|onaylandı|işlendi|oluşturuldu|taşındı|tamamlandı|kaldırıldı|yüklendi|başlatıldı/i.test(message)) return "success";
  return "info";
}
