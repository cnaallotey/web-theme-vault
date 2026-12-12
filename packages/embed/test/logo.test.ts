import { defaultOrnament, type Ornament } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../src/ornaments/engine";
import { swapLogo } from "../src/ornaments/logo";

/** Holiday logos and owners' own pictures as ornaments (added Dec 7). */

const PIC = "u/k3j2h5g4f6d7s8a9b0c1.png";
const BASE = "https://cdn.example.com";
const URL_ = `${BASE}/v1/assets/${PIC}`;

function fakeLayout() {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [left, top, width, height] = (this.getAttribute("data-rect") ?? "0,0,0,0").split(",").map(Number) as [number, number, number, number];
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} } as DOMRect;
  });
}

let layout: ReturnType<typeof fakeLayout>;
beforeEach(() => {
  layout = fakeLayout();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  layout.mockRestore();
  document.body.innerHTML = "";
});

describe("holiday logo", () => {
  it("points a logo <img> at the picture and puts it back afterwards", () => {
    document.body.innerHTML = `<header><a href="/"><img class="site-logo" src="/logo.png" srcset="/logo@2x.png 2x" sizes="200px" alt="Fern & Co" data-rect="0,0,200,50"></a></header>`;
    const img = document.querySelector("img")!;
    const stop = swapLogo({ win: window, logo: { image: PIC }, assetBase: BASE });
    expect(img.getAttribute("src")).toBe(URL_);
    expect(img.hasAttribute("srcset")).toBe(false);
    expect(img.hasAttribute("sizes")).toBe(false);
    expect(img.alt).toBe("Fern & Co");
    expect(img.style.getPropertyValue("object-fit")).toBe("contain");
    stop();
    expect(img.getAttribute("src")).toBe("/logo.png");
    expect(img.getAttribute("srcset")).toBe("/logo@2x.png 2x");
    expect(img.getAttribute("sizes")).toBe("200px");
    expect(img.getAttribute("style") ?? "").toBe("");
  });

  it("sets <picture> sources aside so the browser cannot choose the old file", () => {
    document.body.innerHTML = `<picture class="logo"><source srcset="/logo.webp" type="image/webp"><img src="/logo.png" alt="logo" data-rect="0,0,200,50"></picture>`;
    const stop = swapLogo({ win: window, logo: { image: PIC }, assetBase: BASE });
    expect(document.querySelector("source")!.hasAttribute("srcset")).toBe(false);
    expect(document.querySelector("img")!.getAttribute("src")).toBe(URL_);
    stop();
    expect(document.querySelector("source")!.getAttribute("srcset")).toBe("/logo.webp");
  });

  it("paints over a text or SVG logo, keeping its size and link", () => {
    document.body.innerHTML = `<a href="/" class="logo" data-rect="0,0,140,40"><svg></svg><span>Fern &amp; Co</span></a>`;
    const a = document.querySelector("a")!;
    const stop = swapLogo({ win: window, logo: { image: PIC }, assetBase: BASE });
    expect(a.style.getPropertyValue("background-image")).toContain(URL_);
    expect(a.style.getPropertyValue("color")).toBe("transparent");
    expect(a.style.getPropertyValue("min-width")).toBe("140px");
    expect((a.children[1] as HTMLElement).style.visibility).toBe("hidden");
    expect(a.getAttribute("href")).toBe("/");
    stop();
    expect(a.getAttribute("style") ?? "").toBe("");
    expect((a.children[1] as HTMLElement).getAttribute("style") ?? "").toBe("");
  });

  it("uses the owner's ID or class when given", () => {
    document.body.innerHTML = `<img class="logo" src="/a.png" data-rect="0,0,10,10"><img id="brand" src="/b.png" data-rect="0,0,10,10">`;
    const stop = swapLogo({ win: window, logo: { image: PIC, selector: "#brand" }, assetBase: BASE });
    expect(document.querySelector<HTMLImageElement>(".logo")!.getAttribute("src")).toBe("/a.png");
    expect(document.querySelector<HTMLImageElement>("#brand")!.getAttribute("src")).toBe(URL_);
    stop();
  });

  it("waits for a logo drawn later, swaps a replaced one, and gives up after a while", () => {
    document.body.innerHTML = "";
    const clear = vi.spyOn(window, "clearInterval");
    const stop = swapLogo({ win: window, logo: { image: PIC }, assetBase: BASE });
    document.body.innerHTML = `<img class="logo" src="/a.png" data-rect="0,0,10,10">`;
    vi.advanceTimersByTime(1000);
    expect(document.querySelector("img")!.getAttribute("src")).toBe(URL_);
    // The site re-renders its header: the new logo is swapped too.
    document.body.innerHTML = `<img class="logo" src="/b.png" data-rect="0,0,10,10">`;
    vi.advanceTimersByTime(1000);
    expect(document.querySelector("img")!.getAttribute("src")).toBe(URL_);
    stop();
    expect(document.querySelector("img")!.getAttribute("src")).toBe("/b.png");

    document.body.innerHTML = "";
    clear.mockClear();
    const stop2 = swapLogo({ win: window, logo: { image: PIC }, assetBase: BASE });
    vi.advanceTimersByTime(20_000);
    expect(clear).toHaveBeenCalled();
    stop2();
  });
});

describe("the owner's own picture as an ornament", () => {
  const root = () => {
    const host = document.createElement("div");
    document.body.append(host);
    return host.attachShadow({ mode: "open" });
  };
  const opts = (ornaments: unknown[], r = root()) => ({ win: window, root: r, ornaments: ornaments as Ornament[], assetBase: BASE, reduceMotion: false });

  it("is drawn as the uploaded picture over its target", () => {
    (document as any).elementFromPoint = () => null;
    document.body.innerHTML = `<img class="logo" src="/a.png" data-rect="10,10,100,40">`;
    const o = opts([{ ...defaultOrnament("picture"), image: PIC }]);
    const stop = mount(o);
    const layer = o.root.querySelector<HTMLElement>(".o .l");
    expect(layer).not.toBeNull();
    expect(layer!.style.background).toContain(URL_);
    stop();
    delete (document as any).elementFromPoint;
  });

  it("skips ornaments that fail the full check, drawing the rest", () => {
    (document as any).elementFromPoint = () => null;
    document.body.innerHTML = `<button data-rect="100,200,120,40">Buy</button>`;
    const o = opts([{ ...defaultOrnament("picture"), image: "https://evil.example/x.png" }, defaultOrnament("snow-pile")]);
    const stop = mount(o);
    expect(o.root.innerHTML).not.toContain("evil.example");
    expect(o.root.querySelectorAll(".o").length).toBeGreaterThan(0);
    stop();
    delete (document as any).elementFromPoint;
  });
});
