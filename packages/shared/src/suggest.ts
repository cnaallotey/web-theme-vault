import { applyContrastFix, themeContrastIssues } from "./contrast";
import { FONT_IDS, type FontId } from "./fonts";
import { isHolidayKey, type HolidayKey } from "./holidays";
import { anchorsFor, defaultOrnament, ORNAMENT_ART_IDS, ORNAMENT_TARGETS, type Anchor, type Ornament, type OrnamentArtId, type OrnamentTarget } from "./ornaments";
import { foundPart, outlineNames, type OutlinePartId, type PageOutline } from "./outline";
import {
  BANNER_LAYOUTS,
  BANNER_POSITIONS,
  DECORATIONS,
  FONT_WEIGHTS,
  HOVER_EFFECTS,
  LIMITS,
  SHADOWS,
  TEXT_TRANSFORMS,
  UNDERLINES,
  type BannerLayout,
  type BannerPosition,
  type Decoration,
  type ElementRule,
  type ElementStyle,
  type ElementTarget,
  type FontWeight,
  type HoverEffect,
  type Shadow,
  type TextTransform,
  type ThemeDocument,
  type Underline,
} from "./schema";
import { checkTheme } from "./validate";

/**
 * Theme suggestions (Dec 12): what a suggestion holds, the check every
 * suggestion goes through before anyone sees it, and how it is applied to the
 * theme being edited.
 *
 * A suggestion is deliberately smaller than a theme: colours, fonts, a few
 * site element styles and ornaments. Text, links, dates, the popup's trigger
 * and the effect's kind stay as the owner set them.
 */

/** Site element groups a suggestion may style. "cards" are product cards; "custom" is a name from the scan. */
export const SUGGEST_ELEMENT_TARGETS = ["buttons", "links", "headings", "header", "nav", "footer", "prices", "cards", "inputs", "custom"] as const satisfies readonly ElementTarget[];
export type SuggestElementTarget = (typeof SUGGEST_ELEMENT_TARGETS)[number];

/** Ornament pictures a suggestion may use: every built-in one, not the owner's own pictures. */
export const SUGGEST_ART_IDS = ORNAMENT_ART_IDS.filter((a) => a !== "picture");

export const SUGGEST_LIMITS = {
  /** Raised from 4 on Dec 14, so a suggestion can style buttons, links, cards and more together. */
  elements: 8,
  ornaments: 4,
  effectColors: 3,
  /** Characters in each reason. */
  why: 160,
  summary: 300,
} as const;

export interface SuggestedElement {
  target: SuggestElementTarget;
  /** For "custom" only: a name the scan found. */
  name: string | null;
  background: string | null;
  color: string | null;
  borderColor: string | null;
  /** Corner rounding in pixels, 0 to 48. */
  radius: number | null;
  decoration: Decoration | null;
  hover: HoverEffect | null;
  /** Since Dec 14: border width in pixels (0 to 8), shadow, weight, capitals, underline and hover colours. */
  borderWidth: number | null;
  shadow: Shadow | null;
  fontWeight: FontWeight | null;
  textTransform: TextTransform | null;
  underline: Underline | null;
  hoverBackground: string | null;
  hoverColor: string | null;
  why: string;
}

export interface SuggestedOrnament {
  art: OrnamentArtId;
  target: OrnamentTarget;
  /** For "custom" only: a name the scan found. */
  name: string | null;
  anchor: Anchor;
  why: string;
}

export interface Suggestion {
  /** One or two sentences on the idea, shown first. */
  summary: string;
  /**
   * The coming holiday the suggestion is styled for (Dec 13), one of the site's
   * marked holidays sent with the request; null when none was sent or none fits.
   */
  holiday: { key: HolidayKey; why: string } | null;
  accent: string;
  /** Used for the banner and the popup, when the theme has them. */
  banner: {
    position: BannerPosition;
    layout: BannerLayout;
    background: string;
    color: string;
    buttonBackground: string;
    buttonColor: string;
    font: FontId | null;
    why: string;
  };
  elements: SuggestedElement[];
  ornaments: SuggestedOrnament[];
  /** Colours for the theme's effect, when it has one. */
  effectColors: string[];
}

