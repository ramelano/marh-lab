// Legal document templates (Turkish). Identity fields come from the admin panel
// (app_legal_settings) through LegalInfo; empty fields are shown as visible placeholders.
import { LOGIN_LOG_RETENTION_DAYS, TERMS_VERSION, legalValue, type LegalDoc, type LegalInfo } from "../config/legal";
import { STORAGE_INVENTORY } from "../lib/consent";

export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };
export type LegalDocument = { id: LegalDoc; title: string; version: string; intro: string; sections: LegalSection[] };

function identity(info: Partial<LegalInfo>) {
  const lines = [
    "Hizmet: " + legalValue(info, "service_name"),
    "Veri sorumlusu / hizmet sağlayıcı: " + legalValue(info, "controller_name"),
    "Adres: " + legalValue(info, "address"),
    "E-posta: " + legalValue(info, "contact_email"),
  ];
  if (String(info.phone || "").trim()) lines.push("Telefon: " + String(info.phone).trim());
  if (String(info.kep || "").trim()) lines.push("KEP: " + String(info.kep).trim());
  if (String(info.mersis || "").trim()) lines.push("MERSİS: " + String(info.mersis).trim());
  return lines;
}

export function termsDocument(info: Partial<LegalInfo>): LegalDocument {
  const service = legalValue(info, "service_name");
  return {
    id: "kullanici-sozlesmesi", title: "Kullanıcı Sözleşmesi", version: TERMS_VERSION,
    intro: "Bu sözleşme, " + service + " tarafından sunulan bulut tabanlı teklif, çizim ve ön muhasebe yazılımının (\"Hizmet\") firma hesabıyla kullanımına ilişkin şartları düzenler. Firma hesabıyla ilk girişte bu sözleşmeyi onaylamış sayılırsınız; sürüm değiştiğinde yeniden onay istenir.",
    sections: [
      { heading: "1. Taraflar ve iletişim", items: identity(info) },
      { heading: "2. Tanımlar", items: ["Firma: Hizmet'e abone olan ve adına hesap açılan işletme.", "Kullanıcı: Firma adına Hizmet'i kullanan yetkili kişi.", "Firma verisi: Firmanın Hizmet'e girdiği müşteri, teklif, ölçü, fiyat ve muhasebe kayıtları."] },
      { heading: "3. Hizmetin kapsamı", paragraphs: ["Hizmet; teklif hazırlama, ölçüye göre maliyet hesabı, teknik çizim, antetli PDF çıktısı, müşteri ve cari takibi ile çoklu cihaz senkronizasyonu sunar. Özellikler zaman içinde geliştirilebilir; temel işlevi ortadan kaldıran değişiklikler makul süre önce bildirilir.", "Hizmet, internet bağlantısı ve üçüncü taraf altyapı (barındırma, veritabanı) üzerinden sunulur. Hesaplamalar bilgilendirme amaçlıdır; tekliflerin ve fiyatların son kontrolü Firma'ya aittir."] },
      { heading: "4. Hesap ve güvenlik", items: ["Firma hesapları satış görüşmesinden sonra hizmet sağlayıcı tarafından açılır; herkese açık kayıt yoktur.", "Kullanıcı adı ve şifrenin gizliliğinden Firma sorumludur. Yetkisiz kullanım şüphesinde derhal bildirim yapılmalıdır.", "Güvenlik amacıyla giriş kayıtları (IP adresi, cihaz/tarayıcı, zaman) tutulur ve " + LOGIN_LOG_RETENTION_DAYS + " gün sonra silinir.", "Hizmet sağlayıcı, güvenlik gerektirdiğinde oturumları kapatabilir ve şifre yenilemesi isteyebilir."] },
      { heading: "5. Abonelik ve ödeme", items: ["Paket, ücret ve ödeme dönemi Firma ile yazılı olarak (e-posta veya mesaj dahil) kararlaştırılır.", "Ücretler, aksi kararlaştırılmadıkça aylık olarak peşin ödenir. Vadesinde ödenmeyen tutarlar için hatırlatma yapılır.", "Ücret değişiklikleri en az 30 gün önce bildirilir; Firma değişiklik yürürlüğe girmeden aboneliğini sonlandırabilir."] },
      { heading: "6. Askıya alma ve sona erme", items: ["Ödemenin makul hatırlatmaya rağmen yapılmaması, sözleşmeye veya hukuka aykırı kullanım hâllerinde hesap askıya alınabilir.", "Firma aboneliğini dilediği zaman sonlandırabilir; ödenmiş dönem sonuna kadar Hizmet kullanılabilir.", "Hizmet sağlayıcı, 30 gün önceden bildirerek sözleşmeyi sona erdirebilir."] },
      { heading: "7. Verilerin sahipliği ve dışa aktarma", items: ["Firma verisinin sahibi Firma'dır. Hizmet sağlayıcı bu verileri yalnız Hizmet'i sunmak, yedeklemek ve destek vermek için işler; satmaz veya reklam amacıyla kullanmaz.", "Firma, sözleşme süresince ve sona ermesinden itibaren 30 gün içinde verilerinin JSON formatında dışa aktarılmasını isteyebilir.", "Bu sürenin sonunda Firma verisi, yasal saklama yükümlülükleri saklı kalmak kaydıyla silinir veya anonim hâle getirilir."] },
      { heading: "8. Kullanım kuralları", items: ["Hizmet hukuka aykırı amaçlarla, başkalarının haklarını ihlal edecek şekilde veya sistem güvenliğini tehlikeye atacak biçimde kullanılamaz.", "Yazılımın tersine mühendisliği, yetkisiz erişim denemesi ve otomatik toplu veri çekme yasaktır."] },
      { heading: "9. Sorumluluğun sınırı", paragraphs: ["Hizmet \"olduğu gibi\" sunulur; kesintisiz veya hatasız çalışma garanti edilmez. Planlı bakımlar mümkün olduğunca önceden duyurulur.", "Hizmet sağlayıcının sorumluluğu, kast ve ağır ihmal hâlleri hariç olmak üzere, zararın doğduğu tarihten önceki son 12 ayda Firma'nın ödediği toplam abonelik bedeli ile sınırlıdır. Dolaylı zararlar, kâr kaybı ve veri girişindeki hatalardan doğan zararlardan sorumluluk kabul edilmez."] },
      { heading: "10. Kişisel veriler", paragraphs: ["Kişisel verilerin işlenmesine ilişkin ayrıntılar KVKK Aydınlatma Metni ile Gizlilik ve Çerez Politikası'nda yer alır. Firma, kendi müşterilerine ait verileri Hizmet'e girerken bu kişilere karşı veri sorumlusu sıfatıyla aydınlatma yükümlülüğünü yerine getirmekle yükümlüdür."] },
      { heading: "11. Değişiklikler", paragraphs: ["Sözleşme güncellenebilir. Esaslı değişikliklerde yeni sürüm uygulamaya girişte gösterilir ve onay istenir. Yürürlükteki sürüm: " + TERMS_VERSION + "."] },
      { heading: "12. Uygulanacak hukuk ve yetki", paragraphs: ["Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir. Uyuşmazlıklarda Konya Mahkemeleri ve İcra Daireleri yetkilidir."] },
    ],
  };
}

