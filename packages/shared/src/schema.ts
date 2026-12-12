/**
 * Published site config: the only thing the App Worker and the Delivery Worker share.
 *
 * Themes are data, never code. Every value here is either free text (always
 * rendered with textContent), an http(s) URL, a hex colour, a number in a fixed
 * range, or one of a fixed list of words. That is what makes it safe to turn a
 * theme into CSS on someone else's site.
 */

import type { FontRef } from "./fonts";
import type { Ornament } from "./ornaments";
import type { Repeat } from "./schedule";

export const CONFIG_VERSION = 1 as const;

export const ELEMENT_TARGETS = [
  "buttons",
  "links",
  "headings",
  "header",
  "nav",
  "footer",
  "background",
  "inputs",
  "images",
  "prices",
  "cards",
  "selection",
  // An element the owner names by ID or class, typed or picked on their site (changed Dec 7).
  "custom",
] as const;
export type ElementTarget = (typeof ELEMENT_TARGETS)[number];

export const DECORATIONS = ["snowcap", "candy-stripe", "sparkle", "confetti", "polka", "gingham", "zigzag", "glitter", "ribbon", "frost"] as const;
export type Decoration = (typeof DECORATIONS)[number];

export const PARTICLE_KINDS = ["snow", "confetti", "sparkle", "flakes", "stars", "hearts", "streamers", "balloons", "bubbles", "fireworks", "petals", "leaves", "bats"] as const;
export type ParticleKind = (typeof PARTICLE_KINDS)[number];

export const DENSITIES = ["low", "medium", "high"] as const;
export type Density = (typeof DENSITIES)[number];

export const BORDER_STYLES = ["solid", "dashed", "dotted", "double", "none"] as const;
export type BorderStyle = (typeof BORDER_STYLES)[number];

export const SHADOWS = ["none", "soft", "glow", "hard", "lifted", "inset"] as const;
export type Shadow = (typeof SHADOWS)[number];

export const BANNER_POSITIONS = ["top", "bottom"] as const;
export type BannerPosition = (typeof BANNER_POSITIONS)[number];

export const SIZES = ["small", "medium", "large"] as const;
export type Size = (typeof SIZES)[number];

export const BANNER_ALIGNS = ["center", "left"] as const;
export type BannerAlign = (typeof BANNER_ALIGNS)[number];

/** A light pattern laid over the banner's background. */
export const BANNER_PATTERNS = ["none", "stripes", "dots", "snow", "checks", "zigzag"] as const;
export type BannerPattern = (typeof BANNER_PATTERNS)[number];

/** Full width, or a rounded card floating just off the edge. */
export const BANNER_LAYOUTS = ["full", "floating"] as const;
export type BannerLayout = (typeof BANNER_LAYOUTS)[number];

export const BANNER_SHADOWS = ["none", "soft", "strong"] as const;
export type BannerShadow = (typeof BANNER_SHADOWS)[number];

/** How the banner arrives. Never animated for reduced motion. */
export const ENTRANCES = ["none", "slide", "fade"] as const;
export type Entrance = (typeof ENTRANCES)[number];

/** Screens to show on; phones are narrower than 640px. */
export const DEVICES = ["all", "desktop", "mobile"] as const;
export type Devices = (typeof DEVICES)[number];

export const LINK_STYLES = ["text", "button"] as const;
export type LinkStyle = (typeof LINK_STYLES)[number];

export const COUNTDOWN_STYLES = ["plain", "boxes"] as const;
export type CountdownStyle = (typeof COUNTDOWN_STYLES)[number];

/** "3d 4h" or "3 days 4 hours". */
export const UNIT_LABELS = ["short", "long"] as const;
export type UnitLabels = (typeof UNIT_LABELS)[number];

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

/** Which way particles travel. Balloons and bubbles rise unless set. */
export const DIRECTIONS = ["down", "up"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** The effect on phones: the same, half as many particles, or none. */
export const PHONE_EFFECTS = ["same", "fewer", "off"] as const;
export type PhoneEffect = (typeof PHONE_EFFECTS)[number];

export const FONT_WEIGHTS = ["normal", "bold"] as const;
export type FontWeight = (typeof FONT_WEIGHTS)[number];

export const TEXT_TRANSFORMS = ["none", "uppercase", "lowercase", "capitalize"] as const;
export type TextTransform = (typeof TEXT_TRANSFORMS)[number];

export const UNDERLINES = ["none", "solid", "dotted", "dashed", "wavy", "double"] as const;
export type Underline = (typeof UNDERLINES)[number];

/** What happens on hover. Transforms never change layout and are off for reduced motion. */
export const HOVER_EFFECTS = ["none", "lift", "grow", "glow", "tilt"] as const;
export type HoverEffect = (typeof HOVER_EFFECTS)[number];

/** What opens the popup: time on the page, scrolling down, or the pointer heading out of the window. */
export const POPUP_TRIGGERS = ["time", "scroll", "exit"] as const;
export type PopupTrigger = (typeof POPUP_TRIGGERS)[number];

/** How often a visitor sees the popup: once ever, once a visit, or on every page. */
export const POPUP_FREQUENCIES = ["once", "session", "always"] as const;
export type PopupFrequency = (typeof POPUP_FREQUENCIES)[number];

export const POPUP_POSITIONS = ["center", "bottom-left", "bottom-right", "bottom"] as const;
export type PopupPosition = (typeof POPUP_POSITIONS)[number];

/** Colour filters for images. */
export const FILTERS = ["none", "warm", "cool", "grayscale", "sepia", "vivid", "frosty"] as const;
export type Filter = (typeof FILTERS)[number];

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
  /** Seconds before an effect stops sending new particles; 0 never stops. */
  particleStop: 300,
  /** Seconds each banner message stays. */
  messageSeconds: [3, 20],
  /** Seconds before the banner appears. */
  bannerDelay: 60,
  letterSpacing: 8,
  popupTitle: 80,
  popupText: 300,
  /** Seconds. */
  popupDelay: 120,
  /** Percent of the page scrolled. */
  popupScroll: [10, 90],
  promoCode: 32,
  promoLabel: 40,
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
  hoverBorderColor?: Color;
  /** Outline for keyboard focus. */
  focusColor?: Color;
  /** Colour of the soft, hard and lifted shadows. Black when left out. */
  shadowColor?: Color;
  /** Colour of the decoration pattern. Each decoration has its own when left out. */
  decorationColor?: Color;
  underlineColor?: Color;
  /** Pixels, 0 to 48. */
  borderRadius?: number;
  /** Pixels, 0 to 8. */
  borderWidth?: number;
  borderStyle?: BorderStyle;
  shadow?: Shadow;
  fontWeight?: FontWeight;
  textTransform?: TextTransform;
  /** Pixels, 0 to 8. */
  letterSpacing?: number;
  underline?: Underline;
  hover?: HoverEffect;
  filter?: Filter;
  font?: FontRef;
}

