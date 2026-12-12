import { env } from "cloudflare:workers";

/** Search engines may index the landing page and the help centre (Dec 12); the signed-in app, previews and token links stay out. */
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
    // Pages added since Dec 7, and the token pages (approval links, invitations), stay out too.
    ...["/groups", "/planner", "/reports", "/clients", "/team", "/activity", "/files", "/client", "/approve", "/join", "/shopify", "/billing"].map((p) => `Disallow: ${p}`),
    "Allow: /help",
    "",
    `Sitemap: ${env.APP_ORIGIN}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
