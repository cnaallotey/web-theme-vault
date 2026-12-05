import { pingBody } from "@theme/shared";

/**
 * Tells the platform the script is installed (spec: "an occasional ping with
 * only the site ID"). Fire and forget: no cookies, no referrer, nothing about
 * the visitor, and a plain-text body so the browser sends no preflight.
 * Failures are ignored; the page never waits for it.
 */
export function sendPing(base: string, siteId: string, fetchImpl: typeof fetch): void {
  try {
    fetchImpl(`${base}/v1/ping`, {
      method: "POST",
      body: pingBody(siteId),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Never let detection affect the page.
  }
}
