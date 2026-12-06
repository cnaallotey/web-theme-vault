"use client";

import { animate, createScope, createTimeline, onScroll, scrambleText, splitText, stagger, utils, type JSAnimation } from "animejs";
import { useEffect } from "react";

/**
 * All landing page motion in one place, driven by data attributes in the
 * server-rendered markup, so the page reads fine before this script runs:
 *
 *   data-headline    the hero headline comes into focus letter by letter, once
 *   data-highlight   a sentence whose words light up as you scroll through it
 *   data-reveal      children rise in as the block scrolls into view
 *   data-count       a number counts up when it scrolls into view
 *   data-scramble    code text decodes itself when it scrolls into view
 *   data-drop        ornaments drop onto their shelf and keep swaying
 *   data-vignette    small looping demos that play only while on screen
 *
 * Nothing moves for visitors who prefer reduced motion.
 */

/** Hides only what is still below the fold, so nothing visible flashes. */
const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight;

function whenVisible(el: Element, play: () => void, once = true) {
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      play();
      if (once) io.disconnect();
    },
    { threshold: 0.25 },
  );
  io.observe(el);
  return () => io.disconnect();
}

/** Loops that run only while their element is on screen. */
function loopWhileVisible(el: Element, loops: JSAnimation[]) {
  loops.forEach((l) => l.pause());
  const io = new IntersectionObserver(([e]) => loops.forEach((l) => (e?.isIntersecting ? l.play() : l.pause())));
  io.observe(el);
  return () => io.disconnect();
}

function vignette(el: HTMLElement): JSAnimation[] {
  switch (el.dataset.vignette) {
    case "banner": {
      const tl = createTimeline({ loop: true, loopDelay: 1400, autoplay: false });
      tl.add(el.querySelector(".l-v-banner")!, { y: ["110%", "0%"], duration: 700, ease: "outBack(1.3)" })
        .add(el.querySelectorAll(".l-v-digit"), { y: ["-100%", "0%"], opacity: [0, 1], delay: stagger(80), duration: 400 }, "-=200")
        .add(el.querySelector(".l-v-banner")!, { y: "110%", duration: 400, delay: 1800, ease: "inQuad" });
      return [tl as unknown as JSAnimation];
    }
    case "effects":
      return Array.from(el.querySelectorAll<HTMLElement>(".l-v-flake"), (f) => {
        f.style.left = `${utils.random(2, 96)}%`;
        return animate(f, { y: [-10, el.clientHeight + 10], x: [0, utils.random(-14, 14)], duration: utils.random(2600, 5200), delay: utils.random(0, 3000), loop: true, ease: "linear" });
      });
    case "ornaments": {
      const tl = createTimeline({ loop: true, loopDelay: 900, autoplay: false });
      tl.add(el.querySelector(".l-v-hat")!, { y: [-60, 0], rotate: [-60, -18], opacity: [0, 1], duration: 1100, ease: "outElastic(1, .5)" })
        .add(el.querySelector(".l-v-snow")!, { y: [-30, 0], opacity: [0, 1], duration: 900, ease: "outBounce" }, "-=600")
        .add(el.querySelectorAll(".l-v-hat, .l-v-snow"), { opacity: 0, duration: 300, delay: 2200 });
      return [tl as unknown as JSAnimation];
    }
    case "elements": {
      const btn = el.querySelector<HTMLElement>(".l-v-button")!;
      const tl = createTimeline({ loop: true, autoplay: false, defaults: { duration: 650, ease: "inOutQuart" } });
      tl.add(btn, { backgroundColor: "#c62828", color: "#ffffff", borderRadius: "10px", delay: 900 })
        .add(btn, { backgroundColor: "#0f1e3d", color: "#f2c14e", borderRadius: "999px", delay: 1200 })
        .add(btn, { backgroundColor: "#facc15", color: "#111111", borderRadius: "0px", delay: 1200 })
        .add(btn, { backgroundColor: "#1f2937", color: "#ffffff", borderRadius: "6px", delay: 1200 });
      return [tl as unknown as JSAnimation];
    }
    default:
      return [];
  }
}

