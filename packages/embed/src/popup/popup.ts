import { fontFamily, safeHttpUrl } from "@theme/shared";
import { ATTR } from "../attr";
import { PATTERN_CSS } from "../patterns";
import { PROMO_CSS, promoNode } from "../promo";
import type { PopupOptions } from "./types";

/**
 * The campaign popup. It waits for its trigger (time on the page, scrolling,
 * or the pointer heading out of the window), then shows in its own Shadow DOM,
 * so closing the banner leaves it alone. Every piece of text is set with
 * textContent and the only link is checked to be http(s).
 *
 * A centred popup over a dimmed page is a modal dialog: it takes focus, keeps
 * Tab inside, and gives focus back when it closes. The others are plain
 * dialogs that never take focus from the page. Escape closes any of them.
 */

const PHONE_PX = 640;
/** Defaults, in seconds and percent. */
const DELAY = 5;
const EXIT_TOUCH_DELAY = 20;
const SCROLL = 50;

const CSS =
  ":host{all:initial}" +
  ".dim{position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.5)}" +
  ".pop{position:fixed;z-index:2147483647;box-sizing:border-box;width:min(380px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;" +
  "padding:24px 22px 20px;border-radius:16px;background:var(--tp-bg);color:var(--tp-fg);box-shadow:0 18px 50px rgba(0,0,0,.35);" +
  "font:400 15px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center}" +
  ".small{width:min(300px,calc(100vw - 24px));font-size:14px}.large{width:min(480px,calc(100vw - 24px));font-size:16.5px;padding:32px 28px 26px}" +
  ".center{left:50%;top:50%;transform:translate(-50%,-50%)}" +
  ".bottom-left{left:16px;bottom:16px;text-align:left}.bottom-right{right:16px;bottom:16px;text-align:left}" +
  ".bottom{left:0;right:0;bottom:0;margin:0 auto;width:min(640px,100vw);border-radius:16px 16px 0 0}" +
  "@media (max-width:639px){.bottom-left,.bottom-right{left:12px;right:12px;bottom:12px;width:auto}}" +
  ".in{animation:tp-pop .35s cubic-bezier(.2,.9,.3,1.2)}.center.in{animation-name:tp-pop-c}.dim.in{animation:tp-fade .3s}" +
  "@keyframes tp-pop{from{opacity:0;transform:translateY(16px)}}@keyframes tp-pop-c{from{opacity:0;transform:translate(-50%,-46%) scale(.96)}}@keyframes tp-fade{from{opacity:0}}" +
  "h2{margin:0 28px 6px;font:inherit;font-size:1.45em;font-weight:800;line-height:1.2}.bottom-left h2,.bottom-right h2{margin-left:0}" +
  "p{margin:0 0 14px}.icon{width:48px;height:48px;margin-bottom:8px}" +
  ".acts{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center}.bottom-left .acts,.bottom-right .acts{justify-content:flex-start}" +
  "a.btn{display:inline-block;padding:10px 20px;border-radius:999px;background:var(--tp-bb);color:var(--tp-bc);font-weight:700;text-decoration:none}" +
  "a.btn:hover{filter:brightness(1.08)}" +
  ".x{position:absolute;right:8px;top:8px;width:40px;height:40px;border:0;border-radius:50%;background:transparent;color:inherit;font:400 24px/1 system-ui,sans-serif;cursor:pointer}" +
  ".x:hover,.x:focus-visible{background:rgba(127,127,127,.25)}" +
  ":focus-visible{outline:2px solid currentColor;outline-offset:2px}" +
  PATTERN_CSS +
  PROMO_CSS;

