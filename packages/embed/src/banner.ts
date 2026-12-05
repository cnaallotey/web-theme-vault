import { safeHttpUrl, type Banner, type Countdown } from "@theme/shared";
import { formatRemaining } from "./countdown";

// Static CSS: no theme value is ever interpolated here. Colours arrive as
// custom properties set through style.setProperty.
const CSS =
  ".bar{position:fixed;left:0;right:0;z-index:2147483646;box-sizing:border-box;display:flex;flex-wrap:wrap;" +
  "align-items:center;justify-content:center;gap:6px 14px;padding:10px 52px 10px 16px;" +
  "font:500 14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;" +
  "background:var(--tp-bg);color:var(--tp-fg);box-shadow:0 0 12px rgba(0,0,0,.2)}" +
  ".top{top:0}.bottom{bottom:0;padding-bottom:max(10px,env(safe-area-inset-bottom))}" +
  ".icon{width:24px;height:24px;flex:none}" +
  ".cd{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}" +
  "a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:2px}" +
  ".close{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:40px;height:40px;" +
  "border:0;border-radius:50%;background:transparent;color:inherit;font:400 24px/1 system-ui,sans-serif;cursor:pointer}" +
  ".close:hover,.close:focus-visible{background:rgba(127,127,127,.25)}" +
  "@media (max-width:600px){.bar{font-size:13px}}";

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string, text?: string) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface BannerOptions {
  assetBase: string;
  now: () => number;
  onClose: () => void;
}

/**
 * Renders the banner into the shadow root. All theme text is set with
 * textContent, so it is shown as text and never parsed as HTML.
 * Returns a function that removes it.
 */
export function renderBanner(root: ShadowRoot, banner: Banner, countdown: Countdown | undefined, o: BannerOptions): () => void {
  const doc = root.ownerDocument;
  const style = el(doc, "style", undefined, CSS);
  const bar = el(doc, "div", `bar ${banner.position === "top" ? "top" : "bottom"}`);
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Announcement");
  bar.style.setProperty("--tp-bg", banner.background);
  bar.style.setProperty("--tp-fg", banner.color);

  if (banner.icon) {
    const img = el(doc, "img", "icon");
    img.alt = "";
    img.width = img.height = 24;
    img.decoding = "async";
    img.loading = "lazy";
    img.src = `${o.assetBase}/v1/assets/${banner.icon}`;
    bar.append(img);
  }

  bar.append(el(doc, "span", "text", banner.text));

  let timer: ReturnType<typeof setInterval> | undefined;
  if (countdown) {
    const target = Date.parse(countdown.target);
    const wrap = el(doc, "span", "cd");
    const value = el(doc, "span");
    wrap.append(`${countdown.label} `, value);
    const tick = () => {
      const left = target - o.now();
      if (left <= 0) {
        wrap.remove();
        if (timer) clearInterval(timer);
        return;
      }
      value.textContent = formatRemaining(left);
    };
    bar.append(wrap);
    tick();
    if (bar.contains(wrap)) timer = setInterval(tick, 1000);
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

  root.append(style, bar);
  return () => {
    if (timer) clearInterval(timer);
    style.remove();
    bar.remove();
  };
}
