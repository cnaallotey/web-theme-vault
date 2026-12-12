import {
  BANNER_ALIGNS,
  BANNER_LAYOUTS,
  BANNER_PATTERNS,
  BANNER_POSITIONS,
  BANNER_SHADOWS,
  BORDER_STYLES,
  COUNTDOWN_ENDS,
  COUNTDOWN_STYLES,
  COUNTDOWN_UNITS,
  CONFIG_VERSION,
  DECORATIONS,
  DENSITIES,
  DEVICES,
  DIRECTIONS,
  ELEMENT_TARGETS,
  ENTRANCES,
  FILTERS,
  FONT_WEIGHTS,
  HOVER_EFFECTS,
  LIMITS,
  LINK_STYLES,
  PARTICLE_AREAS,
  PARTICLE_KINDS,
  PHONE_EFFECTS,
  POPUP_FREQUENCIES,
  POPUP_POSITIONS,
  POPUP_TRIGGERS,
  SHADOWS,
  SIZES,
  SPEEDS,
  TEXT_TRANSFORMS,
  UNDERLINES,
  UNIT_LABELS,
  WINDS,
  type Banner,
  type Campaign,
  type Countdown,
  type ElementRule,
  type ElementStyle,
  type Particles,
  type Popup,
  type Promo,
  type SiteConfig,
  type ThemeDocument,
} from "./schema";
import {
  ANCHORS,
  MATCHES,
  MOTION_SPEEDS,
  MOTIONS,
  ORNAMENT_ART_IDS,
  artLayerCount,
  isEdgeArt,
  ORNAMENT_LIMITS,
  ORNAMENT_TARGETS,
  SIZE_UNITS,
  isCustomSelector,
  type Ornament,
} from "./ornaments";
import { isFontRef } from "./fonts";
import { isUploadImageKey } from "./uploads";
import { campaignsOverlap, repeatLengthOk, REPEAT_MAX_DAYS } from "./schedule";
import { isValidSiteId } from "./site";

