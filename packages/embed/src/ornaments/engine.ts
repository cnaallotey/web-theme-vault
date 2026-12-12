import { Errors, ORNAMENT_ART, ORNAMENT_LIMITS, artLayerPath, validateOrnaments, type Ornament, type OrnamentArt } from "@theme/shared";
import { placeOrnament, type Box } from "./place";
import { TEXT_TARGETS, findTargets, isRendered } from "./targets";
import type { MountOptions } from "./types";

/**
 * Draws ornaments over the site and keeps them attached to their targets.
 *
 * - Art is only ever a CSS mask over a coloured box: no SVG markup enters the page.
 * - Everything has pointer-events:none and aria-hidden, so the site works as before.
 * - Ornaments hide when their target is hidden, scrolled out of a clipping
 *   container, or covered by something else (a menu, a cookie notice).
 * - At most 24 per ornament and 40 on the page.
 * - Every ornament is checked in full here before it is drawn: theme.js only
 *   checks that the list is a short list of objects (see ornamentList).
 */

const MOBILE_PX = 640;
const REFIND_MS = 250;
const SAFETY_MS = 1000;
const MAX_ANCESTORS = 15;

const CSS =
  ".L{position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483644}" +
  ".L.F{position:fixed}" +
  ".o{position:absolute;pointer-events:none}" +
  ".i,.l{position:absolute;inset:0}" +
  ".sh{filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}" +
  ".fl>.l{transform:scaleX(-1)}" +
  // --s scales every motion's duration: 1.6 slow, 0.6 fast.
  ".sway{animation:tp-sway calc(3s*var(--s,1)) ease-in-out infinite}" +
  ".bounce{animation:tp-bounce calc(1.4s*var(--s,1)) ease-in-out infinite}" +
  ".twinkle{animation:tp-twinkle calc(1.6s*var(--s,1)) ease-in-out infinite}" +
  ".spin{animation:tp-spin calc(6s*var(--s,1)) linear infinite}" +
  ".pulse{animation:tp-pulse calc(1.6s*var(--s,1)) ease-in-out infinite}" +
  ".wiggle{animation:tp-wiggle calc(2.4s*var(--s,1)) ease-in-out infinite}" +
  ".float{animation:tp-float calc(3.2s*var(--s,1)) ease-in-out infinite}" +
  "@keyframes tp-sway{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}" +
  "@keyframes tp-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}" +
  "@keyframes tp-twinkle{0%,100%{opacity:1}50%{opacity:.35}}" +
  "@keyframes tp-spin{to{transform:rotate(360deg)}}" +
  "@keyframes tp-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}" +
  "@keyframes tp-wiggle{0%,60%,100%{transform:rotate(0)}70%{transform:rotate(-9deg)}80%{transform:rotate(8deg)}90%{transform:rotate(-4deg)}}" +
  "@keyframes tp-float{0%,100%{transform:translate(0,0)}33%{transform:translate(2px,-5px)}66%{transform:translate(-2px,-2px)}}";

const SPEED = { slow: "1.6", fast: ".6" } as const;

type Mode = "static" | "fixed" | "sticky";

interface Item {
  el: Element;
  node: HTMLElement;
  mode: Mode;
  /** Ancestors that clip their content (overflow other than visible). */
  clips: Element[];
}

