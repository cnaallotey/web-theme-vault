"use client";

import { ORNAMENT_ART, ORNAMENT_ART_IDS, type OrnamentArt } from "@theme/shared";
import { animate, stagger } from "animejs";
import { useRef, useState } from "react";
import { Art } from "./Art";

/** Colour sets a visitor can flip through, to show every layer can be recoloured. */
const PALETTES = [
  { name: "Classic", colors: null },
  { name: "Frost", colors: ["#93c5fd", "#e0f2fe", "#1d4ed8", "#bfdbfe"] },
  { name: "Gold", colors: ["#f2c14e", "#0f1e3d", "#fff7e0", "#c2410c"] },
  { name: "Your brand", colors: ["#7c3aed", "#f472b6", "#fef3c7", "#22d3ee"] },
];

export function OrnamentShelf({ artBase }: { artBase: string }) {
  const shelf = useRef<HTMLUListElement>(null);
  const [p, setP] = useState(0);

  const recolour = () => {
    const next = (p + 1) % PALETTES.length;
    setP(next);
    const palette = PALETTES[next]!.colors;
    const layers = shelf.current!.querySelectorAll<HTMLElement>(".l-art-layer");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    layers.forEach((layer) => {
      const art = layer.closest<HTMLElement>("[data-art]")!.dataset.art as keyof typeof ORNAMENT_ART;
      const i = Number(layer.dataset.layer);
      const to = palette ? palette[i % palette.length]! : (ORNAMENT_ART[art] as OrnamentArt).layers[i]!.color;
      animate(layer, { backgroundColor: to, duration: reduce ? 0 : 600, ease: "inOutQuad" });
    });
    if (!reduce) animate(shelf.current!.querySelectorAll(".l-shelf-art"), { scale: [0.85, 1], duration: 700, delay: stagger(40), ease: "outElastic(1, .5)" });
  };

  return (
    <div className="l-shelf-wrap">
      <ul ref={shelf} className="l-shelf" data-drop>
        {ORNAMENT_ART_IDS.map((id) => {
          const a: OrnamentArt = ORNAMENT_ART[id];
          return (
            <li key={id} className="l-shelf-item">
              <span className="l-shelf-art" style={{ aspectRatio: a.edge ? "3 / 1" : String(a.aspect) }}>
                <Art art={id} base={artBase} className={a.edge ? "l-art-tile" : ""} />
              </span>
              <span className="l-shelf-name">{a.name}</span>
            </li>
          );
        })}
      </ul>
      <button type="button" className="l-ghost" onClick={recolour}>
        Try {PALETTES[(p + 1) % PALETTES.length]!.name.toLowerCase()} colours
      </button>
      <p className="l-shelf-note" aria-live="polite">
        Showing {PALETTES[p]!.name.toLowerCase()} colours. Every layer of every ornament takes any colour you pick.
      </p>
    </div>
  );
}
