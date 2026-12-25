# MARH-LAB · Güvenli giriş + RLS geçiş runbook'u (Batch B)

Hedef: anon anahtarla herkesin tüm firma verisini okuyup yazabildiği mevcut durumdan, **her firmanın yalnız kendi
verisine eriştiği** duruma (Supabase Auth + RLS) geçmek. Bu geçiş KON-DES Metal'in günlük kullanımını kesmemeli.

> Bu PR hiçbir SQL çalıştırmaz ve edge function deploy etmez. Aşağıdaki adımlar Supabase dashboard'unda (veya
> Supabase CLI ile) **elle ve sırayla** yapılır. `supabase/admin-audit.sql` ve `supabase/member-finance.sql` ilk kurulum
> betikleridir; yeni değişiklikler `supabase/migrations/` altındadır.

## 1. Bugünkü durum (salt okunur inceleme, 15 Ara 2026)

| Konu | Durum |
|---|---|
| tenants, tenant_settings, customers, quotes, financial_transactions | RLS açık. Ancak `public_all_*` politikaları `using (true) with check (true)` ve rolleri anon + authenticated, yani **herkes her şeyi okuyup yazabiliyor ve silebiliyor** |
| Tablo yetkileri | anon ve authenticated: SELECT, INSERT, UPDATE, DELETE, **TRUNCATE**, REFERENCES, TRIGGER |
| financial_transaction_tombstones | RLS açık ama **politika yok**. Tüm yazımlar 42501 ile reddediliyor (tabloda 0 satır var) |
| tenants.password | Düz metin ve NOT NULL; anon anahtarla okunabiliyor |
| audit_logs, site_visits, admin_session_control | RLS açık, politika yok, anon yetkisi yok. Yalnız service role erişebiliyor (bu doğru) |
| Supabase Auth | 0 kullanıcı |
| Storage `firm-logos` | Public bucket ama storage.objects üzerinde politika yok. Tarayıcıdan logo yükleme bu yüzden başarısız oluyor ve uygulama yerel kopyayı kullanıyor |
| Edge function `admin-audit-log` (v4, verify_jwt=false) | Admin şifresi `!==` ile karşılaştırılıyor, deneme sınırı yok. Ziyaret kaydında IP adresi ipwho.is'e gönderiliyor |
| Edge function `smart-responder` (v2, verify_jwt=true) | Uygulamada kullanılmıyor. Anon anahtarla (o da bir JWT) çağrılabiliyor ve audit_logs'a yazabiliyor |
| Migration geçmişi | Boş; şema elle kurulmuş |

Ek bulgu: Uygulamada rota koruması yoktu. `#/member/home` adresini açan herkes varsayılan firmanın (kondes_metal)
ekranına giriyor ve veriyi anon anahtarla buluttan çekiyordu.

## 2. Bu PR'da neler var

**SQL (supabase/migrations/)**
- `20261216090000_phase1_auth_foundation.sql` (**eklemeli, güvenli**). İçeriği:
  - `tenants.auth_user_id` ve `customers.updated_at` sütunları;
  - `current_tenant_id()` fonksiyonu;
  - authenticated rolü için firma kapsamlı RLS politikaları ve tombstone politikası;
  - eski tarihli update'leri atlayan bir tetikleyici;
  - rate-limit tablosu ve fonksiyonu;
  - logo yükleme politikaları.

  Eski politikalar silinmiyor, bu yüzden canlı uygulama aynen çalışmaya devam eder.
- `20261216090100_phase2_lockdown.sql` (**geçişin kendisi**). `public_all_*` politikalarını siler ve anon'un tüm tablo
  yetkilerini geri alır. authenticated rolüne yalnız kendi satırlarında CRUD verir. tenants.password sütunu artık okunamaz.
- `20261216090200_phase3_retire_plaintext_password.sql`: password sütununu NULL yapar (sütun daha sonra tamamen silinebilir).
- `supabase/rollback/`: phase 1 ve phase 2'yi geri alma betikleri.

