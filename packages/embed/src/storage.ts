import { PICK_PARAM, SCAN_VALUE, type PopupFrequency } from "@theme/shared";

/**
 * Remembers that a visitor closed a campaign's banner. localStorage, not a
 * cookie: it never leaves the browser and holds only the campaign ID.
 * Storage can throw (private mode, blocked storage), so every call is guarded.
 */
const key = (campaignId: string) => `tpv1:closed:${campaignId}`;

export function isDismissed(w: Window, campaignId: string): boolean {
  try {
    return w.localStorage.getItem(key(campaignId)) === "1";
  } catch {
    return false;
  }
}

export function setDismissed(w: Window, campaignId: string): void {
  try {
    w.localStorage.setItem(key(campaignId), "1");
  } catch {
    // Not remembered; the banner may show again on the next page.
  }
}

/** One install ping per browser and site at most once a day. */
export const PING_EVERY_MS = 24 * 60 * 60 * 1000;
const pingKey = (siteId: string) => `tpv1:ping:${siteId}`;

/**
 * True when this browser should send an install ping now, and records the
 * time (a local timestamp that never leaves the browser). False when storage
 * is unavailable, so blocked storage never means a ping on every page.
 */
export function claimPing(w: Window, siteId: string, now: number): boolean {
  try {
    const last = Number(w.localStorage.getItem(pingKey(siteId)));
    if (last > 0 && last <= now && now - last < PING_EVERY_MS) return false;
    w.localStorage.setItem(pingKey(siteId), String(now));
    return true;
  } catch {
    return false;
  }
}

const PREVIEW_PARAM = "theme_preview";
export const PICK_KEY = "tpv1:pick";
const PREVIEW_KEY = "tpv1:preview";

/**
 * Preview mode. `?theme_preview=TOKEN` turns it on for this tab (kept in
 * sessionStorage so it survives moving around the site), `?theme_preview=off`
 * turns it off. Returns the token, or null for normal visitors.
 */
export function readPreviewToken(w: Window, isToken: (x: unknown) => x is string): string | null {
  let param: string | null = null;
  try {
    param = new URL(w.location.href).searchParams.get(PREVIEW_PARAM);
  } catch {
    return null;
  }
  try {
    if (param === "off") {
      w.sessionStorage.removeItem(PICK_KEY);
      w.sessionStorage.removeItem(PREVIEW_KEY);
      return null;
    }
    if (isToken(param)) {
      w.sessionStorage.setItem(PREVIEW_KEY, param);
      return param;
    }
    const stored = w.sessionStorage.getItem(PREVIEW_KEY);
    return isToken(stored) ? stored : null;
  } catch {
    return isToken(param) ? param : null; // Storage blocked: preview this page only.
  }
}

export function clearPreviewToken(w: Window): void {
  try {
    w.sessionStorage.removeItem(PICK_KEY);
    w.sessionStorage.removeItem(PREVIEW_KEY);
  } catch {
    // Nothing stored.
  }
}

const popupKey = (campaignId: string) => `tpv1:popup:${campaignId}`;
const popupStore = (w: Window, frequency: PopupFrequency | undefined): Storage | null =>
  frequency === "always" ? null : frequency === "session" ? w.sessionStorage : w.localStorage;

/**
 * Whether this visitor already saw a campaign's popup: ever ("once", the
 * default, in localStorage) or this visit ("session", in sessionStorage).
 * Holds only the campaign ID. Blocked storage counts as not seen.
 */
export function isPopupSeen(w: Window, campaignId: string, frequency: PopupFrequency | undefined): boolean {
  try {
    return popupStore(w, frequency)?.getItem(popupKey(campaignId)) === "1";
  } catch {
    return false;
  }
}

export function setPopupSeen(w: Window, campaignId: string, frequency: PopupFrequency | undefined): void {
  try {
    popupStore(w, frequency)?.setItem(popupKey(campaignId), "1");
  } catch {
    // Not remembered; it may show again.
  }
}

/**
 * Click-to-pick, only ever together with a preview token. `?theme_pick=1`
 * turns it on for this tab, like preview mode, so the owner can move to
 * another page and pick there; the picker's own button turns it off.
 * `?theme_pick=scan` does the same for a scan (Dec 12). Returns "1", "scan" or null.
 */
export function readPickFlag(w: Window): string | null {
  try {
    const v = new URL(w.location.href).searchParams.get(PICK_PARAM);
    if (v === "1" || v === SCAN_VALUE) w.sessionStorage.setItem(PICK_KEY, v);
    const stored = w.sessionStorage.getItem(PICK_KEY);
    return stored === "1" || stored === SCAN_VALUE ? stored : null;
  } catch {
    return null;
  }
}
