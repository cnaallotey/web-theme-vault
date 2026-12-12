/**
 * Fonts a theme can use for the banner, the popup and the site's own
 * elements. System fonts need no download. Web fonts are open-licence files
 * served by the Delivery Worker itself, never by a font service, so a visitor's
 * browser contacts no one new (no visitor data leaves for a third party).
 *
 * `files`: "var" is one variable file covering every weight; otherwise one
 * file per listed weight. Served at `/fonts/<id>-<file>.woff2`, Latin only.
 */

export interface FontEntry {
  name: string;
  /** System fonts: the whole stack. Web fonts: the fallback after the web font. */
  stack: string;
  files?: readonly ("var" | "400" | "700")[];
}

export const FONTS = {
  system: { name: "System", stack: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" },
  serif: { name: "Classic serif", stack: "Georgia,'Times New Roman',serif" },
  rounded: { name: "Rounded", stack: "ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold',system-ui,sans-serif" },
  mono: { name: "Typewriter", stack: "ui-monospace,Menlo,Consolas,monospace" },
  figtree: { name: "Figtree", stack: "system-ui,sans-serif", files: ["var"] },
  "space-grotesk": { name: "Space Grotesk", stack: "system-ui,sans-serif", files: ["var"] },
  "baloo-2": { name: "Baloo", stack: "system-ui,sans-serif", files: ["var"] },
  fraunces: { name: "Fraunces", stack: "Georgia,serif", files: ["var"] },
  "playfair-display": { name: "Playfair Display", stack: "Georgia,serif", files: ["var"] },
  "dm-serif-display": { name: "DM Serif Display", stack: "Georgia,serif", files: ["400"] },
  "bebas-neue": { name: "Bebas Neue", stack: "Impact,sans-serif", files: ["400"] },
  "mountains-of-christmas": { name: "Mountains of Christmas", stack: "cursive", files: ["400", "700"] },
  lobster: { name: "Lobster", stack: "cursive", files: ["400"] },
  pacifico: { name: "Pacifico", stack: "cursive", files: ["400"] },
  caveat: { name: "Caveat", stack: "cursive", files: ["var"] },
  "shantell-sans": { name: "Shantell Sans", stack: "cursive", files: ["var"] },
} as const satisfies Record<string, FontEntry>;

export type FontId = keyof typeof FONTS;
export const FONT_IDS = Object.keys(FONTS) as FontId[];

/**
 * A font the owner uploaded: its storage key, like u/k3j2h5g4f6d7s8a9.woff2,
 * served by the Delivery Worker (changed Dec 7). The key is checked by this
 * pattern wherever it is used, so it is safe inside CSS.
 */
export type UploadedFontKey = `u/${string}`;
export type FontRef = FontId | UploadedFontKey;
const FONT_KEY = /^u\/[a-z0-9]{8,40}\.(?:woff2|woff|ttf|otf)$/;
export const isFontKey = (x: unknown): x is UploadedFontKey => typeof x === "string" && FONT_KEY.test(x);
export const isFontRef = (x: unknown): x is FontRef => isFontKey(x) || (FONT_IDS as unknown[]).includes(x);

const entry = (id: FontId): FontEntry => FONTS[id];
const uploadedFamily = (key: UploadedFontKey) => `"tp-${key.slice(2, key.indexOf("."))}"`;

/** The CSS font-family for a font: the web font first, then its fallback. */
export const fontFamily = (ref: FontRef): string =>
  isFontKey(ref) ? `${uploadedFamily(ref)},system-ui,sans-serif` : entry(ref).files ? `"tp-${ref}",${entry(ref).stack}` : entry(ref).stack;

/**
 * @font-face rules for the web fonts among `ids`, loading from `base` (the
 * Delivery Worker's origin). Must sit in the document, not a Shadow DOM:
 * browsers ignore @font-face inside shadow roots.
 */
export function fontFaceCss(base: string, ids: Iterable<FontRef>): string {
  let css = "";
  for (const id of new Set(ids)) {
    // One file for every weight; the browser leans it for bold.
    if (isFontKey(id)) {
      css += `@font-face{font-family:${uploadedFamily(id)};src:url("${base}/v1/assets/${id}");font-weight:1 1000;font-display:swap}`;
      continue;
    }
    for (const f of entry(id).files ?? []) {
      css += `@font-face{font-family:"tp-${id}";src:url("${base}/fonts/${id}-${f}.woff2") format("woff2");font-weight:${f === "var" ? "1 1000" : f};font-display:swap}`;
    }
  }
  return css;
}
