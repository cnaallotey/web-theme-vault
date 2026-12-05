import { env } from "cloudflare:workers";

/** Where the owner opens a preview of their real site. */
export function sitePreviewUrl(domain: string, token: string): string {
  // The demo shop runs on a local port; real sites are always https.
  const origin = domain === "localhost" ? (env.LOCALHOST_SITE_ORIGIN ?? "http://localhost") : `https://${domain}`;
  return `${origin}/?theme_preview=${token}`;
}

/** The dashboard's sample shop page, loading the real embed script in preview mode. */
export function samplePreviewUrl(siteId: string, token: string): string {
  return `/preview/sample?site=${encodeURIComponent(siteId)}&theme_preview=${token}`;
}
