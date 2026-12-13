import { env } from "cloudflare:workers";
import { ARTICLES } from "../../lib/help";

/** The public pages worth listing: the landing page, the help centre (Dec 12), the privacy policy and terms (Dec 13). */
export function GET() {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${env.APP_ORIGIN}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>${env.APP_ORIGIN}/help</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>
  <url><loc>${env.APP_ORIGIN}/privacy</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>
  <url><loc>${env.APP_ORIGIN}/terms</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>
${ARTICLES.map((a) => `  <url><loc>${env.APP_ORIGIN}/help/${a.slug}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`).join("\n")}
</urlset>
`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
