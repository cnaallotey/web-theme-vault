import { cleanFontName, cleanWords, OUTLINE_LIMITS, OUTLINE_PARTS, WORD_PARTS, type OutlinePart, type OutlinePartId, type PageOutline } from "@theme/shared";
import { ATTR } from "../attr";
import { findTargets, isRendered } from "../ornaments/targets";
import { nameable, namesFor } from "./selectors";

/**
 * Reads the outline of the page for a theme suggestion (Dec 12): where the
 * logo, header, buttons and other parts are, their colours, fonts and names,
 * and the page's most used colours. Since Dec 13 it also reads the words of the
 * main heading, a few headings, buttons and menu links (WORD_PARTS), each cut
 * short and without prices. Never form values, other text or storage. Parts are
 * found the same way ornaments find their targets.
 */

/** Elements looked at for the palette, at most. */
const PALETTE_SAMPLE = 1500;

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

  const part = (id: OutlinePartId): OutlinePart => {
    const found = findTargets(doc, id, win).filter((el) => !ours(el) && isRendered(el));
    const out: OutlinePart = { part: id, count: Math.min(found.length, OUTLINE_LIMITS.count), names: [] };
    const el = found[0];
    if (!el) return out;
    const r = el.getBoundingClientRect();
    const s = style(el);
    out.box = { x: clampInt(r.left + win.scrollX, px, -px), y: clampInt(r.top + win.scrollY, px, -px), w: clampInt(r.width, px), h: clampInt(r.height, px) };
    if (isFixed(el)) out.fixed = true;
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
