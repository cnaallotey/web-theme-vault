import { isObject, ornamentList, parseUtc, validateSiteConfigWith, type SiteConfig } from "@theme/shared";

export interface LoadedConfig {
  config: SiteConfig;
  /** Add to Date.now() to get the server's time. Ignores a wrong visitor clock. */
  clockOffset: number;
}

/**
 * Fetches and validates the published config. Returns null on any problem:
 * network error, timeout, non-200, bad JSON, wrong shape or wrong site.
 * Sends no cookies and no referrer, so no visitor data reaches the platform.
 */
export async function fetchConfig(
  url: string,
  siteId: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<LoadedConfig | null> {
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, {
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: ctrl?.signal,
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    const receivedAt = Date.now();
    if (!isObject(body)) return null;
    const serverNow = parseUtc(body.now);
    // Ornaments are checked in full by the ornament engine, which is all that uses them.
    const result = validateSiteConfigWith(body.config, ornamentList);
    if (serverNow === null || !result.ok || result.value.siteId !== siteId) return null;
    return { config: result.value, clockOffset: serverNow - receivedAt };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
