import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSiteId, start, type Controller } from "../src/boot";
import { renderBanner } from "../src/banner";
import { SITE, demoConfig, deliveryFetch, host, pageStyle, resetPage, scriptTag, shadow, themeNodes } from "./helpers";

const LIVE = "2026-12-10T12:00:00.000Z";
let controller: Controller | null = null;

async function run(opts: { now?: string; config?: unknown; fetchImpl?: any; script?: Element | null } = {}) {
  const fetchImpl = opts.fetchImpl ?? deliveryFetch(opts.now ?? LIVE, opts.config);
  controller = await start(opts.script === undefined ? scriptTag() : opts.script, { fetchImpl });
  return { fetchImpl, controller };
}

beforeEach(() => {
  resetPage("/");
  vi.useFakeTimers({ now: Date.parse(LIVE) });
});
afterEach(() => {
  controller?.stop();
  controller = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("readSiteId", () => {
  it("reads only a valid data-site attribute", () => {
    expect(readSiteId(scriptTag("abcDEF12"))).toBe("abcDEF12");
    expect(readSiteId(scriptTag("<img onerror=x>"))).toBeNull();
    expect(readSiteId(null)).toBeNull();
  });
});

describe("a live campaign", () => {
  it("adds element styles, the accent variable and the banner", async () => {
    await run();
    expect(pageStyle()?.textContent).toContain("--theme-accent:#c62828");
    expect(pageStyle()?.textContent).toContain("button");
    const bar = shadow()?.querySelector(".bar");
    expect(bar?.querySelector(".text")?.textContent).toBe("Merry Christmas! Our holiday sale is on.");
    expect(bar?.querySelector(".cd")?.textContent).toMatch(/^Christmas in 14d 12h 00m 00s$/);
    expect(bar?.querySelector("a")?.getAttribute("href")).toBe("https://example.com/sale");
    expect(bar?.querySelector("a")?.rel).toBe("noopener noreferrer");
    expect(bar?.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.com/v1/assets/placeholder/christmas/star.svg");
  });

  it("renders banner text as text, never as HTML", async () => {
    const c = demoConfig();
    c.campaigns[0].theme.banner.text = '<img src=x onerror="window.pwned=1"><b>Sale</b>';
    c.campaigns[0].theme.banner.link.label = "<script>alert(1)</script>";
    await run({ config: c });
    const root = shadow()!;
    expect(root.querySelector(".text")?.textContent).toBe('<img src=x onerror="window.pwned=1"><b>Sale</b>');
    expect(root.querySelector("b")).toBeNull();
    expect(root.querySelectorAll("img").length).toBe(1); // only the icon
    expect(root.querySelector("script")).toBeNull();
    expect((window as any).pwned).toBeUndefined();
  });

  it("updates the countdown every second and removes it at the target", async () => {
    const c = demoConfig();
    c.campaigns[0].theme.countdown.target = "2026-12-10T12:00:02Z";
    await run({ config: c });
    expect(shadow()?.querySelector(".cd")?.textContent).toBe("Christmas in 00h 00m 02s");
    await vi.advanceTimersByTimeAsync(1000);
    expect(shadow()?.querySelector(".cd")?.textContent).toBe("Christmas in 00h 00m 01s");
    await vi.advanceTimersByTimeAsync(1000);
    expect(shadow()?.querySelector(".cd")).toBeNull();
    expect(shadow()?.querySelector(".bar")).not.toBeNull();
  });

  it("uses the server clock, not a wrong visitor clock", async () => {
    vi.setSystemTime(Date.parse("2025-01-01T00:00:00Z")); // visitor clock a year behind
    await run();
    expect(pageStyle()).not.toBeNull();
  });

  it("sets no cookies", async () => {
    await run();
    expect(document.cookie).toBe("");
  });
});

describe("visitor controls", () => {
  it("lets the visitor close the banner and remembers it", async () => {
    await run();
    shadow()!.querySelector<HTMLButtonElement>(".close")!.click();
    expect(host()).toBeNull();
    expect(pageStyle()).not.toBeNull(); // element styles stay
    expect(localStorage.getItem("tpv1:closed:demo-christmas-2026")).toBe("1");

    controller!.stop();
    resetPageKeepingStorage();
    await run();
    expect(host()).toBeNull();
    expect(pageStyle()).not.toBeNull();
  });

  it("still works when storage is blocked", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    await run();
    expect(() => shadow()!.querySelector<HTMLButtonElement>(".close")!.click()).not.toThrow();
    expect(host()).toBeNull();
  });

  it("draws particles on a canvas that never blocks clicks", async () => {
    stubCanvas();
    await run();
    const canvas = shadow()!.querySelector("canvas")!;
    expect(canvas).not.toBeNull();
    expect(canvas.style.pointerEvents).toBe("none");
    expect(canvas.getAttribute("aria-hidden")).toBe("true");
  });

  it("skips particles when the visitor prefers reduced motion", async () => {
    stubCanvas();
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q: string) => ({ matches: q.includes("reduce"), media: q }) as MediaQueryList,
    );
    await run();
    expect(shadow()!.querySelector("canvas")).toBeNull();
    expect(shadow()!.querySelector(".bar")).not.toBeNull();
  });
});