export function Motion() {
  useEffect(() => {
    const scope = createScope({ mediaQueries: { reduce: "(prefers-reduced-motion: reduce)" } }).add((s) => {
      if (s?.matches.reduce) return;
      const stops: (() => void)[] = [];

      // Hero headline: letters come into focus, as if through falling snow.
      const headline = document.querySelector<HTMLElement>("[data-headline]");
      if (headline) {
        const split = splitText(headline, { words: true, chars: true, accessible: true });
        headline.style.opacity = "1"; // Hidden by CSS until its letters are ready to animate.
        animate(split.chars, {
          opacity: [0, 1],
          y: ["0.45em", "0em"],
          filter: ["blur(12px)", "blur(0px)"],
          duration: 1200,
          delay: stagger(24),
          ease: "outQuart",
        });
        animate("[data-hero-after]", { opacity: [0, 1], y: [18, 0], filter: ["blur(6px)", "blur(0px)"], duration: 900, delay: stagger(110, { start: 700 }), ease: "outQuart" });
      }

      // The statement: words go from faint to full ink as it passes up the screen.
      document.querySelectorAll<HTMLElement>("[data-highlight]").forEach((el) => {
        splitText(el, { words: true, accessible: true });
        const parts = el.querySelectorAll<HTMLElement>("[data-word], .l-chip");
        utils.set(parts, { opacity: 0.16 });
        animate(parts, {
          opacity: 1,
          ease: "linear",
          delay: stagger(40),
          duration: 120,
          autoplay: onScroll({ target: el, enter: "bottom-=12% top", leave: "center+=8% bottom", sync: 0.35 }),
        });
      });

      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((block) => {
        const items = block.children;
        if (!belowFold(block)) return;
        utils.set(items, { opacity: 0, y: 28 });
        stops.push(whenVisible(block, () => animate(items, { opacity: 1, y: 0, duration: 800, delay: stagger(110), ease: "outQuart" })));
      });

      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const to = Number(el.dataset.count);
        if (!to) return;
        const n = { v: 0 };
        el.textContent = "0";
        stops.push(whenVisible(el, () => animate(n, { v: to, duration: 1600, ease: "outExpo", modifier: utils.round(0), onUpdate: () => (el.textContent = String(n.v)) })));
      });

      document.querySelectorAll<HTMLElement>("[data-scramble]").forEach((el) => {
        stops.push(whenVisible(el, () => animate(el, { textContent: scrambleText({ chars: "<>/=\"abcdefghijklmnopqrstuvwxyz", revealRate: 70, cursor: "▍" }) })));
      });

      document.querySelectorAll<HTMLElement>("[data-drop]").forEach((shelf) => {
        const items = shelf.querySelectorAll<HTMLElement>(".l-shelf-art");
        const sway = Array.from(items, (item, i) =>
          animate(item, { rotate: [i % 2 ? -4 : 4, i % 2 ? 4 : -4], duration: utils.random(1800, 2600), loop: true, alternate: true, ease: "inOutSine", autoplay: false }),
        );
        if (belowFold(shelf)) utils.set(items, { y: -80, opacity: 0 });
        stops.push(
          whenVisible(shelf, () => {
            animate(items, { y: 0, opacity: 1, duration: 1200, delay: stagger(70), ease: "outBounce", onComplete: () => sway.forEach((a) => a.play()) });
          }),
        );
      });

      document.querySelectorAll<HTMLElement>("[data-vignette]").forEach((el) => stops.push(loopWhileVisible(el, vignette(el))));

      return () => stops.forEach((stop) => stop());
    });

    // FAQ answers open with a short slide; this answers a click, so it runs even without the loops above.
    const onToggle = (e: Event) => {
      const d = e.target as HTMLDetailsElement;
      if (!(d instanceof HTMLDetailsElement) || !d.open || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const body = d.querySelector(".l-faq-a");
      if (body) animate(body, { opacity: [0, 1], y: [-8, 0], duration: 350, ease: "outQuad" });
    };
    document.addEventListener("toggle", onToggle, true);

    return () => {
      document.removeEventListener("toggle", onToggle, true);
      scope.revert();
    };
  }, []);
  return null;
}
