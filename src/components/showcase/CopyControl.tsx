import { useState } from "react";
import { Copy } from "lucide-react";

export default function CopyControl({ snippet }: { snippet: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch { setCopied(false); }
  };
  return <details className="showcase-code-control"><summary><Copy size={12} /> {copied ? "Copied" : "Code"}</summary><div className="showcase-code-popover"><code>{snippet}</code><button type="button" onClick={copy} aria-label="Copy code"><Copy size={12} /></button></div></details>;
}
