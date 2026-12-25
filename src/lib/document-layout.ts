/** Shared millimetre geometry for proportional document diagrams. */
export function fitFacadeDimensions(widths: number[], heights: number[], maxWidth: number, maxHeight: number, gap = 0) {
  const total = widths.reduce((a,b)=>a+b,0);
  const height = Math.max(...heights, 1);
  const usable = Math.max(1,maxWidth - Math.max(0,widths.length-1)*gap);
  const scale = Math.min(usable / Math.max(total,1),maxHeight/height);
  return {scale, widths: widths.map(w=>w*scale), heights:heights.map(h=>h*scale), width:total*scale+Math.max(0,widths.length-1)*gap,height:height*scale};
}