export function kvkkDocument(info: Partial<LegalInfo>): LegalDocument {
  return {
    id: "kvkk", title: "KVKK Aydınlatma Metni", version: TERMS_VERSION,
    intro: "6698 sayılı Kişisel Verilerin Korunması Kanunu (\"KVKK\") md. 10 uyarınca, " + legalValue(info, "service_name") + " hizmeti kapsamında işlenen kişisel veriler hakkında sizi bilgilendiririz.",
    sections: [
      { heading: "1. Veri sorumlusu", items: identity(info) },
      { heading: "2. İşlenen kişisel veri kategorileri", items: [
        "Kimlik ve iletişim: firma yetkilisinin adı, firma adı, telefon, e-posta, şehir/adres (hesap ve fatura işlemleri için).",
        "Demo talep formu: ad soyad, telefon, firma adı, isteğe bağlı not; kötüye kullanımı önlemek için IP adresinin tek yönlü özeti (hash) ve tarayıcı bilgisi.",
        "Giriş ve güvenlik kayıtları: IP adresi, yaklaşık il/ülke (barındırma altyapısının sağladığı başlıklardan), cihaz türü, tarayıcı, işletim sistemi, giriş zamanı, başarılı/başarısız giriş bilgisi.",
        "Sözleşme onayları: onaylanan sürüm, tarih, IP adresi ve tarayıcı bilgisi.",
        "Firma iş verisi: firmanın girdiği müşteri adları, telefon ve adresleri, teklif, ölçü, fiyat ve tahsilat kayıtları.",
        "Denetim kayıtları: yönetim ve senkron işlemlerinin kim tarafından, ne zaman, hangi cihazdan yapıldığı.",
        "Site ziyaret ölçümü (yalnız çerez onayı verildiyse): anonim günlük ziyaretçi özeti, cihaz türü, yaklaşık il/ülke.",
      ] },
      { heading: "3. İşleme amaçları", items: ["Sözleşmenin kurulması ve ifası, hesap açılması ve hizmetin sunulması.", "Bilgi güvenliği: yetkisiz girişlerin tespiti, şüpheli etkinlik uyarıları, oturumların kapatılması.", "Abonelik, ödeme ve hatırlatma süreçlerinin yürütülmesi.", "Demo taleplerine dönüş yapılması.", "Yasal yükümlülüklerin yerine getirilmesi ve olası uyuşmazlıklarda delil olarak kullanılması.", "Hizmetin iyileştirilmesi için toplu ve anonim kullanım istatistikleri."] },
      { heading: "4. Hukuki sebepler (KVKK md. 5)", items: ["Sözleşmenin kurulması veya ifası için gerekli olması (md. 5/2-c): hesap, firma iş verisi, abonelik.", "Veri sorumlusunun meşru menfaati (md. 5/2-f): giriş/IP güvenlik kayıtları, denetim kayıtları, demo formunda kötüye kullanım önleme.", "Hukuki yükümlülük (md. 5/2-ç) ve bir hakkın tesisi, kullanılması veya korunması (md. 5/2-e): sözleşme onay kayıtları.", "Açık rıza (md. 5/1): çerez onayıyla yapılan site ziyaret ölçümü. Onayınızı dilediğiniz an Çerez ayarlarından geri alabilirsiniz."] },
      { heading: "5. Saklama süreleri", items: ["Giriş ve IP kayıtları: " + LOGIN_LOG_RETENTION_DAYS + " gün; süre dolunca otomatik olarak silinir.", "Demo talepleri: IP özeti ve tarayıcı bilgisi " + LOGIN_LOG_RETENTION_DAYS + " gün sonra silinir; sonuçlanmayan talepler 1 yıl sonra silinir.", "Sözleşme onay kayıtları ve abonelik/ödeme kayıtları: sözleşme süresince ve yasal zamanaşımı süreleri boyunca.", "Firma iş verisi: sözleşme süresince; sona ermeden sonra 30 günlük dışa aktarma süresinin ardından silinir.", "Site ziyaret özeti: toplu ve anonim olarak tutulur."] },
      { heading: "6. Aktarım", paragraphs: ["Kişisel veriler, hizmetin sunulması için kullanılan altyapı sağlayıcılarına aktarılır: veritabanı, kimlik doğrulama ve sunucu fonksiyonları için Supabase (sunucular yurt dışında olabilir); web arayüzünün yayınlanması için GitHub Pages (GitHub, Inc., ABD). Bu aktarımlar KVKK md. 9'daki usullere uygun şekilde yapılır.", "Veriler yetkili kamu kurum ve kuruluşlarına yalnız kanuni zorunluluk hâlinde aktarılır. Reklam veya pazarlama amacıyla üçüncü kişilere aktarılmaz veya satılmaz."] },
      { heading: "7. Toplama yöntemi", paragraphs: ["Veriler; demo formu, firma hesabı ve uygulama arayüzü üzerinden elektronik ortamda, giriş ve güvenlik kayıtları ise sunucu tarafında otomatik olarak toplanır."] },
      { heading: "8. Haklarınız (KVKK md. 11)", items: ["Kişisel verinizin işlenip işlenmediğini öğrenme ve işlenmişse bilgi talep etme,", "İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,", "Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,", "Eksik veya yanlış işlenmişse düzeltilmesini isteme,", "KVKK md. 7 şartları çerçevesinde silinmesini veya yok edilmesini isteme,", "Düzeltme ve silme işlemlerinin aktarılan üçüncü kişilere bildirilmesini isteme,", "Münhasıran otomatik sistemlerle analiz edilmesi sonucu aleyhinize bir sonuç çıkmasına itiraz etme,", "Kanuna aykırı işleme nedeniyle zarara uğramanız hâlinde zararın giderilmesini talep etme."] },
      { heading: "9. Başvuru", paragraphs: ["Taleplerinizi " + legalValue(info, "contact_email") + " adresine e-posta ile veya " + legalValue(info, "address") + " adresine yazılı olarak iletebilirsiniz. Başvurular en geç 30 gün içinde ücretsiz olarak sonuçlandırılır."] },
    ],
  };
}

