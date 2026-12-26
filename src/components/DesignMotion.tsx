import React, { useEffect, useState } from "react";
import BlurText from "./react-bits/BlurText";
import SpotlightCard from "./react-bits/SpotlightCard";

function useMedia(query:string) {
  const [matches,setMatches]=useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const media=window.matchMedia?.(query);
    if (!media) return;
    const update=()=>setMatches(media.matches);
    update();
    if (media.addEventListener) { media.addEventListener("change",update); return ()=>media.removeEventListener("change",update); }
    media.addListener(update); return ()=>media.removeListener(update);
  },[query]);
  return matches;
}
export function DesignHeadline({text}:{text:string}) {
  const reduce=useMedia("(prefers-reduced-motion: reduce)");
  return reduce ? <span>{text}</span> : <BlurText text={text} trigger="load" delay={65} stepDuration={.2} blur={5} distance={8} direction="bottom" />;
}
export function DesignSpotlight({children, theme, className=""}:{children:React.ReactNode;theme:"light"|"dark";className?:string}) {
  const fine=useMedia("(hover: hover) and (pointer: fine)");
  const reduce=useMedia("(prefers-reduced-motion: reduce)");
  return <article className={className}>{fine&&!reduce
    ? <SpotlightCard theme={theme} className="design-spotlight-inner" intensity={.11} spotlightColor="#4c9eff" borderGlow={.25} proximity={0} flare={false}>{children}</SpotlightCard>
    : <div className="design-spotlight-inner">{children}</div>}
  </article>;
}
