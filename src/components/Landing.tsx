// MARH-LAB tanıtım sayfası (nötr ürün markası). Saf arayüz: veri, auth veya senkron yok.
// CTA'lar satış WhatsApp hattını (brand.ts) ve firma giriş penceresini açar.
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight, Calculator, Check, ChevronDown, Clock, FileText, Layers, Lock, MessageCircle, Palette, PenTool,
  Plus, RefreshCw, Ruler, Send, Smartphone, Sparkles, Users, WalletCards,
} from "lucide-react";
import { PRODUCT_BRAND, firmInitials, salesWhatsAppUrl } from "../lib/brand";
import { openDemoDialog } from "./DemoRequestDialog";
import InteractiveQuoteDemo from "./InteractiveQuoteDemo";
import { fetchPublicPackages } from "../lib/member-api";
import { DEFAULT_PACKAGES, FEATURE_KEYS, FEATURE_LABELS, priceText, type PlanPackage } from "../lib/plans";
import { LegalLinks, useLegalInfo } from "./LegalPage";


const STEPS = [
  { icon: Ruler, title: "Ölçüyü girin", text: "Genişlik, yükseklik ve kanat sayısı. Sahada, müşterinin yanında, tek elle." },
  { icon: Layers, title: "Sistemi seçin", text: "Katlanır, giyotin, sürme, ısıcamlı veya köşe dönüşlü. Cam ve profil rengi bir dokunuşta." },
  { icon: Calculator, title: "Maliyet ve CAD hazır", text: "Cam m², profil kg, işçilik ve kâr otomatik. Teknik çizim ölçüden kendiliğinden çıkar." },
  { icon: Send, title: "WhatsApp'tan gönderin", text: "Logonuzla antetli tek sayfa A4 PDF. Müşteriniz daha kapıdan çıkmadan teklifi alır." },
];

const PAINS = [
  { before: "Akşamları Excel'de teklif hazırlamak", title: "Akşamları Excel'de teklif hazırlamaya son.", text: "İşten sonra formül düzeltmek yok. Teklif sahada, müşterinin yanında hazır." },
  { before: "Yanlış metraj, eksik profil, zarar eden iş", title: "Hesap hatası yüzünden zarar etmeyin.", text: "Cam, profil ve işçilik aynı kurallarla hesaplanır. Kârınızı teklifi göndermeden görürsünüz." },
  { before: "\"Düşüneyim\" diyen müşteri rakibe gidiyor", title: "Müşteri beklerken iş kaçmasın.", text: "Teknik çizimli, antetli bir PDF güven verir. Teklif dakikalar içinde WhatsApp'ta." },
];

const FAQ = [
  { q: "Kurulum gerekiyor mu?", a: "Hayır. " + PRODUCT_BRAND.name + " tarayıcıda çalışır. iPhone ve Android'de Safari veya Chrome'dan \"Ana Ekrana Ekle\" ile uygulama gibi açabilirsiniz." },
  { q: "İnternet çekmeyen şantiyede ne olur?", a: "Kayıtlarınız önce cihazınızda tutulur. Bağlantı geldiğinde buluta otomatik eşitlenir, değişiklikleriniz kaybolmaz." },
  { q: "Teklifte kendi logom ve firma bilgilerim olur mu?", a: "Evet. Logo, firma adı, iletişim bilgileri ve uygulama içi marka renginiz ayarlardan girilir. PDF antetinde sizin firmanız görünür." },
  { q: "Hangi sistemleri hesaplıyor?", a: "Katlanır, giyotin (motorlu dahil), sürme, ısıcamlı ve köşe dönüşlü cam balkon sistemleri. Birim fiyat, profil kg fiyatı, KDV ve kâr oranı firmanıza göre ayarlanır." },
  { q: "Verilerim başka firmalarla karışır mı?", a: "Hayır. Her firmanın müşteri, teklif ve muhasebe kayıtları ayrı tutulur ve yalnızca kendi firma hesabınızla erişilir." },
  { q: "Nasıl hesap açarım?", a: "Yeni hesaplar demo görüşmesinden sonra tarafımızdan açılır. \"Ücretsiz Demo İste\" düğmesindeki kısa formu doldurmanız yeterli; dilerseniz ardından WhatsApp'tan da yazabilirsiniz." },
];

