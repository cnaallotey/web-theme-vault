import type { Decoration, ElementRule, ElementStyle, ElementTarget } from "@theme/shared";

/**
 * Turns validated element rules into CSS for the host page.
 *
 * Every value written here is a validated hex colour, a bounded integer or a
 * word from a fixed list, so nothing a theme author types can become CSS
 * syntax. `!important` is needed to win over the site's own class-based styles.
 */

const LINK = "a:not(.btn):not(.button):not([role=button])";

export const SELECTORS: Record<ElementTarget, string[]> = {
  buttons: [
    "button",
    "input[type=submit]",
    "input[type=button]",
    "input[type=reset]",
    "[role=button]",
    ".btn",
    ".button",
  ],
  links: [LINK],
  headings: ["h1", "h2", "h3", "h4", "h5", "h6"],
  header: ["header", "[role=banner]"],
  footer: ["footer", "[role=contentinfo]"],
  background: ["body"],
};

// Links inside a themed header or footer take its text colour, so they stay readable.
const NESTED_LINKS: Partial<Record<ElementTarget, string[]>> = {
  header: [`header ${LINK}`, `[role=banner] ${LINK}`],
  footer: [`footer ${LINK}`, `[role=contentinfo] ${LINK}`],
};

// Decorations are background patterns: no pseudo-elements and no layout changes,
// so they also work on <input> buttons and never move anything on the page.
const DECORATION_CSS: Record<Decoration, string> = {
  snowcap:
    "background-image:radial-gradient(circle at 7px -3px,#fff 8px,transparent 9px)!important;" +
    "background-size:14px 9px!important;background-repeat:repeat-x!important;background-position:0 0!important",
  "candy-stripe":
    "background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.22) 0 6px,transparent 6px 12px)!important;" +
    "background-size:auto!important;background-repeat:repeat!important",
  sparkle:
    "background-image:radial-gradient(circle,rgba(255,255,255,.75) 1px,transparent 1.6px)!important;" +
    "background-size:12px 12px!important;background-repeat:repeat!important",
  confetti:
    "background-image:radial-gradient(circle at 20% 30%,#f43f5e 1.5px,transparent 2px)," +
    "radial-gradient(circle at 70% 60%,#facc15 1.5px,transparent 2px)," +
    "radial-gradient(circle at 40% 85%,#22d3ee 1.5px,transparent 2px)!important;" +
    "background-size:24px 24px!important;background-repeat:repeat!important",
};

const SHADOW_CSS = {
  none: "none",
  soft: "0 2px 8px rgba(0,0,0,.18)",
  glow: "0 0 0 2px var(--theme-accent,#fff),0 0 14px var(--theme-accent,#fff)",
} as const;

const important = (prop: string, value: string) => `${prop}:${value}!important`;

function baseDeclarations(s: ElementStyle, decoration: Decoration | undefined): string[] {
  const d: string[] = [];
  if (s.background) d.push(important("background-color", s.background));
  if (decoration) d.push(DECORATION_CSS[decoration]);
  // A site gradient would hide the new colour, so clear it unless we draw our own pattern.
  else if (s.background) d.push(important("background-image", "none"));
  if (s.color) d.push(important("color", s.color));
  if (s.borderColor) d.push(important("border-color", s.borderColor));
  if (s.borderWidth !== undefined) d.push(important("border-width", `${s.borderWidth}px`));
  if (s.borderStyle) d.push(important("border-style", s.borderStyle));
  if (s.borderRadius !== undefined) d.push(important("border-radius", `${s.borderRadius}px`));
  if (s.shadow) d.push(important("box-shadow", SHADOW_CSS[s.shadow]));
  return d;
}

const block = (selectors: string[], declarations: string[]) =>
  declarations.length ? `${selectors.join(",")}{${declarations.join(";")}}` : "";

export function buildCss(accent: string | undefined, rules: readonly ElementRule[] = []): string {
  const out: string[] = [];
  if (accent) out.push(`:root{--theme-accent:${accent}}`);
  // Links first, so header and footer link colours written later win.
  const ordered = [...rules].sort((a, b) => Number(b.target === "links") - Number(a.target === "links"));
  for (const { target, style, decoration } of ordered) {
    const sel = SELECTORS[target];
    out.push(block(sel, baseDeclarations(style, decoration)));
    const hover: string[] = [];
    if (style.hoverBackground) hover.push(important("background-color", style.hoverBackground));
    if (style.hoverColor) hover.push(important("color", style.hoverColor));
    out.push(block(sel.flatMap((s) => [`${s}:hover`, `${s}:focus-visible`]), hover));
    const nested = NESTED_LINKS[target];
    if (nested && style.color) out.push(block(nested, [important("color", style.color)]));
  }
  return out.filter(Boolean).join("\n");
}
