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

export const LIMITS = {
  bannerText: 200,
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
}

export interface Countdown {
  target: UtcDate;
  label: string;
}

export interface Particles {
  kind: ParticleKind;
  density: Density;
  color?: Color;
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