export function mount(o: MountOptions): () => void {
  const { win, root, assetBase } = o;
  // Ornaments that fail the check are left out; the rest are drawn.
  const ornaments = validateOrnaments(o.ornaments, "ornaments", new Errors());
  const doc = win.document;
  const cleanups: (() => void)[] = [];
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    while (cleanups.length) {
      try {
        cleanups.pop()!();
      } catch {
        // Keep removing the rest.
      }
    }
  };
  const safe = (fn: () => void) => () => {
    if (stopped) return;
    try {
      fn();
    } catch {
      stop(); // Something unexpected: remove every ornament and stay quiet.
    }
  };

  try {
    const style = doc.createElement("style");
    style.textContent = CSS;
    const layer = (fixed: boolean) => {
      const d = doc.createElement("div");
      d.className = fixed ? "L F" : "L";
      d.setAttribute("aria-hidden", "true");
      return d;
    };
    const absLayer = layer(false);
    const fixedLayer = layer(true);
    root.append(style, absLayer, fixedLayer);
    cleanups.push(() => [style, absLayer, fixedLayer].forEach((n) => n.remove()));

    /** One map per ornament: target element to its drawn node. */
    const items: Map<Element, Item>[] = ornaments.map(() => new Map());

    const makeNode = (orn: Ornament): HTMLElement => {
      const art: OrnamentArt = ORNAMENT_ART[orn.art];
      const outer = doc.createElement("div");
      outer.className = "o";
      const inner = doc.createElement("div");
      const motion = o.reduceMotion ? undefined : orn.motion;
      // Every motion but twinkle moves the whole picture; twinkle blinks its layers.
      inner.className = ["i", motion !== "twinkle" && motion, orn.flip && "fl", orn.shadow && "sh"].filter(Boolean).join(" ");
      if (motion && orn.speed && orn.speed !== "medium") inner.style.setProperty("--s", SPEED[orn.speed]);
      if (orn.opacity) outer.style.opacity = String(orn.opacity / 100);
      // The owner's own picture, drawn as it is. A checked upload key, so safe inside url().
      if (orn.image) {
        const d = doc.createElement("div");
        d.className = "l";
        d.style.background = `url("${assetBase}/v1/assets/${orn.image}") center/contain no-repeat`;
        inner.append(d);
      }
      art.layers.forEach((l, i) => {
        const d = doc.createElement("div");
        d.className = "l";
        // Twinkle: the coloured layers blink in turn; the first layer (a wire, a hat) stays.
        if (motion === "twinkle" && (i > 0 || art.layers.length === 1)) {
          d.className = "l twinkle";
          d.style.animationDelay = `${(i * 0.45).toFixed(2)}s`;
        }
        // Validated values only: a hex colour, the delivery origin and a fixed art path.
        d.style.background = orn.colors?.[i] ?? l.color;
        const mask: Record<string, string> = {
          "mask-image": `url("${assetBase}${artLayerPath(orn.art, i)}")`,
          "mask-repeat": art.edge ? "repeat-x" : "no-repeat",
          "mask-size": art.edge ? "auto 100%" : "contain",
          "mask-position": art.edge ? (orn.anchor === "bottom" ? "left top" : "left bottom") : "center",
        };
        for (const [k, v] of Object.entries(mask)) {
          d.style.setProperty(k, v);
          d.style.setProperty(`-webkit-${k}`, v);
        }
        inner.append(d);
      });
      outer.append(inner);
      return outer;
    };

    const describe = (el: Element): { mode: Mode; clips: Element[] } => {
      let mode: Mode = "static";
      const clips: Element[] = [];
      let n: Element | null = el;
      for (let depth = 0; n && n !== doc.body && depth < MAX_ANCESTORS; depth++, n = n.parentElement) {
        const cs = win.getComputedStyle(n);
        if (cs.position === "fixed") mode = "fixed";
        else if (cs.position === "sticky" && mode === "static") mode = "sticky";
        if (n !== el && cs.overflow !== "visible" && cs.overflow !== "") clips.push(n);
      }
      return { mode, clips };
    };

    const refind = () => {
      let total = 0;
      ornaments.forEach((orn, i) => {
        let found = findTargets(doc, orn.target, win, orn.selector);
        if (orn.match === "first") found = found.filter(isRendered).slice(0, 1);
        const room = Math.min(ORNAMENT_LIMITS.instancesPerOrnament, ORNAMENT_LIMITS.instancesPerPage - total);
        found = found.slice(0, Math.max(0, room));
        total += found.length;
        const map = items[i]!;
        const keep = new Set(found);
        for (const [el, item] of map) {
          if (!keep.has(el)) {
            item.node.remove();
            map.delete(el);
            resize?.unobserve(el);
          }
        }
        for (const el of found) {
          const prev = map.get(el);
          const { mode, clips } = describe(el);
          const node = prev?.node ?? makeNode(orn);
          (mode === "fixed" ? fixedLayer : absLayer).append(node); // Moves it if the mode changed.
          map.set(el, { el, node, mode, clips });
          if (!prev) resize?.observe(el);
        }
      });
      layout();
    };

    const measure = (el: Element, textual: boolean): DOMRect => {
      if (textual && doc.createRange) {
        const range = doc.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect?.();
        if (r && r.width > 0 && r.height > 0) return r;
      }
      return el.getBoundingClientRect();
    };

    const covered = (el: Element, r: DOMRect): boolean => {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx >= win.innerWidth || cy >= win.innerHeight || !doc.elementFromPoint) return false;
      const hit = doc.elementFromPoint(cx, cy);
      return !!hit && hit !== el && !el.contains(hit) && !hit.contains(el);
    };

    const clipped = (r: DOMRect, clips: Element[]): boolean =>
      clips.some((c) => {
        const b = c.getBoundingClientRect();
        return r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom;
      });

    const layout = () => {
      const absBase = absLayer.getBoundingClientRect();
      const fixedBase = fixedLayer.getBoundingClientRect();
      const mobile = win.innerWidth < MOBILE_PX;
      ornaments.forEach((orn, i) => {
        for (const item of items[i]!.values()) {
          const s = item.node.style;
          const r = measure(item.el, TEXT_TARGETS.has(orn.target));
          const cs = win.getComputedStyle(item.el);
          const show =
            !(orn.hideOnMobile && mobile) &&
            !(orn.hideOnDesktop && !mobile) &&
            r.width > 0 &&
            r.height > 0 &&
            cs.visibility !== "hidden" &&
            item.el.isConnected &&
            !clipped(r, item.clips) &&
            !covered(item.el, r);
          if (!show) {
            s.display = "none";
            continue;
          }
          const base = item.mode === "fixed" ? fixedBase : absBase;
          const box: Box = { left: r.left - base.left, top: r.top - base.top, width: r.width, height: r.height };
          const p = placeOrnament(box, orn, parseFloat(cs.borderTopLeftRadius) || 0);
          s.display = "";
          s.left = `${p.left}px`;
          s.top = `${p.top}px`;
          s.width = `${p.width}px`;
          s.height = `${p.height}px`;
          s.transformOrigin = p.origin;
          s.transform = orn.rotate ? `rotate(${orn.rotate}deg)` : "";
          (item.node.firstElementChild as HTMLElement).style.transformOrigin = p.origin;
        }
      });
    };

    // Layout at most once a frame; look for new targets at most every 250ms.
    let frame = 0;
    const raf = win.requestAnimationFrame?.bind(win) ?? ((f: FrameRequestCallback) => win.setTimeout(() => f(0), 16));
    const cancelRaf = win.cancelAnimationFrame?.bind(win) ?? win.clearTimeout.bind(win);
    const scheduleLayout = () => {
      if (!frame) frame = raf(safe(() => ((frame = 0), layout())));
    };
    let refindTimer: number | undefined;
    const scheduleRefind = () => {
      if (refindTimer === undefined) refindTimer = win.setTimeout(safe(() => ((refindTimer = undefined), refind())), REFIND_MS);
    };

    const resize = "ResizeObserver" in win ? new (win as Window & typeof globalThis).ResizeObserver(scheduleLayout) : null;
    resize?.observe(doc.documentElement);
    const mutations = new (win as Window & typeof globalThis).MutationObserver(scheduleRefind);
    mutations.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open"] });
    const opts = { passive: true, capture: true } as const;
    win.addEventListener("scroll", scheduleLayout, opts);
    win.addEventListener("resize", scheduleLayout, opts);
    // Catches anything the observers miss: images loading above a target, carousels sliding.
    const safety = win.setInterval(safe(layout), SAFETY_MS);
    cleanups.push(() => {
      resize?.disconnect();
      mutations.disconnect();
      win.removeEventListener("scroll", scheduleLayout, opts);
      win.removeEventListener("resize", scheduleLayout, opts);
      win.clearInterval(safety);
      if (refindTimer !== undefined) win.clearTimeout(refindTimer);
      if (frame) cancelRaf(frame);
    });

    refind();
  } catch (err) {
    stop();
    throw err;
  }
  return stop;
}