**Edge function (supabase/functions/admin-audit-log/index.ts)**: Deploy edilmiş v4'ün sertleştirilmiş hali.
- Admin girişinde karşılaştırma sabit zamanlı. Deneme sınırı istemci başına 15 dakikada 5, toplamda 30; aşılırsa 429 döner.
- `track_visit` istemci başına 10 dakikada 30 kayıtla sınırlı; fazlası sessizce atlanır.
- ipwho.is çağrısı kaldırıldı; yalnız platformun gönderdiği coğrafi başlıklar kullanılıyor.
- Service role ile çalışan yeni firma yönetimi işlemleri:
  - `tenants_list`: firma listesini şifresiz döndürür;
  - `tenants_upsert`;
  - `tenant_set_password`: Supabase Auth kullanıcısını oluşturur veya günceller, `auth_user_id`'yi bağlar ve düz metin şifreyi boşaltır;
  - `tenant_snapshot`: admin destek modu için okuma.

**İstemci**
- Giriş önce Supabase Auth ile denenir (`<kullanıcı>@tenants.marhlab.local` ve şifre). `hybrid` modda Auth hesabı olmayan
  firmalar eski yöntemle girmeye devam eder; `strict` modda yalnız Auth kabul edilir.
- Rota koruması eklendi: üye sayfaları firma oturumu, admin sayfaları admin oturumu ister. Sayfa yenilenince giriş yapan
  firma geri yüklenir.
- Admin'in firma kaydetmesi ve şifre belirlemesi edge function üzerinden yapılır; şifre tarayıcıda saklanmaz.
- Sync değişiklikleri (müşteri, teklif ve ayarlar):
  - tablo başına tek okuma yapılır (N+1 sorgu yok);
  - eşleme id tabanlıdır; eski kayıtlar için yedek olarak ad veya sipariş kodu kullanılır;
  - yalnız değişen satırlar gönderilir;
  - eski tarihli yazımlar sunucuda `updated_at` kontrolüyle atlanır.
- Admin destek modunda veri edge function ile okunur; bu oturumdan buluta yazılmaz.
- GitHub Actions değişkeni `VITE_AUTH_MODE` (varsayılan `hybrid`) ile kod değiştirmeden `strict` moda geçilebilir.

## 3. Geliştiriciden gerekenler

1. **Supabase erişimi:** SQL Editor ve Edge Functions'ı kullanabilen biri (sen) ya da bu adımlar için yazma yetkisi
   verilmiş bir bağlantı. Asistanın şu anki Supabase bağlantısı bu incelemede salt okunur kullanıldı.
2. **KON-DES için yeni şifre (en az 8 karakter):** Eski şifre dokümanlarda ve git geçmişinde açıkta kaldığı için
   şifre **yeni** olmalı. KON-DES'e telefonda veya yüz yüze ilet.
3. **Yeni admin şifresi:** `MARHLAB_ADMIN_PASSWORD` de geçmişte açığa çıktı; Edge Function secrets'tan yenile.
4. **Geçiş zamanı:** Phase 2 için KON-DES'in çalışmadığı yaklaşık 30 dakikalık bir pencere gerekiyor (ör. Pazar
   sabahı ya da akşam 21:00'den sonra, İstanbul saati). Phase 1 ve deploy'lar mesai içinde de yapılabilir.

## 4. Geçiş sırası

Her adımdan sonra "Kontrol" maddesini doğrula. Sorun varsa sonraki adıma geçme.

**Adım 0: Yedek (5 dk)**
- Dashboard → Database → Backups'ta güncel bir yedek olduğunu kontrol et. Ayrıca uygulamada KON-DES hesabıyla
  Ayarlar → **JSON Dışa Aktar** yap.

**Adım 1: Phase 1 SQL (mesai içinde yapılabilir)**
- SQL Editor'da `20261216090000_phase1_auth_foundation.sql` dosyasının içeriğini çalıştır.
- Kontrol:
  - canlı uygulamada giriş, teklif kaydetme ve muhasebe kaydı normal çalışıyor;
  - `select count(*) from pg_policies where policyname like 'tenant_%';` sorgusu 7 döndürüyor.

**Adım 2: Edge function deploy**
- Secrets:
  - `MARHLAB_ADMIN_PASSWORD` (yeni şifre);
  - `MARHLAB_AUDIT_SECRET` (yoksa uzun rastgele bir değer);
  - `TENANT_EMAIL_DOMAIN=tenants.marhlab.local` (opsiyonel; varsayılan zaten bu).
- Komut: `supabase functions deploy admin-audit-log --no-verify-jwt --project-ref yymxcgiiqekawnghnand`
- Kontrol: Admin paneline giriş çalışıyor ve denetim kayıtları listeleniyor.
- service_role'e firma tabloları için SELECT/INSERT/UPDATE/DELETE verilmiş olmalı (supabase/migrations/20261216090050_service_role_table_grants.sql); yoksa admin panelinde firma listesi ve şifre belirleme 42501 ile başarısız olur.
- Öneri: Kullanılmayan `smart-responder` fonksiyonunu sil (Dashboard → Edge Functions).

