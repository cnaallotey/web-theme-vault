"use client";

import { animate, createDraggable, createSpring, utils, type Draggable, type JSAnimation } from "animejs";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Art } from "../landing/Art";
import { MiniSite } from "./MiniSite";
import { Burst, Flake } from "./Shapes";

/**
 * The hero's sticker table: a plain shop on the mat with the season's
 * stickers around it. Visitors can drag any sticker, or use the buttons:
 * "Stick them on" flies each one to the spot a real ornament targets (the
 * logo, the button, a product card), "Shuffle" scatters them and "Tidy up"
 * lines them up. The buttons do everything dragging does, for keyboards too.
 *
 * Each sticker is three boxes: the slot (moved by the buttons), the peel
 * (moved by dragging) and the face (turned and scaled). Keeping them apart
 * means a sticker's centre is just slot + peel, whatever its angle or size.
 */

type Spot = "head" | "body" | "header" | "logo" | "heading" | "button" | "card-0" | "card-1" | "card-2";

interface StickerDef {
  id: string;
  label: string;
  /** Centre on the mat, in % of the stage: desktop, then phone. */
  at: [number, number, number, number];
  rot: number;
  /** Width on the mat, px (phones draw it smaller). */
  w: number;
  spot: Spot;
  /** Where on the spot it lands, as fractions of the spot's box, plus a px nudge down. */
  anchor: [number, number, number?];
  /** Width once stuck: px, or a fraction of the spot's width when 2 or less. */
  stuckW: number;
  stuckRot: number;
  /** Strips (lights, snow, the banner) get wider when stuck instead of bigger: their height on the mat and once stuck. */
  strip?: [number, number];
}

const STICKERS: StickerDef[] = [
  { id: "hat", label: "Santa hat", at: [9, 14, 10, 60], rot: -12, w: 84, spot: "logo", anchor: [0.04, 0.05], stuckW: 30, stuckRot: -20 },
  { id: "flake", label: "Snowflake", at: [4, 36, 88, 58], rot: 10, w: 62, spot: "card-1", anchor: [0.3, 0.32], stuckW: 22, stuckRot: 0 },
  { id: "lights", label: "String lights", at: [14, 52, 50, 66], rot: 6, w: 190, spot: "header", anchor: [0.5, 1, 1], stuckW: 1, stuckRot: 0, strip: [44, 18] },
  { id: "bubble", label: "Speech bubble", at: [6, 70, 30, 76], rot: -8, w: 118, spot: "button", anchor: [-0.25, -0.75], stuckW: 70, stuckRot: -6 },
  { id: "script", label: "Script tag", at: [16, 82, 74, 78], rot: -4, w: 168, spot: "head", anchor: [0.72, 0.5], stuckW: 104, stuckRot: 0 },
  { id: "banner", label: "Banner", at: [41, 83, 50, 87], rot: -2, w: 300, spot: "body", anchor: [0.5, 1, -2], stuckW: 1, stuckRot: 0, strip: [36, 34] },
  { id: "burst", label: "Sale burst", at: [63, 82, 13, 87], rot: 10, w: 100, spot: "card-2", anchor: [0.84, 0.14], stuckW: 44, stuckRot: 12 },
  { id: "pile", label: "Snow pile", at: [86, 80, 86, 87], rot: -6, w: 150, spot: "button", anchor: [0.5, 0.02], stuckW: 0.94, stuckRot: 0, strip: [38, 14] },
  { id: "star", label: "Star", at: [95, 66, 12, 96], rot: 14, w: 60, spot: "button", anchor: [1, 0], stuckW: 24, stuckRot: 0 },
  { id: "tag", label: "Sale tag", at: [87, 47, 34, 96], rot: 14, w: 82, spot: "card-0", anchor: [0.86, 0.1], stuckW: 36, stuckRot: 12 },
  { id: "holly", label: "Holly", at: [95, 28, 58, 96], rot: -10, w: 80, spot: "heading", anchor: [1.1, 0.22], stuckW: 34, stuckRot: 0 },
  { id: "bow", label: "Gift bow", at: [85, 11, 82, 96], rot: -8, w: 88, spot: "card-1", anchor: [0.5, 0.02], stuckW: 42, stuckRot: 0 },
];

