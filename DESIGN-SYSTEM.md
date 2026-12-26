# MARH-LAB tasarım sistemi — Concept 01

Onaylanan React Bits önizlemesinden türetilen ekran teması. Bu değişiklikler navigasyon, fiyat motoru, muhasebe işlemleri, auth, senkron, ve belge çıktısı mantığını değiştirmez.

| Token | Koyu | Açık |
| --- | --- | --- |
| Zemin | #09090B | #F7F8FA |
| Yüzey | #121216 | #FFFFFF |
| İkincil yüzey | #18181D | #EEF1F5 |
| Metin | #F4F5F7 | #1B1D23 |
| İkincil metin | #A8ABB5 | #535C69 |
| Birincil vurgu | #75B6FF | #075BB8 |

- Sistem sans-serif; gövde 16px / 1.55; başlık 1.12–1.2; parasal/sayısal bilgide tabular nums.
- 4/8px temelli padding ve gap, 12/16/24px köşe. Aktif navigasyon tek vurgu, durum ve hata renkleri semantik.
- Firma özel marka rengi ve tema seçimi korunur. Finans girişleri opak, ekran stili yazdırma medyasını etkilemez.
- React Bits Blur Text ve Spotlight Card kaynakları uygulamaya entegre edildi; lisans / kaynak: https://github.com/DavidHDev/react-bits. Spotlight yalnız hassas işaretçi ve hareket tercihi uygunsa çalışır; başlık yalnız ilk açılışta.
- Yerel doğrulama: üretim verisi olmayan deneme hesabıyla ana sayfa, giriş, üye ana ekranı, teklif/CAD, muhasebe ve boş tahsilat formu; yönetici bileşeni örnek kayıtlarla; 390px iframe kontrolü. Fiziksel iPhone ve canlı oturum doğrulaması ayrıca gerekebilir.
