import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Shape, ShapeGeometry, SphereGeometry, Vector3, type Material } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm, lerp, rng, simplex3, smoothstep } from "./noise";

const NEEDLE_DEEP = new Color("#123024");
const NEEDLE = new Color("#1f4433");
const NEEDLE_TIP = new Color("#3a6248");
const SNOW = new Color("#f3f6f9");
const SNOW_SHADE = new Color("#c9d6e2");
const BARK = new Color("#3b2c22");
const BARK_LIGHT = new Color("#5d4636");

export interface PineOptions {
  seed: number;
  height?: number;
  /** Width at the bottom tier, as a share of height. */
  spread?: number;
  tiers?: number;
  /** How much snow the branches hold, 0 to 1. */
  snow?: number;
  /** Mesh density: segments around each skirt and rings out to the tips. Lower for distant trees. */
  seg?: number;
  rings?: number;
}

/**
 * A fir: stacked skirts of drooping branches, each skirt lobed into separate
 * boughs with needle-coloured stripes, snow resting on the upper boughs and a
 * slightly crooked trunk. Single surface, lit from both sides.
 */
export function pineGeometry({ seed, height = 1, spread = 0.42, tiers = 9, snow = 0.6, seg = 64, rings = 8 }: PineOptions): BufferGeometry {
  const r = rng(seed);
  const n = simplex3(seed + 7);
  const parts: BufferGeometry[] = [];
  const lean = new Vector3(r.range(-0.03, 0.03), 0, r.range(-0.03, 0.03));

  // Trunk: tapered, with bark ridges.
  const trunk = new CylinderGeometry(height * 0.016, height * 0.032, height * 0.34, seg > 40 ? 12 : 6, seg > 40 ? 8 : 2);
  trunk.translate(0, height * 0.12, 0);
  {
    const pos = trunk.getAttribute("position") as BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const ridge = Math.abs(Math.sin(a * 9 + y * 30)) * 0.12 + fbm(n, x * 40, y * 12, z * 40, 2) * 0.1;
      pos.setXYZ(i, x * (1 + ridge * 0.3), y, z * (1 + ridge * 0.3));
      c.copy(BARK).lerp(BARK_LIGHT, ridge * 2.5);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    trunk.setAttribute("color", new BufferAttribute(cols, 3));
    trunk.setAttribute("aSnow", new BufferAttribute(new Float32Array(pos.count), 1));
    trunk.deleteAttribute("uv");
    parts.push(trunk);
  }

  const SEG = seg; // around
  const RINGS = rings; // centre to tip
  const bottomY = height * 0.16;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const tierY = lerp(bottomY, height * 0.9, Math.pow(k, 0.92));
    const tierR = height * spread * Math.pow(1 - k, 0.95) * r.range(0.9, 1.08) + height * 0.025;
    const rise = tierR * r.range(0.55, 0.7); // how tall the skirt is
    const droop = tierR * r.range(0.16, 0.26);
    const lobes = Math.round(lerp(13, 6, k)) + r.int(0, 2);
    const twist = r.range(0, Math.PI * 2);
    const positions: number[] = [];
    const colors: number[] = [];
    const snowAttr: number[] = [];
    const c = new Color();

    for (let j = 0; j <= RINGS; j++) {
      const u = j / RINGS; // 0 centre, 1 tip
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2 + twist;
        // Boughs: lobes stick out, gaps between them pull in.
        const lobe = Math.pow(Math.abs(Math.cos((a * lobes) / 2)), 0.55);
        const ragged = fbm(n, Math.cos(a) * 3 + t * 7, Math.sin(a) * 3, u * 2, 3);
        const reach = lerp(1, 0.62 + lobe * 0.38 + ragged * 0.12, Math.pow(u, 0.7));
        const rad = tierR * u * reach;
        // Needle tufts: tiny ripples along each bough.
        const tuft = Math.sin(a * lobes * 7 + u * 21) * 0.012 * height * u;
        const y = tierY + rise * Math.pow(1 - u, 1.25) - droop * u * u * (0.6 + lobe * 0.6) + tuft;
        const x = Math.cos(a) * rad + lean.x * tierY;
        const z = Math.sin(a) * rad + lean.z * tierY;
        positions.push(x, y, z);

        const stripe = Math.pow(lobe, 1.5);
        c.copy(NEEDLE_DEEP).lerp(NEEDLE, stripe).lerp(NEEDLE_TIP, smoothstep(0.75, 1, u) * lobe * 0.8);
        c.multiplyScalar(lerp(0.65, 1, u) * lerp(0.85, 1.05, ragged * 0.5 + 0.5));
        // Snow lies on the upper side of boughs, away from the trunk and the very tips.
        const lie = smoothstep(0.15, 0.4, u) * smoothstep(1.02, 0.78, u) * smoothstep(0.25, 0.75, lobe);
        const patch = smoothstep(-0.15, 0.3, fbm(n, x * 9 / height, y * 9 / height, z * 9 / height, 3) + (snow - 0.5) * 0.9);
        const s = Math.min(1, lie * patch * lerp(0.7, 1.1, k) * (snow > 0 ? 1 : 0));
        const sc = new Color().copy(SNOW_SHADE).lerp(SNOW, smoothstep(0.3, 0.9, s));
        c.lerp(sc, s);
        colors.push(c.r, c.g, c.b);
        snowAttr.push(s);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < RINGS; j++) {
      for (let i = 0; i < SEG; i++) {
        const a = j * (SEG + 1) + i;
        const b = a + SEG + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new Float32BufferAttribute(colors, 3));
    g.setAttribute("aSnow", new Float32BufferAttribute(snowAttr, 1));
    g.setIndex(index);
    // Snow sits on top: lift snowy vertices a hair so it has thickness.
    g.computeVertexNormals();
    const pos = g.getAttribute("position") as BufferAttribute;
    for (let v = 0; v < pos.count; v++) pos.setY(v, pos.getY(v) + snowAttr[v]! * height * 0.008);
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Many trees from a few shapes, for forests and clusters. */
export function forest(material: Material, variants: BufferGeometry[], spots: { x: number; y: number; z: number; s: number; ry: number }[], seed = 1): Group {
  const r = rng(seed);
  const g = new Group();
  const buckets = variants.map(() => [] as typeof spots);
  for (const s of spots) buckets[r.int(0, variants.length - 1)]!.push(s);
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  buckets.forEach((list, vi) => {
    if (!list.length) return;
    const mesh = new InstancedMesh(variants[vi]!, material, list.length);
    list.forEach((s, i) => {
      q.setFromAxisAngle(up, s.ry);
      m.compose(new Vector3(s.x, s.y, s.z), q, new Vector3(s.s, s.s * r.range(0.92, 1.1), s.s));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}

/** A holly leaf outline: five spiny points a side. */
function leafShape(): Shape {
  const s = new Shape();
  const L = 1;
  const pts: [number, number][] = [];
  const spines = 5;
  for (let i = 0; i <= spines; i++) {
    const t = i / spines;
    const w = Math.sin(t * Math.PI) * 0.34 + 0.02;
    pts.push([t * L, w + (i > 0 && i < spines ? 0.06 : 0)]);
    if (i < spines) pts.push([(t + 0.5 / spines) * L, Math.sin((t + 0.5 / spines) * Math.PI) * 0.24]);
  }
  s.moveTo(0, 0);
  for (const [x, y] of pts) s.lineTo(x, y);
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(pts[i]![0], -pts[i]![1]);
  s.lineTo(0, 0);
  return s;
}

/**
 * A holly sprig: glossy, spiny leaves curled along their midrib and a cluster
 * of berries. Returned as a group sized about one unit across.
 */
export function hollySprig(seed: number, leafMat: Material, berryMat: Material): Group {
  const r = rng(seed);
  const g = new Group();
  const leaf = new ShapeGeometry(leafShape(), 6);
  {
    // Curl: fold along the midrib and arch along the length.
    const pos = leaf.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      pos.setZ(i, Math.abs(y) * 0.55 - Math.sin(x * Math.PI) * 0.08 + (Math.abs(y) > 0.2 ? 0.05 : 0));
    }
    leaf.computeVertexNormals();
  }
  const leaves = r.int(3, 5);
  for (let i = 0; i < leaves; i++) {
    const m = new Mesh(leaf, leafMat);
    const a = (i / leaves) * Math.PI * 2 + r.range(-0.3, 0.3);
    m.scale.setScalar(r.range(0.42, 0.55));
    m.rotation.set(-Math.PI / 2 + r.range(0.15, 0.5), a, 0, "YXZ");
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  const berry = new SphereGeometry(0.055, 24, 16);
  const berries = r.int(3, 6);
  for (let i = 0; i < berries; i++) {
    const b = new Mesh(berry, berryMat);
    const a = r.range(0, Math.PI * 2);
    const d = r.range(0, 0.06);
    b.position.set(Math.cos(a) * d, 0.06 + r.range(0, 0.04), Math.sin(a) * d);
    b.scale.setScalar(r.range(0.85, 1.15));
    b.castShadow = true;
    g.add(b);
  }
  return g;
}
