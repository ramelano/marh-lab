# MARH-LAB — Cam Balkon Teklif, Müşteri & Muhasebe

Cam balkon firmaları için teklif hazırlama (ISO teknik çizim, A4 PDF), müşteri arşivi ve genel muhasebe uygulaması. Vite + React, GitHub Pages'te yayınlanır: https://ramelano.github.io/marh-lab/

## Geliştirme

```bash
npm ci
npm run dev        # http://localhost:5173
npm run typecheck  # tsc --noEmit
npm test           # vitest
npm run build      # dist/
```

Node.js 22 önerilir.

## Giriş bilgileri

Giriş bilgileri depoda **tutulmaz**. Firma hesapları yönetici panelinden / Supabase dashboard'dan; yönetici kullanıcı adı ve şifresi Edge Function ortam değişkenleriyle (`MARHLAB_ADMIN_USERNAME`, `MARHLAB_ADMIN_PASSWORD`, `MARHLAB_AUDIT_SECRET`) ayarlanır.

## Supabase bulut eşitlemesi

Supabase bilgileri yoksa uygulama hata vermeden `localStorage` ile yerel modda çalışır. Yerel geliştirme için `.env.example` dosyasını `.env` olarak kopyalayıp `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini doldurun.

GitHub Pages dağıtımı için repository **Settings → Secrets and variables → Actions** altında aynı adlı iki secret tanımlıdır; workflow bunları build aşamasına geçirir. Anon anahtar tarayıcı paketine gömüldüğü için veri güvenliği Supabase tarafındaki Row Level Security politikalarına bağlıdır (bkz. `supabase/` ve güvenli kimlik doğrulama geçişi).

Bağlantı yokken yazma işlemleri cihazdaki kuyruğa alınır; bağlantı gelince ve dakikada bir otomatik yeniden denenir. Kalıcı olarak başarısız olan işlemler silinmez, "N değişiklik kaydedilemedi" uyarısında "Tekrar dene" ile yeniden gönderilebilir.

Genel Muhasebe bulut eşitlemesi için `supabase/member-finance.sql`, yönetici denetim günlüğü için `supabase/admin-audit.sql` bir kez çalıştırılmalıdır.

## Yedekleme

Teklif ekranındaki **JSON Dışa Aktar** firma ayarları, müşteriler, teklifler, çöp kutusu ve muhasebe hareketlerini (silinen hareket kayıtlarıyla) tek dosyaya yazar. Eski yedek dosyaları içe aktarılabilir; bunlarda muhasebe bulunmadığından mevcut muhasebe kayıtlarına dokunulmaz.

## CI / Dağıtım

`.github/workflows/deploy-pages.yml`: `main` dalına her push'ta typecheck → test → build → GitHub Pages. `keepalive.yml` Supabase ücretsiz projesinin duraklatılmaması için 3 günde bir küçük bir okuma isteği yapar.
