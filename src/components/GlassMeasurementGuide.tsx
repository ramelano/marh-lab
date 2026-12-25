import React from "react";
import { quoteGlassEstimates } from "../lib/glass-order";

const fmt = (v: number) => v.toLocaleString("tr-TR", { maximumFractionDigits: 3 });
const systemLabels: Record<string, string> = { katlanir: "Katlanır", surme: "Sürme", giyotin: "Giyotin", isicamli: "Isıcamlı" };

export function GlassMeasurementGuide({ items, allowanceMm }: { items: unknown; allowanceMm: number }) {
  const estimates = quoteGlassEstimates(items, allowanceMm);
  if (!estimates.length) return null;
  return <section className="ml-measure-guide" aria-label="Tahmini cam ölçüsü ve hesaplama">
    <header><strong>Cam ölçüsü nasıl hesaplanıyor?</strong><span className="ml-measure-tag">TAHMİNİ · ÜRETİM ÖLÇÜSÜ DEĞİL</span></header>
    <p>Teklifte girilen ölçü mm olarak gösterilir, kayıt cm olarak saklanır ve cam siparişine mm olarak çevrilir. Eşit bölmeli genel hesap kullanılır; üretici kataloğu, bindirme, kanal, köşe ve sabit kanat farkları bu hesapla doğrulanmış değildir.</p>
    {estimates.map(({item, cut, copies, valid, reason}, index) => <article key={index} className="ml-measure-item">
      <strong>{item.facadeName || `Cephe ${index + 1}`} · {item.seriesName || systemLabels[cut.type] || (cut.type ? "Bilinmeyen sistem" : "Eski kayıt / sistem belirtilmemiş")}</strong>
      {!valid ? <p role="status" className="ml-measure-error">{reason} Otomatik aktarım yapılamaz.</p> : <>
        <div className="ml-measure-grid">
          <svg className="ml-measure-diagram" viewBox="0 0 340 225" role="img" aria-label={`Şematik cephe: ${fmt(cut.width)} mm en, ${fmt(cut.height)} mm boy, ${cut.panels} ${cut.horizontal ? "yatay cam" : "dikey kanat"}`}>
            <rect x="48" y="36" width="244" height="151" rx="3" fill="var(--cf-accent-well)" stroke="var(--cf-accent)" strokeWidth="2"/>
            {Array.from({length: Math.min(cut.panels, 14) - 1}, (_, i) => cut.horizontal
              ? <line key={i} x1="48" x2="292" y1={36+151*(i+1)/Math.min(cut.panels,14)} y2={36+151*(i+1)/Math.min(cut.panels,14)} stroke="var(--cf-accent)" strokeWidth="2"/>
              : <line key={i} y1="36" y2="187" x1={48+244*(i+1)/Math.min(cut.panels,14)} x2={48+244*(i+1)/Math.min(cut.panels,14)} stroke="var(--cf-accent)" strokeWidth="2"/>)}
            <path d="M48 26V16H292V26 M38 36H28V187H38" fill="none" stroke="var(--cf-muted)" strokeWidth="1.5"/>
            <text x="170" y="12" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.width)} mm</text>
            <text transform="translate(17 111) rotate(-90)" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.height)} mm</text>
            <text x="170" y="207" textAnchor="middle" fill="var(--cf-muted)" fontSize="11">{cut.panels > 14 ? `${cut.panels} cam (kısaltılmış şema)` : `${cut.panels} ${cut.horizontal ? "yatay cam" : "dikey kanat"}`} · ölçekli değil</text>
          </svg>
          <div className="ml-measure-math">
            <p><b>En:</b> {fmt(cut.width/10)} cm × 10 = {fmt(cut.width)} mm<br/><b>Boy:</b> {fmt(cut.height/10)} cm × 10 = {fmt(cut.height)} mm</p>
            <p>{cut.horizontal ? "Giyotin: yükseklik" : "Dikey kanat: genişlik"} {cut.panels} eşit parçaya bölünür. Atölye ayarındaki genel pay: <b>{fmt(cut.allowance)} mm</b>.</p>
            <p><b>Cam eni:</b> {fmt(cut.width)}{cut.horizontal ? "" : ` ÷ ${cut.panels}`} = {fmt(cut.widthBase)} − {fmt(cut.widthDeduction)} → <b>{fmt(cut.widthMm)} mm</b><br/>
              <b>Cam boyu:</b> {fmt(cut.height)}{cut.horizontal ? ` ÷ ${cut.panels}` : ""} = {fmt(cut.heightBase)} − {fmt(cut.heightDeduction)} → <b>{fmt(cut.heightMm)} mm</b></p>
            <div className="ml-measure-result">{fmt(cut.widthMm)} × {fmt(cut.heightMm)} mm · {cut.panels} × {copies} = {fmt(cut.panels * copies)} adet</div>
            <small>Sonuç en yakın tam mm'ye yuvarlanır. Bölünen eksenden 1 × pay; diğer eksenden 2 × pay düşülür. Pay, doğrulanmış cam/profil kataloğu ölçüsü değildir.</small>
          </div>
        </div>
        {!cut.type && <p className="ml-measure-error">Eski kayıtta sistem türü yok: dikey kanat varsayımı gösteriliyor. Gerçek sistemi kontrol edin.</p>}
        {Number(item.angleDeg) !== 0 && Number.isFinite(Number(item.angleDeg)) && <p className="ml-measure-error">Köşe açısı {item.angleDeg}°: köşe bağlantısı veya açılı cam düşümü hesaba dahil değildir.</p>}
        <details className="ml-measure-profiles"><summary>Profil düşüm detayları (eski genel tahmin)</summary>
          <p>{cut.horizontal ? "Üst/alt kasa rayı" : "Üst/alt kasa"}: {fmt(cut.width)} mm × 2; {cut.horizontal ? "yan kılavuz" : "yan dikme"}: {fmt(cut.height)} mm × 2 (cephe başına).</p>
          <p>{cut.horizontal ? "Yatay kayıt/travers" : "Dikey kanat kaydı"}: {fmt(cut.horizontal ? cut.width : cut.height)} − 80 = {fmt(Math.max(0, (cut.horizontal ? cut.width : cut.height) - 80))} mm × {cut.horizontal ? cut.panels + 1 : cut.panels * 2} (cephe başına).</p>
          <p>80 mm, mevcut atölye profil tahminindeki sabit düşümdür. Üreticiye özgü onaylı birleşim payı değildir; seri kesitleri ve gerçek ölçüler kontrol edilmelidir. Cam kesim payından ayrıdır.</p>
        </details>
      </>}
    </article>)}
  </section>;
}