function DemoButton({ className = "", children = "Ücretsiz Demo İste" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" className={"lp-btn lp-btn-primary " + className} onClick={openDemoDialog}>
      <MessageCircle className="w-[18px] h-[18px]" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}

function LoginButton({ onLogin, className = "", label = "Firma Girişi" }: { onLogin: () => void; className?: string; label?: string }) {
  return (
    <button type="button" className={"lp-btn lp-btn-glass " + className} onClick={onLogin}>
      <Lock className="w-4 h-4" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

/** Mini teknik çizim: kanat çizgileri ve ölçü oku (CSS ile çizilmiş, görsel dosya yok). */
function MiniCad({ panels = 5 }: { panels?: number }) {
  return (
    <svg className="lp-cad" viewBox="0 0 200 92" aria-hidden="true">
      <line x1="10" y1="8" x2="190" y2="8" className="lp-cad-dim" />
      <text x="100" y="6" textAnchor="middle" className="lp-cad-txt">L = 5600 mm</text>
      <rect x="10" y="16" width="180" height="66" rx="2" className="lp-cad-frame" />
      {Array.from({ length: panels }).map((_, i) => (
        <rect key={i} x={13 + i * (174 / panels)} y="19" width={174 / panels - 3} height="60" rx="1.5" className="lp-cad-panel" style={{ animationDelay: i * 120 + "ms" }} />
      ))}
      <line x1="196" y1="16" x2="196" y2="82" className="lp-cad-dim" />
    </svg>
  );
}

function PhoneMock() {
  return (
    <div className="lp-phone" aria-label="Uygulama önizlemesi (örnek veri)" role="img">
      <div className="lp-phone-screen">
        <div className="lp-ph-mesh" aria-hidden="true" />
        <div className="lp-ph-island" aria-hidden="true" />
        <div className="lp-ph-top lp-ph-glass">
          <span className="lp-ph-mark">ÖC</span>
          <span className="lp-ph-firm">Örnek Cam Balkon</span>
          <span className="lp-ph-sync"><RefreshCw className="w-3 h-3" aria-hidden="true" /></span>
        </div>
        <div className="lp-ph-card lp-ph-glass">
          <div className="lp-ph-eyebrow">Bu ay</div>
          <div className="lp-ph-stats">
            <div><b>3</b><span>bekleyen teklif</span></div>
            <div><b>₺38.680</b><span>tahsilat</span></div>
          </div>
        </div>
        <div className="lp-ph-card lp-ph-glass lp-ph-quote">
          <div className="lp-ph-row"><span className="lp-ph-code">PRJ-797</span><span className="lp-ph-chip">Giyotin</span></div>
          <div className="lp-ph-title">Motorlu Giyotin • Salon</div>
          <MiniCad panels={3} />
          <div className="lp-ph-row lp-ph-total"><span>13,44 m²</span><b>₺178.752</b></div>
        </div>
        <div className="lp-ph-send"><Send className="w-3.5 h-3.5" aria-hidden="true" /> WhatsApp'tan Gönder</div>
        <div className="lp-ph-tabbar lp-ph-glass" aria-hidden="true">
          <Layers className="w-3.5 h-3.5" /><Users className="w-3.5 h-3.5" /><span className="lp-ph-fab"><Plus className="w-3.5 h-3.5" /></span><WalletCards className="w-3.5 h-3.5" /><Clock className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
}

export default function Landing({ onLogin, logoUrl, showcase }: { onLogin: () => void; logoUrl?: string; showcase?: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const legal = useLegalInfo();
  const [packages,setPackages] = useState<PlanPackage[]>(DEFAULT_PACKAGES);
  const [catalog,setCatalog] = useState<"loading" | "live" | "fallback">("loading");
  useEffect(() => {
    let active = true;
    fetchPublicPackages().then(list => {
      if(active) {setPackages([...list].sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)));setCatalog("live");}
    }).catch(() => {if(active)setCatalog("fallback");});
    return () => {active=false;};
  }, []);

  // Scroll-reveal: yalnız JS çalışınca gizler; IntersectionObserver yoksa hepsi görünür kalır.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") { items.forEach((el) => el.classList.add("is-in")); return; }
    root.classList.add("lp-reveal-ready");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="lp no-print flex-1 flex flex-col">
      <div className="lp-aurora" aria-hidden="true"><span /><span /><span /></div>

      <header className="lp-header">
        <nav className="lg-glass lg-refract lp-nav" aria-label="Ana menü">
          <a href="#top" className="lp-brand" aria-label={PRODUCT_BRAND.name + " ana sayfa"}>
            <span className="lg-mark lp-mark">{logoUrl ? <img src={logoUrl} alt="" /> : firmInitials(PRODUCT_BRAND.name.replace(/-/g, " "))}</span>
            <span className="lp-brand-name">{PRODUCT_BRAND.name}</span>
          </a>
          <div className="lp-links">
            <a href="#dene">Hemen deneyin</a>
            <a href="#paketler">Paketler</a>
            <a href="#ozellikler">Özellikler</a>
            <a href="#vitrin">Sistem vitrini</a>
            <a href="#sss">SSS</a>
          </div>
          <div className="lp-nav-actions">
            <LoginButton onLogin={onLogin} className="lp-btn-sm" label="Giriş Yap" />
            <DemoButton className="lp-btn-sm lp-hide-sm">Demo İste</DemoButton>
          </div>
        </nav>
      </header>

      <main id="top">
        {/* HERO */}
        <section className="lp-hero">
          <div className="lp-shape lp-shape-a" aria-hidden="true" />
          <div className="lp-shape lp-shape-b" aria-hidden="true" />
          <div className="lp-hero-copy" data-reveal>
            <span className="lp-eyebrow"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Cam balkon firmaları için teklif yazılımı</span>
            <h1 className="lp-h1">Teklifi sahada verin.<br /><span className="lp-grad">İşi rakipten önce alın.</span></h1>
            <p className="lp-lead">Ölçüyü girin. Maliyet, teknik çizim ve firmanızın antetli PDF teklifi ölçülerinizle hızlıca hazır. PDF dosyasını paylaşın veya WhatsApp özetini gönderin.</p>
            <div className="lp-cta-row">
              <a className="lp-btn lp-btn-primary lp-btn-lg" href="#dene"><Calculator className="w-5 h-5" /> Hemen dene <ArrowRight className="w-4 h-4" /></a>
              <DemoButton className="lp-btn-lg" />
            </div>
            <ul className="lp-trust">
              <li><Check className="w-4 h-4" aria-hidden="true" /> Kurulum yok</li>
              <li><Check className="w-4 h-4" aria-hidden="true" /> Telefon, tablet ve bilgisayarda</li>
              <li><Check className="w-4 h-4" aria-hidden="true" /> Türkçe ve firmanıza özel</li>
            </ul>
          </div>
          <div className="lp-hero-visual" data-reveal>
            <PhoneMock />
            <div className="lp-float lp-float-a lg-glass"><span className="lp-dot-ok"><Check className="w-3.5 h-3.5" aria-hidden="true" /></span><div><b>PDF hazır</b><span>Örnek çıktı</span></div></div>
            <div className="lp-float lp-float-b lg-glass"><span className="lp-dot-wa"><MessageCircle className="w-3.5 h-3.5" aria-hidden="true" /></span><div><b>Teklif gönderildi</b><span>Paylaşım önizlemesi</span></div></div>
          </div>
        </section>

        <section id="dene" className="lp-section" aria-labelledby="lp-demo-title">
          <div className="lp-head" data-reveal><span className="lp-kicker">Ücretsiz ve girişsiz deneme</span><h2 id="lp-demo-title" className="lp-h2">Kendi ölçünüzle deneyin.</h2><p className="lp-sub">Sistemi ve ölçüleri değiştirin; alanı, teknik çizimi ve örnek tutarı anında görün.</p></div>
          <InteractiveQuoteDemo />
        </section>
        {/* ACI NOKTALARI */}
        <section className="lp-section" aria-labelledby="lp-pain">
          <div className="lp-head" data-reveal>
            <span className="lp-kicker">Tanıdık geldi mi?</span>
            <h2 id="lp-pain" className="lp-h2">Cam balkon işinin en yorucu kısmı teklif.</h2>
          </div>
          <div className="lp-grid-3">
            {PAINS.map((p, i) => (
              <article key={p.title} className="lp-card lp-pain" data-reveal style={{ transitionDelay: i * 90 + "ms" }}>
                <span className="lp-before"><s>{p.before}</s></span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 30 SANİYEDE TEKLİF */}
        <section id="nasil" className="lp-section" aria-labelledby="lp-flow">
          <div className="lp-head" data-reveal>
            <span className="lp-kicker">Nasıl çalışır?</span>
            <h2 id="lp-flow" className="lp-h2">Ölçüden teklife, dört adımda.</h2>
            <p className="lp-sub">Dört adım. Hepsi tek ekranda, telefonda bile.</p>
          </div>
          <ol className="lp-steps">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.title} className="lp-card lp-step" data-reveal style={{ "--i": i, transitionDelay: i * 110 + "ms" } as React.CSSProperties}>
                  <div className="lp-step-top"><span className="lp-step-n">{i + 1}</span><span className="lp-step-ic"><Icon className="w-5 h-5" aria-hidden="true" /></span></div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <div className="lp-step-vis" aria-hidden="true">
                    {i === 0 && <div className="lp-vis-fields"><span><em>Genişlik</em><b>560 cm</b></span><span><em>Yükseklik</em><b>240 cm</b></span></div>}
                    {i === 1 && <div className="lp-vis-pills"><span>Katlanır</span><span className="on">Giyotin</span><span>Sürme</span><span>Isıcamlı</span></div>}
                    {i === 2 && <div className="lp-vis-cost"><MiniCad panels={3} /><b>₺178.752</b></div>}
                    {i === 3 && <div className="lp-vis-wa"><span className="lp-bubble"><FileText className="w-3.5 h-3.5" /> Teklif_PRJ-797.pdf</span><span className="lp-ticks">✓✓</span></div>}
                  </div>
                  <span className="lp-step-bar" aria-hidden="true" />
                </li>
              );
            })}
          </ol>
        </section>

        {/* ÖZELLİKLER */}
        <section id="ozellikler" className="lp-section" aria-labelledby="lp-feat">
          <div className="lp-head" data-reveal>
            <span className="lp-kicker">Özellikler</span>
            <h2 id="lp-feat" className="lp-h2">Atölyenizin ihtiyacı olan her şey, tek uygulamada.</h2>
          </div>
          <div className="lp-bento">
            <article className="lp-card lp-tile lp-tile-wide" data-reveal>
              <span className="lp-tile-ic"><PenTool className="w-5 h-5" aria-hidden="true" /></span>
              <h3>Otomatik CAD çizimi</h3>
              <p>Ölçüden kanat yerleşimi ve ölçü okları ile teknik çizim. Montaj ekibi de aynı çizimle çalışır.</p>
              <div className="lp-tile-cad"><MiniCad panels={6} /></div>
            </article>
            <article className="lp-card lp-tile" data-reveal>
              <span className="lp-tile-ic"><FileText className="w-5 h-5" aria-hidden="true" /></span>
              <h3>Antetli PDF teklif</h3>
              <p>Logonuz, iletişim bilgileriniz ve şartlarınızla tek sayfa A4.</p>
              <div className="lp-paper" aria-hidden="true"><i /><i /><i /><i className="s" /></div>
            </article>
            <article className="lp-card lp-tile" data-reveal>
              <span className="lp-tile-ic"><WalletCards className="w-5 h-5" aria-hidden="true" /></span>
              <h3>Muhasebe ve cari</h3>
              <p>Kapora, tahsilat, gider ve müşteri alacağı tek yerde.</p>
              <div className="lp-bars" aria-hidden="true"><i style={{ height: "40%" }} /><i style={{ height: "65%" }} /><i style={{ height: "50%" }} /><i style={{ height: "85%" }} /><i style={{ height: "72%" }} /></div>
            </article>
            <article className="lp-card lp-tile" data-reveal>
              <span className="lp-tile-ic"><RefreshCw className="w-5 h-5" aria-hidden="true" /></span>
              <h3>Çoklu cihaz senkron</h3>
              <p>Atölyede bilgisayar, sahada telefon. Kayıtlar her cihazda güncel.</p>
            </article>
            <article className="lp-card lp-tile" data-reveal>
              <span className="lp-tile-ic"><Palette className="w-5 h-5" aria-hidden="true" /></span>
              <h3>Firma logosu ve rengi</h3>
              <p>Uygulama ve teklifler sizin markanızla görünür.</p>
              <div className="lp-swatches" aria-hidden="true"><i style={{ background: "#0a84ff" }} /><i style={{ background: "#f59e0b" }} /><i style={{ background: "#10b981" }} /><i style={{ background: "#8b5cf6" }} /><i style={{ background: "#f97316" }} /></div>
            </article>
            <article className="lp-card lp-tile" data-reveal>
              <span className="lp-tile-ic"><Smartphone className="w-5 h-5" aria-hidden="true" /></span>
              <h3>Sahada tek elle</h3>
              <p>Büyük dokunma alanları ve her ekranda "Yeni Teklif" düğmesi.</p>
            </article>
          </div>
        </section>

        {/* CANLI SİSTEM VİTRİNİ */}
        {showcase && (
          <section id="vitrin" className="lp-section lp-showcase" aria-labelledby="lp-vitrin">
            <div className="lp-head" data-reveal>
              <span className="lp-kicker">Sistem vitrini</span>
              <h2 id="lp-vitrin" className="lp-h2">Müşterinize sistemi canlı gösterin.</h2>
              <p className="lp-sub">Katlanır, giyotin, sürme, ısıcamlı ve köşe dönüşlü sistemlerin açılışını telefonda oynatın.</p>
            </div>
            <div className="lp-showcase-body" data-reveal>{showcase}</div>
          </section>
        )}

        {/* PAKETLER */}
        <section id="paketler" className="lp-section" aria-labelledby="lp-price">
          <div className="lp-head"><span className="lp-kicker">Paketler</span><h2 id="lp-price" className="lp-h2">İşinize uygun planı seçin.</h2><p className="lp-sub">{catalog==="live"?"Yayındaki paket kapsamlarını karşılaştırın.":catalog==="loading"?"Paket kataloğu kontrol ediliyor…":"Aşağıdaki planlar örnek kapsamları gösterir. Güncel kapsam ve fiyatı görüşmede doğrulayın."}</p></div>
          <div className="lp-package-grid">
            {packages.map((pkg)=><article key={pkg.id} className="lp-card lp-package">
              <h3>{pkg.name}</h3><p>{pkg.description}</p>
              <strong>{catalog==="live" ? (priceText(pkg)||"Fiyat için görüşün") : "Fiyat için görüşün"}</strong>
              <ul>{FEATURE_KEYS.map(k=><li key={k} className={pkg.features?.[k]?"included":"excluded"}><span aria-hidden="true">{pkg.features?.[k]?"✓":"—"}</span>{FEATURE_LABELS[k].label}<span className="sr-only">{pkg.features?.[k]?" dahil":" dahil değil"}</span></li>)}</ul>
              <a className="lp-btn lp-btn-glass" href={salesWhatsAppUrl("Merhaba, MARH-LAB "+pkg.name+" paketi hakkında bilgi almak istiyorum.")} target="_blank" rel="noreferrer"><MessageCircle size={16}/> Paketi sor</a>
            </article>)}
          </div>
          {catalog==="live" && !packages.length && <p className="lp-sub">Şu anda yayında paket bulunmuyor. Demo görüşmesi isteyebilirsiniz.</p>}
          <div className="lp-cta-row lp-center" style={{marginTop:24}}><DemoButton /></div>
        </section>

        {/* SSS */}
        <section id="sss" className="lp-section lp-faq-wrap" aria-labelledby="lp-faq">
          <div className="lp-head" data-reveal>
            <span className="lp-kicker">SSS</span>
            <h2 id="lp-faq" className="lp-h2">Sıkça sorulan sorular</h2>
          </div>
          <div className="lp-faq" data-reveal>
            {FAQ.map((f) => (
              <details key={f.q} className="lp-card lp-qa">
                <summary><span>{f.q}</span><ChevronDown className="w-5 h-5" aria-hidden="true" /></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* SON ÇAĞRI */}
        <section className="lp-section">
          <div className="lp-final lg-glass" data-reveal>
            <h2 className="lp-h2">Bir sonraki teklifinizi {PRODUCT_BRAND.name} ile hazırlayın.</h2>
            <p className="lp-sub">Kısa demo formunu doldurun ya da WhatsApp'tan yazın; size kendi firma bilgilerinizle bir örnek teklif hazırlayalım.</p>
            <div className="lp-cta-row lp-center">
              <DemoButton className="lp-btn-lg" />
              <LoginButton onLogin={onLogin} className="lp-btn-lg" />
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <span>{legal.service_name || PRODUCT_BRAND.name} • Cam balkon teklif, CAD ve muhasebe yazılımı</span>
        <LegalLinks className="lp-footer-legal" />
        <span>Görsellerdeki firma ve rakamlar örnektir.</span>
      </footer>

      {/* Telefonda başparmak hizasında yüzen CTA kapsülü */}
      <div className="lp-sticky lg-glass" role="region" aria-label="Hızlı işlemler">
        <DemoButton className="lp-sticky-main" />
        <LoginButton onLogin={onLogin} className="lp-sticky-alt" label="Giriş" />
      </div>
    </div>
  );
}
