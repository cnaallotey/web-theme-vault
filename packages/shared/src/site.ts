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
