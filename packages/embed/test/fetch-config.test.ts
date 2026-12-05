import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchConfig } from "../src/fetch-config";
import { CDN, SITE, demoConfig, deliveryFetch, jsonResponse } from "./helpers";

const URL_ = `${CDN}/v1/config/${SITE}`;
const NOW = "2026-12-10T12:00:00.000Z";
const load = (f: any, timeout = 8000) => fetchConfig(URL_, SITE, f, timeout);

afterEach(() => vi.useRealTimers());

describe("fetchConfig", () => {
  it("returns the validated config and the server clock offset", async () => {
    vi.useFakeTimers({ now: Date.parse(NOW) - 60_000 }); // visitor clock 1 minute slow
    const r = await load(deliveryFetch(NOW));
    expect(r?.config.campaigns[0]?.id).toBe("demo-christmas-2026");
    expect(r?.clockOffset).toBe(60_000);
  });

  it("sends no cookies and no referrer", async () => {
    const f = deliveryFetch(NOW);
    await load(f);
    expect(f.mock.calls[0]![1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", mode: "cors" });
  });

  const failures: [string, () => any][] = [
    ["network error", () => vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))],
    ["404", () => vi.fn().mockResolvedValue(jsonResponse({ error: "not_found" }, 404))],
    ["500", () => vi.fn().mockResolvedValue(jsonResponse("oops", 500))],
    ["invalid JSON", () => vi.fn().mockResolvedValue(jsonResponse("<html>not json</html>"))],
    ["JSON that is not an object", () => vi.fn().mockResolvedValue(jsonResponse("[1,2]"))],
    ["missing server time", () => vi.fn().mockResolvedValue(jsonResponse({ config: demoConfig() }))],
    ["config for another site", () => deliveryFetch(NOW, { ...demoConfig(), siteId: "otherSite1" })],
    ["config that fails validation", () => {
      const c = demoConfig();
      c.campaigns[0].theme.banner.link.url = "javascript:alert(1)";
      return deliveryFetch(NOW, c);
    }],
    ["fetch throwing synchronously", () => vi.fn(() => { throw new Error("blocked by CSP"); })],
  ];
  for (const [name, make] of failures) {
    it(`returns null on ${name}`, async () => {
      await expect(load(make())).resolves.toBeNull();
    });
  }

  it("gives up after the timeout", async () => {
    vi.useFakeTimers();
    const hanging = vi.fn(
      (_u: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const pending = load(hanging, 8000);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(pending).resolves.toBeNull();
  });
});
