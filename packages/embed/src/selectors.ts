import type { ElementTarget } from "@theme/shared";

/**
 * Where each preset group of site elements is found. Shared by the element
 * styles (styles.ts) and the ornament targets, in a module of its own so the
 * ornament engine does not bundle the style builder.
 */

export const LINK = "a:not(.btn):not(.button):not([role=button])";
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
  custom: [], // The rule's own selector, see buildCss.
};

