import { safeHttpUrl, type Banner, type Countdown } from "@theme/shared";
import { remainingParts } from "./countdown";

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
  ".u{display:inline-block;min-width:1.9em;margin:0 2px;padding:1px 5px;border-radius:6px;background:rgba(127,127,127,.25);text-align:center}" +
  ".u small{font-size:.72em;font-weight:600;opacity:.85;margin-left:1px}" +
  "a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:2px}" +
  ".close{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:40px;height:40px;" +
  "border:0;border-radius:50%;background:transparent;color:inherit;font:400 24px/1 system-ui,sans-serif;cursor:pointer}" +
  ".close:hover,.close:focus-visible{background:rgba(127,127,127,.25)}" +
  "@media (max-width:600px){.bar{font-size:13px}.large{font-size:15px}}";

/** How long each banner message stays before the next one. */
export const MESSAGE_MS = 6000;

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
  const cls = ["bar", banner.position, banner.size, banner.align, banner.scrolls && banner.position === "top" && "scroll", banner.borderColor && "line"];
  const bar = el(doc, "div", cls.filter(Boolean).join(" "));
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Announcement");
  // Validated hex colours only, so the gradient below cannot carry anything else.
  bar.style.setProperty("--tp-bg", banner.background2 ? `linear-gradient(90deg,${banner.background},${banner.background2})` : banner.background);
  bar.style.setProperty("--tp-fg", banner.color);
  if (banner.borderColor) bar.style.setProperty("--tp-line", banner.borderColor);

  const timers: ReturnType<typeof setInterval>[] = [];
  let gone = false;
  const remove = () => {
    gone = true;
    timers.forEach(clearInterval);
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
  bar.append(text);
  if (lines.length > 1 && !o.reduceMotion) {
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
      }, MESSAGE_MS),
    );
  }

  if (countdown) {
    const target = Date.parse(countdown.target);
    const wrap = el(doc, "span", "cd");
    const value = el(doc, "span");
    const boxes = countdown.style === "boxes";
    wrap.append(`${countdown.label} `, value);
    bar.append(wrap);
    const tick = () => {
      const left = target - o.now();
      if (left > 0) {
        const parts = remainingParts(left, countdown.units);
        if (!boxes) value.textContent = parts.map(([v, u]) => v + u).join(" ");
        else
          value.replaceChildren(
            ...parts.map(([v, u]) => {
              const box = el(doc, "span", "u", v);
              box.append(el(doc, "small", undefined, u));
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

  // Re-checked at render time even though the config was validated.
  const href = banner.link ? safeHttpUrl(banner.link.url) : null;
  if (banner.link && href) {
    const a = el(doc, "a", undefined, banner.link.label);
    a.href = href;
    a.rel = "noopener noreferrer";
    bar.append(a);
  }

  const close = el(doc, "button", "close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close announcement");
  close.addEventListener("click", () => o.onClose());
  bar.append(close);

  // A countdown that already ended with `end: "banner"` removed it before it was shown.
  if (!gone) root.append(style, bar);
  return { bar, remove };
}
