import { FONTS, type Campaign, type FontEntry, type Popup } from "@theme/shared";
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain .mjs build helper without type declarations
import { FONT_FILES } from "../scripts/fonts.mjs";
import { renderBanner } from "../src/banner";
import { showPopup } from "../src/popup/popup";
import { POPUP_KEY } from "../src/popup/types";
import { loadPopup } from "../src/popup-loader";
import { renderCampaign } from "../src/render";
import { isPopupSeen, setPopupSeen } from "../src/storage";
import { CDN, resetPage } from "./helpers";

/** Popups, promo codes and fonts (added Dec 6), as the visitor's page gets them. */

const POPUP: Popup = { title: "Holiday sale", trigger: "time", position: "center", background: "#ffffff", color: "#0f172a" };
const popupRoot = () => document.querySelector<HTMLElement>("div[data-theme-platform]")?.shadowRoot ?? null;
const box = () => popupRoot()?.querySelector<HTMLElement>(".pop") ?? null;

function open(p: Partial<Popup> = {}, extra: { reduceMotion?: boolean } = {}) {
  const onShown = vi.fn();
  const stop = showPopup({ win: window, campaignId: "c1", popup: { ...POPUP, ...p }, assetBase: CDN, reduceMotion: extra.reduceMotion ?? false, onShown });
  return { stop, onShown };
}

beforeEach(() => {
  resetPage("/");
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  localStorage.clear();
  sessionStorage.clear();
});

describe("popup triggers", () => {
  it("opens after the chosen time, once", () => {
    const { onShown } = open({ delay: 10 });
    vi.advanceTimersByTime(9000);
    expect(box()).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(box()).not.toBeNull();
    expect(onShown).toHaveBeenCalledOnce();
  });

  it("opens when the visitor has scrolled far enough", () => {
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(4000);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    const y = vi.spyOn(window, "scrollY", "get").mockReturnValue(0);
    open({ trigger: "scroll", scroll: 50 });
    vi.advanceTimersByTime(1000);
    expect(box()).toBeNull();
    y.mockReturnValue(1300); // (1300 + 800) / 4000 = 52%
    window.dispatchEvent(new Event("scroll"));
    expect(box()).not.toBeNull();
  });

  it("opens when the pointer leaves through the top of the window", () => {
    open({ trigger: "exit" });
    document.dispatchEvent(new MouseEvent("mouseout", { clientY: 300 }));
    expect(box()).toBeNull();
    document.dispatchEvent(new MouseEvent("mouseout", { clientY: 0 }));
    expect(box()).not.toBeNull();
  });

  it("falls back to a timer on touch screens, which have no pointer to leave with", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((q: string) => ({ matches: q.includes("hover: none"), media: q }) as MediaQueryList);
    open({ trigger: "exit" });
    vi.advanceTimersByTime(20000);
    expect(box()).not.toBeNull();
  });

  it("stays away on screens it is not meant for, and is not counted as seen", () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(400);
    const { onShown } = open({ delay: 0, devices: "desktop" });
    vi.advanceTimersByTime(0);
    expect(box()).toBeNull();
    expect(onShown).not.toHaveBeenCalled();
  });

  it("never opens if the campaign ends first", () => {
    const { stop } = open({ delay: 5 });
    stop();
    vi.advanceTimersByTime(5000);
    expect(box()).toBeNull();
  });
});