/**
 * Hand-written validation with no dependencies, so the embed script can bundle
 * it and still stay small. Every validator builds a fresh object holding only
 * known fields: unknown fields are dropped, never passed through.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };

export const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
export const isColor = (x: unknown): x is string => typeof x === "string" && HEX_COLOR.test(x);

// C0/C1 control characters and line/paragraph separators.
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
export const isText = (x: unknown, max: number): x is string =>
  typeof x === "string" && x.trim().length > 0 && x.length <= max && !CONTROL_CHARS.test(x);

/** Returns the normalised URL if it is an absolute http(s) URL without credentials, else null. */
export function safeHttpUrl(x: unknown): string | null {
  if (typeof x !== "string" || x.length > LIMITS.url) return null;
  let url: URL;
  try {
    url = new URL(x);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  return url.href;
}

const UTC_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z$/;
/** Parses an ISO 8601 UTC date (must end in Z). Rejects impossible dates like Feb 30. */
export function parseUtc(x: unknown): number | null {
  if (typeof x !== "string" || !UTC_DATE.test(x)) return null;
  const t = Date.parse(x);
  if (Number.isNaN(t)) return null;
  if (new Date(t).toISOString().slice(0, 16) !== x.slice(0, 16)) return null;
  return t;
}

// Lower-case path segments that each start with a letter or digit: no "..", no leading slash.
const ASSET_KEY = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\.(?:png|jpe?g|webp|gif|svg)$/;
export const isAssetKey = (x: unknown): x is string =>
  typeof x === "string" && x.length <= LIMITS.assetKey && ASSET_KEY.test(x);

const CAMPAIGN_ID = /^[A-Za-z0-9_-]{1,64}$/;
const FONT_MSG = "must be a listed font or one of your uploaded fonts";
const PICTURE_MSG = "must be one of your uploaded pictures";
const EXCLUDE_PATH = /^\/[A-Za-z0-9\-._~/%]*$/;
export const isExcludePath = (x: unknown): x is string =>
  typeof x === "string" && x.length <= LIMITS.excludePathLength && EXCLUDE_PATH.test(x);

const oneOf = <T extends string>(list: readonly T[], x: unknown): x is T =>
  typeof x === "string" && (list as readonly string[]).includes(x);

const intIn = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;

export class Errors {
  list: string[] = [];
  add(path: string, message: string): void {
    this.list.push(`${path}: ${message}`);
  }
}

/**
 * Copies optional fields that pass their check from `x` to `out`, and reports
 * the ones that do not. Each entry is [key, check, message].
 */
function optional(x: Record<string, unknown>, out: object, path: string, e: Errors, fields: [string, (v: unknown) => boolean, string][]): void {
  for (const [key, ok, message] of fields) {
    const v = x[key];
    if (v === undefined) continue;
    if (ok(v)) (out as Record<string, unknown>)[key] = Array.isArray(v) ? [...v] : v;
    else e.add(`${path}.${key}`, message);
  }
}

const listOf = (max: number, item: (v: unknown) => boolean) => (v: unknown) => Array.isArray(v) && v.length > 0 && v.length <= max && v.every(item);
const isBool = (v: unknown) => typeof v === "boolean";
const enumMsg = (list: readonly string[]) => `must be one of ${list.join(", ")}`;

const COLOR_MSG = "must be a hex colour like #c62828";
const STYLE_COLORS = ["background", "color", "borderColor", "hoverBackground", "hoverColor", "hoverBorderColor", "focusColor", "shadowColor", "decorationColor", "underlineColor"] as const;

function validateStyle(x: unknown, path: string, e: Errors): ElementStyle {
  const out: ElementStyle = {};
  if (!isObject(x)) {
    e.add(path, "must be an object");
    return out;
  }
  const whole = (max: number): [(v: unknown) => boolean, string] => [(v) => intIn(v, 0, max), `must be a whole number from 0 to ${max}`];
  const word = (list: readonly string[]): [(v: unknown) => boolean, string] => [(v) => oneOf(list, v), enumMsg(list)];
  optional(x, out, path, e, [
    ...STYLE_COLORS.map((k): [string, (v: unknown) => boolean, string] => [k, isColor, COLOR_MSG]),
    ["borderRadius", ...whole(LIMITS.borderRadius)],
    ["borderWidth", ...whole(LIMITS.borderWidth)],
    ["letterSpacing", ...whole(LIMITS.letterSpacing)],
    ["borderStyle", ...word(BORDER_STYLES)],
    ["shadow", ...word(SHADOWS)],
    ["fontWeight", ...word(FONT_WEIGHTS)],
    ["textTransform", ...word(TEXT_TRANSFORMS)],
    ["underline", ...word(UNDERLINES)],
    ["hover", ...word(HOVER_EFFECTS)],
    ["filter", ...word(FILTERS)],
    ["font", isFontRef, FONT_MSG],
  ]);
  return out;
}

function validateRules(x: unknown, path: string, e: Errors): ElementRule[] {
  if (!Array.isArray(x) || x.length > LIMITS.elementRules) {
    e.add(path, `must be a list of at most ${LIMITS.elementRules} rules`);
    return [];
  }
  const seen = new Set<string>();
  const out: ElementRule[] = [];
  x.forEach((r, i) => {
    const p = `${path}[${i}]`;
    if (!isObject(r)) return e.add(p, "must be an object");
    if (!oneOf(ELEMENT_TARGETS, r.target)) return e.add(`${p}.target`, `must be one of ${ELEMENT_TARGETS.join(", ")}`);
    const custom = r.target === "custom";
    if (custom && !isCustomSelector(r.selector)) {
      return e.add(`${p}.selector`, `must be one ID like #hero or classes like .promo-box, using letters, digits, - and _ (up to ${ORNAMENT_LIMITS.selector} characters)`);
    }
    // Custom rules are told apart by their selector; a selector given with a preset group is dropped.
    const key = custom ? `custom ${r.selector}` : r.target;
    if (seen.has(key)) return e.add(`${p}.target`, `${custom ? r.selector : r.target} is already styled by another rule`);
    seen.add(key);
    const rule: ElementRule = custom
      ? { target: r.target, selector: r.selector as string, style: validateStyle(r.style, `${p}.style`, e) }
      : { target: r.target, style: validateStyle(r.style, `${p}.style`, e) };
    if (r.decoration !== undefined) {
      if (oneOf(DECORATIONS, r.decoration)) rule.decoration = r.decoration;
      else e.add(`${p}.decoration`, `must be one of ${DECORATIONS.join(", ")}`);
    }
    if (Object.keys(rule.style).length === 0 && !rule.decoration) e.add(p, "changes nothing");
    out.push(rule);
  });
  return out;
}

function validateLink(link: unknown, path: string, e: Errors): Banner["link"] {
  const url = isObject(link) ? safeHttpUrl(link.url) : null;
  if (!isObject(link) || !url) e.add(`${path}.url`, "must be an absolute http or https URL");
  else if (!isText(link.label, LIMITS.linkLabel)) e.add(`${path}.label`, `must be 1 to ${LIMITS.linkLabel} characters`);
  else return { url, label: link.label as string };
}

const PROMO_CODE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
function validatePromo(x: unknown, path: string, e: Errors): Promo | undefined {
  if (!isObject(x) || typeof x.code !== "string" || x.code.length > LIMITS.promoCode || !PROMO_CODE.test(x.code)) {
    return void e.add(`${path}.code`, `must be 1 to ${LIMITS.promoCode} letters, digits, - or _`);
  }
  const out: Promo = { code: x.code };
  optional(x, out, path, e, [["label", (v) => isText(v, LIMITS.promoLabel), `must be 1 to ${LIMITS.promoLabel} characters of plain text`]]);
  return out;
}

function validateBanner(x: unknown, path: string, e: Errors): Banner | undefined {
  if (!isObject(x)) return void e.add(path, "must be an object");
  const checks: [boolean, string, string][] = [
    [isText(x.text, LIMITS.bannerText), "text", `must be 1 to ${LIMITS.bannerText} characters of plain text`],
    [oneOf(BANNER_POSITIONS, x.position), "position", "must be top or bottom"],
    [isColor(x.background), "background", "must be a hex colour"],
    [isColor(x.color), "color", "must be a hex colour"],
  ];
  for (const [ok, key, message] of checks) if (!ok) e.add(`${path}.${key}`, message);
  if (checks.some(([ok]) => !ok)) return undefined;
  const banner: Banner = {
    text: x.text as string,
    position: x.position as Banner["position"],
    background: x.background as string,
    color: x.color as string,
  };
  if (x.link !== undefined) {
    const link = validateLink(x.link, `${path}.link`, e);
    if (link) banner.link = link;
  }
  if (x.promo !== undefined) {
    const promo = validatePromo(x.promo, `${path}.promo`, e);
    if (promo) banner.promo = promo;
  }
  optional(x, banner, path, e, [
    ["icon", isAssetKey, "must be an artwork key like placeholder/christmas/star.svg"],
    ["messages", listOf(LIMITS.bannerMessages, (m) => isText(m, LIMITS.bannerText)), `must be 1 to ${LIMITS.bannerMessages} lines of plain text, each up to ${LIMITS.bannerText} characters`],
    ["size", (v) => oneOf(SIZES, v), enumMsg(SIZES)],
    ["align", (v) => oneOf(BANNER_ALIGNS, v), enumMsg(BANNER_ALIGNS)],
    ["background2", isColor, "must be a hex colour"],
    ["borderColor", isColor, "must be a hex colour"],
    ["scrolls", isBool, "must be true or false"],
    ["pattern", (v) => oneOf(BANNER_PATTERNS, v), enumMsg(BANNER_PATTERNS)],
    ["layout", (v) => oneOf(BANNER_LAYOUTS, v), enumMsg(BANNER_LAYOUTS)],
    ["shadow", (v) => oneOf(BANNER_SHADOWS, v), enumMsg(BANNER_SHADOWS)],
    ["entrance", (v) => oneOf(ENTRANCES, v), enumMsg(ENTRANCES)],
    ["ticker", isBool, "must be true or false"],
    ["messageSeconds", (v) => intIn(v, ...LIMITS.messageSeconds), `must be a whole number from ${LIMITS.messageSeconds.join(" to ")}`],
    ["delay", (v) => intIn(v, 0, LIMITS.bannerDelay), `must be a whole number from 0 to ${LIMITS.bannerDelay}`],
    ["devices", (v) => oneOf(DEVICES, v), enumMsg(DEVICES)],
    ["bold", isBool, "must be true or false"],
    ["linkStyle", (v) => oneOf(LINK_STYLES, v), enumMsg(LINK_STYLES)],
    ["linkBackground", isColor, "must be a hex colour"],
    ["linkColor", isColor, "must be a hex colour"],
    ["newTab", isBool, "must be true or false"],
    ["font", isFontRef, FONT_MSG],
  ]);
  if (banner.scrolls && banner.position !== "top") e.add(`${path}.scrolls`, "only a top banner can scroll away");
  return banner;
}

function validateCountdown(c: unknown, path: string, e: Errors): Countdown | undefined {
  if (!isObject(c) || parseUtc(c.target) === null) return void e.add(`${path}.target`, "must be a UTC date like 2026-12-25T00:00:00Z");
  if (!isText(c.label, LIMITS.countdownLabel)) return void e.add(`${path}.label`, `must be 1 to ${LIMITS.countdownLabel} characters`);
  const out: Countdown = { target: c.target as string, label: c.label as string };
  optional(c, out, path, e, [
    ["style", (v) => oneOf(COUNTDOWN_STYLES, v), enumMsg(COUNTDOWN_STYLES)],
    ["units", (v) => oneOf(COUNTDOWN_UNITS, v), enumMsg(COUNTDOWN_UNITS)],
    ["end", (v) => oneOf(COUNTDOWN_ENDS, v), enumMsg(COUNTDOWN_ENDS)],
    ["endText", (v) => isText(v, LIMITS.countdownLabel), `must be 1 to ${LIMITS.countdownLabel} characters of plain text`],
    ["unitLabels", (v) => oneOf(UNIT_LABELS, v), enumMsg(UNIT_LABELS)],
    ["boxBackground", isColor, "must be a hex colour"],
    ["boxColor", isColor, "must be a hex colour"],
  ]);
  if (out.end === "text" && c.endText === undefined) e.add(`${path}.endText`, "is needed to show text at zero");
  return out;
}

function validateParticles(p: unknown, path: string, e: Errors): Particles | undefined {
  if (!isObject(p) || !oneOf(PARTICLE_KINDS, p.kind)) return void e.add(`${path}.kind`, enumMsg(PARTICLE_KINDS));
  if (!oneOf(DENSITIES, p.density)) return void e.add(`${path}.density`, enumMsg(DENSITIES));
  const out: Particles = { kind: p.kind, density: p.density };
  const [lo, hi] = LIMITS.particleOpacity;
  optional(p, out, path, e, [
    ["color", isColor, "must be a hex colour"],
    ["colors", listOf(LIMITS.particleColors, isColor), `must be 1 to ${LIMITS.particleColors} hex colours`],
    ["size", (v) => oneOf(SIZES, v), enumMsg(SIZES)],
    ["speed", (v) => oneOf(SPEEDS, v), enumMsg(SPEEDS)],
    ["wind", (v) => oneOf(WINDS, v), enumMsg(WINDS)],
    ["opacity", (v) => intIn(v, lo, hi), `must be a whole number from ${lo} to ${hi}`],
    ["area", (v) => oneOf(PARTICLE_AREAS, v), enumMsg(PARTICLE_AREAS)],
    ["direction", (v) => oneOf(DIRECTIONS, v), enumMsg(DIRECTIONS)],
    ["stopAfter", (v) => intIn(v, 1, LIMITS.particleStop), `must be a whole number from 1 to ${LIMITS.particleStop}`],
    ["pointer", isBool, "must be true or false"],
    ["phones", (v) => oneOf(PHONE_EFFECTS, v), enumMsg(PHONE_EFFECTS)],
  ]);
  return out;
}

function validatePopup(x: unknown, path: string, e: Errors): Popup | undefined {
  if (!isObject(x)) return void e.add(path, "must be an object");
  const checks: [boolean, string, string][] = [
    [isText(x.title, LIMITS.popupTitle), "title", `must be 1 to ${LIMITS.popupTitle} characters of plain text`],
    [oneOf(POPUP_TRIGGERS, x.trigger), "trigger", enumMsg(POPUP_TRIGGERS)],
    [oneOf(POPUP_POSITIONS, x.position), "position", enumMsg(POPUP_POSITIONS)],
    [isColor(x.background), "background", "must be a hex colour"],
    [isColor(x.color), "color", "must be a hex colour"],
  ];
  for (const [ok, key, message] of checks) if (!ok) e.add(`${path}.${key}`, message);
  if (checks.some(([ok]) => !ok)) return undefined;
  const popup: Popup = {
    title: x.title as string,
    trigger: x.trigger as Popup["trigger"],
    position: x.position as Popup["position"],
    background: x.background as string,
    color: x.color as string,
  };
  if (x.link !== undefined) {
    const link = validateLink(x.link, `${path}.link`, e);
    if (link) popup.link = link;
  }
  if (x.promo !== undefined) {
    const promo = validatePromo(x.promo, `${path}.promo`, e);
    if (promo) popup.promo = promo;
  }
  const [slo, shi] = LIMITS.popupScroll;
  optional(x, popup, path, e, [
    ["text", (v) => isText(v, LIMITS.popupText), `must be 1 to ${LIMITS.popupText} characters of plain text`],
    ["newTab", isBool, "must be true or false"],
    ["icon", isAssetKey, "must be an artwork key like placeholder/christmas/star.svg"],
    ["delay", (v) => intIn(v, 0, LIMITS.popupDelay), `must be a whole number from 0 to ${LIMITS.popupDelay}`],
    ["scroll", (v) => intIn(v, slo, shi), `must be a whole number from ${slo} to ${shi}`],
    ["frequency", (v) => oneOf(POPUP_FREQUENCIES, v), enumMsg(POPUP_FREQUENCIES)],
    ["buttonBackground", isColor, "must be a hex colour"],
    ["buttonColor", isColor, "must be a hex colour"],
    ["overlay", isBool, "must be true or false"],
    ["size", (v) => oneOf(SIZES, v), enumMsg(SIZES)],
    ["pattern", (v) => oneOf(BANNER_PATTERNS, v), enumMsg(BANNER_PATTERNS)],
    ["font", isFontRef, FONT_MSG],
    ["devices", (v) => oneOf(DEVICES, v), enumMsg(DEVICES)],
  ]);
  return popup;
}

export function validateOrnaments(x: unknown, path: string, e: Errors): Ornament[] {
  const L = ORNAMENT_LIMITS;
  if (!Array.isArray(x) || x.length > L.perTheme) {
    e.add(path, `must be a list of at most ${L.perTheme} ornaments`);
    return [];
  }
  const out: Ornament[] = [];
  x.forEach((o, i) => {
    const p = `${path}[${i}]`;
    if (!isObject(o)) return e.add(p, "must be an object");
    if (!oneOf(ORNAMENT_ART_IDS, o.art)) return e.add(`${p}.art`, `must be one of ${ORNAMENT_ART_IDS.join(", ")}`);
    const layers = artLayerCount(o.art);
    const before = e.list.length;
    if (!oneOf(ORNAMENT_TARGETS, o.target)) e.add(`${p}.target`, `must be one of ${ORNAMENT_TARGETS.join(", ")}`);
    else if (o.target === "custom" && !isCustomSelector(o.selector)) {
      e.add(`${p}.selector`, `must be one ID like #hero-logo or classes like .add-to-cart, using letters, digits, - and _ (up to ${L.selector} characters)`);
    }
    const picture = o.art === "picture";
    if (picture && !isUploadImageKey(o.image)) e.add(`${p}.image`, PICTURE_MSG);
    if (!oneOf(ANCHORS, o.anchor)) e.add(`${p}.anchor`, `must be one of ${ANCHORS.join(", ")}`);
    else if (isEdgeArt(o.art) && o.anchor !== "top" && o.anchor !== "bottom") e.add(`${p}.anchor`, "this picture runs along an edge: use top or bottom");
    const unit = o.unit ?? "px";
    if (!oneOf(SIZE_UNITS, unit)) e.add(`${p}.unit`, "must be px or %");
    else {
      const [min, max] = unit === "px" ? L.sizePx : L.sizePercent;
      if (!intIn(o.size, min, max)) e.add(`${p}.size`, `must be a whole number from ${min} to ${max}`);
    }
    for (const key of ["offsetX", "offsetY"] as const) {
      if (o[key] !== undefined && !intIn(o[key], -L.offset, L.offset)) e.add(`${p}.${key}`, `must be a whole number from -${L.offset} to ${L.offset}`);
    }
    if (o.rotate !== undefined && !intIn(o.rotate, -L.rotate, L.rotate)) e.add(`${p}.rotate`, `must be a whole number from -${L.rotate} to ${L.rotate}`);
    if (o.colors !== undefined && (!Array.isArray(o.colors) || o.colors.length > layers || !o.colors.every(isColor))) {
      e.add(`${p}.colors`, `must be up to ${layers} hex colours, one per layer`);
    }
    if (o.motion !== undefined && !oneOf(MOTIONS, o.motion)) e.add(`${p}.motion`, `must be one of ${MOTIONS.join(", ")}`);
    if (o.match !== undefined && !oneOf(MATCHES, o.match)) e.add(`${p}.match`, "must be all or first");
    for (const key of ["hideOnMobile", "hideOnDesktop", "flip", "shadow"] as const) {
      if (o[key] !== undefined && typeof o[key] !== "boolean") e.add(`${p}.${key}`, "must be true or false");
    }
    if (o.speed !== undefined && !oneOf(MOTION_SPEEDS, o.speed)) e.add(`${p}.speed`, enumMsg(MOTION_SPEEDS));
    const [olo, ohi] = L.opacity;
    if (o.hideOnMobile === true && o.hideOnDesktop === true) e.add(`${p}.hideOnDesktop`, "hiding on phones and on larger screens would hide it everywhere");
    if (o.opacity !== undefined && !intIn(o.opacity, olo, ohi)) e.add(`${p}.opacity`, `must be a whole number from ${olo} to ${ohi}`);
    if (e.list.length > before) return;
    const orn: Ornament = { art: o.art, target: o.target as Ornament["target"], anchor: o.anchor as Ornament["anchor"], size: o.size as number };
    if (orn.target === "custom") orn.selector = o.selector as string;
    if (picture) orn.image = o.image as string;
    if (unit === "%") orn.unit = "%";
    if (o.offsetX) orn.offsetX = o.offsetX as number;
    if (o.offsetY) orn.offsetY = o.offsetY as number;
    if (o.rotate) orn.rotate = o.rotate as number;
    if (o.colors !== undefined && (o.colors as string[]).length) orn.colors = [...(o.colors as string[])];
    if (o.motion !== undefined && o.motion !== "none") orn.motion = o.motion as Ornament["motion"];
    if (o.match === "first") orn.match = "first";
    if (o.hideOnMobile === true) orn.hideOnMobile = true;
    if (o.hideOnDesktop === true) orn.hideOnDesktop = true;
    if (o.flip === true) orn.flip = true;
    if (o.shadow === true) orn.shadow = true;
    if (o.speed !== undefined && o.speed !== "medium") orn.speed = o.speed as Ornament["speed"];
    if (o.opacity !== undefined && o.opacity !== ohi) orn.opacity = o.opacity as number;
    out.push(orn);
  });
  return out;
}

/**
 * Checks a theme's ornaments: validateOrnaments in full, or ornamentList for
 * the embed script. Passed in, so a bundle that never names validateOrnaments
 * leaves it out (theme.js stays small).
 */
export type OrnamentCheck = (x: unknown, path: string, e: Errors) => Ornament[];

/**
 * The embed's check: a list of at most 8 objects, kept as they are. The
 * ornament engine checks each one in full with validateOrnaments before it
 * draws anything (packages/embed/src/ornaments/engine.ts), so no field is used
 * unchecked.
 */
export const ornamentList: OrnamentCheck = (x, path, e) => {
  if (Array.isArray(x) && x.length <= ORNAMENT_LIMITS.perTheme) return x.filter(isObject) as unknown as Ornament[];
  e.add(path, `must be a list of at most ${ORNAMENT_LIMITS.perTheme} ornaments`);
  return [];
};

export function validateTheme(x: unknown, path = "theme", e = new Errors()): ThemeDocument {
  return themeWith(x, path, e, validateOrnaments);
}

function themeWith(x: unknown, path: string, e: Errors, checkOrnaments: OrnamentCheck): ThemeDocument {
  const out: ThemeDocument = {};
  if (!isObject(x)) {
    e.add(path, "must be an object");
    return out;
  }
  if (x.accent !== undefined) {
    if (isColor(x.accent)) out.accent = x.accent;
    else e.add(`${path}.accent`, "must be a hex colour");
  }
  if (x.banner !== undefined) {
    const banner = validateBanner(x.banner, `${path}.banner`, e);
    if (banner) out.banner = banner;
  }
  if (x.countdown !== undefined) {
    const countdown = validateCountdown(x.countdown, `${path}.countdown`, e);
    if (countdown && x.banner === undefined) e.add(`${path}.countdown`, "needs a banner to show in");
    else if (countdown) out.countdown = countdown;
  }
  if (x.particles !== undefined) {
    const particles = validateParticles(x.particles, `${path}.particles`, e);
    if (particles?.area === "banner" && x.banner === undefined) e.add(`${path}.particles.area`, "banner needs a banner to fall in");
    else if (particles) out.particles = particles;
  }
  if (x.elements !== undefined) out.elements = validateRules(x.elements, `${path}.elements`, e);
  if (x.popup !== undefined) {
    const popup = validatePopup(x.popup, `${path}.popup`, e);
    if (popup) out.popup = popup;
  }
  if (x.ornaments !== undefined) {
    const list = checkOrnaments(x.ornaments, `${path}.ornaments`, e);
    if (list.length) out.ornaments = list;
  }
  if (x.logo !== undefined) {
    const l = x.logo;
    if (!isObject(l) || !isUploadImageKey(l.image)) e.add(`${path}.logo.image`, PICTURE_MSG);
    else if (l.selector !== undefined && !isCustomSelector(l.selector)) e.add(`${path}.logo.selector`, "must be one ID like #logo or classes like .site-logo");
    else out.logo = l.selector === undefined ? { image: l.image } : { image: l.image, selector: l.selector as string };
  }
  return out;
}

/** Validates one theme document on its own (built-in themes, the theme builder, campaign edits). */
export function checkTheme(x: unknown, path = "theme"): Result<ThemeDocument> {
  const e = new Errors();
  const value = validateTheme(x, path, e);
  return e.list.length ? { ok: false, errors: e.list } : { ok: true, value };
}

function validateCampaign(x: unknown, path: string, e: Errors, checkOrnaments: OrnamentCheck): Campaign | undefined {
  if (!isObject(x)) return void e.add(path, "must be an object");
  const id = typeof x.id === "string" && CAMPAIGN_ID.test(x.id) ? x.id : void e.add(`${path}.id`, "must be 1 to 64 letters, digits, - or _");
  const start = parseUtc(x.startsAt);
  const end = parseUtc(x.endsAt);
  if (start === null) e.add(`${path}.startsAt`, "must be a UTC date like 2026-12-01T00:00:00Z");
  if (end === null) e.add(`${path}.endsAt`, "must be a UTC date like 2026-12-27T00:00:00Z");
  if (start !== null && end !== null && end <= start) e.add(`${path}.endsAt`, "must be after startsAt");
  const repeat = x.repeat;
  if (repeat !== undefined && repeat !== "yearly") e.add(`${path}.repeat`, "must be yearly");
  else if (repeat && start !== null && end !== null && !repeatLengthOk(start, end)) e.add(`${path}.repeat`, `a yearly campaign runs at most ${REPEAT_MAX_DAYS} days`);
  const theme = themeWith(x.theme, `${path}.theme`, e, checkOrnaments);
  if (!id || start === null || end === null) return undefined;
  return { id, startsAt: x.startsAt as string, endsAt: x.endsAt as string, ...(repeat === "yearly" ? { repeat } : {}), theme };
}

/** Validates a whole published config. Any error rejects all of it. */
export function validateSiteConfig(x: unknown): Result<SiteConfig> {
  return validateSiteConfigWith(x, validateOrnaments);
}

/** validateSiteConfig with another ornament check: the embed passes ornamentList. */
export function validateSiteConfigWith(x: unknown, checkOrnaments: OrnamentCheck): Result<SiteConfig> {
  const e = new Errors();
  if (!isObject(x)) return { ok: false, errors: ["config: must be an object"] };
  if (x.v !== CONFIG_VERSION) e.add("v", `must be ${CONFIG_VERSION}`);
  if (!isValidSiteId(x.siteId)) e.add("siteId", "must be 8 to 64 letters, digits, - or _");

  let excludePaths: string[] | undefined;
  if (x.excludePaths !== undefined) {
    const list = x.excludePaths;
    if (
      !Array.isArray(list) ||
      list.length > LIMITS.excludePaths ||
      !list.every(isExcludePath)
    ) {
      e.add("excludePaths", `must be up to ${LIMITS.excludePaths} paths starting with /`);
    } else excludePaths = list as string[];
  }

  const campaigns: Campaign[] = [];
  if (!Array.isArray(x.campaigns) || x.campaigns.length > LIMITS.campaigns) {
    e.add("campaigns", `must be a list of at most ${LIMITS.campaigns} campaigns`);
  } else {
    x.campaigns.forEach((c, i) => {
      const campaign = validateCampaign(c, `campaigns[${i}]`, e, checkOrnaments);
      if (campaign) campaigns.push(campaign);
    });
    campaigns.forEach((a, i) => {
      for (const b of campaigns.slice(i + 1)) if (campaignsOverlap(a, b)) e.add("campaigns", `${b.id} overlaps ${a.id}`);
    });
    if (new Set(campaigns.map((c) => c.id)).size !== campaigns.length) e.add("campaigns", "ids must be unique");
  }

  if (e.list.length) return { ok: false, errors: e.list };
  return {
    ok: true,
    value: { v: CONFIG_VERSION, siteId: x.siteId as string, ...(excludePaths ? { excludePaths } : {}), campaigns },
  };
}
