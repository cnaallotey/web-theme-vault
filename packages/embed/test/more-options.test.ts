import { defaultOrnament, type Banner, type Countdown, type Ornament } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderBanner } from "../src/banner";
import { EFFECTS_KEY } from "../src/effects/types";
import { loadEffects } from "../src/effects-loader";
import { mount } from "../src/ornaments/engine";
import { startParticles } from "../src/particles";
import { renderCampaign } from "../src/render";
import { buildCss } from "../src/styles";
import { CDN, resetPage, shadow } from "./helpers";

/** The options added on Dec 6, as the visitor's page gets them. */

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
const BASE: Banner = { text: "Sale on", position: "top", background: "#14532d", color: "#ffffff" };

const newRoot = () => {
  const host = document.createElement("div");
  document.body.append(host);
  return host.attachShadow({ mode: "open" });
};

function banner(extra: Partial<Banner> = {}, countdown?: Countdown, reduceMotion = false) {
  const root = newRoot();
  const b = renderBanner(root, { ...BASE, ...extra }, countdown, { assetBase: CDN, now: () => Date.now(), reduceMotion, onClose: () => {} });
  return { root, ...b };
}

beforeEach(() => resetPage("/"));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("site element CSS", () => {
  it("draws the new decorations in the theme's decoration colour, with no url()", () => {
    for (const decoration of ["polka", "gingham", "zigzag", "glitter", "ribbon", "frost"] as const) {
      const css = buildCss(undefined, [{ target: "buttons", style: { decorationColor: "#facc15" }, decoration }]);
      expect(css, decoration).toContain("--tp-d:#facc15");
      expect(css, decoration).toContain("var(--tp-d,");
      expect(css, decoration).not.toContain("url(");
    }
  });

  it("writes text, underline, filter and shadow styles from fixed words", () => {
    const css = buildCss(undefined, [
      { target: "headings", style: { fontWeight: "bold", textTransform: "uppercase", letterSpacing: 2, underline: "wavy", underlineColor: "#dc2626" } },
      { target: "images", style: { filter: "grayscale", shadow: "hard", shadowColor: "#14532d" } },
    ]);
    expect(css).toContain("font-weight:700!important");
    expect(css).toContain("text-transform:uppercase!important");
    expect(css).toContain("letter-spacing:2px!important");
    expect(css).toContain("text-decoration:underline wavy!important");
    expect(css).toContain("text-decoration-color:#dc2626!important");
    expect(css).toContain("img{");
    expect(css).toContain("filter:grayscale(1)!important");
    expect(css).toContain("box-shadow:4px 4px 0 #14532d!important");
  });

  it("moves on hover only for visitors who have not asked for reduced motion", () => {
    const css = buildCss(undefined, [{ target: "cards", style: { hover: "lift", hoverBorderColor: "#111111", focusColor: "#2563eb" } }]);
    expect(css).toMatch(/@media \(prefers-reduced-motion:no-preference\)\{[^}]*\.product-card:hover[^{]*\{transform:translateY\(-2px\)!important\}\}/);
    expect(css).toContain("border-color:#111111!important");
    expect(css).toContain(".product-card:focus-visible");
    expect(css).toContain("outline:2px solid #2563eb!important");
  });

  it("gives selected text only colours, in a rule of its own", () => {
    const css = buildCss(undefined, [{ target: "selection", style: { background: "#c62828", color: "#ffffff" } }]);
    expect(css).toBe("::selection{background-color:#c62828!important;color:#ffffff!important}");
  });

  it("finds menu links, form fields and prices", () => {
    const css = buildCss(undefined, [
      { target: "nav", style: { color: "#111111" } },
      { target: "inputs", style: { borderColor: "#111111" } },
      { target: "prices", style: { color: "#c62828" } },
    ]);
    expect(css).toContain("nav a");
    expect(css).toContain("textarea");
    expect(css).toContain(":not([type=checkbox])");
    expect(css).toContain(".price");
  });
});

