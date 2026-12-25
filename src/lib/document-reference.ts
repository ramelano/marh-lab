// Exact user-provided manufacturing references; no extrapolation to new sizes, configurations or angles.
import { matchingGioSafeReference, gioSafeReferenceRows, gioSafeReferenceProfiles, gioSafeReferenceStockMm, type GioSafeReferenceItem } from "./giosafe-reference";
export type ReferenceItem = GioSafeReferenceItem;
type Profile = readonly [code:string,name:string,mm:number,perSystem:number];
const sizes = [
  {w:300,h:250,alya:[566,2325,545.2,2386,2370],slide:[938,2387,2970,2466,2381,914.5,2415]},
  {w:325,h:220,alya:[616,2025,595.2,2086,2070],slide:[1021,2087,3220,2166,2081,997.9,2115]},
  {w:280,h:230,alya:[526,2125,505.2,2186,2170],slide:[871,2187,2770,2266,2181,847.9,2215]},
] as const;
export function referenceSeriesLabel(item:ReferenceItem) {
  return item.seriesId==="alya-katlanir"?"Alya":item.seriesId==="slide-leon-surme"?"Slide Leon":"Gio-Safe";
}
export function matchingDocumentReference(item:ReferenceItem):{id:string}|undefined {
  if(item.seriesId==="giosafe-giyotin") return matchingGioSafeReference(item);
  const size=sizes.find(s=>s.w===Number(item.widthCm)&&s.h===Number(item.heightCm));
  if(!size || item.glassColor!=="Şeffaf+Füme" || item.aluminumColor!=="Antrasit Gri" || Number(item.angleDeg)!==0 || item.motorized!==false || String(item.holeNote||item.hole||"").trim())return;
  const alya=item.seriesId==="alya-katlanir" && item.mechType==="katlanir" && item.glassType==="4+22+4" && Number(item.panels)===5 && item.openingDirection==="Sola Toplanır";
  const slide=item.seriesId==="slide-leon-surme" && item.mechType==="surme" && item.glassType==="4+12+4" && Number(item.panels)===3 && item.openingDirection==="Çift Yönlü Kayar";
  if(!alya&&!slide)return;
  return {id:`${alya?"alya":"slide-leon"}-${size.w*10}x${size.h*10}-${alya?"5-4+22+4":"3-4+12+4"}-v1`};
}
export function selectedDocumentReference(item:ReferenceItem){const m=matchingDocumentReference(item);return !!m && item.glassReferenceId===m.id;}
export function documentReferenceRows(item:ReferenceItem) {
  if(item.seriesId==="giosafe-giyotin")return gioSafeReferenceRows(item);
  const copies=Number(item.quantity),count=Number(item.panels);
  if(!selectedDocumentReference(item)||!Number.isSafeInteger(copies)||copies<1||!Number.isSafeInteger(copies*count))return [];
  const size=sizes.find(s=>s.w===Number(item.widthCm)&&s.h===Number(item.heightCm))!;
  const [widthMm,heightMm]=item.seriesId==="alya-katlanir"?size.alya:size.slide;
  return [{position:"Tüm kanatlar",widthMm,heightMm,quantity:copies*count,perSystem:count}];
}
/** Alya base count 2 per panel is provisional, corroborated by stock order and net kg, not explicitly printed. */
export function documentReferenceProfiles(item:ReferenceItem):Profile[] {
  if(item.seriesId==="giosafe-giyotin")return gioSafeReferenceProfiles(item);
  if(!selectedDocumentReference(item))return [];
  const size=sizes.find(s=>s.w===Number(item.widthCm)&&s.h===Number(item.heightCm))!;
  if(item.seriesId==="alya-katlanir"){
    const [,,base,side,trim]=size.alya;
    return [
      ["153-11-03-01","Alya Plus baza (adet teyidi: 2/kanat)",base,10],
      ["153-11-03-07","Alya alt / üst kasa",size.w*10,2],
      ["153-14-03-01","Plus yan dikme",side,2],
      ["153-14-03-05","Plus 30 mm ispanyolet A",trim,1],
      ["153-14-03-06","Plus 30 mm ispanyolet karşılık B",trim,1],
      ["153-14-03-02","Plus 30 mm düz alüminyum fitil",trim,8],
    ];
  }
  const [,,caseMm,side,pull,base,bead]=size.slide;
  return [
    ["153-17-03-05","Slide Leon Plus alt kasa",caseMm,1],["153-17-03-06","Slide Leon Plus üst kasa",caseMm,1],
    ["153-17-03-07","Slide Leon Plus yan dikme",side,2],["153-17-03-01","Slide Leon Plus çekme profili",pull,4],
    ["153-17-03-03","Slide Leon Plus alt baza",base,3],["153-17-03-04","Slide Leon Plus üst baza",base,3],
    ["153-17-03-08","Slide Leon Plus orta kayıt",pull,2],["153-17-03-09","Slide Leon Plus yan dikme çıtası",bead,2],
  ];
}
export function documentStockMm(code:string){
  if(["153-11-03-01","153-11-03-07","153-14-03-01","153-14-03-02","153-14-03-05","153-14-03-06","153-17-03-01","153-17-03-03","153-17-03-04","153-17-03-05","153-17-03-06","153-17-03-07","153-17-03-08","153-17-03-09"].includes(code))return 6500;
  return gioSafeReferenceStockMm(code);
}
export function documentReferenceNote(item:ReferenceItem){
  if(item.seriesId==="alya-katlanir")return "Alya: ispanyolet kol, montaj dahil, ek ayar/damlalık/perdelik yok. Baza adedi 2/kanat tahminidir; uç açısı ve adet teyidi zorunlu.";
  if(item.seriesId==="slide-leon-surme")return "Slide Leon: eşikli, 4 raylı, kanattan ispanyolet, montaj dahil. Uç açıları ve aksesuarlar ustaca teyit edilmeli.";
  return "Gio-Safe: temizlenebilir, Mosel 140 Nm, 5 kanallı kumanda. Uç açıları teyit edilmeli.";
}
export function documentReferenceGlassFeature(item:ReferenceItem){return item.glassType==="4+22+4"?"4+22+4 Isıcam Temper+Rodaj":"4+12+4 Isıcam Temper+Rodaj";}
export function documentPanelDetails(item:ReferenceItem){
  if(!selectedDocumentReference(item))return [];
  if(item.seriesId==="alya-katlanir"){
    const base=documentReferenceProfiles(item)[0][2];
    return Array.from({length:5},(_,i)=>({panel:i+1,base, left:i===0?"B":"A",right:i===4?"B":"A"}));
  }
  return [];
}
export function documentAccessoryRows(item:ReferenceItem):Array<{name:string;quantity:number;mm?:number}> {
  if(!selectedDocumentReference(item))return [];
  const size=sizes.find(s=>s.w===Number(item.widthCm)&&s.h===Number(item.heightCm));
  const q=Number(item.quantity);
  if(!Number.isSafeInteger(q)||q<1)return [];
  if(item.seriesId==="slide-leon-surme"&&size)return [
    {name:"450'lik kıl fitil",mm:Math.floor(size.slide[5]),quantity:6*q},
    {name:"550'lik kıl fitil",mm:size.slide[4],quantity:2*q},
    ...[["Köşe birleştirme takozu",1],["Air Stop aparatı",4],["Sürme teker",6],["Çift taraflı siyah sürme kol",2],["Anahtarlı ispanyolet 180 cm",2],["Çekme alt/üst baza kapağı",4],["Orta kayıt kapağı",2],["Yan dikme çıtası kapağı",2]].map(([name,n])=>({name:String(name),quantity:Number(n)*q}))
  ];
  if(item.seriesId==="alya-katlanir")return [
    ...[["Plus yan dikme contası",4],["Alya yan dikme köşe takozu",2],["Plus fitil contası",8],["İspanyolet contası",2],["Kesik teker",8],["Düz teker",8],["Alt pim",1],["Üst pim",1],["6'lı bakla",2],["İspanyolet A kapağı",1],["İspanyolet B karşılığı",1],["Düz kapak sağ/sol",8],["Alt çıkış ağzı kapak kapağı",1],["Üst çıkış ağzı kapak kapağı",1],["Alt çıkış ağzı kapağı",1],["Sol boynuz ve üst çıkış ağzı",1],["Çıkış ağzı vida tapası",2],["İspanyolet karşılık parçası",3],["İspanyolet kol",1],["İspanyolet 180 cm",1],["800'lük kıl fitil",2],["1000'lik kıl fitil",2]].map(([name,n])=>({name:String(name),quantity:Number(n)*q}))
  ];
  return [];
}
