import { env } from "cloudflare:workers";
import { isPreviewToken, isValidSiteId } from "@theme/shared";

/**
 * A plain sample shop page that loads the real embed script in preview mode.
 * The dashboard shows it in a frame. It holds no account data: the preview
 * token in the URL is what selects the draft, and it expires on its own.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const site = url.searchParams.get("site");
  const token = url.searchParams.get("theme_preview");
  if (!isValidSiteId(site) || !isPreviewToken(token)) return new Response("Not found", { status: 404 });

  // Both values are checked against strict patterns above, so they are safe in HTML.
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sample shop</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#1f2937;background:#f8fafc}
.w{max-width:960px;margin:0 auto;padding:0 20px}header{background:#fff;border-bottom:1px solid #e5e7eb}
header .w{display:flex;justify-content:space-between;align-items:center;min-height:60px;flex-wrap:wrap}
nav a{margin-left:16px;color:#334155;text-decoration:none}h1{font-size:40px;line-height:1.1;margin:40px 0 8px}
.btn,button{font:600 15px/1 system-ui,sans-serif;padding:12px 18px;border-radius:6px;border:1px solid transparent;cursor:pointer;display:inline-block;text-decoration:none}
.p{background:#2563eb;color:#fff}.g{background:transparent;color:#2563eb;border-color:#2563eb}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px;margin:24px 0 48px}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:16px}.img{height:90px;border-radius:8px;background:#e2e8f0;margin-bottom:10px}
.accent{border-left:6px solid var(--theme-accent,#94a3b8);background:#fff;padding:12px 16px;border-radius:8px}
footer{background:#0f172a;color:#cbd5e1;padding:28px 0 90px}footer a{color:#e2e8f0}
</style>
<script async src="${env.DELIVERY_ORIGIN}/theme.js" data-site="${site}"></script>
</head><body>
<header><div class="w"><strong class="logo">Sample Shop</strong><nav><a href="#">Home</a><a href="#">Gifts</a><a href="#">Contact</a></nav></div></header>
<main class="w">
<h1>Gifts for everyone</h1><p>A sample page for previewing themes. <a href="#">Read more</a></p>
<p><button class="p" type="button">Shop now</button> <a class="btn g" href="#">View gifts</a></p>
<div class="accent">This box uses the theme's accent colour.</div>
<h2>Popular</h2>
<div class="grid">
<div class="card product-card"><div class="img"></div><h3>Wool scarf</h3><button class="p" type="button">Add to cart</button></div>
<div class="card product-card"><div class="img"></div><h3>Tea sampler</h3><button class="p" type="button">Add to cart</button></div>
<div class="card product-card"><div class="img"></div><h3>Candle set</h3><a class="btn g" href="#">Details</a></div>
</div>
</main>
<footer><div class="w">Sample Shop footer. <a href="#">Contact</a></div></footer>
</body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      // Framed by the dashboard in a sandbox (opaque origin), where X-Frame-Options
      // SAMEORIGIN would block it. frame-ancestors checks the parent pages instead.
      "Content-Security-Policy": "frame-ancestors 'self'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
