/**
 * Ornaments: small pictures attached to parts of the site, such as snow piled
 * on buttons or a Santa hat on the logo.
 *
 * Art comes only from the built-in library below. Each picture is one or more
 * single-colour SVG layers drawn as CSS masks, so a theme can recolour every
 * layer without any SVG markup ever being inserted into the page.
 */
import { HOLIDAY_ART } from "./holiday-art";

/**
 * Parts of the site an ornament can attach to. Found by the embed script's own
 * selectors, except "custom": an ID or class the owner names in `selector`.
 */
export const ORNAMENT_TARGETS = [
  "buttons",
  "primary-button",
  "logo",
  "headings",
  "main-heading",
  "product-cards",
  "product-images",
  "header",
  "nav",
  "footer",
  "cart",
  "prices",
  "custom",
] as const;
export type OrnamentTarget = (typeof ORNAMENT_TARGETS)[number];

/** Where on the target the ornament sits. */
export const ANCHORS = ["top-left", "top", "top-right", "right", "bottom-right", "bottom", "bottom-left", "left"] as const;
export type Anchor = (typeof ANCHORS)[number];

export const MOTIONS = ["none", "sway", "twinkle", "bounce", "spin", "pulse", "wiggle", "float"] as const;
export type Motion = (typeof MOTIONS)[number];

export const MOTION_SPEEDS = ["slow", "medium", "fast"] as const;
export type MotionSpeed = (typeof MOTION_SPEEDS)[number];

/** Every matching element, or only the first visible one. */
export const MATCHES = ["all", "first"] as const;
export type Match = (typeof MATCHES)[number];

export const SIZE_UNITS = ["px", "%"] as const;
export type SizeUnit = (typeof SIZE_UNITS)[number];

export const ORNAMENT_LIMITS = {
  perTheme: 8,
  /** px: the ornament's width (its height for edge art). */
  sizePx: [8, 240],
  /** %: of the target's width (of its height for edge art). */
  sizePercent: [5, 200],
  offset: 100,
  rotate: 180,
  /** Drawn on one page at most, all ornaments together. */
  instancesPerPage: 40,
  instancesPerOrnament: 24,
  /** Percent. */
  opacity: [20, 100],
  /** Characters in a custom selector. */
  selector: 100,
} as const;

/**
 * A custom target: one ID (#hero-logo) or one or more classes on the same
 * element (.add-to-cart.primary). Letters, digits, - and _ only, so nothing
 * but a plain ID or class lookup ever reaches the visitor's page.
 */
