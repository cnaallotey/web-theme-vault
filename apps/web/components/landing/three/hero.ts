import { Vector3, type Mesh } from "three";
import { mistLayer, snowfall } from "./atmosphere";
import { Cluster, makeKit, type Kit } from "./kit";
import { createStage, fitShadow, type Stage } from "./stage";

/** Converts page pixels inside the canvas to world units on the z = 0 plane. */
function projector(stage: Stage, distance: number, targetY: number) {
  const unitsPerPx = () => (2 * distance * Math.tan((stage.camera.fov * Math.PI) / 360)) / stage.size.y;
  return {
    unitsPerPx,
    x: (px: number) => (px - stage.size.x / 2) * unitsPerPx(),
    y: (py: number) => (stage.size.y / 2 - py) * unitsPerPx() + targetY,
  };
}

/** Lets the page breathe between heavy steps, so building a scene never freezes it. */
export const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/** Left of the shop: a broad boulder with two firs, holly and baubles in the drift. */
async function leftCluster(kit: Kit, night: boolean): Promise<Cluster> {
  const c = new Cluster(kit);
  c.rock({ seed: 5, detail: 30, scale: [2.7, 0.42, 2.2], snow: 1, crag: 0.1 }, [-0.35, -0.14, 0.2]);
  await pause();
  c.rock({ seed: 11, detail: 40, scale: [1.6, 1.15, 1.25], snow: 0.55, crag: 0.75 }, [0, 0.55, 0], 0.4);
  await pause();
  c.rock({ seed: 23, detail: 28, scale: [0.95, 0.62, 0.85], snow: 0.62, crag: 0.5 }, [1.55, 0.2, 0.85], 1.2);
  c.rock({ seed: 37, detail: 18, scale: [0.5, 0.34, 0.44], snow: 0.5, crag: 0.6 }, [-1.5, 0.08, 1.25], 2);
  await pause();
  const tall = c.pine({ seed: 3, height: 2.7, spread: 0.4, tiers: 11, snow: 0.65 }, -0.55, -0.35);
  await pause();
  c.pine({ seed: 8, height: 1.65, spread: 0.43, tiers: 9, snow: 0.72 }, 0.6, -0.1);
  c.pine({ seed: 14, height: 0.95, spread: 0.45, tiers: 7, snow: 0.8, seg: 48, rings: 6 }, -2.05, 0.35);
  await pause();
  c.holly(4, 1.35, 0.95, 0.55, 0.7);
  c.holly(12, -1.25, 1.55, 0.42, 2.1);
  c.bauble("round", "berry", 0.3, 0.8, 1.6, 0.2);
  c.bauble("ribbed", "gold", 0.21, -0.85, 1.75, 0.55);
  c.bauble("round", "frost", 0.17, 0.2, 1.95, 0.1);
  if (night) c.lights(tall, 2.7, 0.4, 5, 90);
  else c.hang("drop", "frost", 0.17, tall.base.clone().add(new Vector3(0.32, 2.7 * 0.36, 0.72)), 0.28);
  return c;
}

