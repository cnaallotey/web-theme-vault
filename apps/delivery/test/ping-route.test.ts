import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { handle } from "../src/index";
import { originHosts, SEEN_RESOLUTION_MS } from "../src/ping";

const NOW = new Date("2026-12-10T12:00:00Z");

function ping(body: string, origin: string | null = "https://shop.example.com", now = NOW, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { "Content-Type": "text/plain;charset=UTF-8", "Content-Length": String(new TextEncoder().encode(body).length), ...extra };
  if (origin !== null) headers.Origin = origin;
  return handle(new Request("https://cdn.example.com/v1/ping", { method: "POST", headers, body }), env, now);
}
const body = (site: string) => JSON.stringify({ site });

async function lastSeen(id: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT last_seen_at FROM sites WHERE id = ?").bind(id).first<{ last_seen_at: string | null }>();
  return row?.last_seen_at ?? null;
}

let siteCounter = 0;
/** A fresh site per test, so the per-site rate limiter starts empty. */
async function addSite(domain = "shop.example.com", published = true): Promise<string> {
  const id = `pingSite${String(++siteCounter).padStart(4, "0")}${Math.random().toString(36).slice(2, 8)}`;
  // One account per site: two accounts may add the same domain.
  await env.DB.prepare("INSERT INTO accounts (id, name, created_at) VALUES (?, 'Ping', ?)").bind(`acc_${id}`, NOW.toISOString()).run();
  await env.DB.prepare("INSERT INTO sites (id, account_id, domain, created_at) VALUES (?, ?, ?, ?)").bind(id, `acc_${id}`, domain, NOW.toISOString()).run();
  if (published) await env.CONFIG_KV.put(`site:${id}`, JSON.stringify({ v: 1, siteId: id, campaigns: [] }));
  return id;
}

describe("POST /v1/ping", () => {
  let id: string;
  beforeEach(async () => {
    id = await addSite();
  });

  it("records last_seen_at for a ping from the site's own domain", async () => {
    const res = await ping(body(id));
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(await lastSeen(id)).toBe(NOW.toISOString());
  });

  it("accepts the domain with or without www", async () => {
    expect((await ping(body(id), "https://www.shop.example.com")).status).toBe(204);
    expect(await lastSeen(id)).toBe(NOW.toISOString());
    const bare = await addSite("www.bare.example");
    await ping(body(bare), "https://bare.example");
    expect(await lastSeen(bare)).toBe(NOW.toISOString());
  });

  it("ignores pings from other domains, opaque origins and no origin, without saying so", async () => {
    for (const origin of ["https://evil.example", "https://example.com", "https://shop.example.com.evil.example", "null", null, "file://"]) {
      const res = await ping(body(id), origin);
      expect(res.status, String(origin)).toBe(204);
    }
    expect(await lastSeen(id)).toBeNull();
  });

  it("answers the same for unknown sites and never creates rows", async () => {
    const res = await ping(body("unknownSite99"));
    expect(res.status).toBe(204);
    const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM sites WHERE id = 'unknownSite99'").first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it("skips D1 when the site has no config in KV", async () => {
    const unpublished = await addSite("quiet.example.com", false);
    await ping(body(unpublished), "https://quiet.example.com");
    expect(await lastSeen(unpublished)).toBeNull();
  });

  it("rejects malformed, oversized or chunked bodies", async () => {
    for (const b of ["", "not json", "{}", '{"site":"bad id!"}', '{"site":"short"}', "[]", "null"]) {
      expect((await ping(b)).status, b).toBe(400);
    }
    expect((await ping(JSON.stringify({ site: id, pad: "x".repeat(200) }))).status).toBe(400);
    const noLength = new Request("https://cdn.example.com/v1/ping", {
      method: "POST",
      headers: { Origin: "https://shop.example.com" },
      body: new Blob([body(id)]).stream(),
      // @ts-expect-error duplex is required for stream bodies in workerd
      duplex: "half",
    });
    expect((await handle(noLength, env, NOW)).status).toBe(400);
    expect(await lastSeen(id)).toBeNull();
  });

  it("moves last_seen_at at most every 10 minutes", async () => {
    await ping(body(id));
    const soon = new Date(NOW.getTime() + SEEN_RESOLUTION_MS - 1000);
    await ping(body(id), undefined, soon);
    expect(await lastSeen(id)).toBe(NOW.toISOString());
    const later = new Date(NOW.getTime() + SEEN_RESOLUTION_MS + 1000);
    await ping(body(id), undefined, later);
    expect(await lastSeen(id)).toBe(later.toISOString());
  });

  it("rate limits pings per site ID (10 a minute)", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await ping(body(id))).status);
    expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
    // Another site has its own budget.
    const other = await addSite("other.example.com");
    expect((await ping(body(other), "https://other.example.com")).status).toBe(204);
  });

  it("only allows POST", async () => {
    const res = await handle(new Request("https://cdn.example.com/v1/ping"), env, NOW);
    expect(res.status).toBe(404);
  });
});

describe("originHosts", () => {
  it("maps an Origin to the host with and without www", () => {
    expect(originHosts("https://Shop.Example.com")).toEqual(["shop.example.com", "www.shop.example.com"]);
    expect(originHosts("https://www.example.com:8443")).toEqual(["www.example.com", "example.com"]);
    expect(originHosts("http://localhost:8788")).toEqual(["localhost", "www.localhost"]);
  });

  it("matches nothing for missing, opaque or non-web origins", () => {
    for (const o of [null, "", "null", "file://", "chrome-extension://abc", "not a url"]) expect(originHosts(o), String(o)).toBeNull();
  });
});
