import { quoteGlassEstimates, type QuoteGlassSource } from "./glass-order";
import { profileCutPlans } from "./system-opening";
import { GIOSAFE_REFERENCE_PROFILES } from "./giosafe-reference";
import { A4_CANVAS_HEIGHT, A4_CANVAS_WIDTH, buildPdfFromJpegPages, type JpegPdfPage } from "./glass-order-pdf";

export type ManufacturingQuote = QuoteGlassSource & { date?: string; deliveryDate?: string };
type ProfileRow = {code:string; name:string; mm:number; quantity:number};
export function manufacturingPages(quote: ManufacturingQuote, allowanceMm: number) {
  const estimates = quoteGlassEstimates(quote.items, allowanceMm);
  return estimates.flatMap((estimate,index) => {
    const {item,reference,valid,copies,cut,rows,reason} = estimate;
    const profiles: ProfileRow[] = !valid ? [] : reference ? GIOSAFE_REFERENCE_PROFILES.map(([code,name,mm,perSystem])=>({code,name,mm,quantity:perSystem*copies}))
      : profileCutPlans(item).flatMap(group => {
        const counts=new Map<number,number>();
        for(const mm of group.lengths) counts.set(mm,(counts.get(mm)||0)+1);
        return Array.from(counts,([mm,quantity])=>({code:"—",name:group.name,mm,quantity}));
      });
    const count=Math.max(1,Math.ceil(profiles.length/18));
    return Array.from({length:count},(_,part)=>({ item,index,reference,valid,copies,cut,rows,reason,profiles:profiles.slice(part*18,(part+1)*18),part,parts:count }));
  });
}
export function manufacturingFilename(orderCode: unknown) {
  const safe=String(orderCode||"PROJE").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9._-]+/g,"_").replace(/^_+|_+$/g,"").slice(0,48)||"PROJE";
  return `IMALAT_FORMU_${safe}.pdf`;
}
const fmt=(v:number)=>Number(v).toLocaleString("tr-TR",{maximumFractionDigits:2});
const FONT="'Segoe UI', 'Noto Sans', Arial, sans-serif";
export async function renderManufacturingJpegPages(quote:ManufacturingQuote,companyName:string,allowanceMm:number):Promise<JpegPdfPage[]>{
  const pages=manufacturingPages(quote,allowanceMm);
  if(!pages.length)throw new Error("İmalat formu için en az bir cephe gerekli.");
  const output:JpegPdfPage[]=[];
  for(const [pageNo,page] of pages.entries()){
    const canvas=document.createElement("canvas");canvas.width=A4_CANVAS_WIDTH;canvas.height=A4_CANVAS_HEIGHT;
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Belge çizilemedi.");
    const W=canvas.width,H=canvas.height,M=65,R=W-M;
    const navy="#16334e",ink="#192f45",muted="#526678",teal="#087e81",line="#cbd8df";
    const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
    const txt=(value:unknown,x:number,y:number,size=27,color=ink,weight=500,max=1450,align:CanvasTextAlign="left")=>{
      ctx.font=`${weight} ${size}px ${FONT}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";
      ctx.fillText(String(value??"—"),x,y,max);
    };
    const rule=(y:number)=>rect(M,y,R-M,2,line);
    rect(0,0,W,H,"#ffffff");rect(0,0,W,185,navy);rect(0,0,18,185,teal);
    txt(companyName||"MARH-LAB",M,55,40,"#ffffff",750,1000);txt("İMALAT FORMU",R,56,44,"#ffffff",800,500,"right");
    txt("ATÖLYE NÜSHASI · FİYAT BİLGİSİ İÇERMEZ",M,132,25,"#d5ebee",650);
    txt([quote.orderCode||"Proje",quote.date].filter(Boolean).join(" · "),R,132,30,"#ffffff",700,630,"right");
    rect(M,205,R-M,86,page.reference?"#e0f0f1":"#fff0db");
    txt(page.reference?"BELGE REFERANSI — ÜRETİM ÖNCESİ ONAY GEREKLİ":"TAHMİNİ — ÜRETİM ÖLÇÜSÜ DEĞİLDİR",M+18,245,29,page.reference?"#005b5f":"#963c0e",800,R-M-36);
    txt("Proje",M,327,23,muted,600);txt(quote.projectTitle||"—",M,362,31,ink,750,1000);
    txt("Teslim tarihi",R,327,23,muted,600,420,"right");txt(quote.deliveryDate||"Belirtilmedi",R,362,27,ink,600,420,"right");
    rule(392);
    const {item,cut,copies}=page;
    txt(`CEPHE ${page.index+1}${page.parts>1? ` · ${page.part+1}/${page.parts}`:""}  |  ${item.facadeName||"Cephe"}`,M,433,31,navy,800,R-M);
    txt(item.seriesName||String(item.mechType||"Sistem belirtilmemiş"),M,480,29,ink,700,1010);
    txt(`${item.glassColor||"—"} · ${item.glassType||item.glassFeature||"—"} · ${item.aluminumColor||"—"}`,M,520,26,muted,500,1035);
    txt(page.valid?`Dış ölçü: ${fmt(cut.width)} × ${fmt(cut.height)} mm · ${copies} sistem · ${cut.panels} cam/sistem`:"Ölçü veya yapılandırma kontrolü gerekli",M,562,27,ink,650,1035);
    // A simplified technical view, distinct from the supplier's original document.
    const x=R-355,y=408,w=355,h=175;
    rect(x,y,w,h,navy);
    const n=page.valid?Math.min(14,cut.panels):0;
    if(n) for(let i=0;i<n;i++){
      const horizontal=cut.horizontal,xx=x+8+(horizontal?0:i*(w-16)/n),yy=y+8+(horizontal?i*(h-16)/n:0);
      rect(xx,yy,horizontal?w-16:(w-16)/n-3,horizontal?(h-16)/n-3:h-16,"#c6ebef");
      if(page.reference)txt(i===2?"3100 × 754":"3094 × 752",x+w/2,yy+(h-16)/n/2,21,ink,650,w-20,"center");
    }
    txt("Şematik",R,606,20,muted,500,200,"right");
    rect(M,638,R-M,49,navy);txt("CAM KESİM ÖLÇÜLERİ (mm)",M+16,663,27,"#ffffff",750);
    let rowY=687;
    for(const row of page.rows){rect(M,rowY,R-M,50,rowY%2?"#f1f6f8":"#ffffff");txt(row.position||"Genel tahmin",M+12,rowY+25,25,ink,600,560);txt(`${row.widthMm} × ${row.heightMm}`,M+700,rowY+25,26,ink,700,370);txt(`${row.quantity} adet`,R-15,rowY+25,26,ink,700,260,"right");rowY+=50;}
    if(!page.rows.length){txt(page.reason||"Otomatik cam ölçüsü yok; elle kontrol edin.",M+12,rowY+25,25,"#963c0e",650,R-M-24);rowY+=50;}
    const area=page.rows.reduce((sum,row)=>sum+row.widthMm*row.heightMm*row.quantity/1e6,0);
    txt(`Toplam: ${page.rows.reduce((sum,row)=>sum+row.quantity,0)} cam · ${fmt(area)} m²`,R,rowY+25,25,teal,750,650,"right");
    let py=rowY+63;
    rect(M,py,R-M,50,teal);txt("PROFİL KESİM LİSTESİ",M+16,py+25,28,"#ffffff",750);py+=50;
    rect(M,py,R-M,47,"#e4eef2");txt("PROFİL KODU",M+10,py+23,21,navy,750,265);txt("PROFİL / PARÇA",M+305,py+23,21,navy,750,800);txt("BOY (mm)",R-220,py+23,21,navy,750,200,"right");txt("ADET",R-10,py+23,21,navy,750,180,"right");py+=47;
    for(const [i,profile] of page.profiles.entries()){
      rect(M,py,R-M,52,i%2?"#ffffff":"#f1f6f8");txt(profile.code,M+10,py+26,23,ink,650,275);txt(profile.name,M+305,py+26,24,ink,550,820);txt(profile.mm,R-220,py+26,25,ink,700,200,"right");txt(profile.quantity,R-10,py+26,25,ink,700,170,"right");py+=52;
    }
    if(!page.profiles.length)txt("Profil kesimleri elle doğrulanmalıdır.",M+10,py+26,25,"#963c0e",650,R-M-20);
    rule(H-240);
    txt(page.reference?"Kaynak: aynı yapılandırmanın WinNice imalat / cam sipariş örneği.":"Genel model: üretici profil kataloğu ve bağlantı payları doğrulanmadı.",M,H-204,24,muted,600,R-M);
    txt("Atölye kontrolü: ölçüler, adetler, cam özelliği, profil kodları ve bağlantılar",M,H-160,24,ink,600,R-M);
    txt("Kontrol eden: ____________________     Tarih: ______________     İmza: ______________",M,H-112,24,ink,500,R-M);
    rule(H-76);txt("MARH-LAB · İmalat",M,H-42,23,muted,650);txt(`Sayfa ${pageNo+1}/${pages.length}`,R,H-42,23,muted,650,250,"right");
    const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(async blob=>{try{if(!blob)throw new Error("Sayfa oluşturulamadı.");resolve(new Uint8Array(await blob.arrayBuffer()));}catch(error){reject(error);}},"image/jpeg",.94));
    output.push({bytes,width:W,height:H});
  }
  return output;
}
export async function generateManufacturingPdf(quote:ManufacturingQuote,companyName:string,allowanceMm:number){
  const pages=await renderManufacturingJpegPages(quote,companyName,allowanceMm);
  const bytes=buildPdfFromJpegPages(pages);
  return new File([new Uint8Array(bytes)],manufacturingFilename(quote.orderCode),{type:"application/pdf"});
}