**Adım 3: Dashboard Auth ayarları**
- Authentication → Providers → Email altında **"Allow new users to sign up" kapalı olmalı**; hesapları yalnız admin açar.
  Admin'in oluşturduğu hesaplar onaylı oluşturulur.

**Adım 4: Yeni istemciyi yayınla (hybrid)**
- Bu PR'ı merge et; Actions otomatik deploy eder. `VITE_AUTH_MODE` değişkeni tanımlı değilse `hybrid` kullanılır.
- Kontrol: KON-DES eski şifresiyle girebiliyor (henüz Auth hesabı yok). Rota koruması yeni olduğu için cihazlarda bir kez
  yeniden giriş istenebilir.

**Adım 5: KON-DES'e Auth hesabı aç**
- Admin paneli → firma → düzenle. Şifre alanına **yeni şifreyi** yaz ve Kaydet. Edge function Auth kullanıcısını
  oluşturur, `tenants.auth_user_id`'yi bağlar ve düz metin şifreyi boşaltır. Ekranda "… için giriş şifresi ayarlandı"
  bildirimi çıkar.
- KON-DES'in tüm cihazlarında önce Çıkış yap, sonra **yeni şifreyle** giriş yap.
- Kontrol:
  - `select username, auth_user_id is not null as has_login, password = '' as legacy_off from tenants;` sorgusu KON-DES için
    true, true döndürüyor;
  - uygulamada teklif, müşteri ve muhasebe kayıtları buluta gidiyor (Senkronize Et hatasız çalışıyor).

**Adım 6: Phase 2 lockdown (sakin bir saatte)**
- Ön kontrol: `select username from tenants where coalesce(is_active, true) and auth_user_id is null;` sorgusu **0 satır** döndürmeli.
- `20261216090100_phase2_lockdown.sql` dosyasını çalıştır.
- Kontrol:
  - KON-DES cihazında sayfayı yenile: veriler geliyor ve yeni kayıt kaydediliyor;
  - oturumsuz bir anon istek boş sonuç ya da 401 döndürüyor:
    `GET https://yymxcgiiqekawnghnand.supabase.co/rest/v1/customers?select=id&limit=1` (apikey: publishable key);
  - admin paneli firma listesini gösteriyor (edge function üzerinden).

**Adım 7: strict moda geç (1–3 gün sonra)**
- GitHub → Settings → Secrets and variables → Actions → Variables altında `VITE_AUTH_MODE=strict` tanımla ve deploy'u
  yeniden çalıştır. Bu adım eski giriş yolunu tamamen kapatır.
- 16 Ara 2026 güncellemesi: strict modda rota koruması gerçek bir Supabase oturumu ister (oturum yoksa ya da başka
  firmaya aitse cihaz giriş ekranına döner, yerel kayıtlar ve kuyruk korunur). Bulut isteği 401/403/42501 ile
  reddedilir ve geçerli oturum yoksa "Oturumunuz yenilenmeli, lütfen tekrar giriş yapın." gösterilir. Her deploy
  `version.json` yazar; açık sekmeler yeni sürümü birkaç dakika içinde fark edip yenilenir. Bu yüzden strict, Phase 2'den
  **önce** açılabilir; KON-DES'e elle çıkış yaptırmak gerekmez.

**Adım 8: Phase 3 (1 hafta sonra)**
- `20261216090200_phase3_retire_plaintext_password.sql` dosyasını çalıştır. Önce dosyadaki yedek notunu oku.

## 5. Geri alma

| Sorun | Ne yapılır |
|---|---|
| Phase 1 sonrası beklenmedik hata | `supabase/rollback/phase1_rollback.sql` çalıştırılır. Veri kaybı olmaz; eklenen sütunlar yerinde kalır |
| Phase 2 sonrası KON-DES veriye erişemiyor | Hemen `supabase/rollback/phase2_rollback.sql` çalıştırılır. Eski açık erişim geri gelir; hem eski hem yeni istemci çalışır. Sonra neden incelenir (genelde firmanın Auth hesabı bağlı değildir ya da cihaz eski sürümde kalmıştır) |
| Yeni istemcide sorun | Bu PR'ın merge commit'i revert edilir; Pages eski sürümü yayınlar. Phase 2 uygulanmışsa önce phase 2 geri alınır |
| Edge function sorunu | Edge function'ın önceki sürümü (repo geçmişindeki v4 kaynağı) yeniden deploy edilir |
| KON-DES şifresini unuttu | Admin paneli → firma → yeni şifre yaz → Kaydet (Adım 5) |