describe("banner options", () => {
  it("adds classes for the pattern, shape, shadow, arrival, screens and bold text", () => {
    const { bar } = banner({ pattern: "snow", layout: "floating", shadow: "none", entrance: "slide", devices: "desktop", bold: true });
    for (const c of ["p-snow", "fb", "s0", "e-slide", "d-desktop", "b"]) expect(bar.classList.contains(c), c).toBe(true);
  });

  it("arrives without moving for reduced motion", () => {
    const { bar } = banner({ entrance: "fade" }, undefined, true);
    expect(bar.className).not.toContain("e-fade");
  });

  it("runs every message in a ticker, as text, but not for reduced motion", () => {
    const { root } = banner({ ticker: true, messages: ["<b>Free</b> shipping"] });
    const track = root.querySelector(".tr")!;
    expect(Array.from(track.children).map((c) => c.textContent)).toEqual(["Sale on", "<b>Free</b> shipping"]);
    expect(track.querySelector("b")).toBeNull();
    const still = banner({ ticker: true, messages: ["Free shipping"] }, undefined, true);
    expect(still.root.querySelector(".tr")).toBeNull();
    expect(still.root.querySelector(".text")!.textContent).toBe("Sale on");
  });

  it("changes messages at the chosen pace", () => {
    vi.useFakeTimers({ now: NOW });
    const { root } = banner({ messages: ["Second"], messageSeconds: 3 });
    vi.advanceTimersByTime(3000);
    expect(root.querySelector(".text")!.textContent).toBe("Second");
  });

  it("waits before showing, and never shows if removed first", () => {
    vi.useFakeTimers({ now: NOW });
    const { bar } = banner({ delay: 5 });
    expect(bar.style.display).toBe("none");
    vi.advanceTimersByTime(5000);
    expect(bar.style.display).toBe("");
    const gone = banner({ delay: 5 });
    gone.remove();
    vi.advanceTimersByTime(5000);
    expect(gone.bar.isConnected).toBe(false);
  });

  it("shows the link as a button in a new tab, still only http(s)", () => {
    const { root } = banner({ link: { url: "https://shop.example.com/sale", label: "Shop" }, linkStyle: "button", linkBackground: "#facc15", newTab: true });
    const a = root.querySelector("a")!;
    expect(a.className).toBe("btn");
    expect(a.target).toBe("_blank");
    expect(a.rel).toBe("noopener noreferrer");
    expect((root.querySelector(".bar") as HTMLElement).style.getPropertyValue("--tp-lb")).toBe("#facc15");
  });

  it("spells units out and colours the boxes", () => {
    vi.useFakeTimers({ now: NOW });
    const target = new Date(NOW + (2 * 86400 + 3600) * 1000).toISOString();
    const plain = banner({}, { target, label: "Ends in", units: "hours", unitLabels: "long" });
    expect(plain.root.querySelector(".cd")!.textContent).toBe("Ends in 2 days 1 hour");
    const boxes = banner({}, { target, label: "Ends in", style: "boxes", units: "hours", unitLabels: "long", boxBackground: "#ffffff", boxColor: "#14532d" });
    expect(Array.from(boxes.root.querySelectorAll(".u small")).map((s) => s.textContent)).toEqual([" days", " hour"]);
    expect(boxes.bar.style.getPropertyValue("--tp-ub")).toBe("#ffffff");
    expect(boxes.bar.style.getPropertyValue("--tp-uc")).toBe("#14532d");
  });
});

