import { ORNAMENT_ART, type Anchor, type Ornament, type OrnamentArt } from "@theme/shared";

/** A target's box in the coordinates of the layer the ornament is drawn in. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Placement extends Box {
  /** CSS transform-origin: the point the ornament hangs from, so rotation and sway look natural. */
  origin: string;
}

const ORIGIN: Record<Anchor, string> = {
  top: "50% 100%",
  bottom: "50% 0",
  left: "100% 50%",
  right: "0 50%",
  "top-left": "50% 50%",
  "top-right": "50% 50%",
  "bottom-left": "50% 50%",
  "bottom-right": "50% 50%",
};

/**
 * Where one ornament goes on one target. Pure, so it is tested directly.
 *
 * Edge art spans the target's top or bottom edge (inset by half the corner
 * radius so it follows rounded buttons); its size is its height. Other art
 * keeps its proportions; its size is its width. `sink` pulls the art into the
 * target so a hat sits on the logo rather than floating above it.
 */
export function placeOrnament(t: Box, o: Ornament, radius = 0): Placement {
  const art: OrnamentArt = ORNAMENT_ART[o.art];
  const pct = o.unit === "%";
  let w: number;
  let h: number;
  let x: number;
  let y: number;

  if (art.edge) {
    // Browsers draw a radius no bigger than half the box; computed styles may say 9999px.
    const inset = Math.min(radius, t.height / 2, t.width / 4) / 2;
    h = pct ? (t.height * o.size) / 100 : o.size;
    w = Math.max(0, t.width - 2 * inset);
    x = t.left + inset;
    y = o.anchor === "bottom" ? t.top + t.height - art.sink * h : t.top - h + art.sink * h;
  } else {
    w = pct ? (t.width * o.size) / 100 : o.size;
    h = w / art.aspect;
    const midX = t.left + (t.width - w) / 2;
    const midY = t.top + (t.height - h) / 2;
    const s = art.sink;
    switch (o.anchor) {
      case "top":
        [x, y] = [midX, t.top - h + s * h];
        break;
      case "bottom":
        [x, y] = [midX, t.top + t.height - s * h];
        break;
      case "left":
        [x, y] = [t.left - w + s * w, midY];
        break;
      case "right":
        [x, y] = [t.left + t.width - s * w, midY];
        break;
      default: {
        // Corners: centred on the corner, pulled inwards by `sink`.
        const right = o.anchor.endsWith("right");
        const bottom = o.anchor.startsWith("bottom");
        const cx = right ? t.left + t.width - (s * w) / 2 : t.left + (s * w) / 2;
        const cy = bottom ? t.top + t.height - (s * h) / 2 : t.top + (s * h) / 2;
        [x, y] = [cx - w / 2, cy - h / 2];
      }
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    left: round(x + (o.offsetX ?? 0)),
    top: round(y + (o.offsetY ?? 0)),
    width: round(w),
    height: round(h),
    origin: ORIGIN[o.anchor],
  };
}
