import { PICK_MESSAGE } from "@theme/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start, type Controller } from "../src/boot";
import { startPicker } from "../src/picker/picker";
import { choicesFor, nameable, namesFor } from "../src/picker/selectors";
import { PICKER_KEY } from "../src/picker/types";
import { buildCss } from "../src/styles";
import { CDN, SITE, demoConfig, jsonResponse, resetPage, scriptTag } from "./helpers";

/** Click-to-pick (added Dec 7). */

const TOKEN = "P".repeat(32);
const DASHBOARD = "https://dash.example.com";
const LIVE = "2026-12-10T12:00:00.000Z";

const bar = () => document.querySelector("div[data-theme-platform=picker]")?.shadowRoot?.querySelector(".bar") as HTMLElement | null | undefined;
const barButton = (text: string) => Array.from(bar()?.querySelectorAll("button") ?? []).find((b) => b.textContent === text)!;

let opener: { postMessage: ReturnType<typeof vi.fn> };
let stopPicker: (() => void) | null = null;

/** The dashboard tab answering with the token, as Pick.tsx does. */
function hello(token = TOKEN, source: unknown = opener) {
  window.dispatchEvent(new MessageEvent("message", { data: { type: PICK_MESSAGE.hello, token }, origin: DASHBOARD, source: source as Window }));
}

beforeEach(() => {
  resetPage("/");
  sessionStorage.clear();
  document.body.innerHTML = `
    <header id="top"><a class="logo brand" href="https://shop.example.com/">Shop</a></header>
    <div class="card"><button class="add-to-cart btn">Add</button></div>
    <div class="card"><button class="add-to-cart">Add</button></div>
    <p><span>no name</span></p>`;
  opener = { postMessage: vi.fn() };
  Object.defineProperty(window, "opener", { value: opener, configurable: true });
});
afterEach(() => {
  stopPicker?.();
  stopPicker = null;
  Object.defineProperty(window, "opener", { value: null, configurable: true });
  delete (window as any)[PICKER_KEY];
  vi.useRealTimers();
});

describe("naming a picked element", () => {
  it("offers its ID, its classes together, then each class", () => {
    expect(namesFor(document.querySelector("#top")!)).toEqual(["#top"]);
    expect(namesFor(document.querySelector(".add-to-cart.btn")!)).toEqual([".add-to-cart.btn", ".add-to-cart", ".btn"]);
    const odd = document.createElement("div");
    odd.id = "1bad";
    odd.className = "ok has:colon 2x";
    expect(namesFor(odd)).toEqual([".ok"]);
  });

  it("puts the names that match fewest elements first", () => {
    expect(choicesFor(document.querySelector(".add-to-cart.btn")!, document)).toEqual([
      { selector: ".add-to-cart.btn", count: 1 },
      { selector: ".btn", count: 1 },
      { selector: ".add-to-cart", count: 2 },
    ]);
  });

  it("climbs to the nearest named element, never to the body", () => {
    document.body.className = "home";
    expect(nameable(document.querySelector("span"), document)).toBeNull();
    const inner = document.createElement("i");
    document.querySelector(".logo")!.append(inner);
    expect(nameable(inner, document)).toBe(document.querySelector(".logo"));
  });
});

describe("custom site element styles", () => {
  it("use only a checked ID or class", () => {
    expect(buildCss(undefined, [{ target: "custom", selector: ".promo.box", style: { color: "#b91c1c" } }])).toContain(".promo.box{color:#b91c1c!important}");
    expect(buildCss(undefined, [{ target: "custom", selector: "body *", style: { color: "#b91c1c" } }])).toBe("");
  });
});

