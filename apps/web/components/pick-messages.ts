import { PICK_MESSAGE, isCustomSelector, parseOutline, type PageOutline } from "@theme/shared";

/**
 * What the dashboard accepts from the tab it opened for click-to-pick: a
 * "ready" from that tab on one of the site's origins, and a pick from it
 * carrying the session's token and a name a theme accepts, or a page outline
 * from a scan (Dec 12). Anything else is ignored.
 */
export type PickReply = { kind: "ready"; origin: string } | { kind: "picked"; selector: string } | { kind: "scanned"; outline: PageOutline } | null;

export function readPickReply(e: { source: unknown; origin: string; data: unknown }, tab: unknown, origins: readonly string[], token: string): PickReply {
  if (e.source !== tab || !origins.includes(e.origin)) return null;
  const d = e.data as { type?: unknown; token?: unknown; selector?: unknown } | null;
  if (!d || typeof d !== "object") return null;
  if (d.type === PICK_MESSAGE.ready) return { kind: "ready", origin: e.origin };
  if (d.type === PICK_MESSAGE.picked && d.token === token && isCustomSelector(d.selector)) return { kind: "picked", selector: d.selector };
  if (d.type === PICK_MESSAGE.scanned && d.token === token) {
    const outline = parseOutline((d as { outline?: unknown }).outline);
    if (outline) return { kind: "scanned", outline };
  }
  return null;
}
