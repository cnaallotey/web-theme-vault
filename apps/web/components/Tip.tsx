"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Tip as TipData } from "../lib/help/tips";

const key = (id: string) => `themejs:tip:${id}`;

/** A tip with a help link and a Hide button (Dec 12). Shown after load, so a hidden tip never flashes. */
export function Tip({ tip }: { tip: TipData }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(localStorage.getItem(key(tip.id)) !== "1");
    } catch {
      setShow(true);
    }
  }, [tip.id]);
  if (!show) return null;
  return (
    <aside className="a-tip" aria-label="Tip">
      <p>
        {tip.text} <Link href={tip.href}>{tip.link}</Link>
      </p>
      <button
        type="button"
        onClick={() => {
          setShow(false);
          try {
            localStorage.setItem(key(tip.id), "1");
          } catch {
            // Not remembered; it shows again next time.
          }
        }}
      >
        Hide tip
      </button>
    </aside>
  );
}
