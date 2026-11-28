# MARH-LAB Teklif Platformu — Uygulama Planı

## Amaç ve kapsam

MARH-LAB platformunu birden fazla firmaya sunulacak ürün olarak konumlandır. MARH-LAB ürün sağlayıcısı ve yönetim markasıdır; KONDES METAL bu arayüzdeki müşteri firma/tenant hesabıdır. Firma çalışma alanındaki teklif, müşteri ve rapor sayfalarını bu ayrımla etiketle.

Kullanıcı isteği kapsamındaki ekler: açık arka plan üzerindeki kart, metin, tablo ve form bileşenleri için görünür kontrastı yükselt; her teklifin satırından ayrı A4 PDF önizlemesi aç; belgeyi inceleme aşamasından yazdır/PDF kaydet eylemine geçiş ver; MARH-LAB yönetici girişi ve ürün/tenant özet sayfası ekle. İlk demo yönetici kullanıcı adı `marhlab-admin`, geçici şifre `MarhLab!2026`. Giriş yerel prototip içindir; sunucu tarafı kimlik doğrulama veya güvenli multi-tenant erişim bu kapsamda sağlanmaz.

## Yapı ve uygulama yaklaşımı

- `src/App.tsx`: firma çalışma alanı, platform yönetim girişi/paneli, teklif tablosu, A4 belge önizlemesi ve eylemler.
- `src/data.ts`: demo başlangıç kayıtları, firma teklifleri ve localStorage yardımcıları.
- `src/styles.css`: Tailwind v4 + HeroUI importu, erişilebilir marka teması, kontrastlı açık tema, responsive ve print-only kuralları.
- `index.html`: MARH-LAB ürün metadataları ve favicon.
- `public/legacy/`: kullanıcı arşivindeki eski uygulama ve destek dosyaları.

## Tasarım kararı

Seçili yön: kontrastı yükseltilmiş mimari endüstriyel çalışma alanı. Sıcak nötr arka plan ve koyu grafit metin; ayrık, açık/beyaz yüzeylerde belirgin kenarlık ve okunaklı gövde metni; bakır aksanlar eylemleri vurgular. MARH-LAB markası ve yönetim alanı ile KONDES METAL firma hesabı açıkça ayrılır. Mobilde çekmeceli navigasyon ve yatay kaydırmalı tablo; masaüstünde sabit ürün menüsü ve geniş çalışma paneli.

Yönetici alanında oturum açma ve demo tenant/lisans kartı bulunur. A4 belge önizlemesi yazdırma/PDF eyleminden önce açılır. Azaltılmış hareket, görünür odak işaretleri ve etiketli form alanları korunur. Admin kimlik bilgileri uygulamanın istemci paketinde olduğundan bu özellik gerçek güvenlik sağlamaz; üretim öncesi backend kimlik doğrulama, parola saklama ve tenant izolasyonu gerekir.

## UI Component Showcase ek tasarım kararı

`/component`, `#/component` ve `?view=component` yollarından açılan bağımsız showcase; referans görseldeki derin antrasit-mor yüzeyleri, pastel nane/lime/lila/mercan aksanları ve yoğun dashboard kompozisyonunu kullanır. Sol yüzen ikon rayı, büyük KPI başlığı, timer ve Won/Lost durumları; segmented timeline; oyuk köşeli Details/Revenue kartları; Planned/Done görev akışı ve belge önizlemeli Files kartları aynı görsel dilde, ancak mevcut uygulamanın veri ve stillerinden izole olarak çalışır.

Tasarım hareketi editorial SaaS dashboard / tactile dark glass olarak seçildi. Çekirdek ilkeler yoğun ama nefes alan panel ritmi, tek bakışta metrik hiyerarşisi, pastel aksanlarla durum anlatımı ve mikro etkileşimlerin yüzeyleri canlı tutmasıdır. Rail seçimi, timer, görev tamamlandı durumu, tooltip, toast, kod inceleme ve clipboard kopyalama yalnız showcase durumunu etkiler. `src/components/ShowcasePage.tsx` içerik ve durumları; `src/components/showcase.css` tüm stil kapsamını; `src/main.tsx` yalnız URL seçimini yönetir.

## Geliştirme

Node.js 22 ve kilitli `pnpm` ile kurulum: `pnpm install`; geliştirme sunucusu: `pnpm dev`; üretim derlemesi: `pnpm build`. HeroUI React v3 sağlayıcı istemez ve örnek olarak Button bileşeni görünür alanda kullanılır.
