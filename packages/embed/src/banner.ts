import { fontFamily, safeHttpUrl, type Banner, type Countdown } from "@theme/shared";
import { remainingParts } from "./countdown";
import { PATTERN_CSS } from "./patterns";
import { PROMO_CSS, promoNode } from "./promo";

// Static CSS: no theme value is ever interpolated here. Colours arrive as
// custom properties set through style.setProperty.
const CSS =
  ".bar{position:fixed;left:0;right:0;z-index:2147483646;box-sizing:border-box;display:flex;flex-wrap:wrap;" +
  "align-items:center;justify-content:center;gap:6px 14px;padding:10px 52px 10px 16px;" +
  "font:500 14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;overflow:hidden;" +
  "background:var(--tp-bg);color:var(--tp-fg);box-shadow:0 0 12px rgba(0,0,0,.2)}" +
  ".top{top:0}.bottom{bottom:0;padding-bottom:max(10px,env(safe-area-inset-bottom))}.scroll{position:absolute}" +
  ".top.line{border-bottom:2px solid var(--tp-line)}.bottom.line{border-top:2px solid var(--tp-line)}" +
  ".small{font-size:12.5px;padding-top:6px;padding-bottom:6px}.large{font-size:17px;padding-top:16px;padding-bottom:16px}" +
  ".left{justify-content:flex-start;text-align:left}" +
  ".icon{width:1.7em;height:1.7em;flex:none}" +
  ".fade{animation:tp-in .4s ease-out}@keyframes tp-in{from{opacity:0;transform:translateY(4px)}}" +
  ".cd{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}" +
  ".u{display:inline-block;min-width:1.9em;margin:0 2px;padding:1px 5px;border-radius:6px;background:var(--tp-ub,rgba(127,127,127,.25));color:var(--tp-uc,inherit);text-align:center}" +
  ".u small{font-size:.72em;font-weight:600;opacity:.85;margin-left:1px}" +
  "a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:2px}" +
  ".close{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:40px;height:40px;" +
  "border:0;border-radius:50%;background:transparent;color:inherit;font:400 24px/1 system-ui,sans-serif;cursor:pointer}" +
  ".close:hover,.close:focus-visible{background:rgba(127,127,127,.25)}" +
  "@media (max-width:600px){.bar{font-size:13px}.large{font-size:15px}}" +
  ".b{font-weight:700}" +
  ".fb{left:12px;right:12px;max-width:960px;margin:0 auto;border-radius:14px}.top.fb{top:12px}.bottom.fb{bottom:12px}" +
  ".s0{box-shadow:none}.s2{box-shadow:0 8px 28px rgba(0,0,0,.35)}" +
  PATTERN_CSS +
  PROMO_CSS +
  ".e-fade{animation:tp-in .5s ease-out}.top.e-slide{animation:tp-dn .5s ease-out}.bottom.e-slide{animation:tp-up .5s ease-out}" +
  "@keyframes tp-dn{from{transform:translateY(-100%)}}@keyframes tp-up{from{transform:translateY(100%)}}" +
  "a.btn{padding:4px 14px;border-radius:999px;background:var(--tp-lb);color:var(--tp-lc);text-decoration:none}" +
  ".tk{flex:1 1 50%;min-width:0;overflow:hidden;white-space:nowrap}" +
  ".tr{display:inline-block;padding-left:100%;animation:tp-tk var(--tp-t) linear infinite}" +
  ".tr span{margin-right:3em}.tk:hover .tr,.bar:focus-within .tr{animation-play-state:paused}" +
  "@keyframes tp-tk{to{transform:translateX(-100%)}}" +
  "@media (max-width:639px){.d-desktop{display:none}}@media (min-width:640px){.d-mobile{display:none}}";

/** How long each banner message stays before the next one. */
export const MESSAGE_MS = 6000;

const LONG: Record<string, string> = { d: "day", h: "hour", m: "minute", s: "second" };

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string, text?: string) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface BannerOptions {
  assetBase: string;
  now: () => number;
  /** Messages stay put and change without animation. */
  reduceMotion?: boolean;
  onClose: () => void;
  /** The countdown reached zero and took the banner away (`end: "banner"`). */
  onEnd?: () => void;
  /** Click reports: "b" for the link, "c" for copying the promo code. */
  onEvent?: (e: "b" | "c") => void;
}

export interface RenderedBanner {
  bar: HTMLElement;
  remove: () => void;
}

/**
 * Renders the banner into the shadow root. All theme text is set with
 * textContent, so it is shown as text and never parsed as HTML.
 */
