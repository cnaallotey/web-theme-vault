import type { Campaign } from "@theme/shared";
import { renderBanner } from "./banner";
import { loadOrnamentEngine } from "./ornament-loader";
import { startParticles } from "./particles";
import { buildCss } from "./styles";

export const ATTR = "data-theme-platform";

export interface RenderOptions {
  win: Window;
  assetBase: string;
  now: () => number;
  /** The visitor closed this campaign's banner earlier. */
  dismissed: boolean;
  /** Opened through a private preview link: show a small "Theme preview" label. */
  preview?: boolean;
  onDismiss: () => void;
}

/**
 * Renders one campaign and returns a function that removes every trace of it:
 * the element <style>, the --theme-accent variable and the Shadow DOM host
 * (banner, effect and ornaments). Closing the banner removes all three.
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
    const css = buildCss(c.theme.accent, c.theme.elements);
    if (css) {
      const style = doc.createElement("style");
      style.setAttribute(ATTR, c.id);
      style.textContent = css;
      (doc.head ?? doc.documentElement).append(style);
      cleanups.push(() => style.remove());
    }

    // 2. Banner and effects: inside a Shadow DOM so nothing leaks either way.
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

    const reduceMotion = o.win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const effect = particles && !reduceMotion ? particles : undefined;
    if (effect && effect.area !== "banner") overlay.push(startParticles(root, effect, o.win));
    if (ornaments) {
      // The engine is a separate file, fetched only for themes that use it.
      let removeOrnaments: (() => void) | null = null;
      let gone = false;
      loadOrnamentEngine(o.win, o.assetBase)
        .then((engine) => {
          if (gone || !engine) return;
          removeOrnaments = engine.mount({ win: o.win, root, ornaments, assetBase: o.assetBase, reduceMotion });
        })
        .catch(() => {}); // No ornaments; everything else stays.
      overlay.push(() => {
        gone = true;
        removeOrnaments?.();
      });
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
      });
      if (effect?.area === "banner" && b.bar.isConnected) stopInside = startParticles(root, effect, o.win, b.bar);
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
