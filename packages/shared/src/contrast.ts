import type { ThemeDocument } from "./schema";
import type { ThemeSectionId } from "./theme-problems";

/**
 * Readability of a theme's colour pairs for site visitors (Dec 12), by the
 * WCAG 2 contrast ratio. The editor warns about pairs below 4.5:1 (the level
 * for normal text) and offers a fix; saving is still allowed, since owners may
 * have reasons. Pairs follow how the script draws them: a banner button with
 * no colours of its own swaps the banner's text and background colours.
 */

/** WCAG 2 contrast ratio between two hex colours (#rgb, #rgba, #rrggbb or #rrggbbaa; alpha ignored). */
export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminance(hex: string): number {
  let h = hex.slice(1);
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The level for normal-sized text (WCAG 2 AA). */
export const READABLE_RATIO = 4.5;

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export const isHexColour = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

const WHITE = "#ffffff";
const INK = "#111827";

/** White or near-black, whichever reads better on every one of `backgrounds`. */
export function readableOn(...backgrounds: string[]): string {
  const worst = (c: string) => Math.min(...backgrounds.map((b) => contrastRatio(c, b)));
  return worst(WHITE) >= worst(INK) ? WHITE : INK;
}

export interface ContrastIssue {
  section: ThemeSectionId;
  /** The text colour's field, where the fix goes, e.g. `banner.color` or `elements[0].style.color`. */
  path: string;
  /** What is hard to read, e.g. "Banner text on its background". */
  what: string;
  /** The lowest ratio, rounded down to one decimal. */
  ratio: number;
  /** A text colour that reads well, for a one-click fix. */
  fix: string;
}

function check(issues: ContrastIssue[], section: ThemeSectionId, path: string, what: string, text: string | undefined, ...backgrounds: (string | undefined)[]) {
  const bgs = backgrounds.filter(isHexColour);
  if (!isHexColour(text) || !bgs.length) return;
  const ratio = Math.min(...bgs.map((b) => contrastRatio(text, b)));
  if (ratio < READABLE_RATIO) issues.push({ section, path, what, ratio: Math.floor(ratio * 10) / 10, fix: readableOn(...bgs) });
}

/** Every colour pair in the theme that visitors may find hard to read. */
export function themeContrastIssues(doc: ThemeDocument): ContrastIssue[] {
  const issues: ContrastIssue[] = [];
  const b = doc.banner;
  if (b) {
    check(issues, "banner", "banner.color", b.background2 ? "Banner text on its gradient" : "Banner text on its background", b.color, b.background, b.background2);
    if (b.link && b.linkStyle === "button") check(issues, "banner", "banner.linkColor", "Banner button text", b.linkColor ?? b.background, b.linkBackground ?? b.color);
    const cd = doc.countdown;
    if (cd?.style === "boxes" && cd.boxBackground) check(issues, "countdown", "countdown.boxColor", "Countdown numbers in their boxes", cd.boxColor ?? b.color, cd.boxBackground);
  }
  const p = doc.popup;
  if (p) {
    check(issues, "popup", "popup.color", "Popup text on its background", p.color, p.background);
    if (p.link || p.promo) check(issues, "popup", "popup.buttonColor", "Popup button text", p.buttonColor ?? p.background, p.buttonBackground ?? p.color);
  }
  (doc.elements ?? []).forEach((r, i) => {
    const s = r.style;
    check(issues, "elements", `elements[${i}].style.color`, `Site element ${i + 1}: text on its background`, s.color, s.background);
    check(issues, "elements", `elements[${i}].style.hoverColor`, `Site element ${i + 1}: text when pointed at`, s.hoverColor, s.hoverBackground);
  });
  return issues;
}

/** The theme with an issue's suggested text colour applied. */
export function applyContrastFix(doc: ThemeDocument, issue: ContrastIssue): ThemeDocument {
  const el = /^elements\[(\d+)\]\.style\.(color|hoverColor)$/.exec(issue.path);
  if (el && doc.elements) {
    const i = Number(el[1]);
    return { ...doc, elements: doc.elements.map((r, j) => (j === i ? { ...r, style: { ...r.style, [el[2]!]: issue.fix } } : r)) };
  }
  const [part, key] = issue.path.split(".") as ["banner" | "countdown" | "popup", string];
  const obj = doc[part];
  return obj ? ({ ...doc, [part]: { ...obj, [key]: issue.fix } } as ThemeDocument) : doc;
}
