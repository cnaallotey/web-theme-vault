import { eventBody, pingBody, type ReportEventCode } from "@theme/shared";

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
 * the site ID, the campaign ID and the kind (see REPORT_EVENTS).
 */
export function eventSender(base: string, siteId: string, campaignId: string, fetchImpl: typeof fetch): (e: ReportEventCode) => void {
  const sent = new Set<string>();
  return (e) => {
    if (sent.has(e)) return;
    sent.add(e);
    post(`${base}/v1/event`, eventBody(siteId, campaignId, e), fetchImpl);
  };
}
