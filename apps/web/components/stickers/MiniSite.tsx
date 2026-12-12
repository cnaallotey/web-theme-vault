import type { ReactNode } from "react";
import { Art } from "../landing/Art";

/**
 * A small made-up shop, drawn the same way everywhere on the page, so every
 * section shows the same site before and after a theme goes on. The spots
 * (data-spot) are where hero stickers land: the places real ornaments target.
 */

/** A potted plant in the shop's ink line style: three leaf shapes, one pot. */
function Plant({ kind }: { kind: number }) {
  const leaves = [
    "M50 62C30 50 26 30 36 18c10 10 16 26 14 44ZM50 62c18-14 26-30 18-46-12 8-18 26-18 46ZM50 62c-4-16-2-34 6-46 8 16 4 32-6 46Z",
    "M42 62 36 14l10 4 2 44ZM52 62l4-50 9 6-6 44ZM46 62 30 30l8-2 12 34Z",
    "M50 60C40 52 22 54 16 40c14-4 28 4 34 20ZM50 60c8-10 24-14 34-6-8 12-24 12-34 6ZM50 60c-2-14 4-28 16-34 2 16-6 28-16 34Z",
  ][kind % 3];
  return (
    <svg viewBox="0 0 100 100" className="s-plant">
      <path d={leaves} className="s-plant-leaf" />
      <path d="M32 62h36l-5 30H37Z" className="s-plant-pot" />
      <path d="M30 62h40" className="s-plant-rim" />
    </svg>
  );
}

export type SiteLook = "plain" | "christmas" | "black-friday" | "new-year";

const BANNERS: Record<Exclude<SiteLook, "plain">, ReactNode> = {
  christmas: (
    <>
      Free gift wrap until Dec 22 <span className="s-site-cd">12d 04h</span>
    </>
  ),
  "black-friday": (
    <>
      Black Friday: 40% off everything <span className="s-site-cd">02d 11h</span>
    </>
  ),
  "new-year": <>Happy New Year: 20% off with code NEWLEAF</>,
};

export function MiniSite({
  look = "plain",
  artBase,
  ornaments = false,
  url = "fernandco.shop",
  name = "Fern & Co",
  banner = true,
}: {
  look?: SiteLook;
  artBase?: string;
  ornaments?: boolean;
  url?: string;
  name?: string;
  banner?: boolean;
}) {
  const dressed = look !== "plain" && ornaments && artBase;
  return (
    <div className={`s-site s-site-${look}`}>
      <div className="s-site-chrome" data-spot="head">
        <span className="s-site-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="s-site-url">{url}</span>
      </div>
      {look !== "plain" && banner && <div className="s-site-banner">{BANNERS[look]}</div>}
      <div className="s-site-body" data-spot="body">
        <div className="s-site-head" data-spot="header">
          <span className="s-site-logo" data-spot="logo">
            {name}
            {dressed && look === "christmas" && <Art art="santa-hat" base={artBase} className="s-orn s-orn-hat" />}
            {dressed && look === "new-year" && <Art art="party-hat" base={artBase} className="s-orn s-orn-party" />}
          </span>
          <span className="s-site-nav" aria-hidden>
            <i>Shop</i>
            <i>Gifts</i>
            <i>About</i>
          </span>
          {dressed && look === "christmas" && <Art art="string-lights" base={artBase} className="s-orn s-orn-lights" />}
        </div>
        <div className="s-site-hero">
          <span className="s-site-h" data-spot="heading">
            Plants that
            <br />
            stay alive.
            {dressed && look === "christmas" && <Art art="holly" base={artBase} className="s-orn s-orn-holly" />}
            {dressed && look === "new-year" && <Art art="firework" base={artBase} className="s-orn s-orn-firework" />}
          </span>
          <span className="s-site-btn" data-spot="button">
            Shop now
            {dressed && look === "christmas" && <Art art="snow-pile" base={artBase} className="s-orn s-orn-pile" />}
          </span>
        </div>
        <div className="s-site-grid">
          {["Fiddle fig", "Snake plant", "Pothos"].map((plant, i) => (
            <span key={plant} className="s-site-card" data-spot={`card-${i}`}>
              <span className={`s-site-pic s-site-pic-${i}`} aria-hidden>
                <Plant kind={i} />
              </span>
              <span className="s-site-name">{plant}</span>
              {dressed && look === "black-friday" && i !== 1 && <Art art="sale-tag" base={artBase} className="s-orn s-orn-tag" />}
              {dressed && look === "christmas" && i === 1 && <Art art="bow" base={artBase} className="s-orn s-orn-bow" />}
            </span>
          ))}
        </div>
      </div>
      <span className="s-site-snow" aria-hidden data-snow>
        {look === "christmas" &&
          Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 5) % 97}%`, top: `${(i * 53 + 11) % 92}%` }} />)}
        {look === "new-year" &&
          Array.from({ length: 18 }, (_, i) => <i key={i} className={`s-conf s-conf-${i % 3}`} style={{ left: `${(i * 41 + 3) % 97}%`, top: `${(i * 29 + 7) % 90}%` }} />)}
      </span>
    </div>
  );
}
