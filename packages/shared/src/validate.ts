import {
  BANNER_POSITIONS,
  BORDER_STYLES,
  CONFIG_VERSION,
  DECORATIONS,
  DENSITIES,
  ELEMENT_TARGETS,
  LIMITS,
  PARTICLE_KINDS,
  SHADOWS,
  type Banner,
  type Campaign,
  type ElementRule,
  type ElementStyle,
  type SiteConfig,
  type ThemeDocument,
} from "./schema";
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
const EXCLUDE_PATH = /^\/[A-Za-z0-9\-._~/%]*$/;
export const isExcludePath = (x: unknown): x is string =>
  typeof x === "string" && x.length <= LIMITS.excludePathLength && EXCLUDE_PATH.test(x);

const oneOf = <T extends string>(list: readonly T[], x: unknown): x is T =>
  typeof x === "string" && (list as readonly string[]).includes(x);

const intIn = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;

class Errors {
  list: string[] = [];
  add(path: string, message: string): void {
    this.list.push(`${path}: ${message}`);
  }
}

function validateStyle(x: unknown, path: string, e: Errors): ElementStyle {
  const out: ElementStyle = {};
  if (!isObject(x)) {
    e.add(path, "must be an object");
    return out;
  }
  for (const key of ["background", "color", "borderColor", "hoverBackground", "hoverColor"] as const) {
    if (x[key] === undefined) continue;
    if (isColor(x[key])) out[key] = x[key];
    else e.add(`${path}.${key}`, "must be a hex colour like #c62828");
  }
  if (x.borderRadius !== undefined) {
    if (intIn(x.borderRadius, 0, LIMITS.borderRadius)) out.borderRadius = x.borderRadius;
    else e.add(`${path}.borderRadius`, `must be a whole number from 0 to ${LIMITS.borderRadius}`);
  }
  if (x.borderWidth !== undefined) {
    if (intIn(x.borderWidth, 0, LIMITS.borderWidth)) out.borderWidth = x.borderWidth;
    else e.add(`${path}.borderWidth`, `must be a whole number from 0 to ${LIMITS.borderWidth}`);
  }
  if (x.borderStyle !== undefined) {
    if (oneOf(BORDER_STYLES, x.borderStyle)) out.borderStyle = x.borderStyle;
    else e.add(`${path}.borderStyle`, `must be one of ${BORDER_STYLES.join(", ")}`);
  }
  if (x.shadow !== undefined) {
    if (oneOf(SHADOWS, x.shadow)) out.shadow = x.shadow;
    else e.add(`${path}.shadow`, `must be one of ${SHADOWS.join(", ")}`);
  }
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
    if (seen.has(r.target)) return e.add(`${p}.target`, `${r.target} is already styled by another rule`);
    seen.add(r.target);
    const rule: ElementRule = { target: r.target, style: validateStyle(r.style, `${p}.style`, e) };
    if (r.decoration !== undefined) {
      if (oneOf(DECORATIONS, r.decoration)) rule.decoration = r.decoration;
      else e.add(`${p}.decoration`, `must be one of ${DECORATIONS.join(", ")}`);
    }
    if (Object.keys(rule.style).length === 0 && !rule.decoration) e.add(p, "changes nothing");
    out.push(rule);
  });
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
    const link = x.link;
    const url = isObject(link) ? safeHttpUrl(link.url) : null;
    if (!isObject(link) || !url) e.add(`${path}.link.url`, "must be an absolute http or https URL");
    else if (!isText(link.label, LIMITS.linkLabel)) e.add(`${path}.link.label`, `must be 1 to ${LIMITS.linkLabel} characters`);
    else banner.link = { url, label: link.label as string };
  }
  if (x.icon !== undefined) {
    if (isAssetKey(x.icon)) banner.icon = x.icon;
    else e.add(`${path}.icon`, "must be an artwork key like placeholder/christmas/star.svg");
  }
  return banner;
}

export function validateTheme(x: unknown, path = "theme", e = new Errors()): ThemeDocument {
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
    const c = x.countdown;
    if (!isObject(c) || parseUtc(c.target) === null) e.add(`${path}.countdown.target`, "must be a UTC date like 2026-12-25T00:00:00Z");
    else if (!isText(c.label, LIMITS.countdownLabel)) e.add(`${path}.countdown.label`, `must be 1 to ${LIMITS.countdownLabel} characters`);
    else if (x.banner === undefined) e.add(`${path}.countdown`, "needs a banner to show in");
    else out.countdown = { target: c.target as string, label: c.label as string };
  }
  if (x.particles !== undefined) {
    const p = x.particles;
    if (!isObject(p) || !oneOf(PARTICLE_KINDS, p.kind)) e.add(`${path}.particles.kind`, `must be one of ${PARTICLE_KINDS.join(", ")}`);
    else if (!oneOf(DENSITIES, p.density)) e.add(`${path}.particles.density`, `must be one of ${DENSITIES.join(", ")}`);
    else if (p.color !== undefined && !isColor(p.color)) e.add(`${path}.particles.color`, "must be a hex colour");
    else out.particles = { kind: p.kind, density: p.density, ...(p.color ? { color: p.color as string } : {}) };
  }
  if (x.elements !== undefined) out.elements = validateRules(x.elements, `${path}.elements`, e);
  return out;
}

/** Validates one theme document on its own (built-in themes, the theme builder, campaign edits). */
export function checkTheme(x: unknown, path = "theme"): Result<ThemeDocument> {
  const e = new Errors();
  const value = validateTheme(x, path, e);
  return e.list.length ? { ok: false, errors: e.list } : { ok: true, value };
}

function validateCampaign(x: unknown, path: string, e: Errors): Campaign | undefined {
  if (!isObject(x)) return void e.add(path, "must be an object");
  const id = typeof x.id === "string" && CAMPAIGN_ID.test(x.id) ? x.id : void e.add(`${path}.id`, "must be 1 to 64 letters, digits, - or _");
  const start = parseUtc(x.startsAt);
  const end = parseUtc(x.endsAt);
  if (start === null) e.add(`${path}.startsAt`, "must be a UTC date like 2026-12-01T00:00:00Z");
  if (end === null) e.add(`${path}.endsAt`, "must be a UTC date like 2026-12-27T00:00:00Z");
  if (start !== null && end !== null && end <= start) e.add(`${path}.endsAt`, "must be after startsAt");
  const theme = validateTheme(x.theme, `${path}.theme`, e);
  if (!id || start === null || end === null) return undefined;
  return { id, startsAt: x.startsAt as string, endsAt: x.endsAt as string, theme };
}

/** Validates a whole published config. Any error rejects all of it. */
export function validateSiteConfig(x: unknown): Result<SiteConfig> {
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
      const campaign = validateCampaign(c, `campaigns[${i}]`, e);
      if (campaign) campaigns.push(campaign);
    });
    const sorted = [...campaigns].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    for (let i = 1; i < sorted.length; i++) {
      if (Date.parse(sorted[i]!.startsAt) < Date.parse(sorted[i - 1]!.endsAt)) {
        e.add("campaigns", `${sorted[i]!.id} overlaps ${sorted[i - 1]!.id}`);
      }
    }
    if (new Set(campaigns.map((c) => c.id)).size !== campaigns.length) e.add("campaigns", "ids must be unique");
  }

  if (e.list.length) return { ok: false, errors: e.list };
  return {
    ok: true,
    value: { v: CONFIG_VERSION, siteId: x.siteId as string, ...(excludePaths ? { excludePaths } : {}), campaigns },
  };
}
