import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm, lerp, ridged, simplex3, smoothstep } from "./noise";

export interface RockOptions {
  seed: number;
  /** Subdivisions of the base icosahedron; 40 or more for close-ups. */
  detail?: number;
  scale?: [number, number, number];
  /** 0 = bare stone, 1 = buried. How far down the sides the snow reaches. */
  snow?: number;
  /** Floating islands taper to a point underneath; rocks sit flat. */
  base?: "flat" | "point";
  /** How jagged: broad slabs (0) to cracked and craggy (1). */
  crag?: number;
}

const STONE_DARK = new Color("#2b3035");
const STONE_MID = new Color("#4f565c");
const STONE_LIGHT = new Color("#737a80");
const LICHEN = new Color("#5c6656");
const SNOW = new Color("#f4f7fa");
const SNOW_SHADE = new Color("#cbd8e4");

/**
 * Normals averaged over neighbouring vertices a few times. Snow settles by
 * the broad lie of a surface, not every chip in it: deciding snow from the
 * raw normals scatters it into speckles, like shredded paper.
 */
function smoothNormals(geo: BufferGeometry, passes: number): Float32Array {
  const index = geo.getIndex()!.array;
  let a = Float32Array.from((geo.getAttribute("normal") as BufferAttribute).array as Float32Array);
  let b = new Float32Array(a.length);
  for (let k = 0; k < passes; k++) {
    b.set(a);
    for (let t = 0; t < index.length; t += 3) {
      const i0 = index[t]! * 3, i1 = index[t + 1]! * 3, i2 = index[t + 2]! * 3;
      for (let c = 0; c < 3; c++) {
        const s = a[i0 + c]! + a[i1 + c]! + a[i2 + c]!;
        b[i0 + c] += s;
        b[i1 + c] += s;
        b[i2 + c] += s;
      }
    }
    for (let i = 0; i < b.length; i += 3) {
      const l = Math.hypot(b[i]!, b[i + 1]!, b[i + 2]!) || 1;
      b[i] /= l;
      b[i + 1] /= l;
      b[i + 2] /= l;
    }
    [a, b] = [b, a];
  }
  return a;
}

/**
 * Pulls each vertex towards the average of its neighbours, by its weight:
 * snow buries the chips in the stone under it and leaves a soft surface.
 */
function relax(geo: BufferGeometry, weight: Float32Array, passes: number) {
  const index = geo.getIndex()!.array;
  const pos = geo.getAttribute("position") as BufferAttribute;
  const arr = pos.array as Float32Array;
  const sum = new Float32Array(arr.length);
  const deg = new Float32Array(pos.count);
  for (let k = 0; k < passes; k++) {
    sum.fill(0);
    deg.fill(0);
    for (let t = 0; t < index.length; t += 3) {
      const v = [index[t]!, index[t + 1]!, index[t + 2]!];
      for (let e = 0; e < 3; e++) {
        const i = v[e]!, j = v[(e + 1) % 3]!;
        for (let c = 0; c < 3; c++) {
          sum[i * 3 + c] += arr[j * 3 + c]!;
          sum[j * 3 + c] += arr[i * 3 + c]!;
        }
        deg[i] += 1;
        deg[j] += 1;
      }
    }
    for (let i = 0; i < pos.count; i++) {
      const w = weight[i]! * 0.7;
      if (!w || !deg[i]) continue;
      for (let c = 0; c < 3; c++) arr[i * 3 + c] = lerp(arr[i * 3 + c]!, sum[i * 3 + c]! / deg[i]!, w);
    }
  }
  pos.needsUpdate = true;
}

/**
 * A snow-capped rock: a sphere pushed out by layered noise, with flattened
 * strata, cracks, lichen on the sides and snow that settles on faces that
 * point up and fills the cracks. Colour carries baked cavity shading.
 */
