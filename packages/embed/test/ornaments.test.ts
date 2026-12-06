import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ORNAMENT_ART, ORNAMENT_ART_IDS, defaultOrnament, type Ornament, type OrnamentArt } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../src/ornaments/engine";
import { placeOrnament } from "../src/ornaments/place";
import { findTargets } from "../src/ornaments/targets";

const ART_DIR = join(import.meta.dirname, "../art");

/** Gives elements a layout: data-rect="left,top,width,height" (happy-dom has none). */
function fakeLayout() {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [left, top, width, height] = (this.getAttribute("data-rect") ?? "0,0,0,0").split(",").map(Number) as [number, number, number, number];
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} } as DOMRect;
  });
}

const shadowRoot = () => {
  const host = document.createElement("div");
  document.body.append(host);
  return host.attachShadow({ mode: "open" });
};
const drawn = (root: ShadowRoot) => Array.from(root.querySelectorAll<HTMLElement>(".o"));
const shown = (root: ShadowRoot) => drawn(root).filter((n) => n.style.display !== "none");

describe("ornament art files", () => {
  it("has one SVG for every layer of every art, and nothing else", () => {
    const expected = ORNAMENT_ART_IDS.flatMap((id) => (ORNAMENT_ART[id] as OrnamentArt).layers.map((_, i) => `${id}/${i + 1}.svg`)).sort();
    const actual = readdirSync(ART_DIR, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => `${d.parentPath.slice(ART_DIR.length + 1)}/${d.name}`)
      .sort();
    expect(actual).toEqual(expected);
  });

  it("contains only plain shapes: no script, links, styles, events or embedded content", () => {
    const allowed = new Set(["svg", "path", "circle", "ellipse", "rect", "line", "polygon", "g"]);
    for (const id of ORNAMENT_ART_IDS) {
      (ORNAMENT_ART[id] as OrnamentArt).layers.forEach((_, i) => {
        const file = join(ART_DIR, id, `${i + 1}.svg`);
        expect(existsSync(file)).toBe(true);
        const svg = readFileSync(file, "utf8");
        expect(svg.length).toBeLessThan(2048);
        expect(svg).not.toMatch(/script|href|style|foreignObject|<!|\bon[a-z]+=|url\(|data:/i);
        for (const [, tag] of svg.matchAll(/<([a-zA-Z]+)/g)) expect(allowed).toContain(tag);
        expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[\d .]+">/);
      });
    }
  });
});

describe("placeOrnament", () => {
  const button = { left: 100, top: 200, width: 120, height: 40 };

  it("lays edge art along the top edge, sunk into the target", () => {
    // Snow pile: size is the height, sink 0.4.
    expect(placeOrnament(button, defaultOrnament("snow-pile"))).toEqual({ left: 100, top: 200 - 16 + 6.4, width: 120, height: 16, origin: "50% 100%" });
  });

  it("insets edge art by half the corner radius", () => {
    const p = placeOrnament(button, defaultOrnament("snow-pile"), 10);
    expect([p.left, p.width]).toEqual([105, 110]);
    // A pill button (radius 9999px) is drawn with a radius of half its height.
    expect(placeOrnament(button, defaultOrnament("snow-pile"), 9999).width).toBe(100);
    // A narrow one: the inset stops at a quarter of the width.
    expect(placeOrnament({ ...button, width: 40 }, defaultOrnament("snow-pile"), 9999).width).toBe(30);
  });

  it("hangs edge art below the bottom edge", () => {
    const p = placeOrnament(button, { ...defaultOrnament("icicles"), size: 20 });
    expect(p.top).toBe(200 + 40 - 0.05 * 20);
    expect(p.origin).toBe("50% 0");
  });

  it("sizes edge art in % of the target height and other art in % of its width", () => {
    expect(placeOrnament(button, { ...defaultOrnament("snow-pile"), size: 50, unit: "%" }).height).toBe(20);
    const hat = placeOrnament(button, { ...defaultOrnament("santa-hat"), size: 50, unit: "%" });
    expect([hat.width, hat.height]).toEqual([60, 50]); // aspect 1.2
  });

  it("centres corner art on the corner, pulled in by sink, then offsets it", () => {
    const star: Ornament = { art: "star", target: "logo", anchor: "top-right", size: 20 }; // sink 0
    expect(placeOrnament(button, star)).toMatchObject({ left: 210, top: 190, width: 20, height: 20 });
    expect(placeOrnament(button, { ...star, anchor: "bottom-left", offsetX: 5, offsetY: -5 })).toMatchObject({ left: 95, top: 225 });
    const hat = placeOrnament(button, { art: "santa-hat", target: "logo", anchor: "top-left", size: 36 }); // 36 x 30, sink 0.3
    expect(hat).toMatchObject({ left: 100 + 5.4 - 18, top: 200 + 4.5 - 15, width: 36, height: 30 });
  });

  it("puts side art beside the target, vertically centred", () => {
    const star: Ornament = { art: "star", target: "logo", anchor: "left", size: 20 };
    expect(placeOrnament(button, star)).toMatchObject({ left: 80, top: 210, origin: "100% 50%" });
    expect(placeOrnament(button, { ...star, anchor: "right" })).toMatchObject({ left: 220, top: 210, origin: "0 50%" });
  });
});

describe("findTargets", () => {
  let layout: ReturnType<typeof fakeLayout>;
  beforeEach(() => (layout = fakeLayout()));
  afterEach(() => {
    layout.mockRestore();
    document.body.innerHTML = "";
  });

  it("finds the logo picture, not a logout link", () => {
    document.body.innerHTML = `
      <header><a class="logout" data-rect="0,0,50,20">Log out</a>
      <a href="/" class="site-logo" data-rect="0,0,120,40"><img alt="" data-rect="0,0,100,40"></a></header>`;
    expect(findTargets(document, "logo", window).map((e) => e.tagName)).toEqual(["IMG"]);
  });

  it("falls back to the home link in the header for a text logo", () => {
    document.body.innerHTML = `<header><a href="/" data-rect="0,0,120,40">Shop</a></header>`;
    expect(findTargets(document, "logo", window)[0]?.textContent).toBe("Shop");
  });

  it("picks the biggest above-the-fold button as the primary button", () => {
    document.body.innerHTML = `
      <button id="small" data-rect="0,0,60,30"></button>
      <button id="hero" class="btn-primary" data-rect="0,100,150,48"></button>
      <button id="huge-below" data-rect="0,3000,300,60"></button>
      <button id="hidden"></button>`;
    expect(findTargets(document, "primary-button", window).map((e) => e.id)).toEqual(["hero"]);
  });

  it("finds product cards once each, and the first image in each", () => {
    document.body.innerHTML = `
      <ul><li class="product"><div class="product-card"><img id="a"></div></li>
      <li class="product"><div class="thumb-image" id="b"></div><img></li></ul>
      <div data-product-id="3"><picture id="c"></picture></div>`;
    const cards = findTargets(document, "product-cards", window);
    expect(cards.map((e) => e.tagName)).toEqual(["LI", "LI", "DIV"]);
    expect(findTargets(document, "product-images", window).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("finds the site header and footer, not those of articles", () => {
    document.body.innerHTML = `
      <header id="site"><nav><header id="nested"></header></nav></header>
      <main><article><header id="post"></header><footer id="post-footer"></footer></article></main>
      <div role="contentinfo" id="foot"></div>`;
    expect(findTargets(document, "header", window).map((e) => e.id)).toEqual(["site"]);
    expect(findTargets(document, "footer", window).map((e) => e.id)).toEqual(["foot"]);
  });

  it("finds a custom target by ID or class, once each", () => {
    document.body.innerHTML = `
      <div id="hero-logo" data-rect="0,0,80,40"></div>
      <a class="add-to-cart primary" data-rect="0,0,90,30"><span class="add-to-cart">Inner</span></a>
      <a class="add-to-cart" data-rect="0,40,90,30"></a>`;
    expect(findTargets(document, "custom", window, "#hero-logo").map((e) => e.id)).toEqual(["hero-logo"]);
    // A matching element nested inside another gets no second ornament.
    expect(findTargets(document, "custom", window, ".add-to-cart")).toHaveLength(2);
    expect(findTargets(document, "custom", window, ".add-to-cart.primary")).toHaveLength(1);
    expect(findTargets(document, "custom", window, "#missing")).toEqual([]);
  });

  it("finds nothing for a custom selector that got past validation", () => {
    document.body.innerHTML = `<button onclick="x" data-rect="0,0,10,10">Hi</button>`;
    for (const sel of ["[onclick]", "button", "#a,button", ")(", undefined]) expect(findTargets(document, "custom", window, sel)).toEqual([]);
  });

  it("takes the first visible h1 as the main heading, else an h2", () => {
    document.body.innerHTML = `<h2 id="sub" data-rect="0,0,200,30"></h2><h1 id="hidden"></h1><h1 id="main" data-rect="0,50,200,40"></h1>`;
    expect(findTargets(document, "main-heading", window).map((e) => e.id)).toEqual(["main"]);
    document.querySelector("#main")!.remove();
    expect(findTargets(document, "main-heading", window).map((e) => e.id)).toEqual(["sub"]);
  });
});

describe("ornament engine", () => {
  let layout: ReturnType<typeof fakeLayout>;
  const hit = vi.fn<(x: number, y: number) => Element | null>(() => null);
  beforeEach(() => {
    layout = fakeLayout();
    hit.mockReset().mockReturnValue(null);
    (document as any).elementFromPoint = hit;
  });
  afterEach(() => {
    layout.mockRestore();
    document.body.innerHTML = "";
    delete (document as any).elementFromPoint;
  });

  const opts = (ornaments: Ornament[], root = shadowRoot()) => ({ win: window, root, ornaments, assetBase: "https://cdn.example.com", reduceMotion: false });

  it("draws each layer as a coloured mask over the right target", () => {
    document.body.innerHTML = `<button data-rect="100,200,120,40">Buy</button>`;
    const o = opts([{ ...defaultOrnament("snow-pile"), colors: ["#000000"] }]);
    const stop = mount(o);
    const [node] = shown(o.root);
    expect(node).toBeDefined();
    expect(node!.style.top).toBe("190.4px");
    expect(node!.style.width).toBe("120px");
    const layers = Array.from(node!.querySelectorAll<HTMLElement>(".l"));
    expect(layers).toHaveLength(ORNAMENT_ART["snow-pile"].layers.length);
    expect(layers[0]!.style.background).toMatch(/#000000|rgb\(0, 0, 0\)/);
    expect(layers[1]!.style.getPropertyValue("mask-image")).toContain("https://cdn.example.com/art/snow-pile/2.svg");
    expect(o.root.querySelector(".L")!.getAttribute("aria-hidden")).toBe("true");
    stop();
  });

  it("draws on an element the owner names by class", () => {
    document.body.innerHTML = `<button data-rect="0,0,50,20">Other</button><div class="promo-box" data-rect="300,100,200,80">Promo</div>`;
    const o = opts([{ ...defaultOrnament("star"), target: "custom", selector: ".promo-box", anchor: "top-right" }]);
    const stop = mount(o);
    expect(shown(o.root)).toHaveLength(1);
    expect(parseFloat(shown(o.root)[0]!.style.left)).toBeGreaterThan(300);
    stop();
  });

  it("puts no SVG markup or page text into the page", () => {
    document.body.innerHTML = `<button data-rect="0,0,100,40">Buy</button>`;
    const o = opts([defaultOrnament("santa-hat", "buttons")]);
    const stop = mount(o);
    expect(o.root.querySelector("svg,img,script")).toBeNull();
    expect(o.root.textContent).not.toContain("Buy");
    stop();
  });

  it("draws at most 24 per ornament and 40 per page", () => {
    document.body.innerHTML = Array.from({ length: 30 }, (_, i) => `<button data-rect="0,${i * 50},100,40"></button>`).join("");
    const o = opts([defaultOrnament("snow-pile"), defaultOrnament("star", "buttons")]);
    const stop = mount(o);
    expect(drawn(o.root)).toHaveLength(40);
    stop();
    const one = opts([defaultOrnament("snow-pile")]);
    const stop2 = mount(one);
    expect(drawn(one.root)).toHaveLength(24);
    stop2();
  });

  it("uses only the first visible target when match is first", () => {
    document.body.innerHTML = `<button></button><button id="b" data-rect="0,0,100,40"></button><button data-rect="0,50,100,40"></button>`;
    const o = opts([{ ...defaultOrnament("snow-pile"), match: "first" }]);
    const stop = mount(o);
    expect(drawn(o.root)).toHaveLength(1);
    stop();
  });

  it("hides ornaments on hidden, covered, clipped targets and on mobile when asked", () => {
    document.body.innerHTML = `
      <button id="zero"></button>
      <button id="covered" data-rect="0,0,100,40"></button>
      <div style="overflow:hidden" data-rect="0,100,300,50"><button id="clipped" data-rect="400,100,100,40"></button></div>
      <button id="ok" data-rect="0,300,100,40"></button>`;
    const cover = document.createElement("div");
    hit.mockImplementation((_x, y) => (y < 50 ? cover : null));
    const o = opts([defaultOrnament("snow-pile")]);
    const stop = mount(o);
    expect(drawn(o.root)).toHaveLength(4);
    expect(shown(o.root)).toHaveLength(1);
    stop();

    vi.spyOn(window, "innerWidth", "get").mockReturnValue(400);
    const m = opts([{ ...defaultOrnament("snow-pile"), hideOnMobile: true }]);
    const stopM = mount(m);
    expect(shown(m.root)).toHaveLength(0);
    stopM();
    vi.restoreAllMocks();
    layout = fakeLayout();
  });

  it("does not animate when the visitor prefers reduced motion", () => {
    document.body.innerHTML = `<button data-rect="0,0,100,40"></button>`;
    const moving = opts([{ ...defaultOrnament("string-lights", "buttons"), anchor: "top" }]);
    const stopA = mount(moving);
    expect(moving.root.querySelectorAll(".twinkle").length).toBe(ORNAMENT_ART["string-lights"].layers.length - 1);
    stopA();
    const still = { ...opts([{ ...defaultOrnament("string-lights", "buttons"), anchor: "top" as const, motion: "sway" as const }]), reduceMotion: true };
    const stopB = mount(still);
    expect(still.root.querySelectorAll(".twinkle,.sway,.bounce").length).toBe(0);
    stopB();
  });

  it("follows the page: new targets get ornaments, removed ones lose them", async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = `<button data-rect="0,0,100,40"></button>`;
      const o = opts([defaultOrnament("snow-pile")]);
      const stop = mount(o);
      expect(drawn(o.root)).toHaveLength(1);
      const extra = document.createElement("button");
      extra.setAttribute("data-rect", "0,100,100,40");
      document.body.append(extra);
      await vi.advanceTimersByTimeAsync(300);
      expect(drawn(o.root)).toHaveLength(2);
      extra.remove();
      await vi.advanceTimersByTimeAsync(300);
      expect(drawn(o.root)).toHaveLength(1);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("removes every trace on teardown and stops reacting to the page", async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = `<button data-rect="0,0,100,40"></button>`;
      const o = opts([defaultOrnament("snow-pile")]);
      const stop = mount(o);
      stop();
      expect(o.root.childNodes).toHaveLength(0);
      document.body.append(document.createElement("button"));
      await vi.advanceTimersByTimeAsync(2000);
      expect(o.root.childNodes).toHaveLength(0);
      stop(); // Safe to call twice.
    } finally {
      vi.useRealTimers();
    }
  });

  it("removes itself instead of throwing into the page when layout fails later", async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = `<button data-rect="0,0,100,40"></button>`;
      const o = opts([defaultOrnament("snow-pile")]);
      mount(o);
      layout.mockImplementation(() => {
        throw new Error("boom");
      });
      await vi.advanceTimersByTimeAsync(1100); // The safety re-layout runs and fails.
      expect(o.root.childNodes).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
