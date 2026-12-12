"use client";

import { fontFamily, type ThemeDocument } from "@theme/shared";
import { useEffect, useState, type CSSProperties } from "react";

/**
 * A rough sketch of the banner and the popup that changes as the owner edits
 * (Dec 12): colours, fonts, text, the link or button, the promo code and the
 * countdown. It is not the script itself (the dashboard cannot load it), so
 * patterns, motion and icons are left out; the Preview shows the real thing.
 * Screen readers get the caption, not the drawing.
 */

const SIZES = { small: 13, medium: 15, large: 18 } as const;

function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function timeLeft(target: string, now: number, units: string, long: boolean): string[] {
  let s = Math.max(0, Math.floor((Date.parse(target) - now) / 1000));
  const order = ["days", "hours", "minutes", "seconds"] as const;
  const per = { days: 86400, hours: 3600, minutes: 60, seconds: 1 };
  const short = { days: "d", hours: "h", minutes: "m", seconds: "s" };
  const words = { days: ["day", "days"], hours: ["hour", "hours"], minutes: ["minute", "minutes"], seconds: ["second", "seconds"] };
  const last = order.indexOf((units as (typeof order)[number]) || "seconds");
  const shown = order.slice(0, last + 1);
  // Larger units round up, as the script does.
  const lastUnit = shown[shown.length - 1]!;
  if (lastUnit !== "seconds") s = Math.ceil(s / per[lastUnit]) * per[lastUnit];
  return shown.map((u) => {
    const n = Math.floor(s / per[u]);
    s -= n * per[u];
    if (long) return `${n} ${words[u][n === 1 ? 0 : 1]}`;
    return `${u === "days" ? n : String(n).padStart(2, "0")}${short[u]}`;
  });
}

export function BannerSketch({ doc }: { doc: ThemeDocument }) {
  const now = useNow();
  const b = doc.banner;
  if (!b) return null;
  const cd = doc.countdown;
  const size = SIZES[b.size ?? "medium"];
  const floating = b.layout === "floating";
  const bar: CSSProperties = {
    background: b.background2 ? `linear-gradient(90deg, ${b.background}, ${b.background2})` : b.background,
    color: b.color,
    fontFamily: b.font ? fontFamily(b.font) : undefined,
    fontWeight: b.bold ? 700 : 400,
    fontSize: size,
    justifyContent: b.align === "left" ? "flex-start" : "center",
    borderRadius: floating ? 12 : 0,
    margin: floating ? "8px 10px" : 0,
    boxShadow: b.shadow === "none" ? "none" : b.shadow === "strong" ? "0 6px 18px rgb(0 0 0 / .35)" : "0 2px 8px rgb(0 0 0 / .18)",
    [b.position === "top" ? "borderBottom" : "borderTop"]: b.borderColor ? `3px solid ${b.borderColor}` : undefined,
  };
  const ended = cd && now !== null && Date.parse(cd.target) <= now;
  const units = cd && now !== null ? timeLeft(cd.target, now, cd.units ?? "seconds", cd.unitLabels === "long") : [];
  const button: CSSProperties = { background: b.linkBackground ?? b.color, color: b.linkColor ?? b.background };
  return (
    <figure className="a-sketch">
      <div className="a-sketch-page" data-position={b.position} aria-hidden>
        <div className="a-sketch-bar" style={bar}>
          <span className="a-sketch-text">{b.text || "Banner text"}</span>
          {cd && !(ended && cd.end === "hide") && (
            <span className="a-sketch-countdown">
              {ended && cd.end === "text" ? (
                cd.endText
              ) : (
                <>
                  {cd.label}{" "}
                  {cd.style === "boxes"
                    ? units.map((u) => (
                        <span key={u} className="a-sketch-box" style={{ background: cd.boxBackground ?? "rgb(127 127 127 / .25)", color: cd.boxColor ?? "inherit" }}>
                          {u}
                        </span>
                      ))
                    : units.join(" ")}
                </>
              )}
            </span>
          )}
          {b.promo && (
            <span className="a-sketch-promo">
              {b.promo.label ?? "Use code"} <code>{b.promo.code}</code>
            </span>
          )}
          {b.link?.label &&
            (b.linkStyle === "button" ? (
              <span className="a-sketch-button" style={button}>
                {b.link.label}
              </span>
            ) : (
              <span className="a-sketch-link">{b.link.label}</span>
            ))}
          <span className="a-sketch-close">×</span>
        </div>
      </div>
      <figcaption className="a-hint">
        A sketch of the banner as you change it. Patterns, motion and icons show only in the Preview.
        {ended && cd?.end === "banner" ? " The countdown date has passed, so visitors would not see the banner." : ""}
      </figcaption>
    </figure>
  );
}

export function PopupSketch({ doc }: { doc: ThemeDocument }) {
  const p = doc.popup;
  if (!p) return null;
  const card: CSSProperties = { background: p.background, color: p.color, fontFamily: p.font ? fontFamily(p.font) : undefined };
  const button: CSSProperties = { background: p.buttonBackground ?? p.color, color: p.buttonColor ?? p.background };
  return (
    <figure className="a-sketch">
      <div className="a-sketch-page a-sketch-popup-page" data-position={p.position} data-overlay={p.overlay || undefined} aria-hidden>
        <div className="a-sketch-popup" style={card}>
          <span className="a-sketch-close">×</span>
          <strong>{p.title || "Popup title"}</strong>
          {p.text && <span>{p.text}</span>}
          {p.promo && (
            <span className="a-sketch-promo">
              {p.promo.label ?? "Use code"} <code>{p.promo.code}</code>
            </span>
          )}
          {p.link?.label && (
            <span className="a-sketch-button" style={button}>
              {p.link.label}
            </span>
          )}
        </div>
      </div>
      <figcaption className="a-hint">A sketch of the popup as you change it. Patterns and icons show only in the Preview.</figcaption>
    </figure>
  );
}