export function privacyDocument(info: Partial<LegalInfo>): LegalDocument {
  return {
    id: "gizlilik", title: "Gizlilik ve Çerez Politikası", version: TERMS_VERSION,
    intro: legalValue(info, "service_name") + " reklam çerezi veya üçüncü taraf izleme aracı kullanmaz. Tarayıcınızda yalnız aşağıda listelenen yerel depolama (localStorage / sessionStorage) kayıtları tutulur.",
    sections: [
      { heading: "1. Zorunlu kayıtlar (her zaman açık)", paragraphs: ["Bunlar olmadan giriş, çevrimdışı çalışma ve güvenli senkronizasyon mümkün değildir; onayınıza bağlı değildir."], items: STORAGE_INVENTORY.filter((item) => item.group === "essential").map((item) => item.name + " — " + item.where + ": " + item.purpose) },
      { heading: "2. Analitik (isteğe bağlı)", paragraphs: ["Yalnız çerez bandında \"Kabul et\" seçerseniz çalışır. \"Reddet\" seçerseniz ziyaret ölçümü yapılmaz ve ilgili kayıtlar silinir."], items: STORAGE_INVENTORY.filter((item) => item.group === "analytics").map((item) => item.name + " — " + item.where + ": " + item.purpose) },
      { heading: "3. Sunucu tarafı kayıtlar", items: ["Firma girişlerinde güvenlik amacıyla IP adresi, yaklaşık il/ülke ve cihaz/tarayıcı bilgisi " + LOGIN_LOG_RETENTION_DAYS + " gün saklanır.", "Yaklaşık konum, yalnız barındırma altyapısının ilettiği başlıklardan okunur; üçüncü taraf konum servisine IP adresi gönderilmez.", "Demo formunda IP adresi açık hâliyle saklanmaz; kötüye kullanımı önlemek için tek yönlü özeti tutulur."] },
      { heading: "4. Tercihinizi değiştirme", paragraphs: ["Sayfa altındaki \"Çerez ayarları\" bağlantısından kararınızı istediğiniz zaman değiştirebilirsiniz. Tarayıcı ayarlarından site verilerini silmeniz de tüm kayıtları kaldırır (bu durumda yeniden giriş gerekir)."] },
      { heading: "5. Güvenlik", items: ["Tüm bağlantılar HTTPS ile şifrelenir.", "Firma verileri satır düzeyinde güvenlik (RLS) ile ayrılır; bir firma başka bir firmanın verisini göremez.", "Şifreler hizmet sağlayıcı tarafından görülemez; kimlik doğrulama altyapısında özetlenmiş (hash) olarak saklanır."] },
      { heading: "6. İletişim", items: identity(info) },
    ],
  };
}

export function legalDocument(doc: LegalDoc, info: Partial<LegalInfo>) {
  return doc === "kvkk" ? kvkkDocument(info) : doc === "gizlilik" ? privacyDocument(info) : termsDocument(info);
}
