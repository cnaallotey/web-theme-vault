/** Site IDs are random, URL-safe and 8 to 64 characters long. */
const SITE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidSiteId(value: unknown): value is string {
  return typeof value === "string" && SITE_ID_PATTERN.test(value);
}

/** KV key holding a site's published config (spec: `site:{siteId}`). */
export function siteConfigKey(siteId: string): string {
  return `site:${siteId}`;
}

/** Preview tokens: 32 random letters and digits, carried in `?theme_preview=`. */
const PREVIEW_TOKEN_PATTERN = /^[A-Za-z0-9]{32}$/;

export function isPreviewToken(value: unknown): value is string {
  return typeof value === "string" && PREVIEW_TOKEN_PATTERN.test(value);
}

/** KV key holding a draft config shown only to links that carry the token. */
export function previewConfigKey(token: string): string {
  return `preview:${token}`;
}

/** Site ID used by the dashboard's sample page when previewing a theme without a site. */
export const SAMPLE_SITE_ID = "samplePreview";

/**
 * Install detection ping (spec: "an occasional ping with only the site ID").
 * The body is `{"site":"SITE_ID"}` sent as text/plain, so browsers send it
 * without a CORS preflight. Nothing else about the visitor is included.
 */
export const PING_MAX_BYTES = 128;

export function pingBody(siteId: string): string {
  return JSON.stringify({ site: siteId });
}

export function parsePing(text: string): string | null {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null) return null;
    const site = (value as { site?: unknown }).site;
    return isValidSiteId(site) ? site : null;
  } catch {
    return null;
  }
}

/**
 * Click reports (added Dec 7). The script sends one event per kind per page
 * view, with only the site ID, the campaign ID and a one-letter kind, the same
 * way as the ping: plain text, no cookies, nothing about the visitor.
 */
export const REPORT_EVENTS = {
  s: "banner_view",
  b: "banner_click",
  v: "popup_view",
  p: "popup_click",
  c: "promo_copy",
} as const;
export type ReportEventCode = keyof typeof REPORT_EVENTS;
export type ReportEvent = (typeof REPORT_EVENTS)[ReportEventCode];
/** Views come with every page view, so they have their own rate limit and never crowd out clicks (Dec 12). */
export const VIEW_EVENTS: readonly ReportEvent[] = ["banner_view", "popup_view"];
/**
 * Views are sampled (Dec 13): the script reports 1 in VIEW_SAMPLE of them and each
 * one reported counts as VIEW_SAMPLE, so busy sites write a tenth as often. Clicks
 * and copied codes are still counted one by one. View numbers are estimates.
 */
export const VIEW_SAMPLE = 10;
export const VIEW_CODES: readonly ReportEventCode[] = ["s", "v"];
export const EVENT_MAX_BYTES = 200;
const CAMPAIGN_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function eventBody(siteId: string, campaignId: string, e: ReportEventCode): string {
  return JSON.stringify({ site: siteId, c: campaignId, e });
}

export function parseEvent(text: string): { siteId: string; campaignId: string; event: ReportEvent } | null {
  try {
    const v: unknown = JSON.parse(text);
    if (typeof v !== "object" || v === null) return null;
    const { site, c, e } = v as { site?: unknown; c?: unknown; e?: unknown };
    if (!isValidSiteId(site) || typeof c !== "string" || !CAMPAIGN_ID_PATTERN.test(c)) return null;
    if (typeof e !== "string" || !Object.keys(REPORT_EVENTS).includes(e)) return null;
    return { siteId: site, campaignId: c, event: REPORT_EVENTS[e as ReportEventCode] };
  } catch {
    return null;
  }
}

/**
 * Click-to-pick: a preview link opened from the dashboard with
 * ?theme_pick=1 lets the owner click an element on their own site to get its
 * ID or class. The page and the dashboard talk with these messages only:
 * the page says it is ready, the dashboard answers with the preview token,
 * and only then does the page send the pick, to that dashboard's origin.
 */
export const PICK_PARAM = "theme_pick";
export const PICK_MESSAGE = { ready: "themejs:pick-ready", hello: "themejs:pick-hello", picked: "themejs:picked", scanned: "themejs:scanned" } as const;
/** `?theme_pick=scan` opens the same bar to scan the page for a theme suggestion instead (Dec 12). */
export const SCAN_VALUE = "scan";
