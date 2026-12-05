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

const PREVIEW_PARAM = "theme_preview";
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
    w.sessionStorage.removeItem(PREVIEW_KEY);
  } catch {
    // Nothing stored.
  }
}
