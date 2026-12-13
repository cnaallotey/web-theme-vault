import { eventBody, pingBody, VIEW_CODES, VIEW_SAMPLE, type ReportEventCode } from "@theme/shared";

/**
 * Fire and forget: no cookies, no referrer, nothing about the visitor, and a
 * plain-text body so the browser sends no preflight. Failures are ignored;
 * the page never waits for it.
 */
function post(url: string, body: string, fetchImpl: typeof fetch): void {
  try {
    fetchImpl(url, { method: "POST", body, credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }).catch(() => undefined);
  } catch {
    // Never let reporting affect the page.
  }
}

/** Tells the platform the script is installed (spec: "an occasional ping with only the site ID"). */
export function sendPing(base: string, siteId: string, fetchImpl: typeof fetch): void {
  post(`${base}/v1/ping`, pingBody(siteId), fetchImpl);
}

/**
 * Click reports: sends each kind of event at most once per page view, with only
 * the site ID, the campaign ID and the kind (see REPORT_EVENTS). Views go for
 * 1 in VIEW_SAMPLE page views only (Dec 13); `random` is for tests.
 */
export function eventSender(base: string, siteId: string, campaignId: string, fetchImpl: typeof fetch, random = Math.random): (e: ReportEventCode) => void {
  const sent = new Set<string>();
  return (e) => {
    if (sent.has(e)) return;
    sent.add(e);
    if (VIEW_CODES.includes(e) && random() * VIEW_SAMPLE >= 1) return;
    post(`${base}/v1/event`, eventBody(siteId, campaignId, e), fetchImpl);
  };
}
