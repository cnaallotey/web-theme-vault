/**
 * Shared between the App Worker and the Delivery Worker.
 * The spec allows the two Workers to share only the config schema, so keep
 * this package free of runtime dependencies and anything account-related.
 *
 * The full published-config schema lands in Phase 2.
 */

export const CONFIG_SCHEMA_VERSION = 1 as const;

/** Site IDs are random, URL-safe and 8 to 64 characters long. */
const SITE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidSiteId(value: unknown): value is string {
  return typeof value === "string" && SITE_ID_PATTERN.test(value);
}

/** KV key holding a site's published config (spec: `site:{siteId}`). */
export function siteConfigKey(siteId: string): string {
  return `site:${siteId}`;
}
