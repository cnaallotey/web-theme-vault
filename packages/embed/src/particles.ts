import type { ParticleKind, Particles } from "@theme/shared";

/**
 * Canvas particle effect drawn in code (no artwork needed). The canvas has
 * pointer-events:none, so it never blocks clicks. Pauses while the tab is
 * hidden. Callers skip it entirely when the visitor prefers reduced motion.
 *
 * With `box` (the banner) the canvas fills that element and sits behind its
 * text; otherwise it covers the window, or only the top of it.
 */

const BASE_COUNT = { low: 25, medium: 50, high: 90 } as const;
const MIXED = ["#f43f5e", "#facc15", "#22d3ee", "#a78bfa", "#34d399"];
const DEFAULT_COLOR: Partial<Record<ParticleKind, string>> = {
  snow: "#ffffff",
  flakes: "#ffffff",
  sparkle: "#fde68a",
  stars: "#facc15",
  hearts: "#f43f5e",
  bubbles: "#bae6fd",
  petals: "#fda4af",
  bats: "#1f2937",
};
const AUTUMN = ["#ea580c", "#ca8a04", "#b45309"];
const SIZE = { small: 0.65, medium: 1, large: 1.6 } as const;
const SPEED = { slow: 0.5, medium: 1, fast: 1.8 } as const;
/** Radius range for each kind, before the size setting. */
const RADIUS: Record<ParticleKind, [number, number]> = {
  snow: [1.5, 3.5],
  confetti: [3, 5],
  sparkle: [1, 2.5],
  flakes: [3, 6],
  stars: [3, 6],
  hearts: [4, 7],
  streamers: [5, 8],
  balloons: [8, 13],
  bubbles: [3, 9],
  fireworks: [1.2, 2],
  petals: [3, 6],
  leaves: [4, 8],
  bats: [6, 10],
};
/** "top" keeps the effect to this share of the window, fading out towards its edge. */
const TOP_SHARE = 0.38;
const PHONE_PX = 640;
/** Pointer: particles within this many pixels drift away from it. */
const REACH = 90;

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
  /** Fireworks only: seconds left before the spark fades out. */
  life: number;
}

