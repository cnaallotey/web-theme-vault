"use client";

import { animate, createScope, stagger, utils, type JSAnimation, type Scope } from "animejs";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Art } from "./Art";
import { SEASONS, type Season } from "./content";

/**
 * The hero: a made-up shop that changes its theme as the calendar moves on,
 * built from the same ornament art and the same kinds of changes a real theme
 * makes. Plays by itself; visitors can pick a date. Still for reduced motion.
 */

type Id = Season["id"];
const STEP_MS = 5200;

const LOOKS: Record<Id, Record<string, string>> = {
  plain: {
    "--m-page": "#ffffff",
    "--m-header": "#ffffff",
    "--m-header-fg": "#1f2937",
    "--m-title": "#1f2937",
    "--m-btn": "#1f2937",
    "--m-btn-fg": "#ffffff",
    "--m-radius": "6px",
    "--m-card": "#f3f4f6",
  },
  "black-friday": {
    "--m-page": "#fafafa",
    "--m-header": "#111111",
    "--m-header-fg": "#facc15",
    "--m-title": "#111111",
    "--m-btn": "#facc15",
    "--m-btn-fg": "#111111",
    "--m-radius": "0px",
    "--m-card": "#f4f4f5",
  },
  christmas: {
    "--m-page": "#fffdf8",
    "--m-header": "#14532d",
    "--m-header-fg": "#ffffff",
    "--m-title": "#14532d",
    "--m-btn": "#c62828",
    "--m-btn-fg": "#ffffff",
    "--m-radius": "10px",
    "--m-card": "#fdf2f2",
  },
  "new-year": {
    "--m-page": "#f7f8fc",
    "--m-header": "#0f1e3d",
    "--m-header-fg": "#f2c14e",
    "--m-title": "#0f1e3d",
    "--m-btn": "#0f1e3d",
    "--m-btn-fg": "#f2c14e",
    "--m-radius": "999px",
    "--m-card": "#eef1f8",
  },
};

const BANNERS: { season: Id; text: string; until: () => number; bg: string; fg: string; label: string }[] = [
  { season: "black-friday", text: "Black Friday: 30% off everything", label: "Ends in", until: () => Date.now() + 2.6 * 864e5, bg: "#111111", fg: "#facc15" },
  { season: "christmas", text: "Free gift wrapping on every order", label: "Christmas in", until: () => nextDate(11, 25), bg: "#14532d", fg: "#ffffff" },
  { season: "new-year", text: "Happy New Year from Maple & Co.", label: "New Year in", until: () => nextDate(0, 1), bg: "#0f1e3d", fg: "#f2c14e" },
];

function nextDate(month: number, day: number): number {
  const now = new Date();
  const t = new Date(now.getFullYear(), month, day).getTime();
  return t > now.getTime() ? t : new Date(now.getFullYear() + 1, month, day).getTime();
}

const PRODUCTS = [
  { name: "Cedar & smoke", price: "$28", tint: "#e9dccb" },
  { name: "Winter orchard", price: "$32", tint: "#dfe7dc" },
  { name: "Midnight fig", price: "$30", tint: "#e2dde9" },
];

/** An ornament for one season, placed by its class. */
function O({ season, className, children }: { season: Id; className: string; children: ReactNode }) {
  return (
    <span className={`l-o ${className}`} data-season={season}>
      {children}
    </span>
  );
}

