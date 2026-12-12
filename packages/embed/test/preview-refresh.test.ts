import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REFRESH_MS, start, type Controller } from "../src/boot";
import { CDN, SITE, demoConfig, jsonResponse, pageStyle, resetPage, scriptTag, shadow, themeNodes } from "./helpers";

const LIVE = "2026-12-10T12:00:00.000Z";
const TOKEN = "Pv".repeat(16);
let controller: Controller | null = null;

/** A fetch that answers per URL, like the Delivery Worker. */
function router(routes: Record<string, () => unknown>) {
  return vi.fn<typeof fetch>(async (input) => {
    const path = String(input).replace(CDN, "");
    const body = routes[path];
    if (!body) return jsonResponse({ error: "not_found" }, 404);
    const value = body();
    return value instanceof Error ? Promise.reject(value) : jsonResponse({ now: new Date(Date.now()).toISOString(), config: value });
  });
}

const previewConfig = () => {
  const c = demoConfig();
  c.campaigns[0].id = "preview-abc";
  c.campaigns[0].theme.banner.text = "DRAFT banner";
  return c;
};

beforeEach(() => {
  resetPage("/");
  sessionStorage.clear();
  vi.useFakeTimers({ now: Date.parse(LIVE) });
  // Install pings are covered in ping.test.ts; here only config requests are counted.
  localStorage.setItem(`tpv1:ping:${SITE}`, String(Date.parse(LIVE)));
});
afterEach(() => {
  controller?.stop();
  controller = null;
  vi.useRealTimers();
});


/** Config fetches only: since Dec 12 the script also posts a banner view. */
const configFetches = (f: { mock: { calls: unknown[][] } }) => f.mock.calls.filter(([url]) => String(url).includes("/v1/config/")).length;
describe("preview links", () => {
  it("shows the draft for ?theme_preview=TOKEN, with a preview label", async () => {
    history.replaceState(null, "", `/?theme_preview=${TOKEN}`);
    const f = router({ [`/v1/preview/${TOKEN}`]: previewConfig, [`/v1/config/${SITE}`]: demoConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(shadow()?.querySelector(".text")?.textContent).toBe("DRAFT banner");
    expect(shadow()?.textContent).toContain("Theme preview");
    expect(f).toHaveBeenCalledWith(`${CDN}/v1/preview/${TOKEN}`, expect.anything());
    expect(f).not.toHaveBeenCalledWith(`${CDN}/v1/config/${SITE}`, expect.anything());
  });

  it("keeps preview mode while moving around the site in that tab", async () => {
    history.replaceState(null, "", `/?theme_preview=${TOKEN}`);
    const f = router({ [`/v1/preview/${TOKEN}`]: previewConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    controller!.stop();

    resetPage("/gifts"); // a new page load, no query string
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(shadow()?.querySelector(".text")?.textContent).toBe("DRAFT banner");
  });

  it("leaves preview mode with ?theme_preview=off", async () => {
    sessionStorage.setItem("tpv1:preview", TOKEN);
    history.replaceState(null, "", "/?theme_preview=off");
    const f = router({ [`/v1/preview/${TOKEN}`]: previewConfig, [`/v1/config/${SITE}`]: demoConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(shadow()?.querySelector(".text")?.textContent).toBe("Merry Christmas! Our holiday sale is on.");
    expect(sessionStorage.getItem("tpv1:preview")).toBeNull();
  });

  it("falls back to the live site when the preview link has expired", async () => {
    history.replaceState(null, "", `/?theme_preview=${TOKEN}`);
    const f = router({ [`/v1/config/${SITE}`]: demoConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(shadow()?.querySelector(".text")?.textContent).toBe("Merry Christmas! Our holiday sale is on.");
    expect(shadow()?.textContent).not.toContain("Theme preview");
    expect(sessionStorage.getItem("tpv1:preview")).toBeNull();
  });

  it("ignores malformed tokens", async () => {
    history.replaceState(null, "", "/?theme_preview=../site:other");
    const f = router({ [`/v1/config/${SITE}`]: demoConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(configFetches(f)).toBe(1); // the banner view is a POST, not a fetch of the config
    expect(f).toHaveBeenCalledWith(`${CDN}/v1/config/${SITE}`, expect.anything());
  });

  it("does not let closing the preview banner hide the real campaign", async () => {
    history.replaceState(null, "", `/?theme_preview=${TOKEN}`);
    const f = router({ [`/v1/preview/${TOKEN}`]: previewConfig, [`/v1/config/${SITE}`]: demoConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    shadow()!.querySelector<HTMLButtonElement>(".close")!.click();
    expect(localStorage.getItem("tpv1:closed:preview-abc")).toBe("1");
    expect(localStorage.getItem("tpv1:closed:demo-christmas-2026")).toBeNull();
  });
});

describe("re-checking the config on long-open pages", () => {
  it("removes the theme within 5 minutes of the off switch", async () => {
    let config: unknown = demoConfig();
    const f = router({ [`/v1/config/${SITE}`]: () => config });
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(themeNodes().length).toBe(2);

    config = { ...demoConfig(), campaigns: [] }; // switched off
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(themeNodes().length).toBe(0);
    expect(vi.getTimerCount()).toBe(0); // nothing left to do
  });

  it("shows edits to a live campaign", async () => {
    let config = demoConfig();
    const f = router({ [`/v1/config/${SITE}`]: () => config });
    controller = await start(scriptTag(), { fetchImpl: f });
    config = demoConfig();
    config.campaigns[0].theme.banner.text = "Last orders!";
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(shadow()?.querySelector(".text")?.textContent).toBe("Last orders!");
  });

  it("keeps the current theme if the platform is unreachable", async () => {
    let fail = false;
    const f = router({ [`/v1/config/${SITE}`]: () => (fail ? new TypeError("Failed to fetch") : demoConfig()) });
    controller = await start(scriptTag(), { fetchImpl: f });
    fail = true;
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(pageStyle()).not.toBeNull();
  });

  it("does not fetch while the tab is hidden", async () => {
    const f = router({ [`/v1/config/${SITE}`]: demoConfig });
    controller = await start(scriptTag(), { fetchImpl: f });
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
    expect(configFetches(f)).toBe(1); // the banner view is a POST, not a fetch of the config
    visibility.mockRestore();
  });
});
