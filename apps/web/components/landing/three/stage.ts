import {
  DirectionalLight,
  HemisphereLight,
  Material,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type Texture,
} from "three";
import { setSnowViewport } from "./atmosphere";
import { makeEnvironment, TIME, type Mood } from "./materials";

export interface StageOptions {
  canvas: HTMLCanvasElement;
  mood: Mood;
  /** See-through canvas (objects over the page) or a full picture. */
  transparent: boolean;
  fov: number;
  shadowSize?: number;
  /** Max device pixel ratio: 2 for close-ups, lower for big busy scenes. */
  maxDpr?: number;
  /** Redraw shadows every this many frames; they barely move. */
  shadowEvery?: number;
}

export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  sun: DirectionalLight;
  env: Texture;
  /** Pointer position over the window, -1 to 1, smoothed. */
  pointer: Vector2;
  /** Size of the canvas in CSS pixels. */
  size: Vector2;
  onFrame: (fn: (dt: number, t: number) => void) => void;
  onResize: (fn: (w: number, h: number) => void) => void;
  snow: (points: Points) => void;
  /** Call once the scene is built: starts the loop (or draws the still frame). */
  ready: () => void;
  dispose: () => void;
}

/**
 * Renderer, lights and the frame loop for one canvas. The loop runs only
 * while the canvas is on screen and the tab is visible; with reduced motion
 * it draws a single still frame on every resize instead.
 */
export function createStage({ canvas, mood, transparent, fov, shadowSize = 2048, maxDpr = 2, shadowEvery = 3 }: StageOptions): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: transparent, powerPreference: "high-performance", premultipliedAlpha: true });
  // Resolution adapts to the machine: start a notch below the cap, then step
  // up while frames come easily and down when they don't.
  const cap = Math.min(window.devicePixelRatio || 1, maxDpr);
  const floor = Math.min(1, cap) * 0.75;
  let dpr = Math.max(floor, Math.min(cap, 1.25));
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = mood === "night" ? 1.0 : 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  if (transparent) renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const env = makeEnvironment(renderer, mood);
  scene.environment = env;
  scene.environmentIntensity = mood === "night" ? 0.55 : 0.75;

  const camera = new PerspectiveCamera(fov, 1, 0.1, 400);

  // Key light: low winter sun from the upper left (moonlight at night).
  const sun = new DirectionalLight(mood === "night" ? "#b9cdf2" : "#fff4e6", mood === "night" ? 1.4 : 3.1);
  sun.position.set(-9, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);
  // Sky fill from above, bounce from the snow below.
  scene.add(new HemisphereLight(mood === "night" ? "#4a5d74" : "#dce8f2", mood === "night" ? "#151b20" : "#e9e4dc", mood === "night" ? 0.5 : 0.9));
  // A cool rim from behind right, to separate shapes from a pale page.
  const rim = new DirectionalLight(mood === "night" ? "#ffcf96" : "#cfe1ff", mood === "night" ? 0.9 : 1.1);
  rim.position.set(10, 5, -9);
  scene.add(rim);

  const frameFns: ((dt: number, t: number) => void)[] = [];
  const resizeFns: ((w: number, h: number) => void)[] = [];
  const snows: Points[] = [];
  const pointer = new Vector2();
  const pointerTarget = new Vector2();
  const size = new Vector2(1, 1);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let last = 0;
  let onScreen = false;
  let built = false;
  let raf = 0;
  let frames = 0;
  let ema = 1 / 60;

  const render = () => renderer.render(scene, camera);

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
    last = now;
    // Wall-clock time, so several canvases on screen at once stay in step.
    TIME.value = performance.now() / 1000;
    pointer.lerp(pointerTarget, 1 - Math.pow(0.04, dt));
    for (const fn of frameFns) fn(dt, TIME.value);
    if (++frames % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    render();
    // The first frames after a start include shader compiles and uploads:
    // judging the machine by those would sink the resolution for nothing.
    if (frames < 90) return;
    ema = ema * 0.92 + dt * 0.08;
    if (frames % 45 === 0) {
      if (ema > 1 / 36 && dpr > floor) setDpr(Math.max(floor, dpr * 0.85));
      else if (ema < 1 / 52 && dpr < cap) setDpr(Math.min(cap, dpr * 1.12));
    }
  };
  const setDpr = (d: number) => {
    dpr = d;
    renderer.setPixelRatio(d);
    resize();
  };
  const start = () => {
    if (raf || reduce.matches || !built) return;
    last = 0;
    frames = 0;
    ema = 1 / 60;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const sync = () => (onScreen && !document.hidden && !reduce.matches ? start() : stop());

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    size.set(w, h);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    for (const s of snows) setSnowViewport(s, h * renderer.getPixelRatio(), camera.fov);
    for (const fn of resizeFns) fn(w, h);
    if (!raf && built) still();
  };
  const still = () => {
    for (const fn of frameFns) fn(0, TIME.value);
    renderer.shadowMap.needsUpdate = true;
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    onScreen = !!e?.isIntersecting;
    sync();
  }, { rootMargin: "120px" });
  io.observe(canvas);

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("visibilitychange", sync);
  reduce.addEventListener("change", sync);

  return {
    renderer,
    scene,
    camera,
    sun,
    env,
    pointer,
    size,
    onFrame: (fn) => frameFns.push(fn),
    onResize: (fn) => {
      resizeFns.push(fn);
      if (size.x > 1) fn(size.x, size.y);
    },
    ready: () => {
      built = true;
      renderer.shadowMap.needsUpdate = true;
      still();
      sync();
    },
    snow: (points) => {
      snows.push(points);
      scene.add(points);
    },
    dispose: () => {
      stop();
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", sync);
      reduce.removeEventListener("change", sync);
      const mats = new Set<Material>();
      scene.traverse((o: Object3D) => {
        if (o instanceof Mesh || o instanceof Points) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: Material) => mats.add(m));
        }
      });
      mats.forEach((m) => m.dispose());
      env.dispose();
      renderer.dispose();
    },
  };
}

/** Point the sun's shadow camera at a region, tight, for crisp shadows. */
export function fitShadow(sun: DirectionalLight, center: Vector3, radius: number) {
  sun.target.position.copy(center);
  sun.position.copy(center).add(new Vector3(-0.55, 0.72, 0.42).normalize().multiplyScalar(radius * 3));
  const cam = sun.shadow.camera;
  cam.left = -radius;
  cam.right = radius;
  cam.top = radius;
  cam.bottom = -radius;
  cam.near = 0.1;
  cam.far = radius * 7;
  cam.updateProjectionMatrix();
}
