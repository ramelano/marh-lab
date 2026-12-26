// MARH-LAB tanıtım sayfası (nötr ürün markası). Saf arayüz: veri, auth veya senkron yok.
// CTA'lar satış WhatsApp hattını (brand.ts) ve firma giriş penceresini açar.
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight, Calculator, Check, ChevronDown, Clock, FileText, Layers, Lock, MessageCircle, Palette, PenTool,
  Plus, RefreshCw, Ruler, Send, Smartphone, Sparkles, Users, WalletCards, LayoutGrid, Sun, Moon, Menu, X,
} from "lucide-react";
import { PRODUCT_BRAND, firmInitials, salesWhatsAppUrl } from "../lib/brand";
import { openDemoDialog } from "./DemoRequestDialog";
import InteractiveQuoteDemo from "./InteractiveQuoteDemo";
import { DesignHeadline, DesignSpotlight } from "./DesignMotion";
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
function MiniCad({ panels = 5, width = 5600 }: { panels?: number; width?: number }) {
  return (
    <svg className="lp-cad" viewBox="0 0 200 92" aria-hidden="true">
      <line x1="10" y1="8" x2="190" y2="8" className="lp-cad-dim" />
      <text x="100" y="6" textAnchor="middle" className="lp-cad-txt">L = {width} mm</text>
      <rect x="10" y="16" width="180" height="66" rx="2" className="lp-cad-frame" />
      {Array.from({ length: panels }).map((_, i) => (
        <rect key={i} x={13 + i * (174 / panels)} y="19" width={174 / panels - 3} height="60" rx="1.5" className="lp-cad-panel" style={{ animationDelay: i * 120 + "ms" }} />
      ))}
      <line x1="196" y1="16" x2="196" y2="82" className="lp-cad-dim" />
    </svg>
  );
}

/** Interactive, clearly labeled example dashboard, never connected to firm data. */
const EXAMPLE_TABS = [
  {label:"Genel bakış",icon:LayoutGrid}, {label:"Teklifler",icon:FileText},
  {label:"Müşteriler",icon:Users}, {label:"Muhasebe",icon:WalletCards},
];
function WorkspaceMock() {
  const [active,setActive]=useState("Genel bakış");
  return <div className="design-preview">
    <div className="design-preview-caption"><span>ÜRÜN ÖNİZLEMESİ</span><span>ÖRNEK VERİ</span></div>
    <div className="design-preview-frame">
      <div className="design-preview-bar"><span className="design-window-dots" aria-hidden="true"><i/><i/><i/></span><span><Layers size={14}/> MARH-LAB / Çalışma alanı</span><span>Demo</span></div>
      <div className="design-preview-body">
        <aside className="design-preview-sidebar">
          <div className="design-preview-firm"><span>Ö</span><b>Örnek firma<small>Çalışma alanı</small></b></div>
          <nav aria-label="Örnek ekran modülleri">{EXAMPLE_TABS.map(({label,icon:Icon})=><button type="button" key={label} aria-pressed={active===label} onClick={()=>setActive(label)}><Icon size={17} aria-hidden="true"/><span>{label}</span></button>)}</nav>
          <span className="design-preview-offline"><Lock size={13}/> Bağımsız demo</span>
        </aside>
        <div className="design-preview-main">
          <div className="design-preview-heading"><div><small>ÇALIŞMA ALANI</small><h2>{active}</h2></div><span><Check size={14}/> Demo</span></div>
          {active==="Genel bakış" && <><div className="design-preview-stats">{[["Toplam teklif","24"],["Onaylanan","16"],["Teklif tutarı","₺148.900"]].map(([label,value])=><div key={label}><small>{label}</small><b>{value}</b><small>Bu ay • Örnek</small></div>)}</div><div className="design-preview-grid"><div className="design-preview-card"><div className="design-preview-cardhead"><b>Son teklifler</b><button onClick={()=>setActive("Teklifler")}>İncele</button></div>{[["Giyotin · Salon","₺68.500","Hazırlanıyor"],["Katlanır · Teras","₺42.800","Gönderildi"],["Sürme · Mutfak","₺37.600","Onaylandı"]].map(([name,price,status])=><div className="design-preview-row" key={name}><span><b>{name}</b><small>{status}</small></span><strong>{price}</strong></div>)}</div><div className="design-preview-card"><div className="design-preview-cardhead"><b>Teknik çizim</b><Ruler size={16}/></div><MiniCad panels={4} width={3200}/><div className="design-preview-row"><span>Giyotin sistem</span><b>7,68 m²</b></div></div></div></>}
          {active==="Teklifler" && <div className="design-preview-card"><div className="design-preview-cardhead"><b>Örnek teklif</b><FileText size={16}/></div><MiniCad panels={4} width={3200}/><div className="design-preview-row"><span>Teknik çizim</span><b>7,68 m²</b></div><a className="lp-btn lp-btn-primary" href="#dene">Ölçüyle dene</a></div>}
          {active==="Müşteriler" && <div className="design-preview-card">{["A","B","C"].map((label,i)=><div className="design-preview-row" key={label}><b>Örnek Müşteri {label}</b><span>{3-i} teklif</span></div>)}</div>}
          {active==="Muhasebe" && <div className="design-preview-card"><div className="design-preview-cardhead"><b>Finansal özet</b><WalletCards size={16}/></div><div className="design-preview-stats is-two"><div><small>Alacaklar</small><b>₺48.600</b></div><div><small>Borçlar</small><b>₺18.200</b></div></div><div className="design-preview-chart" aria-label="Örnek haftalık nakit akışı">{[38,65,48,79,57,89,68].map((n,i)=><i key={i} style={{height:n+"%"}}/>)}</div></div>}
          <div className="design-preview-footer"><span>Örnek arayüz</span><span>Gerçek kayıt kullanılmıyor</span></div>
        </div>
      </div>
    </div>
  </div>;
}

