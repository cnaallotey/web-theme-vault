import { EVENT_MAX_BYTES, parseEvent, VIEW_EVENTS, VIEW_SAMPLE } from "@theme/shared";
import { CORS } from "./http";
import { originHosts } from "./ping";

const empty = (status: number) => new Response(null, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

/**
 * Counts one report event (banner view, banner click, popup view, popup click,
 * promo copy). Stores only a count per campaign, UTC day and event: no IP address,
 * user agent or anything else about the visitor.
 *
 * Counted only when the campaign is published on that site and the request
 * comes from the site's own domain, checked in the same statement that counts,
 * so a forged or stray event writes nothing. Always answers 204, so it never
 * reveals which sites or campaigns exist.
 */
export async function countEvent(request: Request, env: Env, now: Date): Promise<Response> {
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0 || length > EVENT_MAX_BYTES) return empty(400);
  const ev = parseEvent(await request.text());
  if (!ev) return empty(400);
  const hosts = originHosts(request.headers.get("origin"));
  if (!hosts) return empty(204);
  // Keyed on the site ID only. Over the limit, events are dropped, not queued.
  // Views (banner and popup) have their own limit, so a busy site's views never use up its clicks (Dec 12).
  const view = VIEW_EVENTS.includes(ev.event);
  const limiter = view ? env.VIEW_LIMITER : env.EVENT_LIMITER;
  const { success } = await limiter.limit({ key: ev.siteId });
  if (!success) return empty(429);
  await env.DB.prepare(
    `INSERT INTO campaign_stats (campaign_id, day, event, count)
     SELECT c.id, ?1, ?2, ?7 FROM campaigns c JOIN sites s ON s.id = c.site_id
     WHERE c.id = ?3 AND c.site_id = ?4 AND c.status = 'published' AND s.domain IN (?5, ?6)
     ON CONFLICT (campaign_id, day, event) DO UPDATE SET count = count + ?7`,
  )
    // The script reports 1 in VIEW_SAMPLE views (Dec 13), so each one counts as that many.
    .bind(now.toISOString().slice(0, 10), ev.event, ev.campaignId, ev.siteId, hosts[0], hosts[1], view ? VIEW_SAMPLE : 1)
    .run();
  return empty(204);
}
