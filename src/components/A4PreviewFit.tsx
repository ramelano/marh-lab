import React, { useEffect, useRef, useState } from "react";

type Props = {
  children: React.ReactNode;
};

export function A4PreviewFit({ children }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [boxHeight, setBoxHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const frame = frameRef.current;
    const sheet = sheetRef.current;
    if (!frame || !sheet) return;

    const update = () => {
      const available = Math.max(0, frame.clientWidth);
      const naturalWidth = Math.max(sheet.scrollWidth, sheet.offsetWidth, 1);
      const naturalHeight = Math.max(sheet.scrollHeight, sheet.offsetHeight, 1);
      const next = available > 0 ? Math.min(1, available / naturalWidth) : 1;
      setScale(next);
      setBoxHeight(Math.ceil(naturalHeight * next));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    observer.observe(sheet);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [children]);

  return (
    <div ref={frameRef} className="a4-preview-fit" style={{ height: boxHeight }}>
      <div
        ref={sheetRef}
        className="a4-preview-fit-sheet"
        style={{ transform: `scale(${scale})`, transformOrigin: "top center" }}
      >
        {children}
      </div>
    </div>
  );
}