describe("effects", () => {
  const stubCanvas = () => vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(new Proxy({}, { get: () => () => {} }) as any);

  it("draws every kind without throwing", () => {
    stubCanvas();
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((f) => (frames.push(f), frames.length));
    for (const kind of ["flakes", "stars", "hearts", "streamers", "balloons", "bubbles", "fireworks"] as const) {
      const root = newRoot();
      const stop = startParticles(root, { kind, density: "high", pointer: true }, window);
      for (let i = 1; i <= 40; i++) frames.shift()?.(i * 50);
      expect(root.querySelector("canvas"), kind).not.toBeNull();
      stop();
      expect(root.querySelector("canvas"), kind).toBeNull();
    }
  });

  it("shows no effect on phones when switched off there", () => {
    stubCanvas();
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(400);
    const root = newRoot();
    startParticles(root, { kind: "snow", density: "low", phones: "off" }, window)();
    expect(root.querySelector("canvas")).toBeNull();
  });

  it("stops asking for frames once stopped and every particle has gone", () => {
    stubCanvas();
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((f) => (frames.push(f), frames.length));
    const stop = startParticles(newRoot(), { kind: "sparkle", density: "low", stopAfter: 1 }, window);
    for (let i = 1; i <= 80 && frames.length; i++) frames.shift()!(i * 50);
    expect(frames).toHaveLength(0);
    stop();
  });

  it("are a separate file: fetched with integrity, and never when there is no effect", async () => {
    const effects = (window as any)[EFFECTS_KEY];
    delete (window as any)[EFFECTS_KEY];
    const appended: HTMLScriptElement[] = [];
    vi.spyOn(document.head, "append").mockImplementation((...n) => void appended.push(...(n as HTMLScriptElement[])));
    try {
      const campaign = (theme: object) => ({ id: "c1", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", theme });
      const opts = { win: window, assetBase: CDN, now: () => Date.now(), dismissed: false, onDismiss: () => {} };
      renderCampaign(campaign({ banner: BASE }), opts)();
      expect(appended).toHaveLength(0);
      vi.stubGlobal("__EFFECTS_FILE__", "effects.0123456789ab.js");
      vi.stubGlobal("__EFFECTS_SRI__", "sha384-abc");
      const p = loadEffects(window, CDN);
      expect(appended[0]!.src).toBe(`${CDN}/effects.0123456789ab.js`);
      expect(appended[0]!.integrity).toBe("sha384-abc");
      appended[0]!.onerror!(new Event("error"));
      expect(await p).toBeNull();
    } finally {
      vi.unstubAllGlobals();
      (window as any)[EFFECTS_KEY] = effects;
    }
  });

  it("keep the banner when the effect cannot start", async () => {
    const effects = (window as any)[EFFECTS_KEY];
    (window as any)[EFFECTS_KEY] = {
      v: 1,
      start: () => {
        throw new Error("no canvas");
      },
    };
    try {
      renderCampaign(
        { id: "c1", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", theme: { banner: BASE, particles: { kind: "stars", density: "low" } } },
        { win: window, assetBase: CDN, now: () => Date.now(), dismissed: false, onDismiss: () => {} },
      );
      await new Promise((r) => setTimeout(r, 0));
      expect(shadow()!.querySelector(".bar")).not.toBeNull();
    } finally {
      (window as any)[EFFECTS_KEY] = effects;
    }
  });
});

describe("ornament options", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const [left, top, width, height] = (this.getAttribute("data-rect") ?? "0,0,0,0").split(",").map(Number) as [number, number, number, number];
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} } as DOMRect;
    });
    (document as any).elementFromPoint = () => null;
  });
  afterEach(() => {
    delete (document as any).elementFromPoint;
    document.body.innerHTML = "";
  });
  const run = (o: Partial<Ornament>, reduceMotion = false) => {
    document.body.innerHTML = `<button data-rect="100,200,120,40">Buy</button>`;
    const root = newRoot();
    const stop = mount({ win: window, root, ornaments: [{ ...defaultOrnament("star", "buttons"), ...o }], assetBase: CDN, reduceMotion });
    return { root, stop, node: root.querySelector<HTMLElement>(".o")! };
  };

  it("mirrors, shadows, fades and paces the picture", () => {
    const { node, stop } = run({ motion: "wiggle", speed: "slow", flip: true, shadow: true, opacity: 60 });
    const inner = node.firstElementChild as HTMLElement;
    expect(inner.className.split(" ").sort()).toEqual(["fl", "i", "sh", "wiggle"]);
    expect(inner.style.getPropertyValue("--s")).toBe("1.6");
    expect(node.style.opacity).toBe("0.6");
    stop();
  });

  it("stays still for reduced motion, keeping the mirror and shadow", () => {
    const { node, stop } = run({ motion: "spin", flip: true, shadow: true }, true);
    const inner = node.firstElementChild as HTMLElement;
    expect(inner.className.split(" ").sort()).toEqual(["fl", "i", "sh"]);
    stop();
  });

  it("hides on larger screens when asked", () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1200);
    const { node, stop } = run({ hideOnDesktop: true });
    expect(node.style.display).toBe("none");
    stop();
  });
});
