import { isValidSiteId, siteConfigKey } from "@theme/shared";

/**
 * Delivery Worker routes (spec):
 *   GET  /theme.js            static asset (packages/embed/dist), never reaches this code
 *   GET  /v1/config/:siteId   published config from KV
 *   GET  /v1/assets/:key      artwork from R2              (Phase 2)
 *   POST /v1/ping             install detection            (Phase 5)
 */

// Public, credential-free responses: any site may read its own config.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
} as const;

// Config may be cached for at most 60 seconds so changes reach visitors
// well inside the 5 minute target, after KV's own propagation delay.
const CONFIG_CACHE = "public, max-age=60";

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...headers },
  });
}

const notFound = () => json({ error: "not_found" }, 404, { "Cache-Control": CONFIG_CACHE });

export async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const config = url.pathname.match(/^\/v1\/config\/([^/]+)$/);
  if (config && request.method === "GET") {
    // Valid IDs are URL-safe, so the raw path segment is checked as-is.
    const siteId = config[1];
    if (!isValidSiteId(siteId)) return notFound();
    const stored = await env.CONFIG_KV.get(siteConfigKey(siteId), "text");
    if (stored === null) return notFound();
    return new Response(stored, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": CONFIG_CACHE,
        ...CORS,
      },
    });
  }

  return json({ error: "not_found" }, 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch {
      // Never leak internals. The embed script treats any error as "do nothing".
      return json({ error: "unavailable" }, 503, { "Cache-Control": "no-store" });
    }
  },
} satisfies ExportedHandler<Env>;
