import { isCustomSelector } from "./ornaments";

/**
 * Theme suggestions (Dec 12): the outline of one page of the owner's site,
 * read by the scan on a preview link (embed picker file) and sent to the
 * dashboard, then to the App Worker.
 *
 * It holds structure, positions, colours, fonts and the element names a theme
 * accepts, and since Dec 13 a few visible words: the main heading, other
 * headings, button words and menu links (WORD_PARTS), each cut short. Since
 * Dec 14 it also covers content links, form fields (their look only), product
 * images, more of each part's look, and the different looks of buttons, links
 * and product cards (VARIANT_PARTS). Never
 * form fields, prices, product lists, anything typed in, cookies or storage. It
 * comes from a page in someone's browser, so the App Worker reads it with
 * parseOutline and keeps nothing it does not expect.
 */

/** The parts of a page the scan looks for: the ornament targets, found the same way. */
export const OUTLINE_PARTS = [
  "logo",
  "header",
  "nav",
  "primary-button",
  "buttons",
  "main-heading",
  "headings",
  "cart",
  "prices",
  "product-cards",
  "product-images",
  "links",
  "inputs",
  "footer",
] as const;
export type OutlinePartId = (typeof OUTLINE_PARTS)[number];

/** The only parts whose visible words are sent (Dec 13). */
export const WORD_PARTS: readonly OutlinePartId[] = ["main-heading", "headings", "primary-button", "buttons", "nav"];

/** Parts whose different looks are listed, such as main and secondary buttons (Dec 14). */
export const VARIANT_PARTS: readonly OutlinePartId[] = ["buttons", "links", "product-cards"];

export const OUTLINE_LIMITS = {
  /** Names (IDs or classes) kept for each part. */
  names: 3,
  /** Colours in the page palette. */
  palette: 8,
  count: 9999,
  /** Page coordinates and sizes, in CSS pixels. */
  px: 100_000,
  /** Characters in a font family name. */
  font: 40,
  radius: 999,
  /** Visible words kept for each part in WORD_PARTS, and characters in each. */
  words: 5,
  wordChars: 60,
  /** Border width and text size in pixels, and different looks kept for each part in VARIANT_PARTS. */
  borderWidth: 8,
  fontSize: 200,
  variants: 3,
} as const;

/** Where an element is on the page, in CSS pixels from the top left of the page. */
export interface OutlineBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OutlinePart {
  part: OutlinePartId;
  /** How many were found on the page. The rest describes the first one. */
  count: number;
  box?: OutlineBox;
  /** It, or something around it, stays in place when the page scrolls. */
  fixed?: boolean;
  /** Text colour. */
  color?: string;
  /** Background colour, from the nearest element that has one. */
  background?: string;
  border?: string;
  /** Corner rounding in pixels. */
  radius?: number;
  /** First font family name, as the site names it. */
  font?: string;
  bold?: boolean;
  /** Its ID or classes, in the form a theme accepts (see isCustomSelector). */
  names: string[];
  /** For WORD_PARTS only: the visible words of the first few, each cut short (Dec 13). */
  words?: string[];
  /** Border width in pixels, when it has a border (Dec 14). */
  borderWidth?: number;
  /** It has a shadow. */
  shadow?: boolean;
  /** Text size in pixels. */
  fontSize?: number;
  uppercase?: boolean;
  underline?: boolean;
  /** For VARIANT_PARTS only: its different looks, most common first, with how many have each. */
  variants?: OutlineVariant[];
}

/** One look of a part, such as the secondary buttons (Dec 14). */
export interface OutlineVariant {
  count: number;
  color?: string;
  background?: string;
  border?: string;
  radius?: number;
}

export interface PageOutline {
  v: 1;
  /** Window width and page height when scanned. */
  width: number;
  height: number;
  /** The page's own background and text colours and font. */
  background: string;
  color: string;
  font?: string;
  /** The page's most used colours, most used first. */
  palette: string[];
  parts: OutlinePart[];
}

const HEX6 = /^#[0-9a-f]{6}$/;
const isHex6 = (x: unknown): x is string => typeof x === "string" && HEX6.test(x);
const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9 -]*$/;
const isInt = (x: unknown, max: number, min = 0): x is number => typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** A font family name as the scan keeps it: letters, digits, spaces and hyphens. Anything else is dropped. */
export function cleanFontName(x: unknown): string | undefined {
  if (typeof x !== "string") return undefined;
  const s = x.replace(/["']/g, "").trim();
  return s.length <= OUTLINE_LIMITS.font && FONT_NAME.test(s) ? s : undefined;
}

/** Prices, so none is sent even inside a button's words: a currency sign or code next to a number. */
const PRICE = /(?:[$€£¥₵₦]|GH₵|\b(?:USD|GHS|NGN|EUR|GBP|KES)\b)\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£¥₵₦]|\b(?:USD|GHS|NGN|EUR|GBP|KES)\b)/gi;