const HEX6 = /^#[0-9a-f]{6}$/;
/** `#RRGGBB` in any case, kept lower case. Short and transparent forms are not accepted. */
const hex = (x: unknown): string | null => (typeof x === "string" && HEX6.test(x.toLowerCase()) ? x.toLowerCase() : null);
const oneOf = <T extends string>(list: readonly T[], x: unknown): T | null => ((list as readonly unknown[]).includes(x) ? (x as T) : null);
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** Plain text on one line: control characters removed, spaces collapsed, cut to `max`. */
export function plainLine(x: unknown, max: number): string {
  if (typeof x !== "string") return "";
  // eslint-disable-next-line no-control-regex -- control characters are what this removes.
  // Control characters out; \s also covers line and paragraph separators.
  const s = x.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Each element group in plain words, for the list of changes. */
const ELEMENT_WORDS: Record<SuggestElementTarget, string> = {
  buttons: "buttons",
  links: "links",
  headings: "headings",
  header: "the header",
  nav: "the menu",
  footer: "the footer",
  prices: "prices",
  cards: "product cards",
  inputs: "form fields",
  custom: "a named element",
};

/** Where a preset target is found in the outline. Links and form fields are scanned since Dec 14. */
const ELEMENT_PART: Partial<Record<SuggestElementTarget, OutlinePartId>> = {
  buttons: "buttons",
  headings: "headings",
  header: "header",
  nav: "nav",
  footer: "footer",
  prices: "prices",
  cards: "product-cards",
  links: "links",
  inputs: "inputs",
};
const ORNAMENT_PART: Partial<Record<OrnamentTarget, OutlinePartId>> = {
  buttons: "buttons",
  "primary-button": "primary-button",
  logo: "logo",
  headings: "headings",
  "main-heading": "main-heading",
  "product-cards": "product-cards",
  "product-images": "product-images",
  header: "header",
  nav: "nav",
  footer: "footer",
  cart: "cart",
  prices: "prices",
};

function readElement(x: unknown, outline: PageOutline, names: Set<string>): SuggestedElement | null {
  const e = obj(x);
  const target = e && oneOf(SUGGEST_ELEMENT_TARGETS, e.target);
  if (!e || !target) return null;
  let name: string | null = null;
  if (target === "custom") {
    if (typeof e.name !== "string" || !names.has(e.name)) return null;
    name = e.name;
  } else {
    const part = ELEMENT_PART[target];
    if (part && !foundPart(outline, part)) return null;
  }
  const px = (x: unknown, max: number) => (typeof x === "number" && Number.isFinite(x) ? Math.round(Math.min(max, Math.max(0, x))) : null);
  const radius = px(e.radius, LIMITS.borderRadius);
  const out: SuggestedElement = {
    target,
    name,
    background: hex(e.background),
    color: hex(e.color),
    borderColor: hex(e.borderColor),
    radius,
    decoration: oneOf(DECORATIONS, e.decoration),
    hover: oneOf(HOVER_EFFECTS, e.hover),
    borderWidth: px(e.borderWidth, LIMITS.borderWidth),
    shadow: oneOf(SHADOWS, e.shadow),
    fontWeight: oneOf(FONT_WEIGHTS, e.fontWeight),
    textTransform: oneOf(TEXT_TRANSFORMS, e.textTransform),
    underline: oneOf(UNDERLINES, e.underline),
    hoverBackground: hex(e.hoverBackground),
    hoverColor: hex(e.hoverColor),
    why: plainLine(e.why, SUGGEST_LIMITS.why),
  };
  const styled =
    out.background ||
    out.color ||
    out.borderColor ||
    out.radius !== null ||
    out.decoration ||
    out.hover ||
    out.borderWidth !== null ||
    out.shadow ||
    out.fontWeight ||
    out.textTransform ||
    out.underline ||
    out.hoverBackground ||
    out.hoverColor;
  return styled ? out : null;
}

function readOrnament(x: unknown, outline: PageOutline, names: Set<string>): SuggestedOrnament | null {
  const o = obj(x);
  const art = o && oneOf(SUGGEST_ART_IDS, o.art);
  const target = o && oneOf(ORNAMENT_TARGETS, o.target);
  if (!o || !art || !target) return null;
  let name: string | null = null;
  if (target === "custom") {
    if (typeof o.name !== "string" || !names.has(o.name)) return null;
    name = o.name;
  } else if (!foundPart(outline, ORNAMENT_PART[target]!)) return null;
  const anchors = anchorsFor(art);
  const anchor = oneOf(anchors, o.anchor) ?? defaultOrnament(art).anchor;
  return { art, target, name, anchor: anchors.includes(anchor) ? anchor : anchors[0]!, why: plainLine(o.why, SUGGEST_LIMITS.why) };
}

/**
 * Checks a suggestion against the outline it was made for. Unknown values are
 * dropped; names the scan did not find, and targets it found nothing for, are
 * dropped with what used them. Null when the core colours are missing.
 */
/** `holidays`: the site's coming holidays sent with the request; any other holiday is dropped. */
export function sanitizeSuggestion(x: unknown, outline: PageOutline, holidays: readonly HolidayKey[] = []): Suggestion | null {
  const s = obj(x);
  const b = obj(s?.banner);
  const accent = hex(s?.accent);
  if (!s || !b || !accent) return null;
  const background = hex(b.background);
  const color = hex(b.color);
  if (!background || !color) return null;
  const names = outlineNames(outline);
  const elements = (Array.isArray(s.elements) ? s.elements : [])
    .map((e) => readElement(e, outline, names))
    .filter((e): e is SuggestedElement => e !== null)
    .filter((e, i, all) => all.findIndex((f) => f.target === e.target && f.name === e.name) === i)
    .slice(0, SUGGEST_LIMITS.elements);
  const ornaments = (Array.isArray(s.ornaments) ? s.ornaments : [])
    .map((o) => readOrnament(o, outline, names))
    .filter((o): o is SuggestedOrnament => o !== null)
    .slice(0, SUGGEST_LIMITS.ornaments);
  const effectColors = Array.isArray(s.effectColors) ? [...new Set(s.effectColors.map(hex).filter((c): c is string => c !== null))].slice(0, SUGGEST_LIMITS.effectColors) : [];
  const h = obj(s.holiday);
  const holiday = h && isHolidayKey(h.key) && holidays.includes(h.key) ? { key: h.key, why: plainLine(h.why, SUGGEST_LIMITS.why) } : null;
  return {
    summary: plainLine(s.summary, SUGGEST_LIMITS.summary),
    holiday,
    accent,
    banner: {
      position: oneOf(BANNER_POSITIONS, b.position) ?? "top",
      layout: oneOf(BANNER_LAYOUTS, b.layout) ?? "full",
      background,
      color,
      buttonBackground: hex(b.buttonBackground) ?? color,
      buttonColor: hex(b.buttonColor) ?? background,
      font: oneOf(FONT_IDS, b.font),
      why: plainLine(b.why, SUGGEST_LIMITS.why),
    },
    elements,
    ornaments,
    effectColors,
  };
}

function toRule(e: SuggestedElement): ElementRule {
  const style: ElementStyle = {};
  if (e.background) style.background = e.background;
  if (e.color) style.color = e.color;
  if (e.borderColor) {
    style.borderColor = e.borderColor;
    style.borderWidth = e.borderWidth || 2;
    style.borderStyle = "solid";
  } else if (e.borderWidth === 0) {
    style.borderWidth = 0;
    style.borderStyle = "none";
  }
  if (e.radius !== null) style.borderRadius = e.radius;
  if (e.hover) style.hover = e.hover;
  if (e.shadow) style.shadow = e.shadow;
  if (e.fontWeight) style.fontWeight = e.fontWeight;
  if (e.textTransform) style.textTransform = e.textTransform;
  if (e.underline) style.underline = e.underline;
  if (e.hoverBackground) style.hoverBackground = e.hoverBackground;
  if (e.hoverColor) style.hoverColor = e.hoverColor;
  const rule: ElementRule = { target: e.target, style };
  if (e.target === "custom" && e.name) rule.selector = e.name;
  if (e.decoration) rule.decoration = e.decoration;
  return rule;
}

function toOrnament(o: SuggestedOrnament): Ornament {
  const out = defaultOrnament(o.art, o.target);
  out.anchor = o.anchor;
  if (o.target === "custom" && o.name) out.selector = o.name;
  return out;
}

/** Applies readability fixes until none are left (each fix removes its issue). */
function fixContrast(doc: ThemeDocument): ThemeDocument {
  let out = doc;
  for (let i = 0; i < 40; i++) {
    const issue = themeContrastIssues(out)[0];
    if (!issue) break;
    out = applyContrastFix(out, issue);
  }
  return out;
}

export interface AppliedSuggestion {
  doc: ThemeDocument;
  /** What changed, in plain words, for the owner to read before keeping it. */
  changes: string[];
}

/**
 * The theme with a suggestion applied: accent, banner and popup colours and
 * font, the banner's position, site elements and ornaments (replacing the
 * theme's own when the suggestion has some), and the effect's colours.
 * Readability fixes are applied after. Null if the result is not a valid theme.
 */
export function applySuggestion(doc: ThemeDocument, s: Suggestion): AppliedSuggestion | null {
  const next: ThemeDocument = { ...doc, accent: s.accent };
  const changes = [`Accent colour set to ${s.accent}.`];
  const b = s.banner;
  if (doc.banner) {
    const banner = { ...doc.banner, position: b.position, layout: b.layout, background: b.background, color: b.color, linkBackground: b.buttonBackground, linkColor: b.buttonColor };
    delete banner.background2;
    if (b.font) banner.font = b.font;
    next.banner = banner;
    changes.push(`Banner moved to the ${b.position}${b.layout === "floating" ? " as a floating card" : ""}, with new colours${b.font ? " and font" : ""}.`);
  }
  if (doc.popup) {
    next.popup = { ...doc.popup, background: b.background, color: b.color, buttonBackground: b.buttonBackground, buttonColor: b.buttonColor, ...(b.font ? { font: b.font } : {}) };
    changes.push("Popup given the banner's colours.");
  }
  if (s.elements.length) {
    next.elements = s.elements.map(toRule);
    const parts = [...new Set(s.elements.map((e) => (e.target === "custom" && e.name ? e.name : ELEMENT_WORDS[e.target])))];
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
    changes.push(`Styles for ${list} ${doc.elements?.length ? "replace the theme's own site element styles" : "added"}.`);
  }
  if (s.ornaments.length) {
    next.ornaments = s.ornaments.map(toOrnament);
    changes.push(`${s.ornaments.length === 1 ? "1 ornament" : `${s.ornaments.length} ornaments`} ${doc.ornaments?.length ? "replace the theme's own" : "added"}.`);
  }
  if (doc.particles && s.effectColors.length) {
    const particles = { ...doc.particles, colors: s.effectColors };
    delete particles.color;
    next.particles = particles;
    changes.push("Effect colours changed.");
  }
  const fixed = fixContrast(next);
  if (fixed !== next) changes.push("Some text colours were changed so they stay easy to read.");
  const check = checkTheme(fixed);
  return check.ok ? { doc: check.value, changes } : null;
}
