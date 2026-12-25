import React, { useMemo, useState } from "react";
import { Download, RefreshCw, Calculator, Check } from "lucide-react";
import { calcQuoteTotals } from "../lib/pricing";
import { buildPdfFromJpegPages, downloadPdfFile } from "../lib/glass-order-pdf";
const SYSTEMS = [
  {name:"Motorlu giyotin", price:12500, panels:3},
  {name:"Katlanır cam balkon", price:5900, panels:5},
  {name:"Sürme cam balkon", price:6900, panels:4},
  {name:"Isıcamlı cam balkon", price:9800, panels:4},
];
const money = (n:number) => new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0}).format(n);
const clamp = (n:number, min:number,max:number) => Math.max(min,Math.min(max,n));
export default function InteractiveQuoteDemo() {
  const [system,setSystem] = useState(0);
  const [width,setWidth] = useState(420);
  const [height,setHeight] = useState(220);
  const [panels,setPanels] = useState(3);
  const [quantity,setQuantity] = useState(1);
  const [discount,setDiscount] = useState(0);
  const [vat,setVat] = useState(true);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const current = SYSTEMS[system];
  const totals = useMemo(()=>calcQuoteTotals([{widthCm:width,heightCm:height,quantity,unitPrice:current.price}],discount,vat,20),[width,height,quantity,current,discount,vat]);
  const reset = () => {setSystem(0);setWidth(420);setHeight(220);setPanels(3);setQuantity(1);setDiscount(0);setVat(true);setMessage("");};
  const download = async () => {
    setBusy(true);setMessage("");
    try {
      const canvas=document.createElement("canvas");canvas.width=1240;canvas.height=1754;
      const c=canvas.getContext("2d");if(!c) throw new Error("Canvas");
      c.fillStyle="#fff";c.fillRect(0,0,1240,1754);
      c.fillStyle="#10233b";c.fillRect(0,0,1240,240);c.fillStyle="#fff";c.font="bold 60px sans-serif";c.fillText("MARH-LAB",75,105);c.font="32px sans-serif";c.fillText("ÖRNEK TEKLİF • TİCARİ TEKLİF DEĞİLDİR",75,180);
      c.fillStyle="#10233b";c.font="bold 42px sans-serif";c.fillText(current.name,75,335);
      c.font="28px sans-serif";c.fillText(width+" × "+height+" cm  •  "+panels+" kanat  •  "+quantity+" adet",75,395);
      c.fillStyle="#e2eefb";c.fillRect(75,455,1090,455);c.strokeStyle="#183b60";c.lineWidth=8;c.strokeRect(75,455,1090,455);
      for(let i=1;i<panels;i++){c.beginPath();if(system===0){c.moveTo(75,455+455*i/panels);c.lineTo(1165,455+455*i/panels);}else{c.moveTo(75+1090*i/panels,455);c.lineTo(75+1090*i/panels,910);}c.stroke();}
      c.fillStyle="#10233b";c.font="30px sans-serif";
      const rows=[["Toplam alan",totals.totalArea.toLocaleString("tr-TR",{maximumFractionDigits:2})+" m²"],["Örnek birim fiyat",money(current.price)+"/m²"],["Ara toplam",money(totals.subtotal)],["İndirim",money(totals.discountAmount)],[vat?"KDV (%20)":"KDV hariç",money(totals.vatAmount)]];
      rows.forEach(([k,v],i)=>{const y=1005+i*75;c.fillText(k,75,y);c.textAlign="right";c.fillText(v,1165,y);c.textAlign="left";c.fillStyle="#cbd5e1";c.fillRect(75,y+20,1090,2);c.fillStyle="#10233b";});
      c.fillStyle="#10233b";c.fillRect(75,1405,1090,115);c.fillStyle="#fff";c.font="bold 40px sans-serif";c.fillText("TOPLAM",105,1475);c.textAlign="right";c.fillText(money(totals.grandTotal),1135,1475);c.textAlign="left";
      c.fillStyle="#475569";c.font="24px sans-serif";c.fillText("Bu belge deneme amaçlıdır. Birim fiyat ve çizim temsili olarak verilmiştir.",75,1610);
      c.fillText("Gerçek keşif, üretim ve ticari teklif için firma ayarları gereklidir.",75,1650);
      const jpeg=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("PDF")),"image/jpeg",0.91));
      const bytes=buildPdfFromJpegPages([{bytes:new Uint8Array(await jpeg.arrayBuffer()),width:1240,height:1754}]);
      downloadPdfFile(new File([new Uint8Array(bytes)],"MARH-LAB-Ornek-Teklif.pdf",{type:"application/pdf"}));
      setMessage("Örnek PDF hazırlandı.");
    } catch {setMessage("PDF hazırlanamadı. Tekrar deneyin.");} finally {setBusy(false);}
  };
  return <div className="lp-card lp-live-demo">
    <div className="lp-demo-inputs">
      <div className="lp-demo-head"><span><Calculator size={18}/> Teklif hesaplayıcı</span><button className="lp-demo-reset" onClick={reset}><RefreshCw size={14}/> Sıfırla</button></div>
      <label>Sistem<select value={system} onChange={e=>{const idx=Number(e.target.value);setSystem(idx);setPanels(SYSTEMS[idx].panels);setMessage("");}}>{SYSTEMS.map((s,i)=><option key={s.name} value={i}>{s.name}</option>)}</select></label>
      <div className="lp-demo-fields">
        <label>Genişlik (cm)<input type="number" min="50" max="1500" value={width} onChange={e=>setWidth(Number(e.target.value))} onBlur={()=>setWidth(clamp(width,50,1500))}/></label>
        <label>Yükseklik (cm)<input type="number" min="50" max="400" value={height} onChange={e=>setHeight(Number(e.target.value))} onBlur={()=>setHeight(clamp(height,50,400))}/></label>
        <label>Kanat sayısı<input type="number" min="2" max="12" value={panels} onChange={e=>setPanels(clamp(Math.trunc(Number(e.target.value)),2,12))}/></label>
        <label>Adet<input type="number" min="1" max="20" value={quantity} onChange={e=>setQuantity(clamp(Math.trunc(Number(e.target.value)),1,20))}/></label>
      </div>
      <label className="lp-demo-range">İndirim <b>%{discount}</b><input type="range" min="0" max="25" value={discount} onChange={e=>setDiscount(Number(e.target.value))}/></label>
      <label className="lp-demo-toggle"><input type="checkbox" checked={vat} onChange={e=>setVat(e.target.checked)}/> KDV dahil (%20, örnek)</label>
      <p className="lp-demo-note"><Check size={15}/> Kayıt veya kişisel bilgi gerekmez. Fiyatlar yalnızca örnek amaçlıdır.</p>
    </div>
    <div className="lp-demo-result">
      <span className="lp-demo-result-label">ÖRNEK TEKNİK ÇİZİM</span>
      <svg role="img" aria-label={width+" cm genişlik, "+height+" cm yükseklik, "+panels+" kanatlı şematik çizim"} viewBox="0 0 340 205" className="lp-demo-svg">
        <rect x="20" y="36" width="272" height="128" rx="3" fill="#e2efff" stroke="#60a5fa" strokeWidth="3"/>
        <line x1="20" y1="22" x2="292" y2="22" stroke="currentColor" strokeDasharray="3 3"/>
        <text x="156" y="15" textAnchor="middle" fill="currentColor" fontSize="12">{width} cm</text>
        {Array.from({length:panels-1},(_,i)=>system===0?<line key={i} x1="20" x2="292" y1={36+128*(i+1)/panels} y2={36+128*(i+1)/panels} stroke="#557a9e" strokeWidth="3"/>:<line key={i} x1={20+272*(i+1)/panels} x2={20+272*(i+1)/panels} y1="36" y2="164" stroke="#557a9e" strokeWidth="3"/>)}
        <line x1="307" y1="36" x2="307" y2="164" stroke="currentColor" strokeDasharray="3 3"/>
        <text x="322" y="100" transform="rotate(90 322 100)" textAnchor="middle" fill="currentColor" fontSize="12">{height} cm</text>
        <text x="155" y="190" textAnchor="middle" fill="currentColor" fontSize="11">{panels} kanat • Şematik, üretim çizimi değil</text>
      </svg>
      <div className="lp-demo-breakdown"><span>Toplam alan</span><b>{totals.totalArea.toLocaleString("tr-TR",{maximumFractionDigits:2})} m²</b><span>Örnek birim fiyat</span><b>{money(current.price)}/m²</b><span>İndirim</span><b>−{money(totals.discountAmount)}</b><span>KDV</span><b>{vat?money(totals.vatAmount):"Hariç"}</b></div>
      <div className="lp-demo-total" aria-live="polite"><span>Örnek teklif toplamı</span><strong>{money(totals.grandTotal)}</strong></div>
      <button type="button" className="lp-btn lp-btn-primary lp-demo-download" disabled={busy||width<50||width>1500||height<50||height>400} onClick={download}><Download size={18}/>{busy?"Hazırlanıyor…":"Örnek PDF indir"}</button>
      <p role="status" className="lp-demo-note">{message}</p>
    </div>
  </div>;
}