export function rockGeometry({ seed, detail = 36, scale = [1, 0.8, 1], snow = 0.5, base = "flat", crag = 0.5 }: RockOptions): BufferGeometry {
  const n = simplex3(seed);
  const n2 = simplex3(seed + 101);
  let geo: BufferGeometry = new IcosahedronGeometry(1, detail);
  geo.deleteAttribute("normal");
  geo.deleteAttribute("uv");
  geo = mergeVertices(geo);

  const pos = geo.getAttribute("position") as BufferAttribute;
  const count = pos.count;
  const cavity = new Float32Array(count);
  const p = new Vector3();
  const [sx, sy, sz] = scale;

  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    const broad = fbm(n, p.x * 0.9, p.y * 0.9, p.z * 0.9, 4);
    const crack = ridged(n2, p.x * 2.6, p.y * 2.6, p.z * 2.6, 4);
    const fine = fbm(n, p.x * 7, p.y * 7, p.z * 7, 3);
    // Strata: stone that split along layers, giving shelves for snow to sit on.
    const strata = Math.sin((p.y + broad * 0.35) * 15) * 0.5 + 0.5;
    let d = 1 + broad * 0.42 + (crack - 0.45) * 0.16 * (0.6 + crag) + fine * 0.035 * (0.5 + crag);
    d += (strata - 0.5) * 0.045 * crag;
    // Slab faces: pull towards a few flat planes so the rock reads as stone, not a blob.
    const facet = Math.round(d * 7) / 7;
    d = lerp(d, facet, 0.18 + crag * 0.12);

    let x = p.x * d * sx;
    let y = p.y * d * sy;
    let z = p.z * d * sz;
    if (base === "flat" && y < -0.35 * sy) y = -0.35 * sy + (y + 0.35 * sy) * 0.25;
    if (base === "point" && y < 0) {
      // Taper into a ragged root, like an island torn out of a hillside.
      const t = Math.min(1, -y / sy);
      const taper = lerp(1, 0.12, Math.pow(t, 0.8));
      x *= taper;
      z *= taper;
      y *= 1.6 + fbm(n2, p.x * 3, p.y * 3, p.z * 3, 3) * 0.6;
    }
    pos.setXYZ(i, x, y, z);
    cavity[i] = smoothstep(0.62, 0.95, crack) * 0.7 + smoothstep(0.1, -0.25, fine) * 0.3;
  }
  geo.computeVertexNormals();

  // Snow: settles on upward faces, in cracks, and thicker towards the top.
  const nor = geo.getAttribute("normal") as BufferAttribute;
  const soft = smoothNormals(geo, Math.max(3, Math.round(detail / 7)));
  const snowAmt = new Float32Array(count);
  const normal = new Vector3();
  const lie = new Vector3();
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const top = box.max.y;
  const bottom = box.min.y;
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(pos, i);
    lie.fromArray(soft, i * 3);
    normal.fromBufferAttribute(nor, i);
    const h = (p.y - bottom) / (top - bottom);
    const drift = fbm(n2, p.x * 1.3 + 9, p.y * 1.3, p.z * 1.3, 3);
    // Mostly the broad lie of the face; a little of the true normal keeps the
    // snow line ragged where it meets the stone, the way wind leaves it.
    const up = lie.y * 0.85 + normal.y * 0.15;
    const lift = up + drift * 0.38 + (h - 0.5) * 0.45 + cavity[i]! * 0.08;
    const line = lerp(0.95, -0.2, snow);
    let s = smoothstep(line - 0.05, line + 0.1, lift);
    if (base === "point" && p.y < 0) s *= smoothstep(-0.05 * sy, 0.1 * sy, p.y);
    snowAmt[i] = s;
    // Snow has thickness: it fills the chips and cracks and rounds them off,
    // pushed out along the broad lie so it drapes rather than bristles.
    const depth = s * (0.03 + cavity[i]! * 0.06 + Math.max(0, drift) * 0.05);
    pos.setXYZ(i, p.x + lie.x * depth, p.y + lie.y * depth * 1.4, p.z + lie.z * depth);
  }
  relax(geo, snowAmt, 2);
  geo.computeVertexNormals();

  const colors = new Float32Array(count * 3);
  const c = new Color();
  const tint = new Color();
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(pos, i);
    normal.fromBufferAttribute(nor, i);
    const h = (p.y - bottom) / (top - bottom);
    const tone = fbm(n, p.x * 3.1 + 4, p.y * 3.1, p.z * 3.1, 4) * 0.5 + 0.5;
    c.copy(STONE_DARK).lerp(STONE_MID, tone).lerp(STONE_LIGHT, smoothstep(0.7, 1, tone) * 0.6);
    // Lichen on shaded sides.
    const lichen = smoothstep(0.55, 0.75, fbm(n2, p.x * 5, p.y * 5, p.z * 5, 3) * 0.5 + 0.5) * smoothstep(0.6, 0.1, Math.abs(normal.y));
    c.lerp(LICHEN, lichen * 0.55);
    // Cavity and height shading, baked: cracks and undersides are darker.
    const ao = (1 - cavity[i]! * 0.55) * lerp(0.55, 1, smoothstep(0, 0.7, h)) * lerp(0.7, 1, normal.y * 0.5 + 0.5);
    c.multiplyScalar(ao);
    const s = snowAmt[i]!;
    // Snow edges are packed and bluish; open snow is bright.
    tint.copy(SNOW_SHADE).lerp(SNOW, smoothstep(0.35, 0.9, s) * lerp(0.75, 1, normal.y * 0.5 + 0.5));
    tint.multiplyScalar(lerp(0.86, 1, 1 - cavity[i]! * 0.6));
    c.lerp(tint, s);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  geo.setAttribute("aSnow", new BufferAttribute(snowAmt, 1));
  return geo;
}

/**
 * A soft snow drift: a low, wind-shaped mound, for the foot of rocks and the
 * top of floating islands.
 */
export function driftGeometry(seed: number, radius = 1, height = 0.25, detail = 28): BufferGeometry {
  return rockGeometry({ seed, detail, scale: [radius, height, radius * 0.8], snow: 1, crag: 0, base: "flat" });
}
