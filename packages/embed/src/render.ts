import { fontFaceCss, type Campaign, type FontRef, type ReportEventCode } from "@theme/shared";
import { ATTR } from "./attr";
import { renderBanner } from "./banner";
import { loadEffects } from "./effects-loader";
import { withPart } from "./lazy";
import { loadOrnamentEngine } from "./ornament-loader";
import { loadPopup } from "./popup-loader";
import { buildCss } from "./styles";

export { ATTR } from "./attr";

export interface RenderOptions {
  win: Window;
  assetBase: string;
  now: () => number;
  /** The visitor closed this campaign's banner earlier. */
  dismissed: boolean;
  /** Opened through a private preview link: show a small "Theme preview" label, and the popup however often it was seen. */
  preview?: boolean;
  onDismiss: () => void;
  /** The visitor already saw this campaign's popup as often as it allows. */
  popupSeen?: boolean;
  onPopupShown?: () => void;
  /** Click reports; left out for previews, so they never count. */
  onEvent?: (e: ReportEventCode) => void;
}

/** Every font the theme uses, for the @font-face rules. */
const themeFonts = (c: Campaign): FontRef[] =>
  [c.theme.banner?.font, c.theme.popup?.font, ...(c.theme.elements ?? []).map((r) => r.style.font)].filter((f): f is FontRef => !!f);

/**
 * Renders one campaign and returns a function that removes every trace of it:
 * the element <style>, the --theme-accent variable and the Shadow DOM host
 * (banner, effect and ornaments), and the popup's own host. Closing the
 * banner removes the banner, effect and ornaments; the popup has its own close.
 * If rendering fails halfway, whatever was added is removed before rethrowing.
 */
export function renderCampaign(c: Campaign, o: RenderOptions): () => void {
  const doc = o.win.document;
  const cleanups: (() => void)[] = [];
  const teardown = () => {
    while (cleanups.length) {
      try {
        cleanups.pop()!();
      } catch {
        // Keep removing the rest.
      }
    }
  };

  try {
    // 1. Site element styles and the accent variable: outside the Shadow DOM on purpose.
    // Fonts are declared here too: browsers ignore @font-face inside a Shadow DOM.
    const css = fontFaceCss(o.assetBase, themeFonts(c)) + buildCss(c.theme.accent, c.theme.elements);
    if (css) {
      const style = doc.createElement("style");
      style.setAttribute(ATTR, c.id);
      style.textContent = css;
      (doc.head ?? doc.documentElement).append(style);
      cleanups.push(() => style.remove());
    }
    // The holiday logo is a change to the site, like the styles: it stays when the banner is closed.
    const logo = c.theme.logo;
    if (logo) cleanups.push(withPart(loadOrnamentEngine(o.win, o.assetBase), (e) => e.swapLogo({ win: o.win, logo, assetBase: o.assetBase })));

    const reduceMotion = o.win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    // 2. The popup: a separate file, fetched only when there is one to show. It has its own
    //    Shadow DOM and its own close, so it does not depend on the banner.
    const popup = c.theme.popup;
    if (popup && (o.preview || !o.popupSeen)) {
      cleanups.push(
        withPart(loadPopup(o.win, o.assetBase), (part) =>
          part.show({
            win: o.win,
            campaignId: c.id,
            popup,
            assetBase: o.assetBase,
            reduceMotion,
            onShown: () => {
              o.onPopupShown?.();
              o.onEvent?.("v");
            },
            onEvent: o.onEvent,
          }),
        ),
      );
    }

    // 3. Banner and effects: inside a Shadow DOM so nothing leaks either way.
    const { banner, particles, countdown, ornaments } = c.theme;
    if (!o.preview && (o.dismissed || (!banner && !particles && !ornaments))) return teardown;

    const host = doc.createElement("div");
    host.setAttribute(ATTR, c.id);
    const root = host.attachShadow({ mode: "open" });
    const hostStyle = doc.createElement("style");
    hostStyle.textContent = ":host{all:initial}";
    root.append(hostStyle);
    doc.body.append(host);
    cleanups.push(() => host.remove());

    const overlay: (() => void)[] = [];
    const closeOverlay = () => {
      while (overlay.length) overlay.pop()!();
      host.remove();
    };

    if (o.preview) {
      const badge = doc.createElement("div");
      badge.textContent = "Theme preview";
      badge.style.cssText =
        "position:fixed;top:8px;left:8px;z-index:2147483647;padding:4px 10px;border-radius:999px;" +
        "background:#111827;color:#fff;font:600 12px/1.4 system-ui,sans-serif;pointer-events:none";
      root.append(badge);
    }
    if (o.dismissed) return teardown;

    const effect = particles && !reduceMotion ? particles : undefined;
    // The effects and the ornament engine are separate files, fetched only for themes that use them.
    const effects = effect && loadEffects(o.win, o.assetBase);
    if (effects && effect.area !== "banner") overlay.push(withPart(effects, (fx) => fx.start(root, effect, o.win)));
    if (ornaments) {
      overlay.push(withPart(loadOrnamentEngine(o.win, o.assetBase), (engine) => engine.mount({ win: o.win, root, ornaments, assetBase: o.assetBase, reduceMotion })));
    }
    if (banner) {
      // An effect that falls inside the banner goes when the banner goes.
      let stopInside = () => {};
      const b = renderBanner(root, banner, countdown, {
        assetBase: o.assetBase,
        now: o.now,
        reduceMotion,
        onClose: () => {
          // Closing hides the banner and stops the effect; element styles stay.
          closeOverlay();
          o.onDismiss();
        },
        onEnd: () => stopInside(),
        onEvent: o.onEvent,
      });
      // Banner views (Dec 12): once per page view, after the banner is on the page.
      o.onEvent?.("s");
      if (effects && effect.area === "banner") stopInside = withPart(effects, (fx) => (b.bar.isConnected ? fx.start(root, effect, o.win, b.bar) : () => {}));
      overlay.push(() => {
        stopInside();
        b.remove();
      });
    }
    cleanups.push(closeOverlay);
  } catch (err) {
    teardown();
    throw err;
  }
  return teardown;
}
