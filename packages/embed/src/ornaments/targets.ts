import { isCustomSelector, type OrnamentTarget } from "@theme/shared";
import { SELECTORS } from "../selectors";

/**
 * Finds the elements an ornament attaches to. Sites differ, so these are
 * best guesses using common markup (class names used by Shopify, WooCommerce
 * and most themes, schema.org Product markup). The preview shows the owner
 * what was found before they publish.
 */

const BUTTONS = SELECTORS.buttons.join(",");
const PRODUCT_CARDS = SELECTORS.cards.join(",");
const PRICES = SELECTORS.prices.join(",");
// A cart link or button: by its address, its label or its class.
const CART = 'a[href*="/cart"],a[href*="/basket"],[aria-label*="cart" i],[aria-label*="basket" i],[class*=cart-icon],[class*=cart-link],[class*=header__icon--cart]';
const PRODUCT_IMAGE = "img,picture,svg,[class*=image],[class*=img]";
// Matches come back in page order, which puts a header logo first on most sites.
const LOGO = [
  "[class*=logo]",
  "[class*=Logo]",
  "[id*=logo]",
  "img[alt*=logo]",
  "img[alt*=Logo]",
  'header a[href="/"]',
].join(",");
// "logo" but not "logout".
const LOGO_NAME = /logo(?!ut)/i;
// A site header or footer, not the <header> of an article or card.
const NOT_SECTION = "article,aside,section,main,[role=main],dialog";

export const isRendered = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/** Removes elements nested inside another element of the list. */
const outermost = (els: Element[]) => els.filter((el) => !els.some((other) => other !== el && other.contains(el)));

const all = (doc: Document, sel: string) => Array.from(doc.querySelectorAll(sel));

function logo(doc: Document): Element[] {
  for (const el of all(doc, LOGO)) {
    const named = `${el.getAttribute("class") ?? ""} ${el.id} ${el.getAttribute("alt") ?? ""}`;
    if (el.matches('header a[href="/"]') || LOGO_NAME.test(named)) {
      // Prefer the picture inside a logo wrapper: it is what visitors see as the logo.
      const pic = el.matches("img,svg") ? el : el.querySelector("img,svg");
      const pick = pic && isRendered(pic) ? pic : el;
      if (isRendered(pick)) return [pick];
    }
  }
  return [];
}

function primaryButton(doc: Document, win: Window): Element[] {
  let best: Element | null = null;
  let bestScore = 0;
  for (const el of all(doc, BUTTONS)) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const named = `${el.getAttribute("class") ?? ""} ${el.id}`;
    let score = r.width * r.height;
    if (/primary|cta|hero/i.test(named)) score *= 2;
    if (r.top + win.scrollY > win.innerHeight * 1.5) score /= 2; // Prefer above the fold.
    if (score > bestScore) [best, bestScore] = [el, score];
  }
  return best ? [best] : [];
}

/**
 * Candidate elements in page order. Visibility is checked later, on every layout.
 * `selector` is the owner's ID or class for the "custom" target, checked again here.
 */
export function findTargets(doc: Document, target: OrnamentTarget, win: Window, selector?: string): Element[] {
  switch (target) {
    case "custom":
      if (!isCustomSelector(selector)) return [];
      try {
        return outermost(all(doc, selector));
      } catch {
        return []; // Never expected after the check above; a bad selector must not stop the page.
      }
    case "buttons":
      return all(doc, BUTTONS);
    case "primary-button":
      return primaryButton(doc, win);
    case "logo":
      return logo(doc);
    case "headings":
      return all(doc, "h1,h2,h3");
    case "main-heading": {
      const main = all(doc, "h1").concat(all(doc, "h2")).find(isRendered);
      return main ? [main] : [];
    }
    case "product-cards":
      return outermost(all(doc, PRODUCT_CARDS));
    case "product-images":
      return outermost(all(doc, PRODUCT_CARDS))
        .map((card) => card.querySelector(PRODUCT_IMAGE))
        .filter((el): el is Element => el !== null);
    case "nav":
      return outermost(all(doc, "nav,[role=navigation]"));
    case "cart":
      return outermost(all(doc, CART));
    case "prices":
      return outermost(all(doc, PRICES));
    case "header":
    case "footer":
      return outermost(all(doc, SELECTORS[target].join(",")).filter((el) => !el.parentElement?.closest(NOT_SECTION)));
  }
}

/** Text targets are measured by their text, not their full-width block. */
export const TEXT_TARGETS: ReadonlySet<OrnamentTarget> = new Set(["headings", "main-heading", "prices"]);
