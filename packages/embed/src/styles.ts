import { fontFamily } from "@theme/shared";
import type { Decoration, ElementRule, ElementStyle, ElementTarget, Filter, HoverEffect, Shadow } from "@theme/shared";

/**
 * Turns validated element rules into CSS for the host page.
 *
 * Every value written here is a validated hex colour, a bounded integer or a
 * word from a fixed list, so nothing a theme author types can become CSS
 * syntax. `!important` is needed to win over the site's own class-based styles.
 */

const LINK = "a:not(.btn):not(.button):not([role=button])";
const NOT_INPUT = ["submit", "button", "reset", "checkbox", "radio", "hidden", "range", "color", "file", "image"].map((t) => `:not([type=${t}])`).join("");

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
  nav: ["nav a", "[role=navigation] a"],
  footer: ["footer", "[role=contentinfo]"],
  background: ["body"],
  inputs: [`input${NOT_INPUT}`, "select", "textarea"],
  images: ["img"],
  prices: [".price", ".money", ".amount", ".price-item", "[itemprop=price]"],
  // Common product card markup: Shopify and WooCommerce themes, schema.org Product.
  cards: [".product-card", ".product-item", ".product-tile", ".product-grid-item", "li.product", "[data-product-id]", '[itemtype$="/Product"]'],
  selection: ["::selection"],
};

// Links inside a themed header or footer take its text colour, so they stay readable.
const NESTED_LINKS: Partial<Record<ElementTarget, string[]>> = {
  header: [`header ${LINK}`, `[role=banner] ${LINK}`],
  footer: [`footer ${LINK}`, `[role=contentinfo] ${LINK}`],
};

// Decorations are background patterns: no pseudo-elements and no layout changes,
// so they also work on <input> buttons and never move anything on the page.
// Each draws in var(--tp-d), the theme's decoration colour, or its own default.
const d = (fallback: string) => `var(--tp-d,${fallback})`;
const pattern = (image: string, size: string, repeat = "repeat", position = "0 0") =>
  `background-image:${image}!important;background-size:${size}!important;background-repeat:${repeat}!important;background-position:${position}!important`;
const W22 = d("rgba(255,255,255,.22)");

const DECORATION_CSS: Record<Decoration, string> = {
  snowcap: pattern(`radial-gradient(circle at 7px -3px,${d("#fff")} 8px,transparent 9px)`, "14px 9px", "repeat-x"),
  "candy-stripe": pattern(`repeating-linear-gradient(45deg,${W22} 0 6px,transparent 6px 12px)`, "auto"),
  sparkle: pattern(`radial-gradient(circle,${d("rgba(255,255,255,.75)")} 1px,transparent 1.6px)`, "12px 12px"),
  confetti: pattern(
    "radial-gradient(circle at 20% 30%,#f43f5e 1.5px,transparent 2px),radial-gradient(circle at 70% 60%,#facc15 1.5px,transparent 2px),radial-gradient(circle at 40% 85%,#22d3ee 1.5px,transparent 2px)",
    "24px 24px",
  ),
  polka: pattern(`radial-gradient(circle,${d("rgba(255,255,255,.35)")} 2.5px,transparent 3px)`, "14px 14px"),
  gingham: pattern(`linear-gradient(90deg,${W22} 50%,transparent 0),linear-gradient(${W22} 50%,transparent 0)`, "16px 16px"),
  zigzag: pattern(`linear-gradient(135deg,${W22} 25%,transparent 0),linear-gradient(225deg,${W22} 25%,transparent 0)`, "12px 12px", "repeat-x", "0 100%"),
  glitter: pattern(
    `radial-gradient(circle at 30% 40%,${d("#fff")} .8px,transparent 1.2px),radial-gradient(circle at 75% 20%,${d("#fde68a")} 1px,transparent 1.5px),radial-gradient(circle at 60% 80%,${d("#fff")} .6px,transparent 1px)`,
    "17px 13px",
  ),
  ribbon: pattern(
    `linear-gradient(90deg,transparent calc(50% - 4px),${d("#facc15")} 0 calc(50% + 4px),transparent 0),linear-gradient(transparent calc(50% - 4px),${d("#facc15")} 0 calc(50% + 4px),transparent 0)`,
    "100% 100%",
    "no-repeat",
  ),
  frost: pattern(`linear-gradient(${d("rgba(255,255,255,.6)")},transparent 55%)`, "100% 100%", "no-repeat"),
};

/** A shadow colour faded to `pct` percent, or black at that strength. */
const tint = (c: string | undefined, pct: number) => (c ? `color-mix(in srgb,${c} ${pct}%,transparent)` : `rgba(0,0,0,.${pct})`);

