import type { Particles } from "@theme/shared";

/**
 * Canvas particle effect drawn in code (no artwork needed). The canvas has
 * pointer-events:none, so it never blocks clicks. Pauses while the tab is
 * hidden. Callers skip it entirely when the visitor prefers reduced motion.
 *
 * With `box` (the banner) the canvas fills that element and sits behind its
 * text; otherwise it covers the window, or only the top of it.
 */

const BASE_COUNT = { low: 25, medium: 50, high: 90 } as const;
const CONFETTI = ["#f43f5e", "#facc15", "#22d3ee", "#a78bfa", "#34d399"];
const DEFAULT_COLOR = { snow: "#ffffff", confetti: "", sparkle: "#fde68a" } as const;
const SIZE = { small: 0.65, medium: 1, large: 1.6 } as const;
const SPEED = { slow: 0.5, medium: 1, fast: 1.8 } as const;
/** "top" keeps the effect to this share of the window, fading out towards its edge. */
const TOP_SHARE = 0.38;

interface Dot {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  sway: number;
  phase: number;
  spin: number;
  color: string;
}

export function startParticles(root: ShadowRoot, p: Particles, w: Window, box?: HTMLElement): () => void {
  const doc = root.ownerDocument;
  const canvas = doc.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  // Inside the banner, z-index -1 paints it over the banner's background but under its text.
  canvas.style.cssText = box
    ? "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1"
    : "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483645";
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  (box ?? root).append(canvas);

  const kind = p.kind;
  const palette = p.colors ?? (p.color ? [p.color] : kind === "confetti" ? CONFETTI : [DEFAULT_COLOR[kind]]);
  const size = SIZE[p.size ?? "medium"];
  const speed = SPEED[p.speed ?? "medium"];
  const drift = p.wind === "left" ? -1 : p.wind === "right" ? 1 : 0;
  const opacity = (p.opacity ?? 100) / 100;
  const top = !box && p.area === "top";

  let width = 0;
  let height = 0;
  let floor = 0; // Where dots stop: the bottom of the canvas, or the edge of the top band.
  let dots: Dot[] = [];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const still = kind === "sparkle";

  const spawn = (anywhere: boolean): Dot => ({
    x: rand(0, width),
    y: anywhere || still ? rand(0, floor) : rand(-20, -5),
    r: size * (kind === "snow" ? rand(1.5, 3.5) : kind === "confetti" ? rand(3, 5) : rand(1, 2.5)),
    vy: still ? 0 : rand(25, 70) * speed,
    vx: still ? 0 : drift * rand(15, 40) * speed,
    sway: still ? 0 : rand(10, 30),
    phase: rand(0, Math.PI * 2),
    spin: rand(-3, 3),
    color: palette[Math.floor(rand(0, palette.length))]!,
  });

  const resize = () => {
    const dpr = Math.min(w.devicePixelRatio || 1, 2);
    width = box ? box.clientWidth : w.innerWidth;
    height = box ? box.clientHeight : w.innerHeight;
    floor = top ? height * TOP_SHARE : height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(1.5, Math.max(box ? 0.15 : 0.4, (width * floor) / (1280 * 800)));
    const count = Math.min(120, Math.round(BASE_COUNT[p.density] * scale));
    dots = Array.from({ length: count }, () => spawn(true));
  };

  let frame = 0;
  let last = 0;
  let t = 0;
  const draw = (stamp: number) => {
    const dt = Math.min(0.05, last ? (stamp - last) / 1000 : 0);
    last = stamp;
    t += dt;
    ctx.clearRect(0, 0, width, height);
    for (const d of dots) {
      d.y += d.vy * dt;
      d.x += d.vx * dt;
      if (d.x < -20) d.x += width + 40;
      else if (d.x > width + 20) d.x -= width + 40;
      const x = d.x + Math.sin(t + d.phase) * d.sway;
      if (d.y > floor + 10) Object.assign(d, spawn(false));
      const fade = top ? Math.max(0, 1 - d.y / floor) : 1;
      const twinkle = still ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + d.phase)) : kind === "snow" ? 0.9 : 1;
      ctx.globalAlpha = twinkle * fade * opacity;
      ctx.fillStyle = d.color;
      if (kind === "confetti") {
        ctx.save();
        ctx.translate(x, d.y);
        ctx.rotate(t * d.spin);
        ctx.fillRect(-d.r / 2, -d.r, d.r, d.r * 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    frame = w.requestAnimationFrame(draw);
  };

  const onVisibility = () => {
    w.cancelAnimationFrame(frame);
    last = 0;
    if (!doc.hidden) frame = w.requestAnimationFrame(draw);
  };

  // The banner can change height (another message, a narrower window).
  const ro = box && "ResizeObserver" in w ? new (w as Window & typeof globalThis).ResizeObserver(resize) : null;
  ro?.observe(box!);
  resize();
  w.addEventListener("resize", resize);
  doc.addEventListener("visibilitychange", onVisibility);
  onVisibility();

  return () => {
    w.cancelAnimationFrame(frame);
    ro?.disconnect();
    w.removeEventListener("resize", resize);
    doc.removeEventListener("visibilitychange", onVisibility);
    canvas.remove();
  };
}
