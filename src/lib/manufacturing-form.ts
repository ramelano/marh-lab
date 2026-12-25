import { quoteGlassEstimates, type QuoteGlassSource } from "./glass-order";
import { profileCutPlans } from "./system-opening";
import { fitFacadeDimensions } from "./document-layout";
import { documentReferenceProfiles, documentReferenceNote, documentPanelDetails, documentAccessoryRows } from "./document-reference";
import { A4_CANVAS_HEIGHT, A4_CANVAS_WIDTH, buildPdfFromJpegPages, type JpegPdfPage } from "./glass-order-pdf";

export type ManufacturingQuote = QuoteGlassSource & { date?: string; deliveryDate?: string };
type ProfileRow = {code:string; name:string; mm:number; quantity:number};
export function manufacturingPages(quote: ManufacturingQuote, allowanceMm: number) {
  const estimates = quoteGlassEstimates(quote.items, allowanceMm);
  return estimates.flatMap((estimate,index) => {
    const {item,reference,valid,copies,cut,rows,reason} = estimate;
    const profiles: ProfileRow[] = !valid ? [] : reference ? documentReferenceProfiles(item).map(([code,name,mm,perSystem])=>({code,name,mm,quantity:perSystem*copies}))
      : profileCutPlans(item).flatMap(group => {
        const counts=new Map<number,number>();
        for(const mm of group.lengths) counts.set(mm,(counts.get(mm)||0)+1);
        return Array.from(counts,([mm,quantity])=>({code:"—",name:group.name,mm,quantity}));
      });
    const count=Math.max(1,Math.ceil(profiles.length/17));
    return Array.from({length:count},(_,part)=>({ item,index,reference,valid,copies,cut,rows,reason,profiles:profiles.slice(part*17,(part+1)*17),part,parts:count }));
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
    const ink="#243d43",muted="#536b71",teal="#35675b",line="#c7d9d6",soft="#e6f0ec",light="#f5f8f7";
    const rect=(x:number,y:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
    const txt=(value:unknown,x:number,y:number,size=27,color=ink,weight=500,max=1450,align:CanvasTextAlign="left")=>{
      ctx.font=`${weight} ${size}px ${FONT}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";
      ctx.fillText(String(value??"—"),x,y,max);
    };
    const rule=(y:number)=>rect(M,y,R-M,2,line);
    const band=(title:string,y:number)=>{rect(M,y,R-M,50,soft);txt(title,M+18,y+25,28,teal,800,R-M-36);};
    const {item,cut,copies}=page;
    rect(0,0,W,H,"#ffffff");rect(M,46,R-M,135,light);rect(M,46,8,135,"#8bb7a8");
    txt(companyName||"MARH-LAB",M+24,80,38,ink,750,790);txt("İMALAT FORMU",R-22,83,42,teal,800,580,"right");
    txt("ATÖLYE NÜSHASI · FİYATSIZ · KESİM KONTROL FİŞİ",M+24,141,24,muted,650,970);
    txt([quote.orderCode||"Proje",quote.date].filter(Boolean).join(" · "),R-22,141,28,ink,700,500,"right");
    rect(M,199,R-M,81,page.reference?"#e6f0ec":"#fff0df");
    txt(page.reference?"REFERANS BOYLARI · İMALATÇI ONAYI BEKLENİYOR":"TAHMİNİ ÖLÇÜLER · KESİM YAPMAYIN",M+18,226,30,page.reference?teal:"#8b431a",800,R-M-36);
    txt("Profil kodu, nihai boy ve sol/sağ uç açısı doğrulanmadan üretime başlanmaz.",M+18,259,24,page.reference?teal:"#8b431a",600,R-M-36);
    txt(`CEPHE ${page.index+1}${page.parts>1? ` · ${page.part+1}/${page.parts}`:""}  |  ${item.facadeName||"Cephe"}`,M,318,30,teal,800,R-M);
    txt(quote.projectTitle||"—",M,362,29,ink,750,980);
    txt(`Teslim: ${quote.deliveryDate||"Belirtilmedi"}`,R,362,26,muted,600,480,"right");rule(389);
    // Proportional external dimensions; panels and profile locations are schematic, not cross sections.
    rect(M,405,R-M,330,light);
    txt("SİSTEM VE MALZEME",M+18,437,24,teal,800,900);
    txt(item.seriesName||String(item.mechType||"Sistem belirtilmemiş"),M+18,475,29,ink,750,840);
    txt(`Profil rengi: ${item.aluminumColor||"—"}`,M+18,514,26,ink,550,840);
    txt(`Cam: ${item.glassColor||"—"} · ${item.glassShortLabel||item.glassFeature||item.glassType||"—"}`,M+18,551,26,ink,550,840);
    txt(page.valid?`Dış ölçü: ${fmt(cut.width)} × ${fmt(cut.height)} mm`:"Geçersiz ölçü / yapılandırma",M+18,592,30,ink,800,840);
    txt(page.valid?`${copies} sistem · ${cut.panels} cam/sistem · ${fmt(cut.width*cut.height*copies/1e6)} m² dış alan`:"Ölçüleri yeniden kontrol edin",M+18,632,26,ink,650,840);
    txt(`Hareket: ${item.openingDirection||"Belirtilmedi"}`,M+18,670,25,muted,550,840);
    txt("Ön görünüş · profil kesiti/bağlantı detayı değildir.",M+18,706,23,muted,550,840);
    if(page.valid){
      const fit=fitFacadeDimensions([cut.width],[cut.height],400,225);
      const w=fit.width,h=fit.height,cx=R-260,cy=565,x=cx-w/2,y=cy-h/2;
      rect(x,y,w,h,teal);
      const n=Math.min(14,cut.panels),b=Math.min(7,w/10,h/10),iw=w-2*b,ih=h-2*b;
      for(let i=0;i<n;i++){
        const horizontal=cut.horizontal,xx=x+b+(horizontal?0:i*iw/n),yy=y+b+(horizontal?i*ih/n:0);
        rect(xx,yy,horizontal?iw:Math.max(1,iw/n-2),horizontal?Math.max(1,ih/n-2):ih,"#d7e8e9");
        if((horizontal?ih/n:iw/n)>20)txt(`C${i+1}`,horizontal?cx:xx+iw/n/2,horizontal?yy+ih/n/2:cy,21,ink,700,horizontal?iw-3:iw/n-2,"center");
      }
      rect(x,y-13,w,2,teal);rect(x,y-19,2,13,teal);rect(x+w-2,y-19,2,13,teal);
      txt(`EN ${fmt(cut.width)} mm`,cx,y-29,23,teal,700,460,"center");
      txt(`BOY ${fmt(cut.height)} mm`,cx,y+h+20,23,teal,700,460,"center");
      txt("C1… = cam sırası (temsili)",cx,714,21,muted,550,450,"center");
    }
    band(page.reference?"CAM LİSTESİ · BELGE REFERANSI (mm)":"CAM LİSTESİ · TAHMİN (mm)",752);
    let rowY=802;
    for(const row of page.rows){
      rect(M,rowY,R-M,47,rowY%2?light:"#ffffff");
      txt(row.position||"Eşit bölmeli genel tahmin",M+15,rowY+24,25,ink,600,630);
      txt(`${row.widthMm} × ${row.heightMm} mm`,M+725,rowY+24,28,ink,750,400);
      txt(`${row.quantity} adet`,R-18,rowY+24,27,ink,750,220,"right");rowY+=47;
    }
    if(!page.rows.length){txt(page.reason||"Cam ölçüsü yok; elle kontrol edin.",M+15,rowY+24,25,"#8b431a",650,R-M-30);rowY+=47;}
    const area=page.rows.reduce((sum,row)=>sum+row.widthMm*row.heightMm*row.quantity/1e6,0);
    txt(`Toplam: ${page.rows.reduce((sum,row)=>sum+row.quantity,0)} cam · ${fmt(area)} m²`,R,rowY+23,25,teal,750,650,"right");
    let py=rowY+52;
    band(page.reference?"PROFİL LİSTESİ · REFERANS BOYLARI":"PROFİL LİSTESİ · TAHMİNİ BOYLAR",py);py+=50;
    rect(M,py,R-M,49,"#f0f5f3");
    txt("NO",M+14,py+25,21,teal,800,60);
    txt("PROFİL / KATALOG KODU",M+80,py+25,22,teal,800,650);
    txt(page.reference?"REF. mm":"TAHM. mm",M+820,py+25,21,teal,800,145,"right");
    txt("ADET",M+930,py+25,21,teal,800,100,"right");
    txt("KESİN mm / ADET",M+1150,py+25,20,teal,800,205,"right");
    txt("SOL / SAĞ °",M+1400,py+25,21,teal,800,220,"right");py+=49;
    for(const [i,profile] of page.profiles.entries()){
      rect(M,py,R-M,51,i%2?"#ffffff":light);
      txt(`P${String(page.part*17+i+1).padStart(2,"0")}`,M+12,py+24,21,muted,750,60);
      txt(profile.name,M+80,py+15,25,ink,700,625);
      txt(profile.code==="—"?"Katalog kodu: ______________":profile.code,M+80,py+38,20,muted,550,625);
      txt(fmt(profile.mm),M+820,py+25,27,ink,800,145,"right");
      txt(profile.quantity,M+930,py+25,27,ink,800,100,"right");
      txt("______ / ___",M+1150,py+25,25,muted,500,205,"right");
      txt("_____ / _____",M+1400,py+25,25,muted,500,220,"right");py+=51;
    }
    if(!page.profiles.length){txt("Profil kesimi oluşturulmadı; üretici listesi gereklidir.",M+15,py+25,25,"#8b431a",650,R-M-30);py+=50;}
    // Short draft lists leave room for a practical reading aid rather than an empty page.
    if(page.reference && page.item.seriesId!=="giosafe-giyotin" && py<1550){
      const panels=documentPanelDetails(item), accessories=documentAccessoryRows(item);
      txt(documentReferenceNote(item),M,py+22,24,muted,650,R-M);
      py+=51;
      if(panels.length){
        band("KANAT BAZASI / KAPAK · SOL - SAĞ",py);py+=50;
        for(const p of panels){txt(`K${p.panel}   Baza: ${fmt(p.base)} mm   Sol: ${p.left}   Sağ: ${p.right}`,M+16,py+18,24,ink,600,R-M-32);py+=36;}
      }
      band("AKSESUAR KONTROLÜ · ÖRNEK DAĞILIMI",py);py+=50;
      const colW=(R-M)/2;
      for(const [i,a] of accessories.entries()){
        const x=M+14+(i%2)*colW,y=py+Math.floor(i/2)*34+17;
        txt(`${a.name}${a.mm?` · ${fmt(a.mm)} mm`:""} × ${a.quantity}`,x,y,22,ink,550,colW-28);
      }
      py+=Math.ceil(accessories.length/2)*34;
    } else if(py < 1550){
      const sy=py+35;
      rect(M,sy,R-M,320,light);
      txt("USTA İÇİN · BİR SATIR NASIL OKUNUR?",M+18,sy+35,27,teal,800,R-M-36);
      txt("P01 = listedeki parça numarası. Boy ve adet sütununu aynı satırdan okuyun.",M+18,sy+78,25,ink,550,R-M-36);
      const ax=M+300,bx=R-300,ay=sy+160;
      rect(ax,ay,bx-ax,42,"#d3e6e0");rect(ax,ay,5,42,teal);rect(bx-5,ay,5,42,teal);
      rect(ax,ay-22,bx-ax,2,teal);rect(ax,ay-31,2,18,teal);rect(bx-2,ay-31,2,18,teal);
      txt("Nihai boy (mm) — katalogdan teyit",W/2,ay-39,26,ink,650,800,"center");
      txt("SOL UÇ: ___°",ax,ay+78,24,muted,700,390,"left");txt("SAĞ UÇ: ___°",bx,ay+78,24,muted,700,390,"right");
      txt("Çizim yalnızca ölçünün okunmasını gösterir; gerçek profil kesiti ve uç açıları bu örnekte gösterilmez.",M+18,sy+292,23,muted,550,R-M-36);
      py=sy+320;
    }
    const fy=page.profiles.length<=9?Math.min(2030,py+28):Math.max(py+22,2030);
    rule(fy);
    txt("KESİM ÖNCESİ USTA KONTROLÜ",M,fy+29,26,teal,800,R-M);
    txt("1. Profil kodu ve stok doğrula  ·  2. Kesin boy ve adedi yaz  ·  3. Sol/sağ uç açısını yaz",M,fy+65,25,ink,600,R-M);
    txt("4. Testere payı, delik ve bağlantı detaylarını katalogdan doğrula.  5. İmzala.",M,fy+99,25,ink,600,R-M);
    txt("Kontrol eden: ____________________     Tarih: ______________     İmza: ______________",M,fy+139,25,ink,500,R-M);
    txt(page.reference?"Kaynak: aynı yapılandırmaya ait örnek; uç açıları verilmemiştir.":"Kaynak: genel tahmin; üretici profili, adetleri ve düşümleri doğrulanmadı.",M,fy+177,23,muted,550,R-M);
    if(fy+240<H-105){
      txt("ATÖLYE NOTLARI / KATALOG VE İŞLEME DETAYI",M,fy+237,24,teal,750,R-M);
      for(let y=fy+285;y<H-95;y+=60)rule(y);
    }
    rule(H-76);txt("MARH-LAB · Atölye kontrol formu",M,H-42,23,muted,650);txt(`Sayfa ${pageNo+1}/${pages.length}`,R,H-42,23,muted,650,250,"right");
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
