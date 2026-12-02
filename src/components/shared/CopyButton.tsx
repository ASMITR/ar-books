"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const fallbackCopy = (str: string) => {
    const el = document.createElement("textarea");
    el.value = str;
    el.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
    } catch {
      fallbackCopy(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 shrink-0 text-[11px] font-body font-semibold text-[#A8B5A0] hover:text-[#203A2B] transition-colors px-3 py-2 rounded-lg hover:bg-[#F5F2EE]"
      aria-label="Copy to clipboard"
    >
      {copied ? <Check size={12} strokeWidth={3} className="text-emerald-500" /> : <Copy size={12} />}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}