function shadowCss(s: Shadow, c: string | undefined): string {
  switch (s) {
    case "none":
      return "none";
    case "soft":
      return `0 2px 8px ${tint(c, 18)}`;
    case "glow":
      return "0 0 0 2px var(--theme-accent,#fff),0 0 14px var(--theme-accent,#fff)";
    case "hard":
      return `4px 4px 0 ${c ?? "#000"}`;
    case "lifted":
      return `0 12px 20px -8px ${tint(c, 45)}`;
    case "inset":
      return `inset 0 2px 6px ${tint(c, 35)}`;
  }
}

const FILTER_CSS: Record<Filter, string> = {
  none: "none",
  warm: "sepia(.25) saturate(1.3) hue-rotate(-8deg)",
  cool: "saturate(1.1) hue-rotate(12deg) brightness(1.03)",
  grayscale: "grayscale(1)",
  sepia: "sepia(.8)",
  vivid: "saturate(1.6) contrast(1.05)",
  frosty: "brightness(1.08) saturate(.7) contrast(.95)",
};

/** Hover transforms; glow is a shadow, so it stays for reduced motion. */
const HOVER_TRANSFORM: Partial<Record<HoverEffect, string>> = { lift: "translateY(-2px)", grow: "scale(1.05)", tilt: "rotate(-2deg)" };

const important = (prop: string, value: string) => `${prop}:${value}!important`;

function baseDeclarations(s: ElementStyle, decoration: Decoration | undefined): string[] {
  const out: string[] = [];
  const add = (prop: string, value: string | number | undefined, unit = "") => {
    if (value !== undefined) out.push(important(prop, value + unit));
  };
  add("background-color", s.background);
  if (s.decorationColor) out.push(`--tp-d:${s.decorationColor}`);
  if (decoration) out.push(DECORATION_CSS[decoration]);
  // A site gradient would hide the new colour, so clear it unless we draw our own pattern.
  else if (s.background) add("background-image", "none");
  add("color", s.color);
  add("border-color", s.borderColor);
  add("border-width", s.borderWidth, "px");
  add("border-style", s.borderStyle);
  add("border-radius", s.borderRadius, "px");
  if (s.shadow) add("box-shadow", shadowCss(s.shadow, s.shadowColor));
  add("font-weight", s.fontWeight === "bold" ? 700 : s.fontWeight && 400);
  add("text-transform", s.textTransform);
  add("letter-spacing", s.letterSpacing, "px");
  if (s.underline) add("text-decoration", s.underline === "none" ? "none" : `underline ${s.underline}`);
  add("text-decoration-color", s.underlineColor);
  if (s.filter) add("filter", FILTER_CSS[s.filter]);
  if (s.font) add("font-family", fontFamily(s.font));
  if (s.hover && HOVER_TRANSFORM[s.hover]) out.push("transition:transform .18s ease");
  return out;
}

const block = (selectors: string[], declarations: string[]) =>
  declarations.length ? `${selectors.join(",")}{${declarations.join(";")}}` : "";

const states = (sel: string[], ...pseudo: string[]) => sel.flatMap((s) => pseudo.map((p) => s + p));

export function buildCss(accent: string | undefined, rules: readonly ElementRule[] = []): string {
  const out: string[] = [];
  if (accent) out.push(`:root{--theme-accent:${accent}}`);
  // Links first, so header and footer link colours written later win.
  const ordered = [...rules].sort((a, b) => Number(b.target === "links") - Number(a.target === "links"));
  for (const { target, style, decoration } of ordered) {
    const sel = SELECTORS[target];
    // Selected text takes only colours; anything else would make the whole rule invalid.
    if (target === "selection") {
      out.push(block(sel, [style.background && important("background-color", style.background), style.color && important("color", style.color)].filter(Boolean) as string[]));
      continue;
    }
    out.push(block(sel, baseDeclarations(style, decoration)));
    const hover: string[] = [];
    if (style.hoverBackground) hover.push(important("background-color", style.hoverBackground));
    if (style.hoverColor) hover.push(important("color", style.hoverColor));
    if (style.hoverBorderColor) hover.push(important("border-color", style.hoverBorderColor));
    if (style.hover === "glow") hover.push(important("box-shadow", "0 0 0 3px var(--theme-accent,currentColor),0 0 16px var(--theme-accent,currentColor)"));
    out.push(block(states(sel, ":hover", ":focus-visible"), hover));
    const move = style.hover && HOVER_TRANSFORM[style.hover];
    if (move) out.push(`@media (prefers-reduced-motion:no-preference){${block(states(sel, ":hover"), [important("transform", move)])}}`);
    if (style.focusColor) out.push(block(states(sel, ":focus-visible"), [important("outline", `2px solid ${style.focusColor}`), important("outline-offset", "2px")]));
    const nested = NESTED_LINKS[target];
    if (nested && style.color) out.push(block(nested, [important("color", style.color)]));
  }
  return out.filter(Boolean).join("\n");
}
