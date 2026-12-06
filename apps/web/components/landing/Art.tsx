import { ORNAMENT_ART, artLayerPath, type OrnamentArt, type OrnamentArtId } from "@theme/shared";
import type { CSSProperties } from "react";

/**
 * One ornament picture drawn the way sites draw it: each art layer is a
 * coloured box masked by that layer's SVG, served from the delivery host.
 */
export function Art({
  art,
  base,
  colors,
  className = "",
  style,
}: {
  art: OrnamentArtId;
  base: string;
  colors?: string[];
  className?: string;
  style?: CSSProperties;
}) {
  const a: OrnamentArt = ORNAMENT_ART[art];
  return (
    <span aria-hidden className={`l-art ${a.edge ? "l-art-edge" : ""} ${className}`} style={style} data-art={art}>
      {a.layers.map((l, i) => {
        const url = `url("${base}${artLayerPath(art, i)}")`;
        return <span key={i} className="l-art-layer" data-layer={i} style={{ background: colors?.[i] ?? l.color, maskImage: url, WebkitMaskImage: url }} />;
      })}
    </span>
  );
}