describe("popup content and closing", () => {
  it("shows every piece of text as text, and links to http(s) only", () => {
    open({
      delay: 0,
      title: "<img src=x onerror=alert(1)>",
      text: "<b>bold</b>",
      link: { url: "https://shop.example.com/sale", label: "Shop" },
      newTab: true,
    });
    vi.advanceTimersByTime(0);
    const b = box()!;
    expect(b.querySelector("h2")!.textContent).toBe("<img src=x onerror=alert(1)>");
    expect(b.querySelector("img,b")).toBeNull();
    const a = b.querySelector("a")!;
    expect(a.href).toBe("https://shop.example.com/sale");
    expect(a.target).toBe("_blank");
    expect(a.rel).toBe("noopener noreferrer");
    document.body.innerHTML = "";
    open({ delay: 0, link: { url: "javascript:alert(1)", label: "Bad" } });
    vi.advanceTimersByTime(0);
    expect(box()!.querySelector("a")).toBeNull();
  });

  it("as a dimmed modal: takes focus, keeps Tab inside, closes on Escape and gives focus back", () => {
    const before = document.createElement("button");
    document.body.append(before);
    before.focus();
    open({ delay: 0, overlay: true, link: { url: "https://shop.example.com", label: "Shop" } });
    vi.advanceTimersByTime(0);
    const b = box()!;
    expect(b.getAttribute("role")).toBe("dialog");
    expect(b.getAttribute("aria-modal")).toBe("true");
    expect(popupRoot()!.activeElement).toBe(b);
    const close = b.querySelector<HTMLElement>(".x")!;
    close.focus();
    const tab = new KeyboardEvent("keydown", { key: "Tab", cancelable: true });
    document.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(popupRoot()!.activeElement).toBe(b.querySelector("a"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(box()).toBeNull();
    expect(document.activeElement).toBe(before);
  });

  it("in a corner: never takes focus from the page", () => {
    const before = document.createElement("input");
    document.body.append(before);
    before.focus();
    open({ delay: 0, position: "bottom-right" });
    vi.advanceTimersByTime(0);
    expect(box()!.getAttribute("aria-modal")).toBe("false");
    expect(document.activeElement).toBe(before);
    box()!.querySelector<HTMLElement>(".x")!.click();
    expect(box()).toBeNull();
  });

  it("closes when the dimmed page is clicked", () => {
    open({ delay: 0, overlay: true });
    vi.advanceTimersByTime(0);
    popupRoot()!.querySelector<HTMLElement>(".dim")!.click();
    expect(box()).toBeNull();
  });

  it("arrives without moving for reduced motion", () => {
    open({ delay: 0 }, { reduceMotion: true });
    vi.advanceTimersByTime(0);
    expect(box()!.className).not.toContain(" in");
  });
});

describe("promo codes", () => {
  it("copies the code on a click and says so", async () => {
    vi.useRealTimers();
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true });
    const root = document.createElement("div").attachShadow({ mode: "open" });
    renderBanner(root, { text: "Sale", position: "top", background: "#000000", color: "#ffffff", promo: { code: "XMAS20", label: "Use code" } }, undefined, {
      assetBase: CDN,
      now: () => Date.now(),
      onClose: () => {},
    });
    const button = root.querySelector<HTMLButtonElement>(".code")!;
    expect(button.textContent).toBe("XMAS20");
    expect(button.getAttribute("aria-label")).toBe("Copy code XMAS20");
    expect(root.querySelector(".pc")!.textContent).toContain("Use code");
    button.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith("XMAS20");
    expect(button.textContent).toBe("Copied");
    expect(root.querySelector("[role=status]")!.textContent).toBe("Copied XMAS20");
    vi.unstubAllGlobals();
  });
});