Veri güvenliği: Hiçbir adım müşteri, teklif ya da muhasebe satırı silmez. Uygulamanın çevrimdışı kuyruğu yazamadığı
değişiklikleri cihazda tutar ve "N değişiklik kaydedilemedi" bannerıyla gösterir. Erişim düzelince "Tekrar dene" ile gönderilir.

## 6. Bilinen sınırlar

- Admin girişi hâlâ tek, paylaşılan bir şifreye (edge function secret) dayanıyor. Supabase Auth admin rolüne geçmek ayrı bir iş.
- `strict` modda çevrimdışı giriş yalnız cihazda geçerli bir Supabase oturumu varsa mümkün.
- Admin destek modunda veri yalnız okunur. Bu bilinçli bir tercih: servis anahtarıyla tarayıcıdan yazılmıyor.
- `expires_at` (abonelik bitişi) RLS'te zorlanmıyor; erişimi yalnız `is_active=false` keser.

## 2026-12-25 — Kullanıcı öncelikli güncelleme

- Önceki kaynak kod: `backup/pre-ux-upgrade-2026-12-25` (commit `e3a3b0ba6364146f381672bbb613a113f095060d`). Bu, canlı Supabase veritabanının yedeği değildir.
- Stüdyo taslağı firma kullanıcı adına göre yalnızca cihazda saklanır; yeni teklif / diğer teklif düzenleme işlemleri mevcut taslağı silmeden önce onay ister. Taslaklar cihazlar arası eşitlenmez.
- Müşteri hesabında aynı isimli kartlar mevcut veri modelinin ada bağlı cari/senkron ilişkileri nedeniyle birleştirilmez: farklı kişiler için ayırt edici kart adı kullanın. Adresler mevcut tekliflerde anlık görüntü olarak korunur.
- Teklif revizyonları ve tarih/KDV/müşteri anlık görüntüsü ilk kalemin JSON metadata alanından geriye uyumlu okunur; ek SQL migration gerekmez. Eski istemcilerin aynı kayıtları düzenlemesi yeni metadata alanlarını kaybettirebilir; yeni sürüm yayımlandığında tüm cihazları güncelleyin.
- Onaylı teklif düzenleme üretim aşamasını ve teslim tarihini korur; iş akışındaki takip uyarıları uygulama içidir, push/SMS bildirimi değildir.
- Müşteri PDF'si önce hazırlanır, ardından cihazın dosya paylaşımı varsa paylaşılır; yoksa indirilir. WhatsApp metin özeti ayrı bir işlemdir.
- Girişsiz demodaki fiyatlar ve CAD şeması örnektir, kişisel bilgi istenmez. Gerçek firma hesaplayıcısı ile üretim ölçüsü arasında eşdeğerlik iddiası yoktur. Girişsiz demoda belge/PDF indirilmez; gerçek firma teklif çıktıları üyelik içinde korunur.
- Yayındaki aktif paketleri göstermek için, yetkili Supabase projesine güncellenen `admin-audit-log` Edge Function'ı mevcut yayınlama yöntemiyle deploy edin. Deploy edilene kadar girişsiz sayfa "örnek kapsam, fiyat için görüşün" olarak çalışır.
- Prod yayından önce: firma ekranından JSON yedeği alın; Supabase'in mevcut yedek politikası/geri yükleme seçeneklerini kontrol edin. Ayrı test firmasıyla müşteriyi kaydetme, çok kalemli teklifi düzeltme, tarayıcı yenileme, onay/montaj, PDF ve ikinci cihaz senkronunu tamamlayın.

- Camcı sipariş çıktısı, müşteri teklifinden ayrıdır. PDF, yazdırma ve WhatsApp metninde müşteri adı, telefon, adres ve satış fiyatı alanları bulunmaz. Serbest proje/not alanlarında kişisel bilgi yazılmamalıdır. Camcı maliyeti yalnızca isteğe bağlı PDF ve yazdırma seçeneğinde gösterilir. Yazdırma, aynı PDF sayfalarının bağımsız A4 ön izlemesini açar; yazıcıdan A4 / dikey seçilmelidir.
