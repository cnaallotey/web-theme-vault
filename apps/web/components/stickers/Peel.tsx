"use client";

import { animate, createDraggable, createSpring } from "animejs";
import { useEffect, useRef } from "react";
import { MiniSite } from "./MiniSite";

/**
 * The same shop twice, one on top of the other: dressed for Christmas on top,
 * plain underneath. Dragging the corner tab (or using the slider) peels the
 * theme back like a sticker, which is what the end date and off switch do.
 */
export function PeelDemo({ artBase }: { artBase: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const tab = useRef<HTMLSpanElement>(null);
  const range = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const box = frame.current;
    const grip = tab.current;
    const slider = range.current;
    if (!box || !grip || !slider) return;
    const show = (px: number) => {
      const p = Math.max(0, Math.min(1, px / box.clientWidth));
      box.style.setProperty("--peel", String(p));
      slider.value = String(Math.round(p * 100));
    };
    const drag = createDraggable(grip, {
      y: false,
      container: box,
      releaseEase: createSpring({ stiffness: 90, damping: 14 }),
      onUpdate: (d) => show(-d.x),
    });
    const fromSlider = () => {
      const px = (Number(slider.value) / 100) * box.clientWidth;
      drag.setX(-px);
      show(px);
    };
    slider.addEventListener("input", fromSlider);

    // When it first comes into view, the corner lifts a little to show it can be peeled.
    let tease: ReturnType<typeof animate> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        io.disconnect();
        const o = { v: 0 };
        tease = animate(o, {
          v: [0, box.clientWidth * 0.34, box.clientWidth * 0.12],
          duration: 2200,
          delay: 400,
          ease: "inOutQuad",
          onUpdate: () => {
            drag.setX(-o.v);
            show(o.v);
          },
        });
      },
      { threshold: 0.6 },
    );
    io.observe(box);
    return () => {
      io.disconnect();
      tease?.revert();
      slider.removeEventListener("input", fromSlider);
      drag.revert();
    };
  }, []);

  return (
    <div className="s-peeler">
      <div className="s-peel-frame" ref={frame}>
        <div className="s-peel-under">
          <MiniSite artBase={artBase} />
        </div>
        <div className="s-peel-over">
          <MiniSite look="christmas" artBase={artBase} ornaments />
        </div>
        <span className="s-peel-flap" aria-hidden />
        <span className="s-peel-tab" ref={tab} aria-hidden>
          <span>pull</span>
        </span>
      </div>
      <label className="s-peel-range">
        <span>Peel the Christmas theme off</span>
        <input ref={range} type="range" min={0} max={100} defaultValue={0} />
      </label>
    </div>
  );
}
