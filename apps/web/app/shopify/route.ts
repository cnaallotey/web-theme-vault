import { env } from "cloudflare:workers";
import { isShopDomain, shopifyKeys, themeEditorLink, verifyShopifyQuery } from "../../lib/server";

/**
 * The Shopify app's page inside Shopify admin (Dec 12): how to turn on the
 * themejs theme embed and where to find the site ID. Opened by Shopify with a
 * signed query; anything unsigned is refused. It reads and stores nothing.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(status: number, body: string, headers: Record<string, string> = {}, head = ""): Response {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>themejs</title>${head}<style>
body{margin:0;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1f36;background:#f6f6f7}
main{max-width:40rem;margin:0 auto;padding:1.5rem}
.card{background:#fff;border-radius:12px;padding:1.25rem 1.5rem;box-shadow:0 1px 2px rgb(0 0 0 / .08)}
h1{font-size:1.4rem;margin:0 0 .5rem}ol{padding-left:1.25rem}li{margin:.6rem 0}
.btn{display:inline-block;margin-top:.25rem;padding:.6rem 1rem;border-radius:8px;background:#182f86;color:#fff;font-weight:600;text-decoration:none}
.muted{color:#5c6170;font-size:.9rem}code{background:#f1f2f4;padding:.1rem .3rem;border-radius:4px}
</style></head><body><main><div class="card">${body}</div></main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", ...headers } });
}

export async function GET(request: Request): Promise<Response> {
  const keys = shopifyKeys(env);
  if (!keys) return page(503, "<h1>The Shopify app is not set up yet</h1><p>Add the script tag to your theme instead. The help centre shows how.</p>");
  const params = new URL(request.url).searchParams;
  const shop = params.get("shop");
  if (!isShopDomain(shop) || !(await verifyShopifyQuery(params, keys.secret))) {
    return page(401, "<h1>Open themejs from your Shopify admin</h1><p>This page only works when Shopify opens it.</p>");
  }
  const app = env.APP_ORIGIN;
  const body = `<h1>Add themejs to your store</h1>
<ol>
<li>In themejs, open your site and copy its <strong>site ID</strong> from the Install card. No account yet? <a href="${esc(app)}/signup" target="_blank" rel="noopener">Sign up</a> and add your store's domain first.</li>
<li><a class="btn" href="${esc(themeEditorLink(shop, keys.apiKey))}" target="_top">Turn on themejs in your theme</a><br><span class="muted">The theme editor opens with the themejs embed switched on. Paste the site ID into it and save.</span></li>
<li>Visit your store, then reload your site's page in themejs. It shows when the script was last seen.</li>
</ol>
<p class="muted">themejs sets no cookies and collects no personal data about your customers. Your themes and campaigns are managed in <a href="${esc(app)}/sites" target="_blank" rel="noopener">your themejs dashboard</a>. Help: <a href="${esc(app)}/help/install" target="_blank" rel="noopener">Install the script</a>.</p>`;
  // Shown inside Shopify admin: only the shop's admin and Shopify's may frame it. App Bridge is Shopify's script for embedded apps.
  const head = `<meta name="shopify-api-key" content="${esc(keys.apiKey)}"><script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>`;
  return page(200, body, { "Content-Security-Policy": `frame-ancestors https://${shop} https://admin.shopify.com` }, head);
}