/** Right of the shop: a tall stack of stone with a fir growing from the top. */
async function rightCluster(kit: Kit, night: boolean): Promise<Cluster> {
  const c = new Cluster(kit);
  c.rock({ seed: 9, detail: 30, scale: [2.6, 0.42, 2.2], snow: 1, crag: 0.1 }, [0.3, -0.14, 0.3]);
  await pause();
  c.rock({ seed: 51, detail: 44, scale: [1.05, 1.9, 0.95], snow: 0.5, crag: 0.85 }, [0, 1.0, 0], 0.2);
  await pause();
  c.rock({ seed: 63, detail: 30, scale: [1.35, 0.75, 1.1], snow: 0.6, crag: 0.6 }, [-1.35, 0.3, 0.75], 0.9);
  c.rock({ seed: 71, detail: 16, scale: [0.42, 0.3, 0.4], snow: 0.55, crag: 0.5 }, [1.25, 0.08, 1.15], 0.3);
  await pause();
  const top = c.pine({ seed: 21, height: 2.2, spread: 0.45, tiers: 10, snow: 0.7 }, 0.05, -0.05, 0.02);
  await pause();
  c.pine({ seed: 30, height: 1.3, spread: 0.44, tiers: 8, snow: 0.75, seg: 48, rings: 6 }, -1.75, 0.15);
  c.bauble("round", "silver", 0.28, -0.55, 1.6, 0.25);
  c.bauble("round", "pine", 0.2, 0.95, 1.65, 0.4);
  c.holly(9, -1.15, 1.35, 0.5, 1.2);
  c.hang("drop", "berry", 0.19, top.base.clone().add(new Vector3(-0.42, 2.2 * 0.34, 0.6)), 0.24);
  if (night) {
    c.bauble("ribbed", "gold", 0.26, 0.55, 1.95, 0.3);
    c.lights(top, 2.2, 0.45, 4, 64);
  }
  return c;
}

/**
 * Mist round a cluster's feet: one bank in front and one behind, parented to
 * the cluster so it scales with it and never drifts over the shop.
 */
function mistFor(c: Cluster, colors: [string, string], opacity: number, seed: number): Mesh[] {
  const front = mistLayer({ width: 9, height: 2.2, color: colors[0], opacity, seed, speed: 0.012 });
  front.position.set(0, 0.25, 2.2);
  const back = mistLayer({ width: 10, height: 3, color: colors[1], opacity: opacity * 0.7, seed: seed + 3.7, speed: -0.009 });
  back.position.set(0, 0.7, -1.4);
  c.group.add(front, back);
  return [front, back];
}

/** A mounted scene: stop it at any time, even while it is still being built. */
export interface Mounted {
  dispose: () => void;
  ready: Promise<void>;
}

/**
 * The hero diorama: two snowy outcrops either side of the demo shop, with
 * falling snow and mist rolling round their feet. The clusters are pinned to
 * the shop's edges on every resize, so they always frame it.
 */
export function mountHero(canvas: HTMLCanvasElement, anchor: HTMLElement): Mounted {
  const narrow = window.innerWidth < 760;
  const stage = createStage({ canvas, mood: "day", transparent: true, fov: 22, shadowSize: 2048, maxDpr: 2 });
  let alive = true;
  let ro: ResizeObserver | undefined;
  const ready = (async () => {
    const kit = makeKit();
    const DIST = 26;
    const target = new Vector3(0, 0, 0);
    const left = await leftCluster(kit, false);
    if (!alive) return;
    const right = await rightCluster(kit, false);
    if (!alive) return;
    stage.scene.add(left.group, right.group);

    stage.snow(snowfall({ count: narrow ? 380 : 800, center: new Vector3(0, 0, 3), size: new Vector3(46, 18, 16), focus: DIST - 1, flake: 0.05, opacity: 0.9 }));
    const mists = [...mistFor(left, ["#eef1f2", "#e8edf0"], 0.9, 1.3), ...mistFor(right, ["#f4f6f7", "#e8edf0"], 0.9, 7.9)];

    const P = projector(stage, DIST, target.y);
    const layout = () => {
      const c = canvas.getBoundingClientRect();
      const a = anchor.getBoundingClientRect();
      const ax0 = a.left - c.left, ax1 = a.right - c.left, ay1 = a.bottom - c.top, ah = a.height;
      const w = stage.size.x;
      const small = w < 760;
      const s = small ? Math.max(0.42, (a.width * P.unitsPerPx()) / 13) : Math.min(1.25, Math.max(0.75, (ah * P.unitsPerPx()) / 6.2));
      const groundY = P.y(ay1 + (small ? 30 : 22));
      left.group.scale.setScalar(s);
      right.group.scale.setScalar(s);
      left.group.position.set(P.x(ax0) - (small ? 1.0 : 1.3) * s, groundY, 0.6);
      right.group.position.set(P.x(ax1) + (small ? 1.0 : 1.25) * s, groundY, 0.6);
      left.group.rotation.y = 0.18;
      right.group.rotation.y = -0.22;
      const halfW = (w / 2) * P.unitsPerPx();
      fitShadow(stage.sun, new Vector3(0, groundY + 1.5 * s, 0), Math.max(halfW * 1.02, 6));
    };
    stage.onResize(layout);
    // The shop can change height as fonts load; keep the frame pinned to it.
    ro = new ResizeObserver(() => layout());
    ro.observe(anchor);

    stage.onFrame((_, t) => {
      const top = canvas.getBoundingClientRect().top;
      // Parallax: the pointer swings the camera a little; scrolling lifts the scene a touch faster than the page.
      const lift = Math.min(0, top) * P.unitsPerPx() * 0.1;
      stage.camera.position.set(stage.pointer.x * 0.45, 0.25 - stage.pointer.y * 0.22 - lift, DIST);
      stage.camera.lookAt(target.x, target.y - lift, 0);
      left.tick(t);
      right.tick(t);
      mists[1]!.position.y = 0.7 + Math.sin(t * 0.2) * 0.05;
      mists[3]!.position.y = 0.7 + Math.sin(t * 0.2 + 1.7) * 0.05;
    });
    stage.ready();
  })();
  return {
    ready,
    dispose: () => {
      alive = false;
      ro?.disconnect();
      stage.dispose();
    },
  };
}

