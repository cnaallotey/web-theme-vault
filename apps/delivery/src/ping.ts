import { parsePing, PING_MAX_BYTES, siteConfigKey } from "@theme/shared";
import { CORS, KV_CACHE_TTL } from "./http";

// last_seen_at moves at most this often per site, so busy sites cause few D1 writes.
export const SEEN_RESOLUTION_MS = 10 * 60 * 1000;

const empty = (status: number) => new Response(null, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

/**
 * Host names a ping's Origin may match: the host itself, and the same host
 * with or without "www.", so a site added as example.com also counts pings
 * from www.example.com. Missing, opaque ("null") or non-web origins match nothing.
 */
export function originHosts(origin: string | null): [string, string] | null {
  if (!origin || origin === "null") return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return null;
  return host.startsWith("www.") ? [host, host.slice(4)] : [host, `www.${host}`];
}

/**
 * Records that a site's script is installed. Answers 204 whether or not
 * anything was recorded, so it never reveals which site IDs exist.
 * Order: cheap checks, then the rate limiter, then a cached KV read that
 * proves the site exists, and only then one conditional D1 write.
 */
export async function ping(request: Request, env: Env, now: Date): Promise<Response> {
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0 || length > PING_MAX_BYTES) return empty(400);
  const siteId = parsePing(await request.text());
  if (!siteId) return empty(400);
  // Only pages on the site's own domain count, so the snippet pasted somewhere
  // else (or the dashboard's sample preview page) does not mark a site as installed.
  const hosts = originHosts(request.headers.get("origin"));
  if (!hosts) return empty(204);
  // Keyed on the site ID only: no visitor IP or other personal data is used.
  const { success } = await env.PING_LIMITER.limit({ key: siteId });
  if (!success) return empty(429);
  if ((await env.CONFIG_KV.get(siteConfigKey(siteId), { type: "text", cacheTtl: KV_CACHE_TTL })) === null) return empty(204);
  await env.DB.prepare(
    `UPDATE sites SET last_seen_at = ?1
     WHERE id = ?2 AND domain IN (?3, ?4) AND (last_seen_at IS NULL OR last_seen_at < ?5)`,
  )
    .bind(now.toISOString(), siteId, hosts[0], hosts[1], new Date(now.getTime() - SEEN_RESOLUTION_MS).toISOString())
    .run();
  return empty(204);
}
