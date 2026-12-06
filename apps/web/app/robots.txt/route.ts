import { env } from "cloudflare:workers";

/** Search engines may index the landing page; the signed-in app and previews stay out. */
export function GET() {
  const body = [
    "User-agent: *",
    "Allow: /$",
    "Disallow: /sites",
    "Disallow: /campaigns",
    "Disallow: /themes",
    "Disallow: /preview",
    "Disallow: /auth",
    "Disallow: /check-email",
    "Disallow: /signin",
    "Disallow: /signup",
    "Disallow: /api",
    "",
    `Sitemap: ${env.APP_ORIGIN}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
