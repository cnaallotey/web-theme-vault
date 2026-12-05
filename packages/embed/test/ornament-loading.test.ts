import { defaultOrnament, type Campaign } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadOrnamentEngine } from "../src/ornament-loader";
import { ENGINE_KEY, type MountOptions } from "../src/ornaments/types";
import { renderCampaign } from "../src/render";
import { CDN, host, resetPage, shadow } from "./helpers";

const campaign = (theme: Campaign["theme"]): Campaign => ({
  id: "c1",
  startsAt: "2026-12-01T00:00:00Z",
  endsAt: "2026-12-27T00:00:00Z",
  theme,
});
const banner = { text: "Hello", position: "top" as const, background: "#000000", color: "#ffffff" };
const ornaments = [defaultOrnament("snow-pile")];

const render = (c: Campaign, extra: Partial<Parameters<typeof renderCampaign>[1]> = {}) =>
  renderCampaign(c, { win: window, assetBase: CDN, now: () => Date.now(), dismissed: false, onDismiss: () => {}, ...extra });

/** A stand-in engine registered the way ornaments.<hash>.js registers itself. */
function fakeEngine(mountImpl?: (o: MountOptions) => () => void) {
  const removed = vi.fn();
  const mount = vi.fn(mountImpl ?? (() => removed));
  (window as any)[ENGINE_KEY] = { v: 1, mount };
  return { mount, removed };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => resetPage());
afterEach(() => {
  delete (window as any)[ENGINE_KEY];
  vi.unstubAllGlobals();
});

describe("ornaments in a campaign", () => {
  it("mounts the engine with the theme's ornaments, even without a banner", async () => {
    const { mount, removed } = fakeEngine();
    const teardown = render(campaign({ ornaments }));
    await flush();
    expect(mount).toHaveBeenCalledOnce();
    const o = mount.mock.calls[0]![0]!;
    expect(o.ornaments).toEqual(ornaments);
    expect(o.assetBase).toBe(CDN);
    expect(o.root).toBe(shadow());
    teardown();
    expect(removed).toHaveBeenCalledOnce();
    expect(host()).toBeNull();
  });

  it("removes the ornaments when the visitor closes the banner", async () => {
    const { removed } = fakeEngine();
    const onDismiss = vi.fn();
    render(campaign({ banner, ornaments }), { onDismiss });
    await flush();
    shadow()!.querySelector<HTMLButtonElement>("button[aria-label]")!.click();
    expect(removed).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(host()).toBeNull();
  });

  it("shows no ornaments once the banner was dismissed", async () => {
    const { mount } = fakeEngine();
    render(campaign({ banner, ornaments }), { dismissed: true });
    await flush();
    expect(mount).not.toHaveBeenCalled();
  });

  it("never mounts if the campaign ended before the engine arrived", async () => {
    const { mount } = fakeEngine();
    const teardown = render(campaign({ ornaments }));
    teardown(); // Before the load promise settles.
    await flush();
    expect(mount).not.toHaveBeenCalled();
  });

  it("keeps the banner when the engine throws", async () => {
    fakeEngine(() => {
      throw new Error("engine broke");
    });
    const errors = vi.fn();
    window.addEventListener("error", errors);
    render(campaign({ banner, ornaments }));
    await flush();
    expect(shadow()!.textContent).toContain("Hello");
    expect(errors).not.toHaveBeenCalled();
    window.removeEventListener("error", errors);
  });

  it("keeps the banner when no engine can be loaded", async () => {
    render(campaign({ banner, ornaments }));
    await flush();
    expect(shadow()!.textContent).toContain("Hello");
    expect(document.querySelector("script")).toBeNull(); // Not built in tests: nothing to fetch.
  });
});

describe("loadOrnamentEngine", () => {
  const stubBuild = () => {
    vi.stubGlobal("__ORNAMENTS_FILE__", "ornaments.0123456789ab.js");
    vi.stubGlobal("__ORNAMENTS_SRI__", "sha384-abc");
  };
  // happy-dom does not run scripts, so the script is caught before it reaches the page.
  let appended: HTMLScriptElement[] = [];
  beforeEach(() => {
    appended = [];
    vi.spyOn(document.head, "append").mockImplementation((...nodes) => void appended.push(...(nodes as HTMLScriptElement[])));
  });
  afterEach(() => vi.restoreAllMocks());
  const injected = () => appended[appended.length - 1];

  it("loads the hashed file from the script's origin with integrity, once per page", async () => {
    stubBuild();
    const first = loadOrnamentEngine(window, CDN);
    const again = loadOrnamentEngine(window, CDN);
    expect(again).toBe(first);
    const s = injected()!;
    expect(s.src).toBe(`${CDN}/ornaments.0123456789ab.js`);
    expect(s.integrity).toBe("sha384-abc");
    expect(s.crossOrigin).toBe("anonymous");
    const { mount } = fakeEngine(); // What the file does when it runs.
    s.onload!(new Event("load"));
    const engine = await first;
    expect(engine?.mount).toBe(mount);
    // Registered now: later calls need no script.
    expect(await loadOrnamentEngine(window, CDN)).toBe(engine);
  });

  it("resolves to null when the file fails (CSP, offline, wrong hash) and can retry", async () => {
    stubBuild();
    const p = loadOrnamentEngine(window, CDN);
    const failed = injected()!;
    const removed = vi.spyOn(failed, "remove");
    failed.onerror!(new Event("error"));
    expect(await p).toBeNull();
    expect(removed).toHaveBeenCalled();
    const retry = loadOrnamentEngine(window, CDN);
    expect(retry).not.toBe(p);
    expect(appended).toHaveLength(2);
    injected()!.onerror!(new Event("error"));
    expect(await retry).toBeNull();
  });

  it("gives up after 8 seconds", async () => {
    vi.useFakeTimers();
    try {
      stubBuild();
      const p = loadOrnamentEngine(window, CDN);
      await vi.advanceTimersByTimeAsync(8000);
      expect(await p).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores something else registered under the engine's name", async () => {
    (window as any)[ENGINE_KEY] = { v: 2, mount: "nope" };
    expect(await loadOrnamentEngine(window, CDN)).toBeNull();
  });
});