export default function Landing({ onLogin, logoUrl, showcase, theme, onThemeToggle }: { onLogin: () => void; logoUrl?: string; showcase?: React.ReactNode; theme:"light"|"dark"; onThemeToggle:()=>void }) {
  const [menuOpen,setMenuOpen]=useState(false);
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


  return (
    <div ref={rootRef} className="lp no-print flex-1 flex flex-col">


      <header className="lp-header">
        <nav className="lg-glass lg-refract lp-nav" aria-label="Ana menü">
          <a href="#top" className="lp-brand" aria-label={PRODUCT_BRAND.name + " ana sayfa"}>
            <span className="lg-mark lp-mark">{logoUrl ? <img src={logoUrl} alt="" /> : firmInitials(PRODUCT_BRAND.name.replace(/-/g, " "))}</span>
            <span className="lp-brand-name">{PRODUCT_BRAND.name}</span>
          </a>
          <div id="landing-links" className={"lp-links"+(menuOpen?" is-open":"")} onClick={()=>setMenuOpen(false)}>
            <a href="#dene">Ürünü keşfet</a>
            <a href="#paketler">Paketler</a>
            <a href="#ozellikler">Özellikler</a>
            <a href="#vitrin">Sistem vitrini</a>
            <a href="#sss">SSS</a>
          </div>
          <div className="lp-nav-actions">
            <LoginButton onLogin={onLogin} className="lp-btn-sm" label="Giriş Yap" />
            <button type="button" className="design-icon-btn" onClick={onThemeToggle} aria-label={theme==="dark"?"Açık temaya geç":"Koyu temaya geç"}>{theme==="dark"?<Sun size={19}/>:<Moon size={19}/>}</button>
            <button type="button" className="design-icon-btn design-mobile-menu" aria-label={menuOpen?"Menüyü kapat":"Menüyü aç"} aria-controls="landing-links" aria-expanded={menuOpen} onClick={()=>setMenuOpen(v=>!v)}>{menuOpen?<X size={19}/>:<Menu size={19}/>}</button>
          </div>
        </nav>
      </header>

      <main id="top">
        {/* HERO */}
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <span className="lp-eyebrow"><i aria-hidden="true"/> Cam balkon işletmeleri için</span>
            <h1 className="lp-h1"><DesignHeadline text="İşinizin kontrolü sizde."/><span className="lp-grad">Her şey tek yerde.</span></h1>
            <p className="lp-lead">Teklif hazırlayın, teknik çizimi oluşturun, müşterilerinizi ve muhasebenizi yönetin. Sahada da ofiste de aynı çalışma alanı.</p>
            <div className="lp-cta-row">
              <a className="lp-btn lp-btn-primary lp-btn-lg" href="#dene">İnteraktif demoyu deneyin</a>
              <a className="lp-btn lp-btn-glass lp-btn-lg" href="#ozellikler">Özellikleri inceleyin</a>
            </div>
            <ul className="lp-trust"><li><Smartphone className="w-4 h-4" aria-hidden="true" /> Tarayıcıda çalışır · Mobil uyumlu</li></ul>
          </div>
          <div className="lp-hero-visual"><WorkspaceMock /></div>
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
              <DesignSpotlight key={p.title} theme={theme} className="lp-card lp-pain">
                <span className="lp-before"><s>{p.before}</s></span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </DesignSpotlight>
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
        <span>Görsellerdeki firma ve rakamlar örnektir. · <a href="./react-bits-license.txt">React Bits lisansı</a></span>
      </footer>

    </div>
  );
}
