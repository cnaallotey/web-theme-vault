import { BufferAttribute, Color, FogExp2, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderer } from "three";
import { mistLayer, skyMaterial, snowfall } from "./atmosphere";
import { forest, pineGeometry } from "./flora";
import { Cluster, makeKit } from "./kit";
import { TIME } from "./materials";
import { fbm, lerp, ridged, rng, simplex3, smoothstep } from "./noise";
import { pause, type Mounted } from "./hero";
import { createStage, fitShadow } from "./stage";

const SKY_DAY = {
  top: "#d5e0e8",
  horizon: "#eef1f2",
  cloud: "#fbfcfc",
  shade: "#c3ced6",
};

/**
 * Slow cloud behind the hero. Drawn at half resolution and twenty frames a
 * second: cloud is soft by nature and drifts slowly, so nobody can tell, and
 * it leaves the graphics card free for the scene in front.
 */
export function mountSky(canvas: HTMLCanvasElement): Mounted {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(0.5);
  const scene = new Scene();
  const mat = skyMaterial(SKY_DAY);
  const quad = new Mesh(new PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let last = 0;
  let visible = false;
  const draw = () => {
    TIME.value = performance.now() / 1000;
    // The sky drifts down as the page scrolls, a little slower than the page.
    mat.uniforms.uOffset!.value = (Math.max(0, -canvas.getBoundingClientRect().top) / Math.max(1, canvas.clientHeight)) * 0.25;
    renderer.render(scene, camera);
  };
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (now - last < 50) return;
    last = now;
    draw();
  };
  const sync = () => {
    const run = visible && !document.hidden && !reduce.matches;
    if (run && !raf) raf = requestAnimationFrame(loop);
    if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    mat.uniforms.uAspect!.value = w / h;
    draw();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
    sync();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  return {
    ready: Promise.resolve(),
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      quad.geometry.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}

/** A floating island of snow and stone with a fir on top, turning slowly. */
export function mountIsland(canvas: HTMLCanvasElement): Mounted {
  const stage = createStage({
    canvas,
    mood: "day",
    transparent: true,
    fov: 24,
    shadowSize: 2048,
  });
  let alive = true;
  const ready = (async () => {
    const kit = makeKit();
    const c = new Cluster(kit);
    c.rock(
      {
        seed: 81,
        detail: 48,
        scale: [1.75, 0.95, 1.5],
        snow: 0.92,
        crag: 0.55,
        base: "point",
      },
      [0, 0, 0],
    );
    await pause();
    c.rock({ seed: 88, detail: 22, scale: [0.42, 0.34, 0.38], snow: 0.6, crag: 0.6 }, [0.95, 0.42, 0.45], 0.7);
    const tree = c.pine({ seed: 41, height: 2.1, spread: 0.42, tiers: 10, snow: 0.7 }, -0.35, -0.2);
    await pause();
    c.pine(
      {
        seed: 47,
        height: 1.05,
        spread: 0.45,
        tiers: 7,
        snow: 0.8,
        seg: 48,
        rings: 6,
      },
      0.7,
      -0.45,
    );
    c.holly(17, -0.95, 0.65, 0.5, 0.4);
    c.bauble("round", "berry", 0.24, 0.35, 0.85, 0.3);
    c.bauble("ribbed", "gold", 0.16, -0.25, 1.05, 0.6);
    c.hang("drop", "frost", 0.15, tree.base.clone().add(new Vector3(0.3, 2.1 * 0.36, 0.55)), 0.22);
    if (!alive) return;
    stage.scene.add(c.group);

    // Pebbles that broke off and float alongside.
    const r = rng(5);
    const pebbles = Array.from({ length: 4 }, (_, i) => {
      const p = new Cluster(kit);
      p.rock(
        {
          seed: 200 + i,
          detail: 14,
          scale: [0.16, 0.12, 0.14].map((v) => v * r.range(0.7, 1.4)) as [number, number, number],
          snow: 0.7,
          crag: 0.7,
          base: i % 2 ? "point" : "flat",
        },
        [0, 0, 0],
      );
      const a = (i / 4) * Math.PI * 2 + 0.6;
      p.group.position.set(Math.cos(a) * 2.3, r.range(-1.2, 0.3), Math.sin(a) * 1.6);
      stage.scene.add(p.group);
      return { g: p.group, y: p.group.position.y, ph: r.range(0, 6) };
    });

    stage.snow(
      snowfall({
        count: 160,
        center: new Vector3(0, 0.5, 0),
        size: new Vector3(7, 7, 5),
        focus: 12.5,
        flake: 0.03,
        opacity: 0.85,
      }),
    );
    const mist = mistLayer({
      width: 7,
      height: 1.6,
      color: "#eef1f2",
      opacity: 0.6,
      seed: 2.2,
      speed: 0.02,
    });
    mist.position.set(0, -0.9, 1.4);
    stage.scene.add(mist);
    fitShadow(stage.sun, new Vector3(0, 0.6, 0), 3.2);

    stage.onFrame((_, t) => {
      c.group.rotation.y = t * 0.11;
      c.group.position.y = Math.sin(t * 0.55) * 0.07;
      c.tick(t);
      pebbles.forEach((p) => {
        p.g.position.y = p.y + Math.sin(t * 0.7 + p.ph) * 0.12;
        p.g.rotation.y = t * 0.2 + p.ph;
      });
      stage.camera.position.set(stage.pointer.x * 0.5, 1.9 - stage.pointer.y * 0.3, 12.5);
      stage.camera.lookAt(0, 0.8, 0);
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

/** Terrain height: far ridges, rolling middle ground, a soft valley in front. */
function heightAt(n: ReturnType<typeof simplex3>, x: number, z: number): number {
  const far = smoothstep(-25, -75, z);
  // A broad massif with ridged crests on it: mountains, not needles.
  const massif = (fbm(n, x * 0.009 + 3, 0.1, z * 0.009, 3) * 0.5 + 0.5) * 14 * far;
  const crest = ridged(n, x * 0.016, 0.3, z * 0.016, 4);
  const ridge = massif + crest * crest * 20 * far;
  const hills = fbm(n, x * 0.035 + 10, 0.7, z * 0.035, 5) * 5.5;
  const valley = -2.6 * Math.exp(-(x * x) / 260) * smoothstep(-40, 5, z);
  const detail = fbm(n, x * 0.3, 1.9, z * 0.3, 3) * 0.25;
  return ridge + hills + valley + detail;
}

/**
 * A wide winter valley under cloud: ridges in the distance, forest on the
 * gentle slopes, rock showing where it is too steep for snow, fog for depth.
 */
export function mountLandscape(canvas: HTMLCanvasElement): Mounted {
  const stage = createStage({
    canvas,
    mood: "day",
    transparent: false,
    fov: 30,
    shadowSize: 2048,
    maxDpr: 1.5,
    shadowEvery: 4,
  });
  let alive = true;
  const ready = (async () => {
    await pause();
    const kit = makeKit();
    const { scene } = stage;
    const horizon = new Color(SKY_DAY.horizon);
    scene.fog = new FogExp2(horizon, 0.0125);
    const skyMat = skyMaterial(SKY_DAY);
    const sky = new Mesh(new PlaneGeometry(2, 2), skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -1000;
    scene.add(sky);

    const n = simplex3(31);
    const geo = new PlaneGeometry(240, 130, 300, 170);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -45);
    const pos = geo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(n, pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const nor = geo.getAttribute("normal") as BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const snowA = new Float32Array(pos.count);
    const c = new Color();
    const rock = new Color("#4a5257");
    const snowC = new Color("#f3f6f9");
    const snowShade = new Color("#d3dee8");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const ny = nor.getY(i);
      const bare = smoothstep(0.86, 0.66, ny + fbm(n, x * 0.2, y * 0.2, z * 0.2, 3) * 0.12);
      const s = 1 - bare;
      c.copy(snowShade)
        .lerp(snowC, smoothstep(0.85, 1, ny))
        .lerp(rock, bare);
      c.multiplyScalar(lerp(0.9, 1, smoothstep(-2, 8, y)));
      colors.set([c.r, c.g, c.b], i * 3);
      snowA[i] = s;
    }
    geo.setAttribute("color", new BufferAttribute(colors, 3));
    geo.setAttribute("aSnow", new BufferAttribute(snowA, 1));
    await pause();
    if (!alive) return;
    const ground = new Mesh(geo, kit.stone);
    ground.receiveShadow = true;
    ground.castShadow = true;
    scene.add(ground);

    // Forest: trees where it is flat enough and below the treeline, in clumps.
    await pause();
    const near = [0, 1, 2].map((i) =>
      pineGeometry({
        seed: 60 + i,
        height: 1,
        tiers: 9,
        snow: 0.75,
        seg: 40,
        rings: 5,
      }),
    );
    const far = [0, 1].map((i) =>
      pineGeometry({
        seed: 70 + i,
        height: 1,
        tiers: 6,
        snow: 0.8,
        seg: 16,
        rings: 3,
      }),
    );
    const r = rng(9);
    const nearSpots: Parameters<typeof forest>[2] = [];
    const farSpots: Parameters<typeof forest>[2] = [];
    for (let z = 13; z > -70; z -= lerp(1.5, 2.8, smoothstep(10, -60, z))) {
      // Only where the camera can see: the view widens with distance.
      const reach = (16 - z) * 0.27 * 2.4 + 4;
      for (let x = -reach; x < reach; x += lerp(1.5, 2.8, smoothstep(10, -60, z))) {
        const jx = x + r.range(-0.7, 0.7),
          jz = z + r.range(-0.7, 0.7);
        const clump = fbm(n, jx * 0.05 + 40, 2.2, jz * 0.05, 4);
        if (clump < 0.04 || r.next() > 0.3 + clump * 0.8) continue;
        const h = heightAt(n, jx, jz);
        const slope = Math.abs(heightAt(n, jx + 0.5, jz) - h) + Math.abs(heightAt(n, jx, jz + 0.5) - h);
        if (slope > 0.55 || h > 9) continue;
        // Keep the middle of the near valley open, so the cards read against snow.
        if (jz > -12 && Math.abs(jx) < 9) continue;
        const spot = {
          x: jx,
          y: h - 0.08,
          z: jz,
          s: r.range(1.8, 3.4) * (jz > -8 ? 1 : 1.15),
          ry: r.range(0, 6.28),
        };
        const list = jz > -18 ? nearSpots : farSpots;
        if (list.length < (list === nearSpots ? 420 : 1400)) list.push(spot);
      }
    }
    if (!alive) return;
    scene.add(forest(kit.needles, near, nearSpots, 3), forest(kit.needles, far, farSpots, 4));

    const mists = [-6, -22, -38].map((z, i) => {
      const m = mistLayer({
        width: 140,
        height: 9,
        color: "#f2f5f6",
        opacity: 0.55 - i * 0.08,
        seed: 9 + i * 3.3,
        speed: 0.008 * (i % 2 ? -1 : 1),
      });
      m.position.set(0, heightAt(n, 0, z) + 1.6 + i, z);
      scene.add(m);
      return m;
    });
    void mists;
    stage.snow(
      snowfall({
        count: 700,
        center: new Vector3(0, 3, 6),
        size: new Vector3(34, 16, 22),
        focus: 14,
        flake: 0.045,
        opacity: 0.9,
      }),
    );

    stage.sun.position.set(-30, 18, 10);
    stage.sun.intensity = 3.4;
    fitShadow(stage.sun, new Vector3(0, 0, -8), 34);

    const look = new Vector3(0, 2.4, -24);
    stage.onResize((w, h) => (skyMat.uniforms.uAspect!.value = w / h));
    stage.onFrame((_, t) => {
      const drift = Math.sin(t * 0.04) * 2.2;
      const camY = heightAt(n, drift, 16) + 3.4;
      stage.camera.position.set(drift + stage.pointer.x * 0.8, camY - stage.pointer.y * 0.35, 16);
      stage.camera.lookAt(look.x + drift * 0.4, look.y, look.z);
      (sky.material as ShaderMaterial).uniforms.uOffset!.value = 0.08;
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
