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
