import type { Particles } from "@theme/shared";

/**
 * Canvas particle effect drawn in code (no artwork needed). The canvas has
 * pointer-events:none, so it never blocks clicks. Pauses while the tab is
 * hidden. Callers skip it entirely when the visitor prefers reduced motion.
 */

const BASE_COUNT = { low: 25, medium: 50, high: 90 } as const;
const CONFETTI = ["#f43f5e", "#facc15", "#22d3ee", "#a78bfa", "#34d399"];
const DEFAULT_COLOR = { snow: "#ffffff", confetti: "", sparkle: "#fde68a" } as const;

interface Dot {
  x: number;
  y: number;
  r: number;
  vy: number;
  sway: number;
  phase: number;
  spin: number;
  color: string;
}

export function startParticles(root: ShadowRoot, p: Particles, w: Window): () => void {
  const doc = root.ownerDocument;
  const canvas = doc.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483645";
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  root.append(canvas);

  let width = 0;
  let height = 0;
  let dots: Dot[] = [];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  const spawn = (anywhere: boolean): Dot => ({
    x: rand(0, width),
    y: anywhere || p.kind === "sparkle" ? rand(0, height) : rand(-20, -5),
    r: p.kind === "snow" ? rand(1.5, 3.5) : p.kind === "confetti" ? rand(3, 5) : rand(1, 2.5),
    vy: p.kind === "sparkle" ? 0 : rand(25, 70),
    sway: p.kind === "sparkle" ? 0 : rand(10, 30),
    phase: rand(0, Math.PI * 2),
    spin: rand(-3, 3),
    color: p.color ?? (p.kind === "confetti" ? CONFETTI[Math.floor(rand(0, CONFETTI.length))]! : DEFAULT_COLOR[p.kind]),
  });

  const resize = () => {
    const dpr = Math.min(w.devicePixelRatio || 1, 2);
    width = w.innerWidth;
    height = w.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(1.5, Math.max(0.4, (width * height) / (1280 * 800)));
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
      const x = d.x + Math.sin(t + d.phase) * d.sway;
      if (d.y > height + 10) Object.assign(d, spawn(false));
      ctx.fillStyle = d.color;
      if (p.kind === "confetti") {
        ctx.save();
        ctx.translate(x, d.y);
        ctx.rotate(t * d.spin);
        ctx.fillRect(-d.r / 2, -d.r, d.r, d.r * 2);
        ctx.restore();
      } else {
        ctx.globalAlpha = p.kind === "sparkle" ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + d.phase)) : 0.9;
        ctx.beginPath();
        ctx.arc(x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    frame = w.requestAnimationFrame(draw);
  };

  const onVisibility = () => {
    w.cancelAnimationFrame(frame);
    last = 0;
    if (!doc.hidden) frame = w.requestAnimationFrame(draw);
  };

  resize();
  w.addEventListener("resize", resize);
  doc.addEventListener("visibilitychange", onVisibility);
  onVisibility();

  return () => {
    w.cancelAnimationFrame(frame);
    w.removeEventListener("resize", resize);
    doc.removeEventListener("visibilitychange", onVisibility);
    canvas.remove();
  };
}
