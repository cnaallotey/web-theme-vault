import { isCustomSelector } from "@theme/shared";
import { ATTR } from "../attr";

/**
 * Names for a picked element, in the only form a theme accepts: one ID, or
 * classes on the same element (see isCustomSelector). Nothing else, such as
 * tag names or positions, so a pick works the same way as a typed name.
 */

const NAME = /^-?[A-Za-z_][A-Za-z0-9_-]*$/;

/** Its ID, then all its classes together, then each class on its own. */
export function namesFor(el: Element): string[] {
  const out: string[] = [];
  if (NAME.test(el.id)) out.push(`#${el.id}`);
  const classes = Array.from(el.classList).filter((c) => NAME.test(c));
  if (classes.length > 1) out.push(`.${classes.join(".")}`);
  for (const c of classes) out.push(`.${c}`);
  return [...new Set(out)].filter(isCustomSelector);
}

/**
 * The element itself if it has a name, or else the nearest element around it
 * that has one. Never the page body or anything the script added.
 */
export function nameable(el: Element | null, doc: Document): Element | null {
  for (let e = el; e && e !== doc.body && e !== doc.documentElement; e = e.parentElement) {
    if (e.closest(`[${ATTR}]`)) return null;
    if (namesFor(e).length) return e;
  }
  return null;
}

export interface Choice {
  selector: string;
  /** Elements on this page with that name. */
  count: number;
}

/** Up to four names, those matching the fewest elements first; on a tie, in the order of namesFor. */
export function choicesFor(el: Element, doc: Document): Choice[] {
  return namesFor(el)
    .map((selector, i) => ({ selector, count: doc.querySelectorAll(selector).length, i }))
    .sort((a, b) => a.count - b.count || a.i - b.i)
    .slice(0, 4)
    .map(({ selector, count }) => ({ selector, count }));
}
