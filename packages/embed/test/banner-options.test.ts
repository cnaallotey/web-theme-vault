import type { Banner, Countdown } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MESSAGE_MS, renderBanner, type BannerOptions } from "../src/banner";
import { start, type Controller } from "../src/boot";
import { formatRemaining, remainingParts } from "../src/countdown";
import { demoConfig, deliveryFetch, resetPage, scriptTag, shadow } from "./helpers";

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
const BASE: Banner = { text: "Sale on", position: "top", background: "#14532d", color: "#ffffff" };

function mount(banner: Partial<Banner> = {}, countdown?: Countdown, opts: Partial<BannerOptions> = {}) {
  const root = document.createElement("div").attachShadow({ mode: "open" });
  const b = renderBanner(root, { ...BASE, ...banner }, countdown, { assetBase: "https://cdn.example.com", now: () => Date.now(), onClose: () => {}, ...opts });
  return { root, ...b };
}
const text = (root: ShadowRoot) => root.querySelector(".text")?.textContent;

beforeEach(() => {
  resetPage("/");
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("remainingParts", () => {
  const ms = ((2 * 24 + 4) * 3600 + 5 * 60 + 9) * 1000 + 300;

  it("stops at the chosen unit and rounds the last one up", () => {
    expect(formatRemaining(ms)).toBe("2d 04h 05m 09s");
    expect(formatRemaining(ms, "minutes")).toBe("2d 04h 06m");
    expect(formatRemaining(ms, "hours")).toBe("2d 05h");
    expect(formatRemaining(ms, "days")).toBe("3d");
  });

  it("never shows zero while time is left, and never goes negative", () => {
    expect(formatRemaining(1000, "days")).toBe("1d");
    expect(formatRemaining(1000, "minutes")).toBe("00h 01m");
    expect(formatRemaining(-5000, "days")).toBe("0d");
    expect(remainingParts(-5000)).toEqual([
      ["00", "h"],
      ["00", "m"],
      ["00", "s"],
    ]);
  });
});

describe("banner options", () => {
  it("turns size, alignment, edge line and scrolling into classes", () => {
    const { bar } = mount({ size: "large", align: "left", borderColor: "#facc15", scrolls: true });
    expect([...bar.classList]).toEqual(["bar", "top", "large", "left", "scroll", "line"]);
    expect(bar.style.getPropertyValue("--tp-line")).toBe("#facc15");
  });

  it("never lets a bottom banner scroll away, even if it got past validation", () => {
    const { bar } = mount({ position: "bottom", scrolls: true });
    expect(bar.classList.contains("scroll")).toBe(false);
  });

  it("draws a gradient from the two background colours", () => {
    const { bar } = mount({ background2: "#166534" });
    expect(bar.style.getPropertyValue("--tp-bg")).toBe("linear-gradient(90deg,#14532d,#166534)");
  });

  it("rotates messages, and holds while the pointer is on the banner", () => {
    const { root, bar } = mount({ messages: ["Free shipping", "Ends Sunday"] });
    expect(text(root)).toBe("Sale on");
    vi.advanceTimersByTime(MESSAGE_MS);
    expect(text(root)).toBe("Free shipping");
    bar.dispatchEvent(new Event("pointerenter"));
    vi.advanceTimersByTime(MESSAGE_MS * 3);
    expect(text(root)).toBe("Free shipping");
    bar.dispatchEvent(new Event("pointerleave"));
    vi.advanceTimersByTime(MESSAGE_MS);
    expect(text(root)).toBe("Ends Sunday");
    vi.advanceTimersByTime(MESSAGE_MS);
    expect(text(root)).toBe("Sale on");
  });

  it("shows only the first message to visitors who prefer reduced motion", () => {
    const { root } = mount({ messages: ["Free shipping"] }, undefined, { reduceMotion: true });
    vi.advanceTimersByTime(MESSAGE_MS * 3);
    expect(text(root)).toBe("Sale on");
  });

  it("sets messages as text, never as HTML", () => {
    const { root } = mount({ messages: ['<img src=x onerror="window.pwned=1">'] });
    vi.advanceTimersByTime(MESSAGE_MS);
    expect(text(root)).toBe('<img src=x onerror="window.pwned=1">');
    expect(root.querySelector("img")).toBeNull();
  });

  it("stops rotating once removed", () => {
    const { root, remove } = mount({ messages: ["Free shipping"] });
    remove();
    vi.advanceTimersByTime(MESSAGE_MS * 2);
    expect(root.querySelector(".bar")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("countdown options", () => {
  const cd = (patch: Partial<Countdown> = {}): Countdown => ({ target: new Date(NOW + 90_500).toISOString(), label: "Ends in", ...patch });

  it("draws one box per unit", () => {
    const { root } = mount({}, cd({ style: "boxes", units: "minutes" }));
    const boxes = [...root.querySelectorAll(".cd .u")].map((b) => b.textContent);
    expect(boxes).toEqual(["00h", "02m"]);
  });

  it("swaps in a message at zero and keeps the banner", () => {
    const { root } = mount({ messages: ["Free shipping"] }, cd({ end: "text", endText: "The sale has ended" }));
    vi.advanceTimersByTime(91_000);
    expect(root.querySelector(".cd")?.textContent).toBe("The sale has ended");
    expect(root.querySelector(".bar")).not.toBeNull();
    // Messages keep taking turns after the countdown ends.
    vi.advanceTimersByTime(MESSAGE_MS * 2);
    expect(text(root)).toBe("Free shipping");
  });

  it("hides itself at zero by default", () => {
    const { root } = mount({}, cd());
    vi.advanceTimersByTime(91_000);
    expect(root.querySelector(".cd")).toBeNull();
    expect(root.querySelector(".bar")).not.toBeNull();
  });

  it("takes the banner away at zero when told to", () => {
    const onEnd = vi.fn();
    const { root } = mount({}, cd({ end: "banner" }), { onEnd });
    expect(root.querySelector(".bar")).not.toBeNull();
    vi.advanceTimersByTime(91_000);
    expect(root.querySelector(".bar")).toBeNull();
    expect(root.querySelector("style")).toBeNull();
    expect(onEnd).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never shows a banner whose countdown already ended that way", () => {
    const { root } = mount({}, cd({ end: "banner", target: new Date(NOW - 1000).toISOString() }));
    expect(root.querySelector(".bar")).toBeNull();
  });
});

describe("an effect inside the banner", () => {
  let controller: Controller | null = null;
  afterEach(() => {
    controller?.stop();
    controller = null;
  });

  async function run(patch: (theme: any) => void) {
    const ctx = new Proxy({}, { get: () => () => {} });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
    const config = demoConfig();
    patch(config.campaigns[0].theme);
    controller = await start(scriptTag(), { fetchImpl: deliveryFetch(new Date(NOW).toISOString(), config) });
  }

  it("draws in the banner, not over the page", async () => {
    await run((t) => (t.particles.area = "banner"));
    const canvas = shadow()!.querySelector(".bar canvas") as HTMLCanvasElement;
    expect(canvas).not.toBeNull();
    expect(canvas.style.position).toBe("absolute");
    expect(canvas.style.pointerEvents).toBe("none");
    expect(shadow()!.querySelectorAll("canvas").length).toBe(1);
  });

  it("goes with the banner when its countdown takes it away", async () => {
    await run((t) => {
      t.particles.area = "banner";
      t.countdown = { target: new Date(NOW + 5000).toISOString(), label: "Ends in", end: "banner" };
    });
    expect(shadow()!.querySelector("canvas")).not.toBeNull();
    vi.advanceTimersByTime(6000);
    expect(shadow()!.querySelector(".bar")).toBeNull();
    expect(shadow()!.querySelector("canvas")).toBeNull();
  });

  it("stays on the page when the effect covers the window", async () => {
    await run((t) => (t.particles.area = "top"));
    const canvas = shadow()!.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas.parentNode).toBe(shadow());
    expect(canvas.style.position).toBe("fixed");
  });
});