/** Visible words as kept: one line, no control characters or prices, cut to OUTLINE_LIMITS.wordChars. */
export function cleanWords(x: unknown): string | undefined {
  if (typeof x !== "string") return undefined;
  const s = x.replace(/[\u0000-\u001f\u007f-\u009f<>]/g, " ").replace(PRICE, " ").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, OUTLINE_LIMITS.wordChars).trim() : undefined;
}

function readBox(x: unknown): OutlineBox | undefined {
  const b = obj(x);
  const px = OUTLINE_LIMITS.px;
  if (!b || !isInt(b.x, px, -px) || !isInt(b.y, px, -px) || !isInt(b.w, px) || !isInt(b.h, px)) return undefined;
  return { x: b.x, y: b.y, w: b.w, h: b.h };
}

function readVariant(x: unknown): OutlineVariant | null {
  const v = obj(x);
  if (!v || !isInt(v.count, OUTLINE_LIMITS.count, 1)) return null;
  const out: OutlineVariant = { count: v.count };
  if (isHex6(v.color)) out.color = v.color;
  if (isHex6(v.background)) out.background = v.background;
  if (isHex6(v.border)) out.border = v.border;
  if (isInt(v.radius, OUTLINE_LIMITS.radius)) out.radius = v.radius;
  return out;
}

function readPart(x: unknown): OutlinePart | null {
  const p = obj(x);
  if (!p || !(OUTLINE_PARTS as readonly unknown[]).includes(p.part) || !isInt(p.count, OUTLINE_LIMITS.count)) return null;
  const out: OutlinePart = { part: p.part as OutlinePartId, count: p.count, names: [] };
  const box = readBox(p.box);
  if (box) out.box = box;
  if (p.fixed === true) out.fixed = true;
  if (isHex6(p.color)) out.color = p.color;
  if (isHex6(p.background)) out.background = p.background;
  if (isHex6(p.border)) out.border = p.border;
  if (isInt(p.radius, OUTLINE_LIMITS.radius)) out.radius = p.radius;
  const font = cleanFontName(p.font);
  if (font) out.font = font;
  if (p.bold === true) out.bold = true;
  if (isInt(p.borderWidth, OUTLINE_LIMITS.borderWidth, 1)) out.borderWidth = p.borderWidth;
  if (p.shadow === true) out.shadow = true;
  if (isInt(p.fontSize, OUTLINE_LIMITS.fontSize, 1)) out.fontSize = p.fontSize;
  if (p.uppercase === true) out.uppercase = true;
  if (p.underline === true) out.underline = true;
  if (VARIANT_PARTS.includes(out.part) && Array.isArray(p.variants)) {
    const variants = p.variants.map(readVariant).filter((v): v is OutlineVariant => v !== null).slice(0, OUTLINE_LIMITS.variants);
    if (variants.length) out.variants = variants;
  }
  if (Array.isArray(p.names)) out.names = [...new Set(p.names.filter(isCustomSelector))].slice(0, OUTLINE_LIMITS.names);
  if (WORD_PARTS.includes(out.part) && Array.isArray(p.words)) {
    const words = [...new Set(p.words.map(cleanWords).filter((w): w is string => !!w))].slice(0, OUTLINE_LIMITS.words);
    if (words.length) out.words = words;
  }
  return out;
}

/** Reads an outline sent by a browser. Null when it is not one; unknown or bad fields are dropped. */
export function parseOutline(x: unknown): PageOutline | null {
  const o = obj(x);
  if (!o || o.v !== 1 || !Array.isArray(o.parts) || o.parts.length > OUTLINE_PARTS.length * 2) return null;
  if (!isInt(o.width, OUTLINE_LIMITS.px) || !isInt(o.height, OUTLINE_LIMITS.px) || !isHex6(o.background) || !isHex6(o.color)) return null;
  const parts: OutlinePart[] = [];
  for (const raw of o.parts) {
    const p = readPart(raw);
    if (p && !parts.some((q) => q.part === p.part)) parts.push(p);
  }
  const out: PageOutline = {
    v: 1,
    width: o.width,
    height: o.height,
    background: o.background,
    color: o.color,
    palette: Array.isArray(o.palette) ? [...new Set(o.palette.filter(isHex6))].slice(0, OUTLINE_LIMITS.palette) : [],
    parts,
  };
  const font = cleanFontName(o.font);
  if (font) out.font = font;
  return out;
}

/** Every element name the scan found: the only names a suggestion may use. */
export const outlineNames = (o: PageOutline): Set<string> => new Set(o.parts.flatMap((p) => p.names));

/** The part, if the scan found at least one. */
export const foundPart = (o: PageOutline, id: OutlinePartId): OutlinePart | undefined => o.parts.find((p) => p.part === id && p.count > 0);
