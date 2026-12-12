import { isAssetKey, isFontKey, isPreviewToken, isValidSiteId, previewConfigKey, siteConfigKey } from "@theme/shared";
import { CONFIG_CACHE, CORS, KV_CACHE_TTL } from "./http";
import { countEvent } from "./event";
import { ping } from "./ping";

/**
 * Delivery Worker routes (spec):
 *   GET  /theme.js            static asset (packages/embed/dist), never reaches this code
 *   GET  /v1/config/:siteId   published config from KV, plus the server's clock
 *   GET  /v1/assets/:key      artwork from R2: built-in, and uploaded pictures and fonts under u/
 *   GET  /v1/preview/:token   draft config behind a private, expiring preview link
 *   POST /v1/ping             install detection: writes only sites.last_seen_at
 */

// Only `default` and `handle` may be exported from this entry module: Workers
// treat every named export as an entry point (test/entry-exports.test.ts).

const ASSET_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  // Uploaded fonts (changed Dec 7).
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...headers },
  });
}

const notFound = (cache = CONFIG_CACHE) => json({ error: "not_found" }, 404, { "Cache-Control": cache });

async function getConfig(siteId: string | undefined, env: Env): Promise<Response> {
  // Valid IDs are URL-safe, so the raw path segment is checked as-is.
  if (!isValidSiteId(siteId)) return notFound();
  const stored = await env.CONFIG_KV.get(siteConfigKey(siteId), { type: "text", cacheTtl: KV_CACHE_TTL });
  if (stored === null) return notFound();
  // The stored value is JSON written by the App Worker after validation, so it is
  // embedded as-is. `now` lets the script schedule against the server's clock.
  return new Response(withClock(stored), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": CONFIG_CACHE, ...CORS },
  });
}

const withClock = (stored: string) => `{"now":${JSON.stringify(new Date().toISOString())},"config":${stored}}`;

async function getPreview(token: string | undefined, env: Env): Promise<Response> {
  if (!isPreviewToken(token)) return notFound("no-store");
  // Read fresh every time (no KV edge cache): an owner previews right after saving.
  const stored = await env.CONFIG_KV.get(previewConfigKey(token), "text");
  if (stored === null) return notFound("no-store");
  return new Response(withClock(stored), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", ...CORS },
  });
}

async function getAsset(rawKey: string | undefined, env: Env): Promise<Response> {
  const key = rawKey ?? "";
  if (!isAssetKey(key) && !isFontKey(key)) return notFound("public, max-age=300");
  const object = await env.ARTWORK.get(key);
  if (!object) return notFound("public, max-age=300");
  const ext = key.slice(key.lastIndexOf(".") + 1);
  return new Response(object.body, {
    headers: {
      // Type comes from the extension, never from stored metadata.
      "Content-Type": ASSET_TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=86400",
      ETag: object.httpEtag,
      "X-Content-Type-Options": "nosniff",
      // SVGs opened directly cannot run script on this origin.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function handle(request: Request, env: Env, now = new Date()): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (request.method === "GET") {
    const config = pathname.match(/^\/v1\/config\/([^/]+)$/);
    if (config) return getConfig(config[1], env);
    const preview = pathname.match(/^\/v1\/preview\/([^/]+)$/);
    if (preview) return getPreview(preview[1], env);
    const asset = pathname.match(/^\/v1\/assets\/(.+)$/);
    if (asset) return getAsset(asset[1], env);
  }

  if (request.method === "POST" && pathname === "/v1/ping") return ping(request, env, now);
  if (request.method === "POST" && pathname === "/v1/event") return countEvent(request, env, now);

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