export interface ElementRule {
  target: ElementTarget;
  /** Required when `target` is "custom", and only then: one ID or classes, see isCustomSelector. */
  selector?: string;
  style: ElementStyle;
  decoration?: Decoration;
}

/**
 * A discount code visitors can copy with one click. Shown as typed: the
 * platform does not create or check codes; they come from the shop itself.
 */
export interface Promo {
  /** Letters, digits, - and _, up to 32. */
  code: string;
  /** Shown before the code, like "Use code". Plain text. */
  label?: string;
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
  pattern?: BannerPattern;
  layout?: BannerLayout;
  /** Soft when left out. */
  shadow?: BannerShadow;
  entrance?: Entrance;
  /** The text runs across the banner like a news ticker (still for reduced motion). */
  ticker?: boolean;
  /** 3 to 20. Six when left out. */
  messageSeconds?: number;
  /** Seconds to wait before showing, 0 to 60. */
  delay?: number;
  devices?: Devices;
  bold?: boolean;
  linkStyle?: LinkStyle;
  /** The button's colours, when `linkStyle` is "button". */
  linkBackground?: Color;
  linkColor?: Color;
  /** Opens the link in a new tab. */
  newTab?: boolean;
  promo?: Promo;
  font?: FontRef;
}

export interface Popup {
  /** Plain text. */
  title: string;
  /** Plain text. */
  text?: string;
  link?: BannerLink;
  newTab?: boolean;
  promo?: Promo;
  /** R2 key served from `/v1/assets/:key`, like the banner icon. */
  icon?: string;
  trigger: PopupTrigger;
  /**
   * Seconds, 0 to 120: for "time" (5 when left out), and for "exit" on touch
   * screens, which have no pointer to leave with (20 when left out).
   */
  delay?: number;
  /** Percent of the page, 10 to 90, for "scroll". 50 when left out. */
  scroll?: number;
  /** Once when left out. */
  frequency?: PopupFrequency;
  position: PopupPosition;
  background: Color;
  color: Color;
  buttonBackground?: Color;
  buttonColor?: Color;
  /** Dims the page behind a centred popup. */
  overlay?: boolean;
  size?: Size;
  pattern?: BannerPattern;
  font?: FontRef;
  devices?: Devices;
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
  unitLabels?: UnitLabels;
  /** The boxes' colours, for the "boxes" style. */
  boxBackground?: Color;
  boxColor?: Color;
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
  direction?: Direction;
  /** Seconds, 1 to 300: then no new particles, and the rest finish their fall. */
  stopAfter?: number;
  /** Particles drift away from the visitor's pointer. */
  pointer?: boolean;
  phones?: PhoneEffect;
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
  popup?: Popup;
  /** The site's logo swapped for an uploaded picture while the campaign runs (changed Dec 7). */
  logo?: LogoSwap;
}

export interface LogoSwap {
  /** An uploaded picture, see isUploadImageKey. */
  image: string;
  /** The logo's ID or class, see isCustomSelector. Found automatically when left out. */
  selector?: string;
}

export interface Campaign {
  id: string;
  /** Inclusive. */
  startsAt: UtcDate;
  /** Exclusive. */
  endsAt: UtcDate;
  /** Comes back every year on the same dates (see schedule.ts). Runs at most REPEAT_MAX_DAYS. */
  repeat?: Repeat;
  theme: ThemeDocument;
}

export interface SiteConfig {
  v: typeof CONFIG_VERSION;
  siteId: string;
  /** Extra path prefixes where nothing runs, on top of the default checkout paths. */
  excludePaths?: string[];
  /** Never overlapping, counting every year of yearly campaigns. */
  campaigns: Campaign[];
}

/** What `GET /v1/config/:siteId` returns: the stored config plus the server's clock. */
export interface DeliveredConfig {
  now: UtcDate;
  config: SiteConfig;
}