function Face({ s, artBase }: { s: StickerDef; artBase: string }): ReactNode {
  switch (s.id) {
    case "hat":
      return <Art art="santa-hat" base={artBase} className="s-face-art" style={{ aspectRatio: "1.2" }} />;
    case "lights":
      return <Art art="string-lights" base={artBase} className="s-face-fill" />;
    case "pile":
      return <Art art="snow-pile" base={artBase} className="s-face-fill" />;
    case "star":
      return <Art art="star" base={artBase} className="s-face-art" style={{ aspectRatio: "1" }} />;
    case "tag":
      return <Art art="sale-tag" base={artBase} className="s-face-art" style={{ aspectRatio: "1.4" }} />;
    case "holly":
      return <Art art="holly" base={artBase} className="s-face-art" style={{ aspectRatio: "1.3" }} />;
    case "bow":
      return <Art art="bow" base={artBase} className="s-face-art" style={{ aspectRatio: "1.4" }} />;
    case "flake":
      return (
        <span className="s-face-flake">
          <Flake size={44} />
        </span>
      );
    case "bubble":
      return <span className="s-face-bubble">Ho ho ho!</span>;
    case "script":
      return (
        <span className="s-face-code">
          &lt;script src=&quot;themejs&quot;&gt;
        </span>
      );
    case "banner":
      return (
        <span className="s-face-banner">
          Sale ends in <b>02</b>d <b>11</b>h <b>40</b>m
        </span>
      );
    default:
      return (
        <Burst n={16} inner={0.82} color="var(--s-butter)" className="s-face-burst">
          -40%
        </Burst>
      );
  }
}

const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const center = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

