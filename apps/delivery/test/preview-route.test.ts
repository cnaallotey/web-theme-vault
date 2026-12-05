import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { handle } from "../src/index";

const get = (path: string) => handle(new Request(`https://cdn.example.com${path}`), env);
const TOKEN = "A".repeat(16) + "b".repeat(16);

describe("GET /v1/preview/:token", () => {
  it("serves the draft config with the server clock and no caching", async () => {
    const config = { v: 1, siteId: "demoSite01", campaigns: [] };
    await env.CONFIG_KV.put(`preview:${TOKEN}`, JSON.stringify(config));
    const res = await get(`/v1/preview/${TOKEN}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { now: string; config: unknown };
    expect(body.config).toEqual(config);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("returns 404 for unknown, expired or malformed tokens", async () => {
    for (const t of ["B".repeat(32), "short", "../site:demoSite01", "%2e%2e"]) {
      expect((await get(`/v1/preview/${t}`)).status, t).toBe(404);
    }
  });

  it("never serves a live site config through the preview route", async () => {
    await env.CONFIG_KV.put("site:demoSite01", "{}");
    expect((await get("/v1/preview/site:demoSite01")).status).toBe(404);
  });
});