describe("the picker bar", () => {
  it("blocks the page while picking and offers names for the clicked element", () => {
    stopPicker = startPicker({ win: window, token: TOKEN });
    const pageClick = vi.fn();
    document.querySelector(".logo")!.addEventListener("click", pageClick);
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true, composed: true });
    document.querySelector(".logo")!.dispatchEvent(ev);
    expect(pageClick).not.toHaveBeenCalled();
    expect(ev.defaultPrevented).toBe(true);
    expect(Array.from(bar()!.querySelectorAll("code")).map((c) => c.textContent)).toEqual([".logo.brand", ".logo", ".brand"]);
    // Still blocked with a pick showing; another click picks again.
    const again = new MouseEvent("click", { bubbles: true, cancelable: true });
    document.querySelector("#top")!.dispatchEvent(again);
    expect(again.defaultPrevented).toBe(true);
    expect(Array.from(bar()!.querySelectorAll("code")).map((c) => c.textContent)).toEqual(["#top"]);
  });

  it("says only that it is ready, and sends the pick only after the dashboard answers with the token", () => {
    stopPicker = startPicker({ win: window, token: TOKEN });
    expect(opener.postMessage).toHaveBeenCalledWith({ type: PICK_MESSAGE.ready }, "*");
    opener.postMessage.mockClear();

    hello("Q".repeat(32)); // Wrong token.
    hello(TOKEN, window); // Not from the tab that opened this one.
    document.querySelector("#top")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(barButton("Use this")).toBeUndefined();
    expect(barButton("Copy")).toBeDefined();

    hello();
    vi.useFakeTimers();
    barButton("Use this").click();
    expect(opener.postMessage).toHaveBeenCalledWith({ type: PICK_MESSAGE.picked, token: TOKEN, selector: "#top" }, DASHBOARD);
  });

  it("lets the owner browse, and Stop picking ends it for the tab", () => {
    sessionStorage.setItem("tpv1:pick", "1");
    stopPicker = startPicker({ win: window, token: TOKEN });
    barButton("Browse").click();
    const pageClick = vi.fn();
    document.querySelector(".logo")!.addEventListener("click", (e) => {
      e.preventDefault();
      pageClick();
    });
    (document.querySelector(".logo") as HTMLElement).click();
    expect(pageClick).toHaveBeenCalled();
    barButton("Stop picking").click();
    expect(bar()).toBeUndefined();
    expect(sessionStorage.getItem("tpv1:pick")).toBeNull();
  });
});

describe("starting the picker", () => {
  let controller: Controller | null = null;
  afterEach(() => {
    controller?.stop();
    controller = null;
  });
  const delivery = () => vi.fn<typeof fetch>(async (input) => (String(input).includes("/v1/preview/") || String(input).includes("/v1/config/") ? jsonResponse({ now: LIVE, config: demoConfig() }) : new Response(null, { status: 204 })));

  it("happens only on a working preview link with theme_pick=1", async () => {
    vi.useFakeTimers({ now: Date.parse(LIVE) });
    const started = vi.fn(() => () => {});
    (window as any)[PICKER_KEY] = { v: 1, start: started };

    history.replaceState(null, "", "/?theme_pick=1");
    controller = await start(scriptTag(), { fetchImpl: delivery() });
    expect(started).not.toHaveBeenCalled(); // No preview token: a visitor's link does nothing.
    controller?.stop();
    resetPage("/");
    sessionStorage.clear();

    history.replaceState(null, "", `/?theme_preview=${TOKEN}&theme_pick=1`);
    controller = await start(scriptTag(), { fetchImpl: delivery() });
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toHaveBeenCalledWith({ win: window, token: TOKEN });
  });

  it("does not happen when the preview link has expired", async () => {
    const started = vi.fn(() => () => {});
    (window as any)[PICKER_KEY] = { v: 1, start: started };
    history.replaceState(null, "", `/?theme_preview=${TOKEN}&theme_pick=1`);
    const f = vi.fn<typeof fetch>(async (input) => (String(input).includes("/v1/preview/") ? new Response("{}", { status: 404 }) : jsonResponse({ now: LIVE, config: demoConfig() })));
    controller = await start(scriptTag(SITE, `${CDN}/theme.js`), { fetchImpl: f });
    expect(started).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("tpv1:pick")).toBeNull();
  });
});
