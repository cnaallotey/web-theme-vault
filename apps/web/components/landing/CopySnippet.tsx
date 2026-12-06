"use client";

import { useState } from "react";

/** The install tag, with a button that copies it. */
export function CopySnippet({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the text is still there to select by hand.
    }
  };
  return (
    <div className="l-glimpse l-snippet">
      <span className="l-glimpse-k">Your site&apos;s header</span>
      <code data-scramble>{text}</code>
      <button type="button" className="l-snippet-copy" onClick={copy} aria-live="polite">
        {copied ? "Copied" : "Copy tag"}
      </button>
    </div>
  );
}