const CUSTOM_SELECTOR = /^(?:#-?[A-Za-z_][A-Za-z0-9_-]*|(?:\.-?[A-Za-z_][A-Za-z0-9_-]*)+)$/;
export const isCustomSelector = (x: unknown): x is string => typeof x === "string" && x.length <= ORNAMENT_LIMITS.selector && CUSTOM_SELECTOR.test(x);

export interface ArtLayer {
  name: string;
  /** Default colour, `#rrggbb`. */
  color: string;
}

export interface OrnamentArt {
  name: string;
  /** In drawing order, bottom first. File `art/<id>/<index + 1>.svg`. */
  layers: ArtLayer[];
  /** Width divided by height. */
  aspect: number;
  /**
   * Edge art runs along the whole top or bottom edge of the target, repeating
   * sideways (snow, icicles, lights). Only the top and bottom anchors allowed.
   */
  edge?: boolean;
  /** How far the art overlaps into the target, as a share of its own size (0 to 1). */
  sink: number;
  defaults: { target: OrnamentTarget; anchor: Anchor; size: number; unit: SizeUnit; rotate?: number; motion?: Motion };
}

/**
 * Every picture's layer count, negative for edge art. The validator (and so
 * the main script) needs only this, not the names, colours and placement in
 * ORNAMENT_ART, which only the editor and the ornament engine load.
 */
export const ART_SHAPES = {
  "snow-pile": -4,
  icicles: -4,
  "string-lights": -6,
  "santa-hat": 4,
  holly: 4,
  bow: 4,
  star: 3,
  "party-hat": 5,
  firework: 4,
  "sale-tag": 4,
  snowflake: 2,
  bauble: 5,
  "candy-cane": 4,
  "gift-box": 5,
  snowman: 6,
  antlers: 3,
  gingerbread: 3,
  balloon: 4,
  clock: 4,
  bunting: -4,
  garland: -3,
  "shopping-bag": 5,
  "price-burst": 3,
  // Holidays, added Dec 7 (holiday-art.ts).
  heart: 3,
  rose: 3,
  pumpkin: 4,
  bat: 3,
  ghost: 4,
  "spider-web": 3,
  "witch-hat": 4,
  egg: 4,
  "bunny-ears": 4,
  tulip: 3,
  crescent: 3,
  lantern: 4,
  "ghana-flag": 5,
  kente: -4,
  "cocoa-pod": 4,
  necktie: 3,
  // The owner's own uploaded picture, drawn as it is: no layers to recolour (Dec 7).
  picture: 0,
} as const;

export type OrnamentArtId = keyof typeof ART_SHAPES;
export const ORNAMENT_ART_IDS = Object.keys(ART_SHAPES) as OrnamentArtId[];
export const artLayerCount = (id: OrnamentArtId): number => Math.abs(ART_SHAPES[id]);
export const isEdgeArt = (id: OrnamentArtId): boolean => ART_SHAPES[id] < 0;

// Object.assign marked pure, not a spread, so bundles that never use the table (theme.js) can drop it.
export const ORNAMENT_ART: Record<OrnamentArtId, OrnamentArt> = /* @__PURE__ */ Object.assign({
  "snow-pile": {
    name: "Snow pile",
    layers: [
      // Peeks out above the snow as an outline, so white snow shows on white pages.
      { name: "Outline and shade", color: "#bfdbfe" },
      { name: "Snow", color: "#ffffff" },
      { name: "Shade", color: "#dbeafe" },
      { name: "Sparkle", color: "#93c5fd" },
    ],
    aspect: 4,
    edge: true,
    sink: 0.4,
    defaults: { target: "buttons", anchor: "top", size: 16, unit: "px" },
  },
  icicles: {
    name: "Icicles",
    layers: [
      { name: "Ice", color: "#bae6fd" },
      { name: "Snow edge", color: "#ffffff" },
      { name: "Ice shade", color: "#7dd3fc" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 2,
    edge: true,
    sink: 0.05,
    defaults: { target: "header", anchor: "bottom", size: 18, unit: "px" },
  },
  "string-lights": {
    name: "String lights",
    layers: [
      { name: "Wire", color: "#1f2937" },
      { name: "Red bulbs", color: "#ef4444" },
      { name: "Gold bulbs", color: "#facc15" },
      { name: "Green bulbs", color: "#22c55e" },
      { name: "Sockets", color: "#4b5563" },
      { name: "Glints", color: "#ffffff" },
    ],
    aspect: 2.5,
    edge: true,
    sink: 0.1,
    defaults: { target: "header", anchor: "bottom", size: 20, unit: "px", motion: "twinkle" },
  },
  "santa-hat": {
    name: "Santa hat",
    layers: [
      { name: "Hat", color: "#dc2626" },
      { name: "Fur", color: "#ffffff" },
      { name: "Highlight", color: "#f87171" },
      { name: "Fur shade", color: "#dbe4f0" },
    ],
    aspect: 1.2,
    sink: 0.3,
    defaults: { target: "logo", anchor: "top-left", size: 32, unit: "px", rotate: -20 },
  },
  holly: {
    name: "Holly",
    layers: [
      { name: "Leaves", color: "#15803d" },
      { name: "Berries", color: "#dc2626" },
      { name: "Veins", color: "#0f5a2a" },
      { name: "Berry shine", color: "#ffffff" },
    ],
    aspect: 1.3,
    sink: 0.2,
    defaults: { target: "main-heading", anchor: "top-right", size: 36, unit: "px" },
  },
  bow: {
    name: "Gift bow",
    layers: [
      { name: "Ribbon", color: "#dc2626" },
      { name: "Knot", color: "#991b1b" },
      { name: "Loop shade", color: "#b91c1c" },
      { name: "Shine", color: "#fca5a5" },
    ],
    aspect: 1.4,
    sink: 0.4,
    defaults: { target: "product-cards", anchor: "top", size: 44, unit: "px" },
  },
  star: {
    name: "Star",
    layers: [
      { name: "Star", color: "#facc15" },
      { name: "Bevel", color: "#eab308" },
      { name: "Glint", color: "#ffffff" },
    ],
    aspect: 1,
    sink: 0,
    defaults: { target: "primary-button", anchor: "top-right", size: 22, unit: "px", motion: "twinkle" },
  },
  "party-hat": {
    name: "Party hat",
    layers: [
      { name: "Hat", color: "#7c3aed" },
      { name: "Stripes", color: "#facc15" },
      { name: "Pom-pom", color: "#f472b6" },
      { name: "Shade", color: "#5b21b6" },
      { name: "Confetti", color: "#ffffff" },
    ],
    aspect: 0.8,
    sink: 0.25,
    defaults: { target: "logo", anchor: "top-left", size: 26, unit: "px", rotate: -15 },
  },
  firework: {
    name: "Firework",
    layers: [
      { name: "Burst", color: "#f2c14e" },
      { name: "Sparks", color: "#ffffff" },
      { name: "Tips", color: "#fb923c" },
      { name: "Core", color: "#fff7d6" },
    ],
    aspect: 1,
    sink: 0,
    defaults: { target: "main-heading", anchor: "top-right", size: 48, unit: "px", motion: "twinkle" },
  },
  "sale-tag": {
    name: "Sale tag",
    layers: [
      { name: "Tag", color: "#facc15" },
      { name: "Mark", color: "#111111" },
      { name: "String", color: "#7c5a3a" },
      { name: "Stitching", color: "#a16207" },
    ],
    aspect: 1.4,
    sink: 0.3,
    defaults: { target: "product-cards", anchor: "top-right", size: 48, unit: "px", rotate: 12 },
  },
  snowflake: {
    name: "Snowflake",
    layers: [
      { name: "Flake", color: "#60a5fa" },
      { name: "Centre", color: "#e0f2fe" },
    ],
    aspect: 1,
    sink: 0,
    defaults: { target: "main-heading", anchor: "top-left", size: 30, unit: "px", motion: "twinkle" },
  },
  bauble: {
    name: "Bauble",
    layers: [
      { name: "Ball", color: "#dc2626" },
      { name: "Cap and loop", color: "#d4a017" },
      { name: "Band", color: "#facc15" },
      { name: "Band pattern", color: "#ffffff" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 0.8,
    sink: 0.1,
    defaults: { target: "header", anchor: "bottom-right", size: 28, unit: "px", motion: "sway" },
  },
  "candy-cane": {
    name: "Candy cane",
    layers: [
      { name: "Outline", color: "#991b1b" },
      { name: "Cane", color: "#ffffff" },
      { name: "Stripes", color: "#dc2626" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 0.8,
    sink: 0.2,
    defaults: { target: "buttons", anchor: "right", size: 22, unit: "px", rotate: 12 },
  },
  "gift-box": {
    name: "Gift box",
    layers: [
      { name: "Box", color: "#16a34a" },
      { name: "Box shade", color: "#15803d" },
      { name: "Lid", color: "#22c55e" },
      { name: "Ribbon", color: "#facc15" },
      { name: "Bow", color: "#f59e0b" },
    ],
    aspect: 1,
    sink: 0.25,
    defaults: { target: "product-cards", anchor: "bottom-right", size: 40, unit: "px", rotate: -8 },
  },
  snowman: {
    name: "Snowman",
    layers: [
      { name: "Outline", color: "#bfdbfe" },
      { name: "Snow", color: "#ffffff" },
      { name: "Hat", color: "#1f2937" },
      { name: "Scarf", color: "#dc2626" },
      { name: "Eyes and buttons", color: "#1f2937" },
      { name: "Nose", color: "#f97316" },
    ],
    aspect: 0.8,
    sink: 0.08,
    defaults: { target: "footer", anchor: "top-left", size: 44, unit: "px" },
  },
  antlers: {
    name: "Reindeer antlers",
    layers: [
      { name: "Antlers", color: "#92400e" },
      { name: "Headband", color: "#dc2626" },
      { name: "Bells", color: "#facc15" },
    ],
    aspect: 1.75,
    sink: 0.3,
    defaults: { target: "logo", anchor: "top", size: 56, unit: "px" },
  },
  gingerbread: {
    name: "Gingerbread",
    layers: [
      { name: "Cookie", color: "#b45309" },
      { name: "Icing", color: "#ffffff" },
      { name: "Buttons", color: "#dc2626" },
    ],
    aspect: 0.8,
    sink: 0.2,
    defaults: { target: "product-cards", anchor: "bottom-left", size: 40, unit: "px", rotate: -10 },
  },
  balloon: {
    name: "Balloon",
    layers: [
      { name: "Balloon", color: "#ec4899" },
      { name: "String", color: "#334155" },
      { name: "Knot", color: "#be185d" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 0.7,
    sink: 0,
    defaults: { target: "logo", anchor: "top-right", size: 28, unit: "px", motion: "sway" },
  },
  clock: {
    name: "Midnight clock",
    layers: [
      { name: "Body", color: "#d4a017" },
      { name: "Face", color: "#fffbeb" },
      { name: "Hands and marks", color: "#0f172a" },
      { name: "Shine", color: "#ffffff" },
    ],
    aspect: 1,
    sink: 0.1,
    defaults: { target: "main-heading", anchor: "top-right", size: 40, unit: "px", rotate: 10, motion: "bounce" },
  },
  bunting: {
    name: "Bunting",
    layers: [
      { name: "String", color: "#334155" },
      { name: "Flags one", color: "#ef4444" },
      { name: "Flags two", color: "#facc15" },
      { name: "Flags three", color: "#3b82f6" },
    ],
    aspect: 3,
    edge: true,
    sink: 0.05,
    defaults: { target: "header", anchor: "bottom", size: 24, unit: "px", motion: "sway" },
  },
  garland: {
    name: "Pine garland",
    layers: [
      { name: "Pine", color: "#166534" },
      { name: "Needle tips", color: "#4ade80" },
      { name: "Berries", color: "#dc2626" },
    ],
    aspect: 3,
    edge: true,
    sink: 0.15,
    defaults: { target: "header", anchor: "bottom", size: 24, unit: "px" },
  },
  "shopping-bag": {
    name: "Shopping bag",
    layers: [
      { name: "Bag", color: "#e11d48" },
      { name: "Handles", color: "#111827" },
      { name: "Fold shade", color: "#9f1239" },
      { name: "Label", color: "#ffffff" },
      { name: "Mark", color: "#e11d48" },
    ],
    aspect: 0.9,
    sink: 0.2,
    defaults: { target: "product-cards", anchor: "top-left", size: 40, unit: "px", rotate: -8 },
  },
  "price-burst": {
    name: "Price burst",
    layers: [
      { name: "Burst", color: "#ef4444" },
      { name: "Ring", color: "#ffffff" },
      { name: "Mark", color: "#ffffff" },
    ],
    aspect: 1,
    sink: 0.2,
    defaults: { target: "primary-button", anchor: "top-right", size: 40, unit: "px", rotate: 12, motion: "bounce" },
  },
} satisfies Record<string, OrnamentArt>, HOLIDAY_ART, {
  // The owner's own uploaded picture (Dec 7): no layers to recolour, drawn from Ornament.image.
  picture: {
    name: "Your own picture",
    layers: [],
    aspect: 1,
    sink: 0,
    defaults: { target: "logo", anchor: "top-right", size: 48, unit: "px" },
  },
} satisfies Record<string, OrnamentArt>);

/** Path of one art layer, relative to the delivery origin. */
export const artLayerPath = (art: OrnamentArtId, index: number) => `/art/${art}/${index + 1}.svg`;

export interface Ornament {
  art: OrnamentArtId;
  target: OrnamentTarget;
  /** Required when `target` is "custom", and only then: see isCustomSelector. */
  selector?: string;
  anchor: Anchor;
  size: number;
  /** Defaults to px. */
  unit?: SizeUnit;
  /** Pixels, -100 to 100. */
  offsetX?: number;
  offsetY?: number;
  /** Degrees, -180 to 180. */
  rotate?: number;
  /** One per art layer, in layer order. Missing ones use the art's colours. */
  colors?: string[];
  motion?: Motion;
  /** Defaults to all. */
  match?: Match;
  /** Hidden on screens narrower than 640px. */
  hideOnMobile?: boolean;
  /** Hidden on screens 640px and wider. */
  hideOnDesktop?: boolean;
  /** Medium when left out. */
  speed?: MotionSpeed;
  /** Mirrored left to right. */
  flip?: boolean;
  /** 20 to 100. */
  opacity?: number;
  /** A soft drop shadow under the picture. */
  shadow?: boolean;
  /** Required when `art` is "picture", and only then: an uploaded picture, see isUploadImageKey. */
  image?: string;
}

/** A new ornament with the art's own placement. */
export function defaultOrnament(art: OrnamentArtId, target?: OrnamentTarget): Ornament {
  const a: OrnamentArt = ORNAMENT_ART[art];
  const d = a.defaults;
  const o: Ornament = { art, target: target ?? d.target, anchor: d.anchor, size: d.size, unit: d.unit };
  if (d.rotate) o.rotate = d.rotate;
  if (d.motion) o.motion = d.motion;
  return o;
}

/** Anchors an art may use. */
export const anchorsFor = (art: OrnamentArtId): readonly Anchor[] =>
  isEdgeArt(art) ? (["top", "bottom"] as const) : ANCHORS;
