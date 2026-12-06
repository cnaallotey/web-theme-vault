/**
 * Ornaments: small pictures attached to parts of the site, such as snow piled
 * on buttons or a Santa hat on the logo.
 *
 * Art comes only from the built-in library below. Each picture is one or more
 * single-colour SVG layers drawn as CSS masks, so a theme can recolour every
 * layer without any SVG markup ever being inserted into the page.
 */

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
  "footer",
  "custom",
] as const;
export type OrnamentTarget = (typeof ORNAMENT_TARGETS)[number];

/** Where on the target the ornament sits. */
export const ANCHORS = ["top-left", "top", "top-right", "right", "bottom-right", "bottom", "bottom-left", "left"] as const;
export type Anchor = (typeof ANCHORS)[number];

export const MOTIONS = ["none", "sway", "twinkle", "bounce"] as const;
export type Motion = (typeof MOTIONS)[number];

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

export const ORNAMENT_ART = {
  "snow-pile": {
    name: "Snow pile",
    layers: [
      // Peeks out above the snow as an outline, so white snow shows on white pages.
      { name: "Outline and shade", color: "#bfdbfe" },
      { name: "Snow", color: "#ffffff" },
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
    ],
    aspect: 1.4,
    sink: 0.4,
    defaults: { target: "product-cards", anchor: "top", size: 44, unit: "px" },
  },
  star: {
    name: "Star",
    layers: [{ name: "Star", color: "#facc15" }],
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
    ],
    aspect: 1.4,
    sink: 0.3,
    defaults: { target: "product-cards", anchor: "top-right", size: 48, unit: "px", rotate: 12 },
  },
} as const satisfies Record<string, OrnamentArt>;

export type OrnamentArtId = keyof typeof ORNAMENT_ART;
export const ORNAMENT_ART_IDS = Object.keys(ORNAMENT_ART) as OrnamentArtId[];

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
  (ORNAMENT_ART[art] as OrnamentArt).edge ? (["top", "bottom"] as const) : ANCHORS;
