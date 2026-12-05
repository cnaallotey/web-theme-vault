import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start, type Controller } from "../src/boot";
import { sendPing } from "../src/ping";
import { claimPing, PING_EVERY_MS } from "../src/storage";
import { CDN, SITE, demoConfig, jsonResponse, resetPage, scriptTag } from "./helpers";

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
let controller: Controller | null = null;

/** Answers config and preview requests like the Delivery Worker; pings get 204. */
function delivery(config: unknown = demoConfig()) {
  return vi.fn<typeof fetch>(async (input) => {
    const path = String(input).replace(CDN, "");
    if (path === "/v1/ping") return new Response(null, { status: 204 });
    if (path.startsWith("/v1/config/") || path.startsWith("/v1/preview/")) return jsonResponse({ now: new Date(NOW).toISOString(), config });
    return jsonResponse({ error: "not_found" }, 404);
  });
}
const pings = (f: ReturnType<typeof delivery>) => f.mock.calls.filter(([url]) => String(url) === `${CDN}/v1/ping`);

beforeEach(() => {
  resetPage("/");
  sessionStorage.clear();
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  controller?.stop();
  controller = null;
  vi.useRealTimers();
});

describe("install ping", () => {
  it("sends only the site ID, with no cookies and no referrer", async () => {
    const f = delivery();
    controller = await start(scriptTag(), { fetchImpl: f });
    const calls = pings(f);
    expect(calls).toHaveLength(1);
    const init = calls[0]![1]!;
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ site: SITE }));
    expect(init.credentials).toBe("omit");
    expect(init.referrerPolicy).toBe("no-referrer");
    expect(init.headers).toBeUndefined(); // text/plain: no CORS preflight
  });

  it("pings at most once a day per browser", async () => {
    const f = delivery();
    controller = await start(scriptTag(), { fetchImpl: f });
    controller?.stop();
    for (const later of [NOW + 60_000, NOW + PING_EVERY_MS - 1]) {
      resetPage("/");
      localStorage.setItem(`tpv1:ping:${SITE}`, String(NOW));
      vi.setSystemTime(later);
      controller = await start(scriptTag(), { fetchImpl: f });
      controller?.stop();
    }
    expect(pings(f)).toHaveLength(1);
    resetPage("/");
    localStorage.setItem(`tpv1:ping:${SITE}`, String(NOW));
    vi.setSystemTime(NOW + PING_EVERY_MS);
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(pings(f)).toHaveLength(2);
  });

  it("pings even when no campaign is live, so new installs are detected", async () => {
    const f = delivery({ v: 1, siteId: SITE, campaigns: [] });
    await start(scriptTag(), { fetchImpl: f });
    expect(pings(f)).toHaveLength(1);
  });

  it("does not ping on checkout, on skipped paths or in preview mode", async () => {
    const f = delivery({ ...demoConfig(), excludePaths: ["/account"] });
    resetPage("/checkout");
    await start(scriptTag(), { fetchImpl: f });
    resetPage("/account/orders");
    await start(scriptTag(), { fetchImpl: f });
    resetPage(`/?theme_preview=${"Pv".repeat(16)}`);
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(pings(f)).toHaveLength(0);
  });

  it("does not ping when the config could not be loaded", async () => {
    const f = vi.fn<typeof fetch>(async () => jsonResponse({ error: "not_found" }, 404));
    await start(scriptTag(), { fetchImpl: f });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("does not ping when storage is blocked, so it never pings on every page", () => {
    const blocked = { localStorage: { getItem: () => { throw new Error("blocked"); } } } as unknown as Window;
    expect(claimPing(blocked, SITE, NOW)).toBe(false);
  });

  it("pings again if the stored time is in the future (clock moved back)", () => {
    localStorage.setItem(`tpv1:ping:${SITE}`, String(NOW + 1000));
    expect(claimPing(window, SITE, NOW)).toBe(true);
  });

  it("never throws into the page when the request fails", async () => {
    expect(() => sendPing(CDN, SITE, () => Promise.reject(new Error("offline")))).not.toThrow();
    expect(() => sendPing(CDN, SITE, () => { throw new Error("sync"); })).not.toThrow();
    const f = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/v1/ping")) throw new Error("offline");
      return jsonResponse({ now: new Date(NOW).toISOString(), config: demoConfig() });
    });
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(controller).not.toBeNull();
  });
});