export function HeroStage({ artBase }: { artBase: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const actions = useRef<{ stick: () => void; unstick: () => void; shuffle: () => void; tidy: () => void } | null>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    const slots = Array.from(root.querySelectorAll<HTMLElement>("[data-slot]"));
    const peel = (i: number) => slots[i]!.querySelector<HTMLElement>("[data-peel]")!;
    const face = (i: number) => slots[i]!.querySelector<HTMLElement>("[data-face]")!;
    // Centre each slot on its point once; from then on every move is plain arithmetic on the centre.
    slots.forEach((slot) => utils.set(slot, { x: -slot.offsetWidth / 2, y: -slot.offsetHeight / 2 }));
    let top = 20;
    const drags: Draggable[] = slots.map((slot, i) =>
      createDraggable(peel(i), {
        container: root,
        releaseEase: createSpring({ stiffness: 140, damping: 13 }),
        onGrab: () => {
          slot.style.zIndex = String(++top);
          animate(face(i), { scale: utils.get(face(i), "scale", false) as number * 1.08, duration: 200, ease: "outQuad" });
          slot.classList.add("is-lifted");
        },
        onRelease: () => {
          animate(face(i), { scale: (utils.get(face(i), "scale", false) as number) / 1.08, duration: 380, ease: "outBack(2)" });
          slot.classList.remove("is-lifted");
        },
      }),
    );

    const running: JSAnimation[] = [];
    const settle: number[] = [];
    /** Moves sticker i so its centre lands on (cx, cy), turned and scaled. */
    const moveTo = (i: number, cx: number, cy: number, rot: number, scale: number, delay: number, size?: { w: number; h: number }) => {
      const now = center(peel(i));
      const slot = slots[i]!;
      const aim = { x: cx, y: cy };
      // A strip that changes size grows from its top-left corner, so aim off by half the change.
      if (size) {
        cx -= (size.w - face(i).offsetWidth) / 2;
        cy -= (size.h - face(i).offsetHeight) / 2;
      }
      const d = reduce() ? 0 : 900;
      if (size) {
        // The draggable re-measures its bounds while the strip is still growing and can shove it
        // sideways. Once its resize check has run (150 ms after growing stops), put it back on its mark.
        clearTimeout(settle[i]);
        settle[i] = window.setTimeout(() => {
          const at = center(peel(i));
          const dx = aim.x - at.x;
          const dy = aim.y - at.y;
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
          running.push(
            animate(slot, {
              x: (utils.get(slot, "x", false) as number) + dx,
              y: (utils.get(slot, "y", false) as number) + dy,
              duration: reduce() ? 0 : 320,
              ease: "outBack(1.4)",
            }),
          );
        }, d + (d && delay) + 260);
      }
      running.push(
        animate(slot, {
          x: (utils.get(slot, "x", false) as number) + cx - now.x,
          y: (utils.get(slot, "y", false) as number) + cy - now.y,
          duration: d,
          delay: d && delay,
          ease: "outElastic(1, .7)",
        }),
        animate(face(i), { rotate: rot, scale, ...(size ? { width: size.w, height: size.h } : {}), duration: d, delay: d && delay, ease: "outBack(1.6)" }),
      );
      slot.style.zIndex = String(++top);
    };

    let before: { x: number; y: number; rot: number }[] = [];
    // Each strip's size on the mat, to give back when it comes off the shop.
    const loose = slots.map((_, i) => ({ w: face(i).offsetWidth, h: face(i).offsetHeight }));
    const looseSize = (i: number) => (STICKERS[i]!.strip ? loose[i] : undefined);

    actions.current = {
      stick() {
        before = slots.map((_, i) => ({ ...center(peel(i)), rot: utils.get(face(i), "rotate", false) as number }));
        STICKERS.forEach((s, i) => {
          const spot = root.querySelector(`[data-spot="${s.spot}"]`)!.getBoundingClientRect();
          const width = s.stuckW <= 2 ? spot.width * s.stuckW : s.stuckW;
          const x = spot.left + spot.width * s.anchor[0];
          const y = spot.top + spot.height * s.anchor[1] + (s.anchor[2] ?? 0);
          if (s.strip) moveTo(i, x, y, s.stuckRot, 1, i * 70, { w: width, h: s.strip[1] });
          else moveTo(i, x, y, s.stuckRot, width / loose[i]!.w, i * 70);
        });
        root.classList.add("is-dressed");
        setStuck(true);
      },
      unstick() {
        before.forEach((b, i) => moveTo(i, b.x, b.y, b.rot, 1, i * 40, looseSize(i)));
        root.classList.remove("is-dressed");
        setStuck(false);
      },
      shuffle() {
        const r = root.getBoundingClientRect();
        slots.forEach((_, i) => {
          const w = peel(i).offsetWidth / 2;
          moveTo(i, utils.random(r.left + w, r.right - w), utils.random(r.top + 50, r.bottom - 80), utils.random(-25, 25), 1, i * 30, looseSize(i));
        });
        root.classList.remove("is-dressed");
        setStuck(false);
      },
      tidy() {
        // Two neat rows along the bottom of the mat, widest stickers first.
        const r = root.getBoundingClientRect();
        const order = STICKERS.map((s, i) => [s.w, i] as const).sort((a, b) => b[0] - a[0]);
        const small = r.width < 600;
        const perRow = Math.ceil(order.length / 2);
        order.forEach(([, i], k) => {
          const row = Math.floor(k / perRow);
          const col = k % perRow;
          const x = r.left + (r.width * (col + 0.5)) / perRow;
          moveTo(i, x, r.bottom - (small ? 175 : 205) + row * (small ? 70 : 90), 0, Math.min(1, (small ? 90 : 140) / loose[i]!.w), k * 40, looseSize(i));
        });
        root.classList.remove("is-dressed");
        setStuck(false);
      },
    };

    // The stickers are slapped onto the mat one after another.
    STICKERS.forEach((s, i) => utils.set(face(i), { rotate: s.rot }));
    const intro: JSAnimation[] = [];
    if (!reduce()) {
      const order = utils.shuffle(STICKERS.map((_, i) => i));
      order.forEach((i, k) => {
        const rot = STICKERS[i]!.rot;
        intro.push(
          animate(face(i), {
            scale: [2.2, 1],
            opacity: [0, 1],
            rotate: [rot + utils.random(-40, 40), rot],
            delay: 700 + k * 70,
            duration: 650,
            ease: "outBack(1.4)",
          }),
        );
      });
    }

    // Snow falls on the shop while it wears its stickers.
    const flakes = Array.from(root.querySelectorAll<HTMLElement>("[data-hero-snow] i"));
    const snow = reduce()
      ? []
      : flakes.map((f) =>
          animate(f, { y: [-20, 420], x: [0, utils.random(-14, 14)], duration: utils.random(3500, 7000), delay: utils.random(0, 4000), loop: true, ease: "linear" }),
        );

    return () => {
      settle.forEach((t) => clearTimeout(t));
      intro.forEach((a) => a.revert());
      drags.forEach((d) => d.revert());
      running.forEach((a) => a.revert());
      snow.forEach((a) => a.revert());
      actions.current = null;
    };
  }, []);

  return (
    <div className="s-stage" ref={stage}>
      <div className="s-stage-site">
        <MiniSite />
        <span className="s-hero-snow" aria-hidden data-hero-snow>
          {Array.from({ length: 22 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 43 + 7) % 98}%` }} />
          ))}
        </span>
      </div>
      <ul className="s-slots" aria-hidden>
        {STICKERS.map((s) => (
          <li key={s.id} className="s-slot" data-slot style={{ "--x": `${s.at[0]}%`, "--y": `${s.at[1]}%`, "--mx": `${s.at[2]}%`, "--my": `${s.at[3]}%` } as CSSProperties}>
            <span className="s-peel" data-peel title={s.label}>
              <span
                className={`s-face s-cut ${s.strip ? "s-face-strip" : ""}`}
                data-face
                style={{ "--w": `${s.w}px`, "--h": s.strip ? `${s.strip[0]}px` : "auto" } as CSSProperties}
              >
                <Face s={s} artBase={artBase} />
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="s-hint" aria-hidden>
        go on, drag them about
        <svg viewBox="0 0 60 40">
          <path d="M4 6c18-2 34 6 42 26M38 26l8 7 3-11" />
        </svg>
      </p>
      <div className="s-tools" role="group" aria-label="Stickers">
        <button type="button" className="s-tool s-tool-hot" onClick={() => (stuck ? actions.current?.unstick() : actions.current?.stick())}>
          {stuck ? "Peel them off" : "Stick them on the shop"}
        </button>
        <button type="button" className="s-tool" onClick={() => actions.current?.shuffle()}>
          Shuffle
        </button>
        <button type="button" className="s-tool" onClick={() => actions.current?.tidy()}>
          Tidy up
        </button>
      </div>
      <p className="s-sr" role="status">
        {stuck ? "The stickers are on the shop: a hat on the logo, snow on the button, lights under the header and tags on the products." : ""}
      </p>
    </div>
  );
}