/** The footer: night, fairy lights on the firs, snow over the giant wordmark. */
export function mountFooter(canvas: HTMLCanvasElement): Mounted {
  const narrow = window.innerWidth < 760;
  const stage = createStage({ canvas, mood: "night", transparent: true, fov: 22, shadowSize: 2048, maxDpr: 2 });
  let alive = true;
  const ready = (async () => {
    const kit = makeKit();
    const DIST = 26;
    const left = await leftCluster(kit, true);
    if (!alive) return;
    const right = await rightCluster(kit, true);
    if (!alive) return;
    stage.scene.add(left.group, right.group);
    stage.snow(snowfall({ count: narrow ? 260 : 600, center: new Vector3(0, 0, 3), size: new Vector3(46, 22, 16), focus: DIST - 1, flake: 0.045, opacity: 0.75, color: "#dfe8f2" }));
    mistFor(left, ["#1c262d", "#18212a"], 0.85, 4.4);
    mistFor(right, ["#1c262d", "#18212a"], 0.85, 9.1);
    const P = projector(stage, DIST, 0);

    stage.onResize((w, h) => {
      const small = w < 760;
      const s = Math.max(0.5, Math.min(1.15, (h * P.unitsPerPx()) / (small ? 6.5 : 5.2)));
      const groundY = P.y(h) + 0.35 * s;
      left.group.scale.setScalar(s);
      right.group.scale.setScalar(s * 0.92);
      left.group.position.set(P.x(w * (small ? 0.02 : 0.08)), groundY, 0.5);
      right.group.position.set(P.x(w * (small ? 0.98 : 0.92)), groundY, 0.5);
      left.group.rotation.y = 0.25;
      right.group.rotation.y = -0.3;
      fitShadow(stage.sun, new Vector3(0, groundY + 1.5 * s, 0), Math.max((w / 2) * P.unitsPerPx() * 1.02, 6));
    });
    stage.onFrame((_, t) => {
      stage.camera.position.set(stage.pointer.x * 0.35, 0.2 - stage.pointer.y * 0.15, DIST);
      stage.camera.lookAt(0, 0, 0);
      left.tick(t);
      right.tick(t);
    });
    stage.ready();
  })();
  return {
    ready,
    dispose: () => {
      alive = false;
      stage.dispose();
    },
  };
}
