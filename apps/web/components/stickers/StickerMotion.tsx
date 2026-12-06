"use client";

import {
  animate,
  createDraggable,
  createMotionPath,
  createSpring,
  createTimeline,
  onScroll,
  splitText,
  stagger,
  utils,
  type JSAnimation,
} from "animejs";
import { useEffect } from "react";

/**
 * The page's motion, driven by data attributes in the server-rendered
 * markup so the page reads fine before this runs:
 *
 *   data-title        the hero headline drops in letter by letter, like cut-out letters
 *   data-hero-in      the hero's copy and buttons follow it
 *   data-split        section headings: each word is slapped on like a sticker
 *   data-tape         washi tape that runs on, faster while you scroll
 *   data-sheet        the ornament sheet's stickers are pressed onto the sheet
 *   data-advent       calendar doors open in date order
 *   data-dymo         label-maker tape feeds out and its letters punch up
 *   data-seal         seals turn with the scroll; data-count numbers count up
 *   data-lid          platform stickers are slapped onto the laptop lid
 *   data-fan          client sites fan out as the section scrolls past
 *   data-ticket       questions open and close smoothly
 *   data-cutline      scissors follow the dotted line as the footer arrives
 *   data-foot-word    the footer wordmark can be peeled off and dragged
 *
 * The hero sticker table and the peel demo have their own scripts. Visitors
 * who prefer reduced motion get the finished page, and only what they drag
 * or open moves. WAIT_SCRIPT hides the hero before the first paint so its
 * entrance never flashes; CSS shows it anyway if this script never runs.
 */

