import { PICK_MESSAGE, parseOutline } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start, type Controller } from "../src/boot";
import { buildOutline, cssColourToHex } from "../src/picker/scan";
import { startScan } from "../src/picker/scan-bar";
import { PICKER_KEY, SCAN_KEY } from "../src/picker/types";
import { demoConfig, jsonResponse, resetPage, scriptTag } from "./helpers";

/** Scanning a page for a theme suggestion (Dec 12). */

const TOKEN = "S".repeat(32);
const DASHBOARD = "https://dash.example.com";
const LIVE = "2026-12-10T12:00:00.000Z";

const bar = () => document.querySelector("div[data-theme-platform=picker]")?.shadowRoot?.querySelector(".bar") as HTMLElement | null | undefined;
const barButton = (text: string) => Array.from(bar()?.querySelectorAll("button") ?? []).find((b) => b.textContent === text);

let opener: { postMessage: ReturnType<typeof vi.fn> };
let stop: (() => void) | null = null;
let controller: Controller | null = null;

function hello(token = TOKEN, source: unknown = opener) {
  window.dispatchEvent(new MessageEvent("message", { data: { type: PICK_MESSAGE.hello, token }, origin: DASHBOARD, source: source as Window }));
}

beforeEach(() => {
  resetPage("/");
  sessionStorage.clear();
  document.body.innerHTML = `
    <header id="site-top" style="position: sticky; background-color: rgb(20, 40, 60); color: #ffffff">
      <a class="logo brand" href="/"><img alt="Shop logo" src="/logo.png"></a>
      <nav><a href="/sale">Secret sale words</a></nav>
    </header>
    <main>
      <h1 style="font-family: 'Playfair Display', serif; font-weight: 700">Welcome to the private shop</h1>
      <button class="cta primary" style="background-color: rgba(200, 30, 30, 1); color: rgb(255, 255, 255); border-radius: 12px">Buy now</button>
      <input name="email" value="someone@example.com">
    </main>
    <div data-theme-platform="banner" style="background-color: rgb(0, 255, 0)"><button class="theme-button">Theme</button></div>`;
  // happy-dom lays nothing out: give every element a size so it counts as shown.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 10, top: 20, width: 100, height: 40, right: 110, bottom: 60, x: 10, y: 20, toJSON: () => ({}) }) as DOMRect);
  opener = { postMessage: vi.fn() };
  Object.defineProperty(window, "opener", { value: opener, configurable: true });
});
afterEach(() => {
  stop?.();
  stop = null;
  controller?.stop();
  controller = null;
  Object.defineProperty(window, "opener", { value: null, configurable: true });
  delete (window as any)[PICKER_KEY];
  delete (window as any)[SCAN_KEY];
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("reading colours", () => {
  it("turns computed colours into #rrggbb and skips see-through ones", () => {
    expect(cssColourToHex("rgb(255, 0, 16)")).toBe("#ff0010");
    expect(cssColourToHex("rgba(1, 2, 3, 0.9)")).toBe("#010203");
    expect(cssColourToHex("rgb(1 2 3 / 80%)")).toBe("#010203");
    expect(cssColourToHex("#AABBCC")).toBe("#aabbcc");
    expect(cssColourToHex("rgba(0, 0, 0, 0)")).toBeNull();
    expect(cssColourToHex("rgba(0, 0, 0, 0.2)")).toBeNull();
    expect(cssColourToHex("transparent")).toBeNull();
    expect(cssColourToHex("color(srgb 1 0 0)")).toBeNull();
  });
});

describe("the page outline", () => {
  it("finds the parts with their colours, fonts, names and fixed header", () => {
    const o = buildOutline(window);
    const part = (id: string) => o.parts.find((p) => p.part === id)!;
    expect(part("header")).toMatchObject({ count: 1, fixed: true, background: "#14283c", color: "#ffffff", names: ["#site-top"] });
    expect(part("logo").names).toEqual([".logo.brand", ".logo", ".brand"]);
    expect(part("primary-button")).toMatchObject({ background: "#c81e1e", color: "#ffffff", radius: 12, names: [".cta.primary", ".cta", ".primary"] });
    expect(part("main-heading")).toMatchObject({ font: "Playfair Display", bold: true });
    expect(part("cart").count).toBe(0);
  });

  it("leaves out what the script added, so the saved theme is not read as the site", () => {
    const o = buildOutline(window);
    expect(JSON.stringify(o)).not.toContain("theme-button");
    expect(o.palette).not.toContain("#00ff00");
    expect(o.parts.find((p) => p.part === "buttons")!.count).toBe(1);
  });

  it("holds only heading, button and menu words, never prices, other text or anything typed in (Dec 13)", () => {
    document.querySelector("main")!.insertAdjacentHTML("beforeend", '<p class="price">$24.00 private price</p><button class="buy">Add to cart $24.00</button>');
    const o = buildOutline(window);
    const words = (id: string) => o.parts.find((p) => p.part === id)?.words;
    expect(words("main-heading")).toEqual(["Welcome to the private shop"]);
    expect(words("nav")).toEqual(["Secret sale words"]);
    expect(words("buttons")).toEqual(["Buy now", "Add to cart"]);
    const text = JSON.stringify(o);
    for (const w of ["someone@example.com", "Shop logo", "$24", "private price", "Theme"]) expect(text).not.toContain(w);
    expect(o.parts.find((p) => p.part === "logo")?.words).toBeUndefined();
  });

  it("reads content links, form fields' look only, product images and the different looks of buttons (Dec 14)", () => {
    document.querySelector("main")!.insertAdjacentHTML(
      "beforeend",
      `<p><a href="/story" style="color: rgb(15, 61, 46); text-decoration: underline">Our story</a></p>
       <button class="ghost" style="color: rgb(15, 61, 46); border: 2px solid rgb(15, 61, 46); border-radius: 12px; text-transform: uppercase">More</button>
       <div class="product-card" style="background-color: #ffffff; border: 1px solid rgb(229, 231, 235); border-radius: 16px; box-shadow: 0 1px 2px black"><img class="product-image" src="/a.png" alt="Secret product"><span class="price">$24.00</span></div>`,
    );
    const o = buildOutline(window);
    const part = (id: string) => o.parts.find((p) => p.part === id)!;
    expect(part("links")).toMatchObject({ count: 1, color: "#0f3d2e", underline: true }); // The menu's link is not a content link.
    expect(part("links").words).toBeUndefined();
    expect(part("inputs")).toMatchObject({ count: 1 });
    expect(part("product-cards")).toMatchObject({ count: 1, background: "#ffffff", border: "#e5e7eb", borderWidth: 1, radius: 16, shadow: true });
    expect(part("product-images").count).toBe(1);
    expect(part("buttons").variants).toEqual([
      expect.objectContaining({ count: 1, background: "#c81e1e", radius: 12 }),
      expect.objectContaining({ count: 1, color: "#0f3d2e", border: "#0f3d2e", radius: 12 }),
    ]);
    const text = JSON.stringify(o);
    expect(part("buttons").words).toEqual(["Buy now", "More"]); // Button words are sent; link, card and field text is not.
    for (const w of ["someone@example.com", "Our story", "Secret product", "$24"]) expect(text).not.toContain(w);
  });

  it("is read back unchanged by the App Worker's check", () => {
    const o = buildOutline(window);
    expect(parseOutline(JSON.parse(JSON.stringify(o)))).toEqual(o);
  });
});

describe("the scan bar", () => {
  it("waits for the dashboard, then sends the outline only to it, with the token", () => {
    vi.useFakeTimers();
    const close = vi.spyOn(window, "close").mockImplementation(() => {});
    stop = startScan({ win: window, token: TOKEN });
    expect(opener.postMessage).toHaveBeenCalledWith({ type: PICK_MESSAGE.ready }, "*");
    expect(barButton("Scan this page")!.disabled).toBe(true);

    hello("wrong-token");
    hello(TOKEN, {});
    expect(barButton("Scan this page")!.disabled).toBe(true);

    hello();
    barButton("Scan this page")!.click();
    const call = opener.postMessage.mock.calls.find((c) => c[0].type === PICK_MESSAGE.scanned)!;
    expect(call[1]).toBe(DASHBOARD);
    expect(call[0].token).toBe(TOKEN);
    expect(parseOutline(call[0].outline)).not.toBeNull();
    expect(bar()!.textContent).toContain("Sent to your dashboard");
    vi.advanceTimersByTime(1000);
    expect(close).toHaveBeenCalled();
  });

  it("Stop removes the bar and ends scanning for the tab", () => {
    sessionStorage.setItem("tpv1:pick", "scan");
    stop = startScan({ win: window, token: TOKEN });
    barButton("Stop")!.click();
    expect(bar()).toBeFalsy();
    expect(sessionStorage.getItem("tpv1:pick")).toBeNull();
  });

  it("loads its own file from a preview link with theme_pick=scan, without drawing the theme", async () => {
    vi.useFakeTimers({ now: Date.parse(LIVE) });
    const started = vi.fn(() => () => {});
    const picker = vi.fn(() => () => {});
    (window as any)[SCAN_KEY] = { v: 1, start: started };
    (window as any)[PICKER_KEY] = { v: 1, start: picker };
    document.body.innerHTML = "<p>Shop</p>";
    history.replaceState(null, "", `/?theme_preview=${TOKEN}&theme_pick=scan`);
    const delivery = vi.fn<typeof fetch>(async () => jsonResponse({ now: LIVE, config: demoConfig() }));
    controller = await start(scriptTag(), { fetchImpl: delivery });
    await vi.advanceTimersByTimeAsync(1500);
    expect(started).toHaveBeenCalledWith({ win: window, token: TOKEN });
    expect(picker).not.toHaveBeenCalled(); // The scan is its own file; click-to-pick is not loaded.
    expect(document.querySelectorAll("[data-theme-platform]:not([data-theme-platform=picker])")).toHaveLength(0);
  });
});
