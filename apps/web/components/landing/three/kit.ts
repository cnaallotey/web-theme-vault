import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { bauble, type BaubleShape } from "./baubles";
import { hollySprig, pineGeometry, type PineOptions } from "./flora";
import { baubleMaterials, bulbMaterial, hollyMaterials, surfaceMaterial, type BaubleFinish } from "./materials";
import { rockGeometry, type RockOptions } from "./rocks";

/** Everything a winter scene is built from, made once per canvas. */
export function makeKit() {
  return {
    stone: surfaceMaterial({ glint: 0.955 }),
    needles: surfaceMaterial({ wind: 0.01, underside: "#0a1912", roughness: 0.86, glint: 0.97 }),
    baubles: baubleMaterials(),
    holly: hollyMaterials(),
    bulb: bulbMaterial(),
    wire: new MeshStandardMaterial({ color: "#1b2420", roughness: 0.6, metalness: 0.2 }),
  };
}
export type Kit = ReturnType<typeof makeKit>;

/** A cluster of objects on snowy rocks; things are planted onto whatever is below them. */
export class Cluster {
  readonly group = new Group();
  private readonly ground: Mesh[] = [];
  private readonly ray = new Raycaster();
  readonly spinners: Object3D[] = [];
  private readonly kit: Kit;

  constructor(kit: Kit) {
    this.kit = kit;
  }

  rock(opts: RockOptions, at: [number, number, number], rotY = 0): Mesh {
    const m = new Mesh(rockGeometry(opts), this.kit.stone);
    m.position.set(...at);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    this.ground.push(m);
    this.group.updateMatrixWorld(true);
    return m;
  }

  /** The height of the surface under (x, z), in cluster space. */
  surface(x: number, z: number): { y: number; normal: Vector3 } | null {
    this.group.updateMatrixWorld(true);
    const origin = this.group.localToWorld(new Vector3(x, 60, z));
    this.ray.set(origin, new Vector3(0, -1, 0).transformDirection(this.group.matrixWorld));
    const hit = this.ray.intersectObjects(this.ground, false)[0];
    if (!hit) return null;
    const local = this.group.worldToLocal(hit.point.clone());
    const normal = hit.face?.normal.clone() ?? new Vector3(0, 1, 0);
    return { y: local.y, normal };
  }

  pine(opts: PineOptions, x: number, z: number, sink = 0.04): { mesh: Mesh; geometry: BufferGeometry; base: Vector3 } {
    const g = pineGeometry(opts);
    const m = new Mesh(g, this.kit.needles);
    const s = this.surface(x, z);
    const h = opts.height ?? 1;
    m.position.set(x, (s?.y ?? 0) - h * sink, z);
    m.rotation.y = (opts.seed * 1.7) % (Math.PI * 2);
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    return { mesh: m, geometry: g, base: m.position.clone() };
  }

  /** A bauble resting in the snow, sunk a little and tipped. */
  bauble(shape: BaubleShape, finish: BaubleFinish, radius: number, x: number, z: number, tilt = 0.25): Group {
    const b = bauble(shape, this.kit.baubles[finish], this.kit.baubles.cap);
    b.scale.setScalar(radius);
    const s = this.surface(x, z);
    b.position.set(x, (s?.y ?? 0) + radius * 0.78, z);
    b.rotation.set(tilt, (x * 3.1 + z) % 6.28, tilt * 0.6);
    this.group.add(b);
    return b;
  }

  /** A bauble hanging from a branch on a fine thread; it turns slowly. */
  hang(shape: BaubleShape, finish: BaubleFinish, radius: number, from: Vector3, drop: number): Group {
    const holder = new Group();
    holder.position.copy(from);
    const thread = new Mesh(new CylinderGeometry(0.004, 0.004, drop, 6), this.kit.wire);
    thread.position.y = -drop / 2;
    holder.add(thread);
    const b = bauble(shape, this.kit.baubles[finish], this.kit.baubles.cap);
    b.scale.setScalar(radius);
    b.position.y = -drop - radius * (shape === "drop" ? 1.25 : 1.33);
    holder.add(b);
    this.group.add(holder);
    this.spinners.push(holder);
    return holder;
  }

  holly(seed: number, x: number, z: number, scale = 0.6, rotY = 0): Group {
    const g = hollySprig(seed, this.kit.holly.leaf, this.kit.holly.berry);
    const s = this.surface(x, z);
    g.position.set(x, (s?.y ?? 0) + 0.02, z);
    g.scale.setScalar(scale);
    g.rotation.y = rotY;
    this.group.add(g);
    return g;
  }

  /** Fairy lights spiralling round a planted pine, with their wire. */
  lights(tree: { base: Vector3; mesh: Mesh }, height: number, spread: number, turns = 4.5, count = 70) {
    const pts: Vector3[] = [];
    const bulbs: Vector3[] = [];
    const steps = 240;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = height * (0.2 + t * 0.66);
      const r = height * spread * (1 - (y / height - 0.12) / 0.86) * 1.02 + height * 0.02;
      const a = t * turns * Math.PI * 2 + tree.mesh.rotation.y;
      const sag = Math.abs(Math.sin(a * 2)) * height * 0.012;
      pts.push(new Vector3(Math.cos(a) * r, y - sag, Math.sin(a) * r).add(tree.base));
    }
    const curve = new CatmullRomCurve3(pts);
    const wire = new Mesh(new TubeGeometry(curve, 600, height * 0.0025, 5, false), this.kit.wire);
    this.group.add(wire);
    for (let i = 0; i < count; i++) bulbs.push(curve.getPointAt((i + 0.5) / count));
    const mesh = new InstancedMesh(new SphereGeometry(height * 0.011, 12, 8), this.kit.bulb, count);
    const m = new Matrix4();
    bulbs.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y - height * 0.008, p.z)));
    this.group.add(mesh);
  }

  /** Slow turning of hanging and resting baubles, so their reflections move. */
  tick(t: number) {
    this.spinners.forEach((s, i) => {
      s.rotation.y = Math.sin(t * 0.35 + i * 1.7) * 0.9;
      s.rotation.z = Math.sin(t * 0.8 + i) * 0.035;
    });
  }
}
