import { readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";

export const SITE = "demoSite01";
export const CDN = "https://cdn.example.com";

export const demoConfig = (): any =>
  JSON.parse(readFileSync(join(import.meta.dirname, "../../../demo/site-config.json"), "utf8"));

export function scriptTag(site = SITE, src = `${CDN}/theme.js`): HTMLScriptElement {
  const s = document.createElement("script");
  s.setAttribute("src", src);
  s.setAttribute("data-site", site);
  return s;
}

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** A fetch that answers like the Delivery Worker, with the server clock at `now`. */
export function deliveryFetch(now: string, config: unknown = demoConfig()) {
  return vi.fn<typeof fetch>(async () => jsonResponse({ now, config }));
}

export function resetPage(path = "/"): void {
  document.head.innerHTML = "";
  document.body.innerHTML = "<main><h1>Shop</h1><button>Buy</button></main>";
  history.replaceState(null, "", path);
  delete (window as any).__themePlatformLoaded;
  localStorage.clear();
}

export const themeNodes = () => document.querySelectorAll("[data-theme-platform]");
export const host = () => document.querySelector("div[data-theme-platform]") as HTMLElement | null;
export const shadow = () => host()?.shadowRoot ?? null;
export const pageStyle = () => document.querySelector("style[data-theme-platform]");
