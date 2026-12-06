"use client";

import { animate, createDraggable, createSpring, createTimeline, stagger, utils, type Draggable } from "animejs";
import { useEffect } from "react";

/**
 * The sign-in pages' one moment: the sheet slaps down on the mat and the loose
 * stickers land around it. After that the stickers can be dragged about, with
 * or without reduced motion. AUTH_WAIT_SCRIPT hides them before the first
 * paint so nothing flashes; CSS shows them anyway after 1.2s if this is slow.
 */

const WAIT = "a-wait";
export const AUTH_WAIT_SCRIPT = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.currentScript.parentElement.classList.add("${WAIT}")`;

export function AuthMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".a-auth");
    const stage = document.querySelector<HTMLElement>("[data-auth-stage]");
    const sheet = document.querySelector<HTMLElement>("[data-auth-sheet]");
    if (!root || !stage || !sheet) return;
    const stickers = Array.from(stage.querySelectorAll<HTMLElement>("[data-auth-sticker]"));
    // Past the CSS fallback (1.2s) the sheet is already showing: play nothing rather than hide it again.
    const late = performance.now() > 1100;
    const still = late || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const undo: (() => void)[] = [];

    if (!still) {
      utils.set(sheet, { opacity: 0, y: 40, rotate: 5, scale: 1.04 });
      utils.set(stickers, { opacity: 0, scale: 1.7 });
      root.classList.remove(WAIT);
      const tl = createTimeline()
        .add(sheet, { opacity: 1, y: 0, rotate: 0, scale: 1, duration: 700, ease: "outBack(1.4)" })
        .add(stickers, { opacity: { to: 1, duration: 120 }, scale: 1, duration: 520, delay: stagger(110, { from: "random" }), ease: "outBack(2.2)" }, "-=300");
      undo.push(() => tl.revert());
    } else {
      root.classList.remove(WAIT);
    }

    // Each sticker lifts when grabbed and springs a little when let go, the way a sticker on a mat would.
    let top = 10;
    const drags: Draggable[] = stickers.map((s) =>
      createDraggable(s.parentElement as HTMLElement, {
        container: stage,
        releaseEase: createSpring({ stiffness: 120, damping: 12 }),
        onGrab: () => {
          (s.parentElement as HTMLElement).style.zIndex = String(++top);
          animate(s, { scale: 1.12, duration: 180, ease: "outQuad" });
        },
        onRelease: () => {
          animate(s, { scale: 1, duration: 420, ease: "outBack(2.4)" });
        },
      }),
    );
    undo.push(() => drags.forEach((d) => d.revert()));

    return () => {
      undo.reverse().forEach((f) => f());
      root.classList.remove(WAIT);
    };
  }, []);
  return null;
}
