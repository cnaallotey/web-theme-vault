import { BufferAttribute, Group, LatheGeometry, Mesh, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry, type Material } from "three";

export type BaubleShape = "round" | "ribbed" | "drop";

/** Shapes are shared between baubles of the same kind. */
const cache = new Map<string, BufferGeometry>();

function body(shape: BaubleShape): BufferGeometry {
  const hit = cache.get(shape);
  if (hit) return hit;
  let g: BufferGeometry;
  if (shape === "drop") {
    // A teardrop finial: round belly, long tapering point.
    const pts: Vector2[] = [];
    const N = 96;
    for (let i = 0; i <= N; i++) {
      const t = i / N; // 0 at the bottom tip, 1 at the neck
      const y = -1.55 + t * 2.45;
      const belly = Math.sin(Math.pow(t, 1.6) * Math.PI) * 0.98; // widest just above the middle
      // The belly narrows into a short neck under the cap.
      pts.push(new Vector2(Math.max(0.0005, t > 0.9 ? Math.max(belly, 0.155) : belly), y));
    }
    g = new LatheGeometry(pts, 64);
  } else {
    g = new SphereGeometry(1, shape === "ribbed" ? 96 : 64, shape === "ribbed" ? 64 : 48);
    if (shape === "ribbed") {
      // Fluted glass: shallow ribs running pole to pole.
      const pos = g.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const ring = Math.sqrt(1 - Math.min(1, y * y));
        const k = 1 + Math.pow(Math.abs(Math.cos(a * 8)), 3) * 0.045 * ring;
        pos.setXYZ(i, x * k, y, z * k);
      }
      g.computeVertexNormals();
    }
  }
  cache.set(shape, g);
  return g;
}

function cap(): BufferGeometry {
  const hit = cache.get("cap");
  if (hit) return hit;
  // A crimped metal collar: ridges round the side, a domed top.
  const pts: Vector2[] = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = t * 0.32;
    const ridge = Math.sin(t * Math.PI * 7) * 0.012;
    const r = (t < 0.85 ? 0.27 + ridge : 0.27 - (t - 0.85) * 1.2) * (1 - t * 0.08);
    pts.push(new Vector2(Math.max(0.0005, r), y));
  }
  pts.push(new Vector2(0.0005, 0.33));
  const g = new LatheGeometry(pts, 48);
  cache.set("cap", g);
  return g;
}

function loop(): BufferGeometry {
  const hit = cache.get("loop");
  if (hit) return hit;
  const g = new TorusGeometry(0.11, 0.018, 12, 40);
  cache.set("loop", g);
  return g;
}

/**
 * A Christmas bauble about two units tall: body, a crimped cap and a wire loop.
 * Its origin is the centre of the body.
 */
export function bauble(shape: BaubleShape, finish: Material, capMat: Material): Group {
  const g = new Group();
  const b = new Mesh(body(shape), finish);
  b.castShadow = true;
  b.receiveShadow = true;
  g.add(b);
  const top = shape === "drop" ? 0.9 : 0.97;
  const c = new Mesh(cap(), capMat);
  c.position.y = top - 0.04;
  c.castShadow = true;
  g.add(c);
  const l = new Mesh(loop(), capMat);
  l.position.y = top + 0.36;
  g.add(l);
  return g;
}