export function showPopup(o: PopupOptions): () => void {
  const { win: w, popup: p } = o;
  const doc = w.document;
  const undo: (() => void)[] = [];
  let shown = false;
  const stop = () => {
    while (undo.length) undo.pop()!();
  };
  const listen = <K extends keyof DocumentEventMap>(target: Document | Window, type: K, fn: (e: DocumentEventMap[K]) => void, opts?: AddEventListenerOptions) => {
    target.addEventListener(type, fn as EventListener, opts);
    undo.push(() => target.removeEventListener(type, fn as EventListener, opts));
  };
  const later = (fn: () => void, seconds: number) => {
    const t = w.setTimeout(fn, seconds * 1000);
    undo.push(() => w.clearTimeout(t));
  };

  const show = () => {
    if (shown) return;
    shown = true;
    const phone = w.innerWidth < PHONE_PX;
    if ((p.devices === "desktop" && phone) || (p.devices === "mobile" && !phone)) return;
    render();
    o.onShown();
  };

  const render = () => {
    const host = doc.createElement("div");
    host.setAttribute(ATTR, o.campaignId);
    const root = host.attachShadow({ mode: "open" });
    const style = doc.createElement("style");
    style.textContent = CSS;
    root.append(style);
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
    const motion = o.reduceMotion ? "" : " in";
    const modal = p.position === "center" && !!p.overlay;

    if (modal) {
      const dim = el("div", `dim${motion}`);
      dim.addEventListener("click", () => close());
      root.append(dim);
    }
    const box = el("div", `pop ${p.position} ${p.size ?? ""}${p.pattern && p.pattern !== "none" ? ` p-${p.pattern}` : ""}${motion}`);
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", String(modal));
    box.setAttribute("aria-labelledby", "t");
    box.tabIndex = -1;
    // Validated values only: hex colours and fonts from the fixed list.
    box.style.setProperty("--tp-bg", p.background);
    box.style.setProperty("--tp-fg", p.color);
    box.style.setProperty("--tp-bb", p.buttonBackground ?? p.color);
    box.style.setProperty("--tp-bc", p.buttonColor ?? p.background);
    if (p.font) box.style.fontFamily = fontFamily(p.font);

    if (p.icon) {
      const img = el("img", "icon");
      img.alt = "";
      img.src = `${o.assetBase}/v1/assets/${p.icon}`;
      box.append(img);
    }
    const title = el("h2", undefined, p.title);
    title.id = "t";
    box.append(title);
    if (p.text) box.append(el("p", undefined, p.text));
    const acts = el("div", "acts");
    if (p.promo) acts.append(promoNode(doc, p.promo, () => o.onEvent?.("c")));
    // Re-checked here even though the config was validated.
    const href = p.link ? safeHttpUrl(p.link.url) : null;
    if (p.link && href) {
      const a = el("a", "btn", p.link.label);
      a.href = href;
      a.rel = "noopener noreferrer";
      if (p.newTab) a.target = "_blank";
      a.addEventListener("click", () => o.onEvent?.("p"));
      acts.append(a);
    }
    if (acts.childNodes.length) box.append(acts);
    const x = el("button", "x", "×");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", () => close());
    box.append(x);
    root.append(box);
    doc.body.append(host);

    const before = doc.activeElement as HTMLElement | null;
    const close = () => {
      host.remove();
      stop();
      if (modal) before?.focus?.();
    };
    undo.push(() => host.remove());
    listen(doc, "keydown", (e) => {
      if (e.key === "Escape") close();
      else if (modal && e.key === "Tab") {
        // Keep Tab inside the dialog.
        const items = Array.from(box.querySelectorAll<HTMLElement>("a,button"));
        const first = items[0];
        const last = items[items.length - 1];
        const at = root.activeElement;
        if (e.shiftKey && (at === first || at === box)) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && at === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    });
    if (modal) box.focus();
  };

  const touch = w.matchMedia?.("(hover: none)").matches ?? false;
  if (p.trigger === "scroll") {
    const check = () => {
      const seen = (w.scrollY + w.innerHeight) / Math.max(1, doc.documentElement.scrollHeight);
      if (seen * 100 >= (p.scroll ?? SCROLL)) show();
    };
    listen(w, "scroll", check, { passive: true });
    later(check, 1); // A page too short to scroll.
  } else if (p.trigger === "exit" && !touch) {
    // The pointer leaving through the top of the window, towards the tabs and address bar.
    listen(doc, "mouseout", (e) => {
      if (!e.relatedTarget && e.clientY <= 0) show();
    });
  } else {
    later(show, p.delay ?? (p.trigger === "exit" ? EXIT_TOUCH_DELAY : DELAY));
  }
  return stop;
}