describe("popups and fonts in a campaign", () => {
  const campaign = (theme: Campaign["theme"]): Campaign => ({ id: "c1", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-27T00:00:00Z", theme });
  const opts = (extra = {}) => ({ win: window, assetBase: CDN, now: () => Date.now(), dismissed: false, onDismiss: () => {}, ...extra });
  const fakePart = () => {
    const stop = vi.fn();
    const show = vi.fn(() => stop);
    (window as any)[POPUP_KEY] = { v: 1, show };
    return { show, stop };
  };
  afterEach(() => delete (window as any)[POPUP_KEY]);
  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  it("loads the popup only when there is one the visitor has not seen", async () => {
    const { show } = fakePart();
    renderCampaign(campaign({ popup: POPUP }), opts({ popupSeen: true }))();
    await flush();
    expect(show).not.toHaveBeenCalled();
    renderCampaign(campaign({ popup: POPUP }), opts({ popupSeen: false }));
    await flush();
    expect(show).toHaveBeenCalledOnce();
  });

  it("shows it in a preview however often it was seen", async () => {
    const { show } = fakePart();
    renderCampaign(campaign({ popup: POPUP }), opts({ popupSeen: true, preview: true }));
    await flush();
    expect(show).toHaveBeenCalledOnce();
  });

  it("keeps the popup when the banner was closed earlier, and removes it with the campaign", async () => {
    const { show, stop } = fakePart();
    const teardown = renderCampaign(campaign({ popup: POPUP, banner: { text: "Hi", position: "top", background: "#000000", color: "#ffffff" } }), opts({ dismissed: true }));
    await flush();
    expect(show).toHaveBeenCalledOnce();
    teardown();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("is a separate file, fetched with integrity", async () => {
    const appended: HTMLScriptElement[] = [];
    vi.spyOn(document.head, "append").mockImplementation((...n) => void appended.push(...(n as HTMLScriptElement[])));
    vi.stubGlobal("__POPUP_FILE__", "popup.0123456789ab.js");
    vi.stubGlobal("__POPUP_SRI__", "sha384-abc");
    const p = loadPopup(window, CDN);
    expect(appended[0]!.src).toBe(`${CDN}/popup.0123456789ab.js`);
    expect(appended[0]!.integrity).toBe("sha384-abc");
    appended[0]!.onerror!(new Event("error"));
    expect(await p).toBeNull();
    vi.unstubAllGlobals();
  });

  it("declares the theme's web fonts in the page, from the script's origin", () => {
    const teardown = renderCampaign(
      campaign({
        banner: { text: "Hi", position: "top", background: "#000000", color: "#ffffff", font: "bebas-neue" },
        elements: [{ target: "headings", style: { font: "fraunces" } }],
      }),
      opts(),
    );
    const css = document.querySelector("style[data-theme-platform]")!.textContent!;
    expect(css).toContain(`url("${CDN}/fonts/bebas-neue-400.woff2")`);
    expect(css).toContain(`url("${CDN}/fonts/fraunces-var.woff2")`);
    expect(css).toContain('font-family:"tp-fraunces",Georgia,serif!important');
    teardown();
    expect(document.querySelector("style[data-theme-platform]")).toBeNull();
  });
});

describe("popup memory", () => {
  it("remembers once per visitor, once per visit, or not at all", () => {
    setPopupSeen(window, "c1", undefined);
    expect(isPopupSeen(window, "c1", "once")).toBe(true);
    expect(localStorage.getItem("tpv1:popup:c1")).toBe("1");
    setPopupSeen(window, "c2", "session");
    expect(isPopupSeen(window, "c2", "session")).toBe(true);
    expect(localStorage.getItem("tpv1:popup:c2")).toBeNull();
    setPopupSeen(window, "c3", "always");
    expect(isPopupSeen(window, "c3", "always")).toBe(false);
  });

  it("counts blocked storage as not seen", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(isPopupSeen(window, "c1", "once")).toBe(false);
  });
});

describe("font files", () => {
  it("exist for every web font and weight in the library, and nothing else", () => {
    const web = Object.entries(FONTS as Record<string, FontEntry>).filter(([, f]) => f.files);
    expect(Object.keys(FONT_FILES).sort()).toEqual(web.map(([id]) => id).sort());
    for (const [id, f] of web) {
      expect(Object.keys(FONT_FILES[id]).sort(), id).toEqual([...f.files!].sort());
      for (const path of Object.values(FONT_FILES[id]) as string[]) expect(existsSync(path), path).toBe(true);
    }
  });
});