export function renderBanner(root: ShadowRoot, banner: Banner, countdown: Countdown | undefined, o: BannerOptions): RenderedBanner {
  const doc = root.ownerDocument;
  const style = el(doc, "style", undefined, CSS);
  const motion = !o.reduceMotion;
  const cls = [
    "bar",
    banner.position,
    banner.size,
    banner.align,
    banner.scrolls && banner.position === "top" && "scroll",
    banner.borderColor && "line",
    banner.bold && "b",
    banner.layout === "floating" && "fb",
    banner.shadow === "none" ? "s0" : banner.shadow === "strong" && "s2",
    banner.pattern && banner.pattern !== "none" && `p-${banner.pattern}`,
    motion && banner.entrance && banner.entrance !== "none" && `e-${banner.entrance}`,
    banner.devices && banner.devices !== "all" && `d-${banner.devices}`,
  ];
  const bar = el(doc, "div", cls.filter(Boolean).join(" "));
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Announcement");
  // Validated hex colours only, so the gradient below cannot carry anything else.
  bar.style.setProperty("--tp-bg", banner.background2 ? `linear-gradient(90deg,${banner.background},${banner.background2})` : banner.background);
  bar.style.setProperty("--tp-fg", banner.color);
  if (banner.borderColor) bar.style.setProperty("--tp-line", banner.borderColor);
  bar.style.setProperty("--tp-lb", banner.linkBackground ?? banner.color);
  bar.style.setProperty("--tp-lc", banner.linkColor ?? banner.background);
  if (banner.font) bar.style.fontFamily = fontFamily(banner.font);
  if (countdown?.boxBackground) bar.style.setProperty("--tp-ub", countdown.boxBackground);
  if (countdown?.boxColor) bar.style.setProperty("--tp-uc", countdown.boxColor);

  const timers: ReturnType<typeof setInterval>[] = [];
  let gone = false;
  const remove = () => {
    gone = true;
    timers.forEach((t) => (clearInterval(t), clearTimeout(t)));
    style.remove();
    bar.remove();
  };

  if (banner.icon) {
    const img = el(doc, "img", "icon");
    img.alt = "";
    img.width = img.height = 24;
    img.decoding = "async";
    img.loading = "lazy";
    img.src = `${o.assetBase}/v1/assets/${banner.icon}`;
    bar.append(img);
  }

  // Messages take turns, pausing while the pointer or keyboard is on the banner.
  const lines = [banner.text, ...(banner.messages ?? [])];
  let text = el(doc, "span", "text", lines[0]);
  if (banner.ticker && motion) {
    // Every line in a row, running right to left; paused while pointed at or focused.
    const track = el(doc, "span", "tr");
    track.append(...lines.map((l) => el(doc, "span", undefined, l)));
    track.style.setProperty("--tp-t", `${Math.max(12, Math.round(lines.join("").length / 5))}s`);
    text = el(doc, "span", "text tk");
    text.append(track);
    bar.append(text);
  } else bar.append(text);
  if (lines.length > 1 && motion && !banner.ticker) {
    let i = 0;
    let held = false;
    const hold = (on: boolean) => () => (held = on);
    bar.addEventListener("pointerenter", hold(true));
    bar.addEventListener("pointerleave", hold(false));
    bar.addEventListener("focusin", hold(true));
    bar.addEventListener("focusout", hold(false));
    timers.push(
      setInterval(() => {
        if (held) return;
        i = (i + 1) % lines.length;
        const next = el(doc, "span", "text fade", lines[i]);
        text.replaceWith(next);
        text = next;
      }, banner.messageSeconds ? banner.messageSeconds * 1000 : MESSAGE_MS),
    );
  }

  if (countdown) {
    const target = Date.parse(countdown.target);
    const wrap = el(doc, "span", "cd");
    const value = el(doc, "span");
    const boxes = countdown.style === "boxes";
    const long = countdown.unitLabels === "long";
    const unit = (v: string, u: string) => (long ? ` ${LONG[u]}${Number(v) === 1 ? "" : "s"}` : u);
    wrap.append(`${countdown.label} `, value);
    bar.append(wrap);
    const tick = () => {
      const left = target - o.now();
      if (left > 0) {
        const parts = remainingParts(left, countdown.units);
        if (!boxes) value.textContent = parts.map(([v, u]) => (long ? Number(v) : v) + unit(v, u)).join(" ");
        else
          value.replaceChildren(
            ...parts.map(([v, u]) => {
              const box = el(doc, "span", "u", v);
              box.append(el(doc, "small", undefined, unit(v, u)));
              return box;
            }),
          );
        return true;
      }
      clearInterval(clock);
      if (countdown.end === "text" && countdown.endText) wrap.textContent = countdown.endText;
      else if (countdown.end === "banner") {
        remove();
        o.onEnd?.();
      } else wrap.remove();
      return false;
    };
    let clock: ReturnType<typeof setInterval> | undefined;
    if (tick()) timers.push((clock = setInterval(tick, 1000)));
  }

  if (banner.promo) bar.append(promoNode(doc, banner.promo, () => o.onEvent?.("c")));

  // Re-checked at render time even though the config was validated.
  const href = banner.link ? safeHttpUrl(banner.link.url) : null;
  if (banner.link && href) {
    const a = el(doc, "a", undefined, banner.link.label);
    a.href = href;
    a.rel = "noopener noreferrer";
    if (banner.newTab) a.target = "_blank";
    if (banner.linkStyle === "button") a.className = "btn";
    a.addEventListener("click", () => o.onEvent?.("b"));
    bar.append(a);
  }

  const close = el(doc, "button", "close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close announcement");
  close.addEventListener("click", () => o.onClose());
  bar.append(close);

  // A countdown that already ended with `end: "banner"` removed it before it was shown.
  if (!gone) root.append(style, bar);
  if (banner.delay) {
    bar.style.display = "none";
    timers.push(setTimeout(() => (bar.style.display = ""), banner.delay * 1000));
  }
  return { bar, remove };
}