export const WAIT_CLASS = "s-wait";
export const WAIT_SCRIPT = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.currentScript.parentElement.classList.add("${WAIT_CLASS}")`;

const $ = <T extends Element = HTMLElement>(sel: string, root: Element | Document = document) => Array.from(root.querySelectorAll<T>(sel));
const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.9;
type Cleanup = () => void;

function whenVisible(el: Element, play: () => void, threshold = 0.25): Cleanup {
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      play();
    },
    { threshold },
  );
  io.observe(el);
  return () => io.disconnect();
}

function heroEntrance(done: Cleanup[]) {
  const title = document.querySelector<HTMLElement>("[data-title]");
  if (!title) return;
  const split = splitText(title, { chars: { class: "s-char" } });
  const { chars } = split;
  done.push(() => split.revert());
  utils.set(chars, { opacity: 0 });
  document.querySelector(`.${WAIT_CLASS}`)?.classList.remove(WAIT_CLASS);
  const tl = createTimeline();
  tl.add(chars, {
    opacity: [0, 1],
    y: () => [utils.random(-80, -30), 0],
    rotate: () => [utils.random(-35, 35), utils.random(-4, 4)],
    scale: [1.6, 1],
    duration: 700,
    delay: stagger(28),
    ease: "outBack(1.7)",
  }).add("[data-hero-in]", { opacity: [0, 1], y: [24, 0], duration: 600, delay: stagger(120), ease: "outQuart" }, "-=450");
  done.push(() => tl.revert());
}

/** Section headings: each word arrives like a sticker pressed onto the page. */
function headings(done: Cleanup[]) {
  for (const h of $("[data-split]")) {
    if (!belowFold(h)) continue;
    const split = splitText(h, { words: { class: "s-word" } });
    const { words } = split;
    done.push(() => split.revert());
    utils.set(words, { opacity: 0, display: "inline-block" });
    done.push(
      whenVisible(h, () =>
        animate(words, {
          opacity: [0, 1],
          scale: [1.5, 1],
          rotate: () => [utils.random(-18, 18), 0],
          y: [30, 0],
          duration: 650,
          delay: stagger(70),
          ease: "outBack(1.5)",
        }),
      ),
    );
  }
}

/** Washi tape runs on its own, and faster while the page is scrolling. */
function tapes(done: Cleanup[]) {
  const runs = $("[data-tape]").map((tape) => {
    const track = tape.querySelector<HTMLElement>(".s-tape-track")!;
    return animate(track, { x: tape.dataset.tape === "l" ? ["0%", "-50%"] : ["-50%", "0%"], duration: 38000, loop: true, ease: "linear" });
  });
  let last = window.scrollY;
  let boost = 0;
  let frame = 0;
  const tick = () => {
    boost *= 0.92;
    runs.forEach((r) => (r.speed = 1 + boost));
    frame = boost > 0.02 ? requestAnimationFrame(tick) : 0;
  };
  const onScrollMove = () => {
    boost = Math.min(9, boost + Math.abs(window.scrollY - last) * 0.05);
    last = window.scrollY;
    if (!frame) frame = requestAnimationFrame(tick);
  };
  window.addEventListener("scroll", onScrollMove, { passive: true });
  done.push(() => {
    window.removeEventListener("scroll", onScrollMove);
    cancelAnimationFrame(frame);
    runs.forEach((r) => r.revert());
  });
}

function sheet(done: Cleanup[]) {
  const box = document.querySelector("[data-sheet]");
  if (!box || !belowFold(box)) return;
  // The wrappers drop in; the stickers' own transform is left free for the peel on hover.
  const stickers = $(".s-lift", box);
  utils.set(stickers, { opacity: 0 });
  done.push(
    whenVisible(box, () =>
      animate(stickers, {
        opacity: [0, 1],
        scale: [1.7, 1],
        y: [-40, 0],
        duration: 600,
        delay: stagger(65, { grid: [5, 2], from: "center" }),
        ease: "outBack(1.8)",
      }),
    ),
  );
}

function advent(done: Cleanup[]) {
  const box = document.querySelector("[data-advent]");
  if (!box) return;
  const open = $(".s-door[data-door=open] .s-door-front", box);
  const shut = $(".s-door[data-door=shut] .s-door-front", box);
  if (!belowFold(box)) return;
  utils.set(open, { rotateY: 0 });
  done.push(
    whenVisible(
      box,
      () => {
        animate(open, { rotateY: -112, duration: 900, delay: stagger(45, { start: 200 }), ease: "outElastic(1, .6)" });
        animate(shut, { rotateY: [0, -14, 0], duration: 600, delay: stagger(12), ease: "inOutSine" });
      },
      0.35,
    ),
  );
}

/** Label tape feeds out of the maker, then its letters punch up one by one. */
function dymo(done: Cleanup[]) {
  for (const tape of $("[data-dymo]")) {
    if (!belowFold(tape)) continue;
    const text = tape.querySelector<HTMLElement>("[data-dymo-text]")!;
    const split = splitText(text, { chars: { class: "s-char" } });
    const { chars } = split;
    done.push(() => split.revert());
    utils.set(tape, { clipPath: "inset(0% 100% 0% 0%)" });
    utils.set(chars, { opacity: 0 });
    // Watch the row, not the tape: a fully clipped tape never counts as visible.
    done.push(
      whenVisible(tape.parentElement ?? tape, () => {
        const tl = createTimeline();
        tl.add(tape, { clipPath: ["inset(0% 100% 0% 0%)", "inset(0% 0% 0% 0%)"], duration: 900, ease: "steps(14)" })
          .add(chars, { opacity: [0, 1], scale: [1.8, 1], y: ["-30%", "0%"], duration: 260, delay: stagger(55), ease: "outBack(3)" }, "<<+=150")
          .add(tape, { rotate: ["0deg", utils.random(-2, 2) + "deg"], duration: 500, ease: "outElastic(1, .5)" });
      }),
    );
  }
}

function seals(done: Cleanup[]) {
  for (const seal of $("[data-seal]")) {
    const dir = Number(seal.dataset.seal) || 1;
    const a = animate(seal, { rotate: [-50 * dir, 50 * dir], ease: "linear", autoplay: onScroll({ target: seal, enter: "bottom top", leave: "top bottom", sync: true }) });
    done.push(() => a.revert());
  }
  for (const n of $("[data-count]")) {
    const to = Number(n.dataset.count) || 0;
    if (!to || !belowFold(n)) continue;
    const o = { v: 0 };
    n.textContent = "0";
    done.push(whenVisible(n, () => animate(o, { v: to, duration: 1400, ease: "outExpo", onUpdate: () => (n.textContent = String(Math.round(o.v))) })));
  }
}

/** Each platform sticker is slapped onto the lid, and the lid takes the knock. */
function lid(done: Cleanup[]) {
  const box = document.querySelector<HTMLElement>("[data-lid]");
  if (!box || !belowFold(box)) return;
  const slaps = $("[data-slap]", box);
  utils.set(slaps, { opacity: 0 });
  done.push(
    whenVisible(box, () => {
      const tl = createTimeline({ defaults: { ease: "outBack(1.3)" } });
      slaps.forEach((s, i) => {
        const at = i * 140;
        tl.add(s, { opacity: [0, 1], scale: [2.6, 1], y: [-30, 0], duration: 420 }, at).add(box, { y: [0, 3, 0], duration: 180, ease: "outQuad" }, at + 300);
      });
    }),
  );
}

function fan(done: Cleanup[]) {
  const box = document.querySelector<HTMLElement>("[data-fan]");
  if (!box) return;
  const cards = $("[data-fan-card]", box);
  const spread = [-16, 0, 16];
  // Wide boxes fan out by 64px a side; narrow ones by less, so the outer cards stay on screen.
  const push = Math.min(4, box.offsetWidth / 160);
  cards.forEach((c, i) => {
    const a = animate(c, {
      rotate: [0, (spread[i] ?? 0) * (push > 3 ? 1 : 0.7)],
      x: [0, (spread[i] ?? 0) * push],
      y: [0, i === 1 ? -24 : 0],
      ease: "outQuad",
      autoplay: onScroll({ target: box, enter: "bottom top+=10%", leave: "center center", sync: 0.5 }),
    });
    done.push(() => a.revert());
  });
}

/** Questions open and close smoothly; the ticket's stub swings as it tears. */
function tickets(done: Cleanup[], still: boolean) {
  for (const t of $<HTMLDetailsElement>("[data-ticket]")) {
    const summary = t.querySelector("summary")!;
    const answer = t.querySelector<HTMLElement>("[data-answer]")!;
    const stub = t.querySelector<HTMLElement>("[data-stub]")!;
    const onClick = (e: Event) => {
      if (still) return;
      e.preventDefault();
      if (t.open) {
        animate(answer, { height: [answer.scrollHeight, 0], duration: 320, ease: "inQuad", onComplete: () => ((t.open = false), (answer.style.height = "")) });
      } else {
        t.open = true;
        animate(answer, { height: [0, answer.scrollHeight], duration: 480, ease: "outQuart", onComplete: () => (answer.style.height = "") });
        animate(stub, { rotate: [0, -7, 3, 0], duration: 600, ease: "outQuad" });
      }
    };
    summary.addEventListener("click", onClick);
    done.push(() => summary.removeEventListener("click", onClick));
  }
}

function footer(done: Cleanup[], still: boolean) {
  const word = document.querySelector<HTMLElement>("[data-foot-word]");
  const foot = word?.closest("footer");
  if (word && foot) {
    const d = createDraggable(word, { container: foot, releaseEase: createSpring({ stiffness: 110, damping: 10 }) });
    done.push(() => d.revert());
  }
  if (still) return;
  const line = document.querySelector<HTMLElement>("[data-cutline]");
  const path = line?.querySelector<SVGPathElement>("[data-cut-path]");
  const scissors = line?.querySelector<HTMLElement>("[data-scissors]");
  if (!line || !path || !scissors) return;
  const a = animate(scissors, {
    ...createMotionPath(path),
    ease: "linear",
    autoplay: onScroll({ target: line, enter: "bottom bottom", leave: "top top+=30%", sync: 0.4 }),
  });
  const snip: JSAnimation = animate(scissors.querySelector("svg")!, { scaleY: [1, 0.7, 1], duration: 380, loop: true, ease: "inOutSine" });
  done.push(() => {
    a.revert();
    snip.revert();
  });
}

/** Sheet stickers stay lifted after a tap, for touch screens without hover. */
function liftOnTap(done: Cleanup[]) {
  for (const b of $<HTMLButtonElement>(".s-lift")) {
    const toggle = () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true");
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", toggle);
    done.push(() => b.removeEventListener("click", toggle));
  }
}

export function StickerMotion() {
  useEffect(() => {
    const done: Cleanup[] = [];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    liftOnTap(done);
    tickets(done, still);
    footer(done, still);
    if (still) {
      document.querySelector(`.${WAIT_CLASS}`)?.classList.remove(WAIT_CLASS);
    } else {
      heroEntrance(done);
      headings(done);
      tapes(done);
      sheet(done);
      advent(done);
      dymo(done);
      seals(done);
      lid(done);
      fan(done);
    }
    return () => {
      done.reverse().forEach((d) => d());
      document.querySelector(`.${WAIT_CLASS}`)?.classList.remove(WAIT_CLASS);
    };
  }, []);
  return null;
}
