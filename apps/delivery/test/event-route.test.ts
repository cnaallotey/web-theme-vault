import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { handle } from "../src/index";

/** Click reports (added Dec 7). */

const NOW = new Date("2026-12-10T12:00:00Z");

function send(body: string, origin: string | null = "https://shop.example.com", now = NOW) {
  const headers: Record<string, string> = { "Content-Type": "text/plain;charset=UTF-8", "Content-Length": String(new TextEncoder().encode(body).length) };
  if (origin !== null) headers.Origin = origin;
  return handle(new Request("https://cdn.example.com/v1/event", { method: "POST", headers, body }), env, now);
}
const ev = (site: string, c: string, e: string) => JSON.stringify({ site, c, e });

let n = 0;
/** A fresh site and campaign per test, so the per-site rate limiter starts empty. */
async function setup(status = "published", domain = "shop.example.com") {
  const site = `eventSite${String(++n).padStart(3, "0")}${Math.random().toString(36).slice(2, 8)}`;
  const campaign = `cmp_${site}`;
  const at = NOW.toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO accounts (id, name, created_at) VALUES (?, 'Events', ?)").bind(`acc_${site}`, at),
    env.DB.prepare("INSERT INTO sites (id, account_id, domain, created_at) VALUES (?, ?, ?, ?)").bind(site, `acc_${site}`, domain, at),
    env.DB.prepare(
      `INSERT INTO campaigns (id, site_id, theme_id, settings, starts_at, ends_at, status, created_at, updated_at)
       VALUES (?, ?, 'builtin-christmas', '{}', '2026-12-01T00:00:00Z', '2026-12-27T00:00:00Z', ?, ?, ?)`,
    ).bind(campaign, site, status, at, at),
  ]);
  return { site, campaign };
}

async function counts(campaign: string) {
  const { results } = await env.DB.prepare("SELECT day, event, count FROM campaign_stats WHERE campaign_id = ? ORDER BY day, event")
    .bind(campaign)
    .all<{ day: string; event: string; count: number }>();
  return results;
}

describe("POST /v1/event", () => {
  it("counts each kind per UTC day, and nothing else about the visitor", async () => {
    const { site, campaign } = await setup();
    for (const e of ["s", "s", "s", "b", "b", "v", "p", "c"]) expect((await send(ev(site, campaign, e))).status).toBe(204);
    await send(ev(site, campaign, "b"), "https://www.shop.example.com", new Date("2026-12-11T00:00:01Z"));
    expect(await counts(campaign)).toEqual([
      { day: "2026-12-10", event: "banner_click", count: 2 },
      { day: "2026-12-10", event: "banner_view", count: 30 }, // Each reported view counts as 10 (Dec 13).
      { day: "2026-12-10", event: "popup_click", count: 1 },
      { day: "2026-12-10", event: "popup_view", count: 10 },
      { day: "2026-12-10", event: "promo_copy", count: 1 },
      { day: "2026-12-11", event: "banner_click", count: 1 },
    ]);
    const columns = (await env.DB.prepare("SELECT name FROM pragma_table_info('campaign_stats')").all<{ name: string }>()).results.map((c) => c.name);
    expect(columns).toEqual(["campaign_id", "day", "event", "count"]);
  });

  it("counts only from the site's own domain", async () => {
    const { site, campaign } = await setup();
    for (const origin of ["https://evil.example.net", "https://shop.example.com.evil.net", "null", null]) {
      expect((await send(ev(site, campaign, "b"), origin)).status).toBe(204);
    }
    expect(await counts(campaign)).toEqual([]);
  });

  it("counts only published campaigns of that site", async () => {
    const draft = await setup("draft");
    const off = await setup("off");
    const other = await setup();
    await send(ev(draft.site, draft.campaign, "b"));
    await send(ev(off.site, off.campaign, "b"));
    // Another site's campaign, sent under this site's ID.
    await send(ev(draft.site, other.campaign, "b"));
    expect([...(await counts(draft.campaign)), ...(await counts(off.campaign)), ...(await counts(other.campaign))]).toEqual([]);
  });

  it("refuses bodies that are not one small event", async () => {
    const { site, campaign } = await setup();
    for (const body of ["", "nope", "[]", ev(site, campaign, "x"), ev(site, campaign, "banner_click"), ev("short", campaign, "b"), ev(site, "bad id!", "b"), ev(site, campaign, "toString")]) {
      expect((await send(body)).status, body).toBe(400);
    }
    expect((await send(JSON.stringify({ site, c: campaign, e: "b", pad: "x".repeat(200) }))).status).toBe(400);
    expect(await counts(campaign)).toEqual([]);
  });

  it("is rate limited per site", async () => {
    const { site, campaign } = await setup();
    let limited = 0;
    // The limit is 300 a minute in fixed windows. 650 requests put more than 300
    // into one window even when the run crosses a window boundary.
    for (let i = 0; i < 650; i++) if ((await send(ev(site, campaign, "b"))).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);
    // Views have their own limit (Dec 12): clicks used up, a banner view still counts.
    expect((await send(ev(site, campaign, "s"))).status).toBe(204);
    expect((await counts(campaign)).find((r) => r.event === "banner_view")?.count).toBe(10);
  }, 30_000);
});
