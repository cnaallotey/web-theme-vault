import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start, type Controller } from "../src/boot";
import { showPopup } from "../src/popup/popup";
import { POPUP_KEY } from "../src/popup/types";
import { renderCampaign } from "../src/render";
import { CDN, SITE, demoConfig, jsonResponse, resetPage, scriptTag, shadow } from "./helpers";

/** Click reports (added Dec 7): what the script sends, and when it sends nothing. */

const LIVE = "2026-12-10T12:00:00.000Z";
const TOKEN = "A".repeat(32);
let controller: Controller | null = null;

/** Answers config and preview requests like the Delivery Worker; records everything else. */
function delivery(config: unknown = demoConfig()) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.includes("/v1/config/") || url.includes("/v1/preview/")) return jsonResponse({ now: LIVE, config });
    return new Response(null, { status: 204 });
  });
}
const events = (f: ReturnType<typeof delivery>) =>
  f.mock.calls.filter(([url]) => String(url) === `${CDN}/v1/event`).map(([, init]) => ({ body: JSON.parse(String(init!.body)), init }));
const bannerLink = () => shadow()!.querySelector<HTMLAnchorElement>("a")!;

beforeEach(() => {
  resetPage("/");
  sessionStorage.clear();
  vi.useFakeTimers({ now: Date.parse(LIVE) });
  localStorage.setItem(`tpv1:ping:${SITE}`, String(Date.parse(LIVE))); // No install ping in these tests.
  // Views are sampled 1 in 10 (Dec 13): these page views are among the ones reported.
  vi.spyOn(Math, "random").mockReturnValue(0.05);
  // A real link click would leave the page.
  document.addEventListener("click", (e) => e.preventDefault(), true);
});
afterEach(() => {
  controller?.stop();
  controller = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("click reports", () => {
  it("send a banner view, then a banner click, each once per page view, with only the site, campaign and kind", async () => {
    const f = delivery();
    controller = await start(scriptTag(), { fetchImpl: f });
    bannerLink().click();
    bannerLink().click();
    const sent = events(f);
    expect(sent.map((e) => e.body)).toEqual([
      { site: SITE, c: "demo-christmas-2026", e: "s" },
      { site: SITE, c: "demo-christmas-2026", e: "b" },
    ]);
    for (const e of sent) expect(e.init).toMatchObject({ method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true });
  });

  it("send no banner view when the visitor closed the banner earlier", async () => {
    localStorage.setItem("tpv1:closed:demo-christmas-2026", "1");
    const f = delivery();
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(events(f)).toEqual([]);
    localStorage.removeItem("tpv1:closed:demo-christmas-2026");
  });

  it("send a copy of the banner's promo code", async () => {
    const config = demoConfig();
    config.campaigns[0].theme.banner.promo = { code: "XMAS20" };
    const f = delivery(config);
    controller = await start(scriptTag(), { fetchImpl: f });
    shadow()!.querySelector<HTMLButtonElement>("button.code")!.click();
    expect(events(f).map((e) => e.body.e)).toEqual(["s", "c"]);
  });

  it("send nothing from a preview link", async () => {
    history.replaceState(null, "", `/?theme_preview=${TOKEN}`);
    const f = delivery();
    controller = await start(scriptTag(), { fetchImpl: f });
    expect(shadow()?.textContent).toContain("Theme preview");
    bannerLink().click();
    expect(events(f)).toEqual([]);
  });

  it("send only the banner view when nobody clicks, even as the config refreshes", async () => {
    const f = delivery();
    controller = await start(scriptTag(), { fetchImpl: f });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(events(f).map((e) => e.body.e)).toEqual(["s"]);
  });

  it("report popup views, button clicks and code copies", async () => {
    (window as any)[POPUP_KEY] = { v: 1, show: showPopup };
    const onEvent = vi.fn();
    const campaign = demoConfig().campaigns[0];
    campaign.theme = {
      popup: { title: "Sale", trigger: "time", delay: 1, position: "center", background: "#ffffff", color: "#0f172a", promo: { code: "XMAS20" }, link: { url: "https://shop.example.com/sale", label: "Shop" } },
    };
    const stop = renderCampaign(campaign, { win: window, assetBase: CDN, now: () => Date.now(), dismissed: false, onDismiss: () => {}, onEvent });
    expect(onEvent).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    const root = document.querySelector("div[data-theme-platform]")!.shadowRoot!;
    root.querySelector<HTMLButtonElement>("button.code")!.click();
    root.querySelector<HTMLAnchorElement>("a.btn")!.click();
    expect(onEvent.mock.calls.map(([e]) => e)).toEqual(["v", "c", "p"]);
    stop();
    delete (window as any)[POPUP_KEY];
  });

  it("report only 1 in 10 page views' banner views (Dec 13), but every click", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { eventSender } = await import("../src/ping");
    const f = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    const send = eventSender(CDN, SITE, "cmp_1", f, () => 0.5);
    send("s");
    send("v");
    send("b");
    expect(f.mock.calls.map(([, init]) => JSON.parse(String(init!.body)).e)).toEqual(["b"]);
    const lucky = eventSender(CDN, SITE, "cmp_1", f, () => 0.09);
    lucky("s");
    expect(f).toHaveBeenCalledTimes(2);
  });
});
