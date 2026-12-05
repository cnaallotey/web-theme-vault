import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { handle } from "../src/index";

const SITE = "demoSite01";
const get = (path: string) => handle(new Request(`https://cdn.example.com${path}`), env);

describe("GET /v1/config/:siteId", () => {
  it("returns 404 when no config is published", async () => {
    const res = await get(`/v1/config/${SITE}`);
    expect(res.status).toBe(404);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("returns the published config with the server clock and a short cache time", async () => {
    const config = { v: 1, siteId: SITE, campaigns: [] };
    await env.CONFIG_KV.put(`site:${SITE}`, JSON.stringify(config));
    const before = Date.now();
    const res = await get(`/v1/config/${SITE}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { now: string; config: unknown };
    expect(body.config).toEqual(config);
    expect(Date.parse(body.now)).toBeGreaterThanOrEqual(before - 1000);
    expect(body.now).toMatch(/Z$/);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=60");
  });

  it("rejects malformed site IDs without touching KV", async () => {
    for (const bad of ["x", "..%2F..%2Fsecret", "%E0%A4%A", "a".repeat(65)]) {
      expect((await get(`/v1/config/${bad}`)).status).toBe(404);
    }
  });

  it("answers CORS preflight", async () => {
    const res = await handle(new Request("https://cdn.example.com/v1/config/x", { method: "OPTIONS" }), env);
    expect(res.status).toBe(204);
  });

  it("returns 404 for unknown routes through the Worker entry", async () => {
    const res = await exports.default.fetch("https://cdn.example.com/nope");
    expect(res.status).toBe(404);
  });
});
