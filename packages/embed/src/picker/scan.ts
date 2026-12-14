import {
  cleanFontName,
  cleanWords,
  OUTLINE_LIMITS,
  OUTLINE_PARTS,
  VARIANT_PARTS,
  WORD_PARTS,
  type OrnamentTarget,
  type OutlinePart,
  type OutlinePartId,
  type OutlineVariant,
  type PageOutline,
} from "@theme/shared";
import { ATTR } from "../attr";
import { findTargets, isRendered } from "../ornaments/targets";
import { LINK, SELECTORS } from "../selectors";
import { nameable, namesFor } from "./selectors";

/**
 * Reads the outline of the page for a theme suggestion (Dec 12): where the
 * logo, header, buttons and other parts are, their colours, fonts and names,
 * and the page's most used colours. Since Dec 13 it also reads the words of the
 * main heading, a few headings, buttons and menu links (WORD_PARTS), each cut
 * short and without prices. Since Dec 14 it also reads content links, form
 * fields (their look only), product images, each part's border width, shadow,
 * text size, capitals and underline, and the different looks of buttons, links
 * and product cards. Never form values, other text or storage. Parts are found
 * the same way ornaments and site element styles find theirs.
 */

/** Elements looked at for the palette, at most. */
const PALETTE_SAMPLE = 1500;
/** Elements of one part compared for its different looks, at most. */
const VARIANT_SAMPLE = 40;
/** Links in these are the menu's, header's or footer's, not content links. */
const NOT_CONTENT = "header,nav,footer,[role=banner],[role=navigation],[role=contentinfo]";

const clampInt = (n: number, max: number, min = 0) => Math.round(Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0)));

/** `rgb(…)`, `rgba(…)` or `#rrggbb` as `#rrggbb`. Null for anything mostly see-through or not in that form. */
export function cssColourToHex(c: string): string | null {
  if (/^#[0-9a-f]{6}$/i.test(c.trim())) return c.trim().toLowerCase();
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(c.trim());
  if (!m) return null;
  const a = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1);
  if (!(a >= 0.5)) return null;
  return `#${[m[1], m[2], m[3]].map((v) => clampInt(Number(v), 255).toString(16).padStart(2, "0")).join("")}`;
}

const ours = (el: Element) => el.closest(`[${ATTR}]`) !== null;

export function buildOutline(win: Window): PageOutline {
  const doc = win.document;
  const style = (el: Element) => win.getComputedStyle(el);
  const backgroundOf = (el: Element | null): string | null => {
    for (let e = el; e; e = e.parentElement) {
      const c = cssColourToHex(style(e).backgroundColor);
      if (c) return c;
    }
    return null;
  };
  const isFixed = (el: Element): boolean => {
    for (let e: Element | null = el; e && e !== doc.body; e = e.parentElement) {
      const p = style(e).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  };
  const fontOf = (el: Element) => cleanFontName(style(el).fontFamily.split(",")[0]);
  const px = OUTLINE_LIMITS.px;

  /** Colours, border and rounding: a part's look, and what tells its different looks apart. */
  const look = (el: Element): Omit<OutlineVariant, "count"> => {
    const s = style(el);
    const out: Omit<OutlineVariant, "count"> = {};
    const color = cssColourToHex(s.color);
    if (color) out.color = color;
    const background = backgroundOf(el);
    if (background) out.background = background;
    if (parseFloat(s.borderTopWidth) > 0) {
      const border = cssColourToHex(s.borderTopColor);
      if (border) out.border = border;
    }
    const radius = parseFloat(s.borderTopLeftRadius);
    if (radius > 0) out.radius = clampInt(radius, OUTLINE_LIMITS.radius);
    return out;
  };

  const find = (id: OutlinePartId): Element[] => {
    if (id === "links") return Array.from(doc.querySelectorAll(LINK)).filter((el) => !el.closest(NOT_CONTENT));
    if (id === "inputs") return Array.from(doc.querySelectorAll(SELECTORS.inputs.join(",")));
    return findTargets(doc, id as OrnamentTarget, win);
  };

  const part = (id: OutlinePartId): OutlinePart => {
    const found = find(id).filter((el) => !ours(el) && isRendered(el));
    const out: OutlinePart = { part: id, count: Math.min(found.length, OUTLINE_LIMITS.count), names: [] };
    const el = found[0];
    if (!el) return out;
    const r = el.getBoundingClientRect();
    const s = style(el);
    out.box = { x: clampInt(r.left + win.scrollX, px, -px), y: clampInt(r.top + win.scrollY, px, -px), w: clampInt(r.width, px), h: clampInt(r.height, px) };
    if (isFixed(el)) out.fixed = true;
    Object.assign(out, look(el));
    if (out.border) out.borderWidth = clampInt(parseFloat(s.borderTopWidth), OUTLINE_LIMITS.borderWidth, 1);
    if (s.boxShadow && s.boxShadow !== "none") out.shadow = true;
    const size = parseFloat(s.fontSize);
    if (size > 0) out.fontSize = clampInt(size, OUTLINE_LIMITS.fontSize, 1);
    if (s.textTransform === "uppercase") out.uppercase = true;
    if ((s.textDecorationLine || s.textDecoration || "").includes("underline")) out.underline = true;
    const font = fontOf(el);
    if (font) out.font = font;
    if (Number(s.fontWeight) >= 600) out.bold = true;
    const named = nameable(el, doc);
    if (named) out.names = namesFor(named).slice(0, OUTLINE_LIMITS.names);
    if (WORD_PARTS.includes(id)) {
      // A menu's words are its links; otherwise each element's own words.
      const sources = id === "nav" ? Array.from(el.querySelectorAll("a")) : found;
      const words = [...new Set(sources.map((e) => cleanWords(e.textContent)).filter((w): w is string => !!w))].slice(0, OUTLINE_LIMITS.words);
      if (words.length) out.words = words;
    }
    if (VARIANT_PARTS.includes(id)) {
      // Count each look among the first few, such as main and secondary buttons.
      const seen = new Map<string, OutlineVariant>();
      for (const e of found.slice(0, VARIANT_SAMPLE)) {
        const l = look(e);
        const key = JSON.stringify(l);
        const v = seen.get(key);
        if (v) v.count++;
        else seen.set(key, { count: 1, ...l });
      }
      if (seen.size > 1) out.variants = [...seen.values()].sort((a, b) => b.count - a.count).slice(0, OUTLINE_LIMITS.variants);
    }
    return out;
  };

  // Most used colours: backgrounds by the area they cover, text colours by the elements that use them.
  const score = new Map<string, number>();
  const add = (c: string | null, n: number) => {
    if (c) score.set(c, (score.get(c) ?? 0) + n);
  };
  const body = doc.body ?? doc.documentElement;
  for (const el of Array.from(body.querySelectorAll("*")).slice(0, PALETTE_SAMPLE)) {
    if (ours(el)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const s = style(el);
    add(cssColourToHex(s.backgroundColor), r.width * r.height);
    if (Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim())) add(cssColourToHex(s.color), 2000);
  }
  const bodyStyle = style(body);
  const page: PageOutline = {
    v: 1,
    width: clampInt(win.innerWidth, px),
    height: clampInt(doc.documentElement.scrollHeight, px),
    background: backgroundOf(body) ?? "#ffffff",
    color: cssColourToHex(bodyStyle.color) ?? "#111111",
    palette: [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, OUTLINE_LIMITS.palette).map(([c]) => c),
    parts: OUTLINE_PARTS.map(part),
  };
  const font = fontOf(body);
  if (font) page.font = font;
  return page;
}