function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d}d ${pad(h)}h ${pad(m)}m ${pad(s % 60)}s`;
}

export function ThemeDemo({ artBase }: { artBase: string }) {
  const root = useRef<HTMLDivElement>(null);
  const scope = useRef<Scope | null>(null);
  const bar = useRef<JSAnimation | null>(null);
  const [season, setSeason] = useState<Id>("plain");
  const [auto, setAuto] = useState(true);
  const paused = useRef(false);

  // Particles, twinkles and the ticking countdowns: created once.
  useEffect(() => {
    const el = root.current!;
    scope.current = createScope({ root: el, mediaQueries: { reduce: "(prefers-reduced-motion: reduce)" } }).add((s) => {
      if (s?.matches.reduce) return;
      const loops: JSAnimation[] = [];
      for (const dot of el.querySelectorAll<HTMLElement>(".l-m-snow i")) {
        dot.style.left = `${utils.random(0, 100)}%`;
        utils.set(dot, { scale: utils.random(0.5, 1.2, 2) });
        loops.push(
          animate(dot, {
            y: ["-2cqh", "102cqh"],
            x: [0, utils.random(-18, 18)],
            duration: utils.random(5200, 9800),
            delay: utils.random(0, 6000),
            loop: true,
            ease: "linear",
          }),
        );
      }
      for (const bit of el.querySelectorAll<HTMLElement>(".l-m-confetti i")) {
        bit.style.left = `${utils.random(0, 100)}%`;
        loops.push(
          animate(bit, {
            y: ["-2cqh", "102cqh"],
            rotate: [utils.random(0, 360), utils.random(400, 1100)],
            duration: utils.random(3800, 7200),
            delay: utils.random(0, 5000),
            loop: true,
            ease: "linear",
          }),
        );
      }
      loops.push(
        animate(el.querySelectorAll(".l-o-lights .l-art-layer:not([data-layer='0'])"), {
          opacity: [1, 0.3],
          duration: 700,
          delay: stagger(350),
          loop: true,
          alternate: true,
          ease: "inOutSine",
        }),
        // Twinkle the art inside, so the wrapper's own opacity still hides it out of season.
        animate(el.querySelectorAll(".l-o-star > .l-art, .l-o-firework > .l-art"), {
          scale: [1, 0.8],
          opacity: [1, 0.55],
          duration: 900,
          loop: true,
          alternate: true,
          ease: "inOutSine",
        }),
      );
      // Pause everything while the demo is off screen.
      const io = new IntersectionObserver(([entry]) => {
        for (const a of loops) entry?.isIntersecting ? a.play() : a.pause();
      });
      io.observe(el);
      return () => io.disconnect();
    });

    const tick = () => {
      el.querySelectorAll<HTMLElement>("[data-until]").forEach((n) => (n.textContent = countdown(Number(n.dataset.until) - Date.now())));
    };
    el.querySelectorAll<HTMLElement>("[data-until]").forEach((n, i) => (n.dataset.until = String(BANNERS[i]!.until())));
    tick();
    const timer = window.setInterval(tick, 1000);
    setAuto(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    return () => {
      window.clearInterval(timer);
      scope.current?.revert();
    };
  }, []);

  // A season change: ornaments drop in, the banner slides up, effects fade.
  useEffect(() => {
    const el = root.current!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const d = (ms: number) => (reduce ? 0 : ms);
    const show = el.querySelectorAll(`.l-o[data-season="${season}"]`);
    const hide = el.querySelectorAll(`.l-o:not([data-season="${season}"])`);
    const banner = el.querySelectorAll(`.l-m-banner[data-season="${season}"]`);
    // The plain site has no ornaments and no banner: only hide the others.
    animate(hide, { opacity: 0, scale: 0.4, y: -14, duration: d(220), ease: "inQuad" });
    if (show.length)
      animate(show, {
        opacity: [0, 1],
        scale: [0.35, 1],
        y: [-42, 0],
        duration: d(1100),
        delay: reduce ? 0 : stagger(90, { start: 260 }),
        ease: "outElastic(1, .55)",
      });
    animate(el.querySelectorAll(`.l-m-banner:not([data-season="${season}"])`), { y: "120%", duration: d(260), ease: "inQuad" });
    if (banner.length) animate(banner, { y: ["120%", "0%"], duration: d(700), delay: d(320), ease: "outBack(1.4)" });
    animate(el.querySelector(".l-m-snow")!, { opacity: season === "christmas" ? 1 : 0, duration: d(600) });
    animate(el.querySelector(".l-m-confetti")!, { opacity: season === "new-year" ? 1 : 0, duration: d(600) });
    animate(el.querySelectorAll(".l-m-btn"), { scale: [0.94, 1], duration: d(500), delay: stagger(40), ease: "outBack(2)" });

    if (!auto) return;
    // The calendar moves on by itself.
    const idx = SEASONS.findIndex((s) => s.id === season);
    const fill = el.querySelector<HTMLElement>(`.l-cal-stop[data-season="${season}"] .l-cal-fill`)!;
    el.querySelectorAll<HTMLElement>(".l-cal-fill").forEach((f) => (f.style.transform = "scaleX(0)"));
    bar.current = animate(fill, {
      scaleX: [0, 1],
      duration: STEP_MS,
      ease: "linear",
      onComplete: () => setSeason(SEASONS[(idx + 1) % SEASONS.length]!.id),
    });
    if (paused.current) bar.current.pause();
    return () => void bar.current?.pause();
  }, [season, auto]);

  const hold = (on: boolean) => {
    paused.current = on;
    if (on) bar.current?.pause();
    else bar.current?.play();
  };

  return (
    <div ref={root} className="l-demo" onMouseEnter={() => hold(true)} onMouseLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
      <p className="l-sr">
        A sample shop called Maple &amp; Co. changes from its everyday look to a Black Friday theme, then a Christmas theme with snow and a Santa hat on its
        logo, then a New Year theme with confetti, as the dates change.
      </p>
      <div className="l-demo-frame" aria-hidden style={LOOKS[season] as CSSProperties}>
        <div className="l-demo-chrome">
          <i />
          <i />
          <i />
          <span>maple-and-co.example</span>
        </div>
        <div className="l-m-page">
          <div className="l-m-header">
            <span className="l-m-logo">
              Maple &amp; Co.
              <O season="christmas" className="l-o-hat">
                <Art art="santa-hat" base={artBase} />
              </O>
              <O season="new-year" className="l-o-party">
                <Art art="party-hat" base={artBase} colors={["#f2c14e", "#0f1e3d", "#ffffff"]} />
              </O>
            </span>
            <span className="l-m-nav">
              <span>Shop</span>
              <span>Gifts</span>
              <span>About</span>
            </span>
            <O season="christmas" className="l-o-lights">
              <Art art="string-lights" base={artBase} />
            </O>
          </div>
          <div className="l-m-hero">
            <span className="l-m-title">
              Hand-poured candles
              <O season="christmas" className="l-o-holly">
                <Art art="holly" base={artBase} />
              </O>
              <O season="new-year" className="l-o-firework">
                <Art art="firework" base={artBase} />
              </O>
            </span>
            <span className="l-m-sub">Small batches, poured in our workshop.</span>
            <span className="l-m-btn">
              Shop the collection
              <O season="christmas" className="l-o-snow">
                <Art art="snow-pile" base={artBase} />
              </O>
              <O season="new-year" className="l-o-star">
                <Art art="star" base={artBase} colors={["#f2c14e"]} />
              </O>
            </span>
          </div>
          <div className="l-m-grid">
            {PRODUCTS.map((p) => (
              <div key={p.name} className="l-m-card">
                <span className="l-m-img" style={{ background: p.tint }}>
                  <span className="l-m-candle" />
                </span>
                <b>{p.name}</b>
                <span className="l-m-price">{p.price}</span>
                <span className="l-m-btn l-m-btn-sm">
                  Add to cart
                  <O season="christmas" className="l-o-snow">
                    <Art art="snow-pile" base={artBase} />
                  </O>
                </span>
                <O season="black-friday" className="l-o-tag">
                  <Art art="sale-tag" base={artBase} />
                </O>
              </div>
            ))}
          </div>
          <div className="l-m-fx l-m-snow">
            {Array.from({ length: 34 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="l-m-fx l-m-confetti">
            {Array.from({ length: 30 }, (_, i) => (
              <i key={i} style={{ background: ["#f2c14e", "#f43f5e", "#22d3ee", "#a78bfa", "#34d399"][i % 5] }} />
            ))}
          </div>
          {BANNERS.map((b) => (
            <div key={b.season} className="l-m-banner" data-season={b.season} style={{ background: b.bg, color: b.fg }}>
              <span>{b.text}</span>
              <span className="l-m-count">
                {b.label} <b data-until="" />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="l-cal" role="group" aria-label="Pick a date to see the theme the shop would show">
        {SEASONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className="l-cal-stop"
            data-season={s.id}
            aria-pressed={season === s.id}
            onClick={() => {
              setAuto(false);
              setSeason(s.id);
            }}
          >
            <span className="l-cal-date">{s.dates}</span>
            <span className="l-cal-name">{s.name}</span>
            <span className="l-cal-track">
              <span className="l-cal-fill" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