describe("scheduling on the page", () => {
  it("removes everything when the campaign ends", async () => {
    await run({ now: "2026-12-26T23:59:58.500Z" });
    expect(themeNodes().length).toBe(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(themeNodes().length).toBe(0);
    expect(document.documentElement.style.getPropertyValue("--theme-accent")).toBe("");
  });

  it("starts the campaign on time if the page is open", async () => {
    await run({ now: "2026-11-30T23:59:58.500Z" });
    expect(themeNodes().length).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(themeNodes().length).toBe(2);
  });

  it("shows a yearly campaign again in later years, and waits for it between runs", async () => {
    const config = demoConfig();
    config.campaigns = [{ ...config.campaigns[0], repeat: "yearly" }];
    const live = await run({ now: "2030-12-10T12:00:00Z", config });
    expect(themeNodes().length).toBe(2);
    live.controller?.stop();
    resetPage("/");
    // Between runs nothing shows, but the script keeps checking, unlike a finished one-off campaign.
    await run({ now: "2031-06-01T00:00:00Z", config });
    expect(themeNodes().length).toBe(0);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
  });

  it("does nothing at all once every campaign is over", async () => {
    const { controller } = await run({ now: "2027-01-05T00:00:00Z" });
    expect(controller).not.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(themeNodes().length).toBe(0);
  });
});

describe("checkout and excluded pages", () => {
  it("makes no request at all on a checkout page", async () => {
    resetPage("/checkout/");
    const { fetchImpl } = await run();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(themeNodes().length).toBe(0);
  });

  it("respects the site's own exclude list", async () => {
    resetPage("/account/settings");
    await run();
    expect(themeNodes().length).toBe(0);
  });

  it("removes the theme when a single-page app navigates to checkout, and restores it after", async () => {
    await run();
    expect(themeNodes().length).toBe(2);
    history.pushState(null, "", "/cart");
    await vi.advanceTimersByTimeAsync(1000);
    expect(themeNodes().length).toBe(0);
    history.pushState(null, "", "/");
    await vi.advanceTimersByTimeAsync(1000);
    expect(themeNodes().length).toBe(2);
  });
});

describe("script failure: the page keeps working and nothing changes", () => {
  const snapshot = () => document.documentElement.outerHTML;

  const cases: [string, () => Partial<Parameters<typeof run>[0]>][] = [
    ["the platform is down", () => ({ fetchImpl: vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) })],
    ["no config is published", () => ({ fetchImpl: vi.fn().mockResolvedValue(new Response("{}", { status: 404 })) })],
    ["the config is malformed", () => ({ fetchImpl: vi.fn().mockResolvedValue(new Response("{not json")) })],
    ["the tag has no site ID", () => ({ script: scriptTag("") })],
    ["there is no script tag", () => ({ script: null })],
  ];
  for (const [name, opts] of cases) {
    it(`when ${name}`, async () => {
      const before = snapshot();
      await expect(run(opts())).resolves.toBeDefined();
      expect(controller).toBeNull();
      expect(snapshot()).toBe(before);
    });
  }

  it("when the browser environment is broken", async () => {
    const broken = new Proxy(window, {
      get(target, prop) {
        if (prop === "location") throw new Error("boom");
        return Reflect.get(target, prop);
      },
    });
    await expect(start(scriptTag(), { win: broken as Window, fetchImpl: deliveryFetch(LIVE) })).resolves.toBeNull();
  });

  it("when rendering throws halfway, it cleans up after itself", async () => {
    vi.spyOn(HTMLElement.prototype, "attachShadow").mockImplementation(() => {
      throw new Error("no shadow DOM");
    });
    await run();
    expect(themeNodes().length).toBe(0);
  });

  it("when the tag is included twice, only one copy runs", async () => {
    await run();
    const second = await start(scriptTag(), { fetchImpl: deliveryFetch(LIVE) });
    expect(second).toBeNull();
    expect(document.querySelectorAll("style[data-theme-platform]").length).toBe(1);
  });
});

describe("renderBanner link safety", () => {
  it("drops a link that is not http or https, even if it got past validation", () => {
    const hostEl = document.createElement("div");
    const root = hostEl.attachShadow({ mode: "open" });
    renderBanner(
      root,
      { text: "Hi", position: "top", background: "#000", color: "#fff", link: { url: "javascript:alert(1)", label: "Go" } },
      undefined,
      { assetBase: "https://cdn.example.com", now: () => Date.now(), onClose: () => {} },
    );
    expect(root.querySelector("a")).toBeNull();
    expect(root.querySelector(".text")?.textContent).toBe("Hi");
  });
});

function resetPageKeepingStorage() {
  const saved = { ...localStorage };
  resetPage("/");
  for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v as string);
}

function stubCanvas() {
  const ctx = new Proxy({}, { get: () => () => {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
}
