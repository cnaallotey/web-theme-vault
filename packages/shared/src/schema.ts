/**
 * Published site config: the only thing the App Worker and the Delivery Worker share.
 *
 * Themes are data, never code. Every value here is either free text (always
 * rendered with textContent), an http(s) URL, a hex colour, a number in a fixed
 * range, or one of a fixed list of words. That is what makes it safe to turn a
 * theme into CSS on someone else's site.
 */

import type { Ornament } from "./ornaments";

export const CONFIG_VERSION = 1 as const;

export const ELEMENT_TARGETS = ["buttons", "links", "headings", "header", "footer", "background"] as const;
export type ElementTarget = (typeof ELEMENT_TARGETS)[number];

export const DECORATIONS = ["snowcap", "candy-stripe", "sparkle", "confetti"] as const;
export type Decoration = (typeof DECORATIONS)[number];

export const PARTICLE_KINDS = ["snow", "confetti", "sparkle"] as const;
export type ParticleKind = (typeof PARTICLE_KINDS)[number];

export const DENSITIES = ["low", "medium", "high"] as const;
export type Density = (typeof DENSITIES)[number];

export const BORDER_STYLES = ["solid", "dashed", "dotted", "double", "none"] as const;
export type BorderStyle = (typeof BORDER_STYLES)[number];

export const SHADOWS = ["none", "soft", "glow"] as const;
export type Shadow = (typeof SHADOWS)[number];

export const BANNER_POSITIONS = ["top", "bottom"] as const;
export type BannerPosition = (typeof BANNER_POSITIONS)[number];

export const SIZES = ["small", "medium", "large"] as const;
export type Size = (typeof SIZES)[number];

export const BANNER_ALIGNS = ["center", "left"] as const;
export type BannerAlign = (typeof BANNER_ALIGNS)[number];

export const COUNTDOWN_STYLES = ["plain", "boxes"] as const;
export type CountdownStyle = (typeof COUNTDOWN_STYLES)[number];

/** The smallest unit the countdown shows. */
export const COUNTDOWN_UNITS = ["seconds", "minutes", "hours", "days"] as const;
export type CountdownUnit = (typeof COUNTDOWN_UNITS)[number];

/** What the countdown does at zero: disappear, show `endText`, or take the banner away with it. */
export const COUNTDOWN_ENDS = ["hide", "text", "banner"] as const;
export type CountdownEnd = (typeof COUNTDOWN_ENDS)[number];

export const SPEEDS = ["slow", "medium", "fast"] as const;
export type Speed = (typeof SPEEDS)[number];

export const WINDS = ["none", "left", "right"] as const;
export type Wind = (typeof WINDS)[number];

/** Where the effect falls: the whole window, the top of it, or only inside the banner. */
export const PARTICLE_AREAS = ["page", "top", "banner"] as const;
export type ParticleArea = (typeof PARTICLE_AREAS)[number];

export const LIMITS = {
  bannerText: 200,
  /** Extra banner messages that take turns with the main text. */
  bannerMessages: 2,
  particleColors: 3,
  /** Effect opacity, in percent. */
  particleOpacity: [20, 100],
  linkLabel: 40,
  countdownLabel: 60,
  url: 2048,
  assetKey: 200,
  borderRadius: 48,
  borderWidth: 8,
  elementRules: 12,
  campaigns: 10,
  excludePaths: 20,
  excludePathLength: 100,
} as const;

/** `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`. Nothing else is accepted. */
export type Color = string;

/** ISO 8601 in UTC, e.g. `2026-12-25T00:00:00Z`. */
export type UtcDate = string;

export interface ElementStyle {
  background?: Color;
  color?: Color;
  borderColor?: Color;
  hoverBackground?: Color;
  hoverColor?: Color;
  /** Pixels, 0 to 48. */
  borderRadius?: number;
  /** Pixels, 0 to 8. */
  borderWidth?: number;
  borderStyle?: BorderStyle;
  shadow?: Shadow;
}

export interface ElementRule {
  target: ElementTarget;
  style: ElementStyle;
  decoration?: Decoration;
}

export interface BannerLink {
  /** http or https only. */
  url: string;
  label: string;
}

export interface Banner {
  /** Plain text. Never parsed as HTML. */
  text: string;
  position: BannerPosition;
  background: Color;
  color: Color;
  link?: BannerLink;
  /** R2 key served from `/v1/assets/:key`. */
  icon?: string;
  /** Up to two more lines of plain text that take turns with `text`. */
  messages?: string[];
  /** Text size and height. Medium when left out. */
  size?: Size;
  align?: BannerAlign;
  /** A second colour: the background becomes a gradient from `background` to this. */
  background2?: Color;
  /** A thin line on the edge facing the page. */
  borderColor?: Color;
  /** Top banners only: sit at the top of the page and scroll away, instead of staying pinned. */
  scrolls?: boolean;
}

export interface Countdown {
  target: UtcDate;
  label: string;
  style?: CountdownStyle;
  /** Smallest unit shown, rounded up so it never reads zero early. Seconds when left out. */
  units?: CountdownUnit;
  /** Hide when left out. */
  end?: CountdownEnd;
  /** Required when `end` is "text". Plain text. */
  endText?: string;
}

export interface Particles {
  kind: ParticleKind;
  density: Density;
  color?: Color;
  /** Up to three colours, mixed at random. Wins over `color`. */
  colors?: Color[];
  size?: Size;
  speed?: Speed;
  wind?: Wind;
  /** 20 to 100. */
  opacity?: number;
  /** "banner" needs a banner. Page when left out. */
  area?: ParticleArea;
}

export interface ThemeDocument {
  /** Exposed to the site as the CSS variable `--theme-accent`. */
  accent?: Color;
  banner?: Banner;
  /** Shown inside the banner, so it needs one. */
  countdown?: Countdown;
  particles?: Particles;
  elements?: ElementRule[];
  /** Pictures attached to parts of the site (see ornaments.ts). At most 8. */
  ornaments?: Ornament[];
}

export interface Campaign {
  id: string;
  /** Inclusive. */
  startsAt: UtcDate;
  /** Exclusive. */
  endsAt: UtcDate;
  theme: ThemeDocument;
}

export interface SiteConfig {
  v: typeof CONFIG_VERSION;
  siteId: string;
  /** Extra path prefixes where nothing runs, on top of the default checkout paths. */
  excludePaths?: string[];
  /** Never overlapping. */
  campaigns: Campaign[];
}

/** What `GET /v1/config/:siteId` returns: the stored config plus the server's clock. */
export interface DeliveredConfig {
  now: UtcDate;
  config: SiteConfig;
}