export function startParticles(root: ShadowRoot, p: Particles, w: Window, box?: HTMLElement): () => void {
  const phone = w.innerWidth < PHONE_PX;
  if (phone && p.phones === "off") return () => {};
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
  const own = DEFAULT_COLOR[kind];
  const palette = p.colors ?? (p.color ? [p.color] : own ? [own] : kind === "leaves" ? AUTUMN : MIXED);
  const size = SIZE[p.size ?? "medium"];
  const speed = SPEED[p.speed ?? "medium"];
  const drift = p.wind === "left" ? -1 : p.wind === "right" ? 1 : 0;
  const opacity = (p.opacity ?? 100) / 100;
  const top = !box && p.area === "top";
  const up = (p.direction ?? (kind === "balloons" || kind === "bubbles" || kind === "bats" ? "up" : "down")) === "up";
  const fireworks = kind === "fireworks";
  const still = kind === "sparkle";
  const stopAt = p.stopAfter ?? Infinity;

  let width = 0;
  let height = 0;
  let floor = 0; // Where dots stop: the bottom of the canvas, or the edge of the top band.
  let count = 0;
  let dots: Dot[] = [];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = () => palette[Math.floor(rand(0, palette.length))]!;
  const [rMin, rMax] = RADIUS[kind];

  const spawn = (anywhere: boolean): Dot => {
    const vy = still ? 0 : rand(25, 70) * speed * (kind === "balloons" || kind === "hearts" || kind === "petals" || kind === "bats" ? 0.6 : 1);
    return {
      x: rand(0, width),
      y: anywhere || still ? rand(0, floor) : up ? floor + rand(5, 20) : rand(-20, -5),
      r: size * rand(rMin, rMax),
      vy: up ? -vy : vy,
      vx: still ? 0 : drift * rand(15, 40) * speed,
      sway: still ? 0 : rand(10, 30),
      phase: rand(0, Math.PI * 2),
      spin: rand(-3, 3),
      color: pick(),
      life: 0,
    };
  };

  /** One firework: sparks thrown out in a ring from a point in the upper part of the area. */
  const burst = () => {
    const x = rand(width * 0.15, width * 0.85);
    const y = rand(floor * 0.15, floor * 0.55);
    const n = Math.round(rand(18, 30));
    const color = pick();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = rand(60, 120) * size;
      dots.push({ x, y, r: size * rand(rMin, rMax), vx: Math.cos(a) * v, vy: Math.sin(a) * v, sway: 0, phase: 0, spin: 0, color, life: rand(0.9, 1.4) });
    }
  };

  const resize = () => {
    const dpr = Math.min(w.devicePixelRatio || 1, 2);
    width = box ? box.clientWidth : w.innerWidth;
    height = box ? box.clientHeight : w.innerHeight;
    floor = top ? height * TOP_SHARE : height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(1.5, Math.max(box ? 0.15 : 0.4, (width * floor) / (1280 * 800)));
    count = Math.min(120, Math.round(BASE_COUNT[p.density] * scale * (phone && p.phones === "fewer" ? 0.5 : 1)));
    dots = fireworks ? [] : Array.from({ length: count }, () => spawn(true));
  };

  // The pointer, in canvas coordinates; far away until it moves.
  let px = -1e4;
  let py = -1e4;
  const onPointer = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
  };
  if (p.pointer) w.addEventListener("pointermove", onPointer, { passive: true });

  const shape = (d: Dot) => {
    const r = d.r;
    switch (kind) {
      case "confetti":
        ctx.rotate(t * d.spin);
        ctx.fillRect(-r / 2, -r, r, r * 2);
        return;
      case "flakes":
        ctx.rotate(t * d.spin * 0.3);
        ctx.lineWidth = Math.max(1, r / 4);
        ctx.strokeStyle = d.color;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const c = Math.cos(a);
          const s = Math.sin(a);
          ctx.moveTo(0, 0);
          ctx.lineTo(c * r, s * r);
          // A small V on each arm.
          ctx.moveTo(c * r * 0.6, s * r * 0.6);
          ctx.lineTo(c * r * 0.6 + Math.cos(a + 0.8) * r * 0.3, s * r * 0.6 + Math.sin(a + 0.8) * r * 0.3);
        }
        ctx.stroke();
        return;
      case "stars":
        ctx.rotate(t * d.spin * 0.4);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const k = i % 2 ? r * 0.45 : r;
          ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
        }
        ctx.fill();
        return;
      case "hearts":
        ctx.rotate(Math.sin(t + d.phase) * 0.3);
        ctx.beginPath();
        ctx.moveTo(0, r * 0.9);
        ctx.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.6, -r * 1.1, 0, -r * 0.35);
        ctx.bezierCurveTo(r * 0.6, -r * 1.1, r * 1.4, -r * 0.1, 0, r * 0.9);
        ctx.fill();
        return;
      case "streamers":
        ctx.rotate(t * d.spin * 0.8);
        ctx.lineWidth = Math.max(1.5, r / 3);
        ctx.strokeStyle = d.color;
        ctx.beginPath();
        ctx.moveTo(-r, -r * 1.5);
        ctx.bezierCurveTo(r, -r * 0.6, -r, r * 0.6, r, r * 1.5);
        ctx.stroke();
        return;
      case "balloons":
        ctx.rotate(Math.sin(t * 0.8 + d.phase) * 0.15);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.8, r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.quadraticCurveTo(r * 0.4, r * 1.8, 0, r * 2.6);
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.45)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.18, r * 0.3, -0.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      case "bubbles":
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = d.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        return;
      case "petals":
        // Tumbles as it falls: the squash makes it look like it turns over.
        ctx.rotate(t * d.spin * 0.5 + d.phase);
        ctx.scale(1, 0.55 + 0.45 * Math.sin(t * 2 + d.phase));
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.bezierCurveTo(r * 0.9, -r * 0.6, r * 0.6, r * 0.8, 0, r);
        ctx.bezierCurveTo(-r * 0.6, r * 0.8, -r * 0.9, -r * 0.6, 0, -r);
        ctx.fill();
        return;
      case "leaves":
        ctx.rotate(Math.sin(t * 1.4 + d.phase) * 0.9 + d.spin);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 0.85, -r * 0.2, 0, r);
        ctx.quadraticCurveTo(-r * 0.85, -r * 0.2, 0, -r);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,.25)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.8);
        ctx.lineTo(0, r * 1.25);
        ctx.stroke();
        return;
      case "bats": {
        // Wings flap by squashing them up and down; the body stays put.
        const flap = Math.sin(t * 9 + d.phase);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.22, r * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side, 0.35 + 0.65 * Math.abs(flap));
          ctx.beginPath();
          ctx.moveTo(r * 0.15, -r * 0.2);
          ctx.quadraticCurveTo(r * 0.7, -r * 0.9, r * 1.3, -r * 0.3);
          ctx.quadraticCurveTo(r * 1.05, -r * 0.1, r * 1.05, r * 0.15);
          ctx.quadraticCurveTo(r * 0.8, -r * 0.05, r * 0.65, r * 0.25);
          ctx.quadraticCurveTo(r * 0.45, 0, r * 0.15, r * 0.2);
          ctx.fill();
          ctx.restore();
        }
        return;
      }
      default:
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
    }
  };

  let frame = 0;
  let last = 0;
  let t = 0;
  let next = 0; // Fireworks: seconds until the next burst.
  const draw = (stamp: number) => {
    const dt = Math.min(0.05, last ? (stamp - last) / 1000 : 0);
    last = stamp;
    t += dt;
    const stopping = t > stopAt;
    ctx.clearRect(0, 0, width, height);
    if (fireworks && !stopping && (next -= dt) <= 0) {
      burst();
      next = rand(0.6, 1.6) * (90 / BASE_COUNT[p.density]) * 0.5;
    }
    // Sparkles have nowhere to fall to, so they fade out together when stopping.
    const ending = still && stopping ? Math.max(0, 1 - (t - stopAt)) : 1;
    dots = dots.filter((d) => {
      if (fireworks) {
        d.vy += 90 * dt; // Gravity.
        d.vx *= 1 - dt;
        d.life -= dt;
        if (d.life <= 0) return false;
      }
      d.y += d.vy * dt;
      d.x += d.vx * dt;
      if (p.pointer) {
        const dx = d.x - px;
        const dy = d.y - py;
        const dist = Math.hypot(dx, dy);
        if (dist < REACH && dist > 0) {
          const push = ((REACH - dist) / REACH) * 160 * dt;
          d.x += (dx / dist) * push;
          d.y += (dy / dist) * push;
        }
      }
      if (!fireworks) {
        if (d.x < -20) d.x += width + 40;
        else if (d.x > width + 20) d.x -= width + 40;
        const out = up ? d.y < -30 : d.y > floor + 10;
        if (out) {
          if (stopping) return false;
          Object.assign(d, spawn(false));
        }
      }
      const x = d.x + Math.sin(t + d.phase) * d.sway;
      const fade = top ? Math.max(0, 1 - d.y / floor) : 1;
      const twinkle = still ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + d.phase)) : kind === "snow" ? 0.9 : kind === "bubbles" ? 0.75 : 1;
      ctx.globalAlpha = twinkle * fade * opacity * ending * (fireworks ? Math.min(1, d.life * 1.5) : 1);
      ctx.fillStyle = d.color;
      ctx.save();
      ctx.translate(x, d.y);
      shape(d);
      ctx.restore();
      return true;
    });
    ctx.globalAlpha = 1;
    // Stopped, and every particle has finished: no more frames.
    if (stopping && (!dots.length || ending <= 0)) return;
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
    w.removeEventListener("pointermove", onPointer);
    doc.removeEventListener("visibilitychange", onVisibility);
    canvas.remove();
  };
}
