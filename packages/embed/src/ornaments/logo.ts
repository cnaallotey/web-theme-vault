import type { LogoSwap } from "@theme/shared";
import { findTargets } from "./targets";

/**
 * Swaps the site's logo for the owner's holiday picture while the campaign
 * runs, and puts every attribute and style back when it ends.
 *
 * - A logo <img>: its src points at the picture, and srcset (its own and any
 *   <picture> sources) is set aside so the browser cannot pick the old file.
 *   It keeps its box, its alt text and its link.
 * - Anything else (an inline SVG, a text logo): the picture is painted as the
 *   element's background and its contents are made invisible, so the element
 *   keeps its size, place and link.
 *
 * `logo` was checked by theme.js: an upload key and, if given, a plain ID or class.
 */

export interface LogoOptions {
  win: Window;
  logo: LogoSwap;
  assetBase: string;
}

const RETRY_MS = 1000;
/** Looks this many times for a logo that has not appeared yet, then stops. */
const MAX_MISSES = 15;

type Undo = () => void;

/** Sets attributes and inline styles, remembering how they were. */
function changes() {
  const undo: Undo[] = [];
  return {
    attr(el: Element, name: string, value: string | null) {
      const before = el.getAttribute(name);
      if (value === null) el.removeAttribute(name);
      else el.setAttribute(name, value);
      undo.push(() => (before === null ? el.removeAttribute(name) : el.setAttribute(name, before)));
    },
    style(el: Element, props: Record<string, string>) {
      const s = (el as HTMLElement).style;
      if (!s) return;
      for (const [k, v] of Object.entries(props)) {
        const before = [s.getPropertyValue(k), s.getPropertyPriority(k)] as const;
        s.setProperty(k, v, "important");
        undo.push(() => (before[0] ? s.setProperty(k, before[0], before[1]) : s.removeProperty(k)));
      }
    },
    undo: () => {
      while (undo.length) undo.pop()!();
    },
  };
}

function swap(el: Element, url: string): Undo {
  const c = changes();
  if (el.tagName === "IMG") {
    const parent = el.parentElement;
    if (parent?.tagName === "PICTURE") for (const source of Array.from(parent.querySelectorAll("source"))) c.attr(source, "srcset", null);
    c.attr(el, "srcset", null);
    c.attr(el, "sizes", null);
    c.attr(el, "src", url);
    c.style(el, { "object-fit": "contain" });
  } else {
    const r = el.getBoundingClientRect();
    c.style(el, {
      "background-image": `url("${url}")`,
      "background-size": "contain",
      "background-position": "center",
      "background-repeat": "no-repeat",
      color: "transparent",
      "min-width": `${Math.round(r.width)}px`,
      "min-height": `${Math.round(r.height)}px`,
    });
    for (const child of Array.from(el.children)) c.style(child, { visibility: "hidden" });
  }
  return c.undo;
}

export function swapLogo({ win, logo, assetBase }: LogoOptions): () => void {
  const doc = win.document;
  const url = `${assetBase}/v1/assets/${logo.image}`;
  let current: { el: Element; undo: Undo } | null = null;
  let misses = 0;

  const check = () => {
    // Still there: nothing to do. Replaced by the site (a re-render): swap the new one.
    if (current?.el.isConnected) return;
    current?.undo();
    current = null;
    const el = findTargets(doc, logo.selector ? "custom" : "logo", win, logo.selector)[0];
    if (el) current = { el, undo: swap(el, url) };
    else if (++misses >= MAX_MISSES) win.clearInterval(timer);
  };
  const timer = win.setInterval(() => {
    try {
      check();
    } catch {
      win.clearInterval(timer);
    }
  }, RETRY_MS);
  try {
    check();
  } catch {
    // Tried again on the timer.
  }
  return () => {
    win.clearInterval(timer);
    current?.undo();
    current = null;
  };
}
