import { documentReferenceProfiles, documentStockMm, referenceSeriesLabel, documentReferenceNote, documentPanelDetails, documentAccessoryRows } from "../lib/document-reference";
import React from "react";
import { quoteGlassEstimates } from "../lib/glass-order";

const fmt = (v: number) => v.toLocaleString("tr-TR", { maximumFractionDigits: 3 });
const systemLabels: Record<string, string> = { katlanir: "Katlanır", surme: "Sürme", giyotin: "Giyotin", isicamli: "Isıcamlı" };

export function GlassMeasurementGuide({ items, allowanceMm }: { items: unknown; allowanceMm: number }) {
  const estimates = quoteGlassEstimates(items, allowanceMm);
  if (!estimates.length) return null;
  return <section className="ml-measure-guide" aria-label="Tahmini cam ölçüsü ve hesaplama">
    <header><strong>Cam ölçüsü nasıl hesaplanıyor?</strong><span className="ml-measure-tag">TAHMİNİ · ÜRETİM ÖLÇÜSÜ DEĞİL</span></header>
    <p>Teklifte girilen ölçü mm olarak gösterilir, kayıt cm olarak saklanır. Seçilmiş birebir belge referansı dışında eşit bölmeli genel tahmin kullanılır; üreticiye özgü kesim payları doğrulanmış değildir.</p>
    {estimates.map(({item, cut, copies, valid, reason, reference, rows}, index) => <article key={index} className="ml-measure-item">
      <strong>{item.facadeName || `Cephe ${index + 1}`} · {item.seriesName || systemLabels[cut.type] || (cut.type ? "Bilinmeyen sistem" : "Eski kayıt / sistem belirtilmemiş")}</strong>
      {!valid ? <p role="status" className="ml-measure-error">{reason} Otomatik aktarım yapılamaz.</p> : reference ? <>
        <div className="ml-measure-result">{referenceSeriesLabel(item)} · Belge referansı · {fmt(cut.width)} × {fmt(cut.height)} mm</div>
        <div className="ml-measure-grid">
          {cut.horizontal ? <svg className="ml-measure-diagram" viewBox="0 0 340 225" role="img" aria-label={`Gio-Safe belge referansı: ${cut.width} × ${cut.height} mm`}>
            {[rows[0],rows[rows.length===2?0:1],rows[rows.length-1]].map((row, i) => <g key={i}>
              <rect x="45" y={26 + 57*i} width="250" height="55" rx="3" fill="var(--cf-accent-well)" stroke="var(--cf-accent)" strokeWidth="2"/>
              <text x="170" y={45+57*i} textAnchor="middle" fill="var(--cf-text)" fontSize="11">{["ÜST", "ORTA", "ALT AÇILIR"][i]}</text>
              <text x="170" y={64+57*i} textAnchor="middle" fill="var(--cf-accent)" fontSize="13" fontWeight="bold">{row.widthMm} × {row.heightMm} mm</text>
            </g>)}
            <text x="170" y="15" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.width)} mm</text>
            <text transform="translate(18 108) rotate(-90)" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.height)} mm</text>
            <text x="170" y="218" textAnchor="middle" fill="var(--cf-muted)" fontSize="11">Belge örneği · şematik</text>
          </svg> : <svg className="ml-measure-diagram" viewBox="0 0 340 225" role="img" aria-label={`${cut.panels} dikey kanat`}>
            <text x="170" y="15" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.width)} mm</text>
            <text transform="translate(18 108) rotate(-90)" textAnchor="middle" fill="var(--cf-text)" fontSize="12">{fmt(cut.height)} mm</text>
            {Array.from({length:cut.panels},(_,i)=><g key={i}><rect x={38+264*i/cut.panels} y="30" width={264/cut.panels-2} height="162" rx="3" fill="var(--cf-accent-well)" stroke="var(--cf-accent)" strokeWidth="2"/><text x={38+264*(i+.5)/cut.panels} y="100" textAnchor="middle" fill="var(--cf-text)" fontSize="11">K{i+1}</text><text x={38+264*(i+.5)/cut.panels} y="120" textAnchor="middle" fontSize="10" fill="var(--cf-accent)">{rows[0].widthMm}</text><text x={38+264*(i+.5)/cut.panels} y="135" textAnchor="middle" fontSize="10" fill="var(--cf-accent)">×{rows[0].heightMm}</text></g>)}
            <text x="170" y="218" textAnchor="middle" fill="var(--cf-muted)" fontSize="11">Belge örneği · şematik</text>
          </svg>}
          <div className="ml-measure-math">
            {rows.map(row => <p key={row.position}><b>{row.position}:</b> {fmt(row.widthMm)} × {fmt(row.heightMm)} mm · {fmt(row.quantity)} adet · {fmt(row.widthMm*row.heightMm*row.quantity/1000000)} m²</p>)}
            {cut.horizontal ? <p><b>Belgedeki gözlenen en farkı:</b> {fmt(cut.width)} − {rows[0].widthMm} = {cut.width-rows[0].widthMm} mm; alt açılır kanatta {fmt(cut.width)} − {rows[rows.length-1].widthMm} = {cut.width-rows[rows.length-1].widthMm} mm. Üç cam boyu toplamı {fmt(rows.reduce((n,row)=>n+row.heightMm*row.quantity/copies,0))} mm; dış yükseklik farkı {fmt(cut.height-rows.reduce((n,row)=>n+row.heightMm*row.quantity/copies,0))} mm.</p> : <p><b>Gözlenen düşüm:</b> {fmt(cut.width)} ÷ {cut.panels} − {fmt(rows[0].widthMm)} = {fmt(cut.width/cut.panels-rows[0].widthMm)} mm en farkı; {fmt(cut.height)} − {rows[0].heightMm} = {fmt(cut.height-rows[0].heightMm)} mm boy farkı. Bunlar yalnızca belge ölçülerinin karşılaştırmasıdır.</p>}
            <div className="ml-measure-result">Toplam {fmt(rows.reduce((n,row)=>n+row.quantity,0))} cam · {fmt(Math.round(rows.reduce((n,row)=>n+row.widthMm*row.heightMm*row.quantity/1000000,0)*100)/100)} m²</div>
            <small>Bu ölçüler aynı ebatlı belgeden aynen alınmıştır, genel 20 mm pay eklenmez. Farklar belgelerdeki gözlemlerdir; başka ebatlara formül olarak uygulanmaz. Üretim öncesi onay gerekir.</small>
          </div>
        </div>
        <details className="ml-measure-profiles"><summary>Belgeden alınan profil listesi ({documentReferenceProfiles(item).length} kalem)</summary>
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr><th className="text-left p-1">Kod / Profil</th><th className="text-right p-1">Kesim (mm)</th><th className="text-right p-1">Adet</th><th className="text-right p-1">Stok boyu</th></tr></thead><tbody>
          {documentReferenceProfiles(item).map(([code,name,mm,perSystem])=><tr key={code+name}><td className="p-1">{code} · {name}</td><td className="text-right p-1">{mm}</td><td className="text-right p-1">{perSystem*copies}</td><td className="text-right p-1">{documentStockMm(code)} mm</td></tr>)}
          </tbody></table></div><p>Profil kesimleri yalnızca bu yapılandırmanın kullanıcı tarafından sağlanan imalat formundan alınmıştır. Tekrar genel 80 mm düşüm uygulanmaz. Stok boyları ayrı alüminyum sipariş örneğinden alınmıştır; kesim boyu değildir. Uç kesim açıları belgede yoktur.</p>
        </details>
        <p>{documentReferenceNote(item)}</p>
        {documentPanelDetails(item).length>0 && <details><summary>Kanat baza ve kapak yönleri</summary>{documentPanelDetails(item).map(p=><p key={p.panel}>K{p.panel} · Baza {fmt(p.base)} mm · Sol {p.left} / Sağ {p.right}</p>)}</details>}
        {documentAccessoryRows(item).length>0 && <details><summary>Aksesuar kontrol listesi · örnek dağılımı</summary>{documentAccessoryRows(item).map(a=><p key={a.name}>{a.name}{a.mm?` · ${fmt(a.mm)} mm`:""} × {a.quantity}</p>)}</details>}
      </> : <>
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
