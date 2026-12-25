// Marigolds for the flower beds: double heads of ruffled petals over feathery leaves. Close by every petal is there, further off each head is two flat stars.
import * as THREE from 'three/webgpu';
import { rng } from './map';
import { instanced, painted, place } from './util';

/** Triangles with a colour at every corner. */
class Shape {
  private p: number[] = []; private c: number[] = []; private n: number[] = [];
  tri(a: number[], b: number[], c: number[], ka: number[], kb = ka, kc = ka) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; const l = (Math.hypot(x, y, z) || 1) * (y < 0 ? -1 : 1);
    // leaned towards the sky: thin petals let the light through and never go black on one side
    x = x / l; y = y / l + 0.9; z = z / l; const m = Math.hypot(x, y, z);
    this.p.push(...a, ...b, ...c); this.c.push(...ka, ...kb, ...kc); for (let i = 0; i < 3; i++) this.n.push(x / m, y / m, z / m);
  }
  build() { const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', this.p], ['normal', this.n], ['color', this.c]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); return g; }
}
const grey = (k: number, warm = 1) => [k, k * warm, k * warm * 0.9];

/** One head, 1 unit in radius, its middle at the origin; white, to be coloured by each plant. */
function head(seed: number, fine: boolean) {
  const s = new Shape(), r = rng(seed);
  // petals of each ring: how many, how long, how wide, how high they start and how much they rise
  const rings = fine ? [[10, 1, 0.5, -0.08, -0.16], [9, 0.88, 0.48, 0.05, 0.1], [8, 0.7, 0.44, 0.16, 0.26], [7, 0.48, 0.38, 0.26, 0.36], [4, 0.24, 0.3, 0.36, 0.34]] : [[6, 1, 0.62, -0.05, -0.05], [4, 0.62, 0.55, 0.12, 0.26]];
  rings.forEach(([n, long, wide, y, up], ring) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + (ring % 2) * 0.5 + (r() - 0.5) * 0.35) / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), L = long * (0.9 + r() * 0.2), W = wide * (0.88 + r() * 0.24), lift = up + (r() - 0.5) * 0.12;
      const at = (t: number, w: number, h: number) => [c * t * L - q * w * W, y + lift * t + h, q * t * L + c * w * W];
      const deep = grey(0.34, 0.6), mid = grey(0.8 - ring * 0.03, 0.9), tip = grey(1.05), root = at(0.08, 0, 0);
      if (!fine) { s.tri(root, at(0.9, 0.5, 0), at(0.9, -0.5, 0), deep, tip, tip); continue; }
      const wave = () => (r() - 0.5) * 0.12, m0 = at(0.62, -0.5, 0.05), m1 = at(0.62, 0.5, 0.05), mm = at(0.6, 0, -0.03), t0 = at(0.95, -0.34, wave()), t1 = at(1, 0, wave() + 0.03), t2 = at(0.95, 0.34, wave());
      s.tri(root, mm, m0, deep, mid, mid); s.tri(root, m1, mm, deep, mid, mid); s.tri(m0, mm, t0, mid, mid, tip); s.tri(mm, t1, t0, mid, tip, tip); s.tri(mm, t2, t1, mid, tip, tip); s.tri(mm, m1, t2, mid, mid, tip);
    }
  });
  return s.build();
}
/** Leaves of one plant, in metres, growing from the ground at the origin, and the stem up to the head. */
function green(seed: number, fine: boolean, high: number) {
  const s = new Shape(), r = rng(seed), dark = [0.022, 0.06, 0.012], mid = [0.055, 0.135, 0.026], pale = [0.1, 0.2, 0.045], n = fine ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const a = ((i + r() * 0.6) / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), L = 0.1 + r() * 0.045, up = 0.05 + r() * 0.06;
    const rib = (t: number, w = 0, along = 0): number[] => { const d = t * L + along; return [c * d - q * w, up * Math.sin(t * 2.1) + 0.02, q * d + c * w]; };
    if (!fine) { s.tri(rib(0.05), rib(0.65, 0.05), rib(0.65, -0.05), dark, mid, mid); s.tri(rib(0.65, -0.05), rib(0.65, 0.05), rib(1.1), mid, mid, pale); continue; }
    s.tri(rib(0, 0.002), rib(0, -0.002), rib(1), dark, dark, mid);
    // narrow leaflets in pairs along the rib, one at the end
    for (const t of [0.35, 0.55, 0.75]) for (const k of [-1, 1]) { const w = 0.042 * (1.15 - t * 0.5) * k; s.tri(rib(t), rib(t, w * 0.55, 0.004), rib(t, w, 0.026), dark, mid, pale); s.tri(rib(t), rib(t, w, 0.026), rib(t, w * 0.4, 0.024), dark, pale, mid); }
    s.tri(rib(0.88), rib(1.02, 0.009), rib(1.02, -0.009), mid); s.tri(rib(1.02, -0.009), rib(1.02, 0.009), rib(1.3), mid, mid, pale);
  }
  if (fine) for (let i = 0; i < 3; i++) {
    // stem and the green cup under the petals
    const f = (k: number, w: number, y: number) => { const a = (k / 3) * Math.PI * 2; return [Math.cos(a) * w, y, Math.sin(a) * w]; };
    s.tri(f(i, 0.004, 0), f(i + 1, 0.004, 0), f(i, 0.004, high - 0.03), dark, dark, mid); s.tri(f(i + 1, 0.004, 0), f(i + 1, 0.004, high - 0.03), f(i, 0.004, high - 0.03), dark, mid, mid);
    s.tri(f(i, 0.005, high - 0.035), f(i + 1, 0.005, high - 0.035), f(i, 0.018, high), dark, dark, mid); s.tri(f(i + 1, 0.005, high - 0.035), f(i + 1, 0.018, high), f(i, 0.018, high), dark, mid, mid);
  }
  return s.build();
}

export interface Plant { x: number; y: number; z: number; color: number }
const HIGH = 0.115, NEAR = 15;
/** Sets the plants out in squares of a few metres, each of which is drawn in detail only from close by. */
export function plantFlowers(scene: THREE.Scene, plants: Plant[]) {
  const mat = painted(0.72, 0, THREE.DoubleSide), heads = [head(1, true), head(2, true)], leaves = green(3, true, HIGH), star = head(4, false), tuft = green(5, false, HIGH), squares = new Map<string, Plant[]>(), r = rng(515);
  for (const p of plants) { const k = `${Math.floor(p.x / 4)} ${Math.floor(p.z / 4)}`; squares.set(k, [...(squares.get(k) ?? []), p]); }
  for (const list of squares.values()) {
    const cx = list.reduce((a, p) => a + p.x, 0) / list.length, cz = list.reduce((a, p) => a + p.z, 0) / list.length, body: THREE.Matrix4[] = [], tops: THREE.Matrix4[][] = [[], []], tint: THREE.Color[][] = [[], []];
    for (const p of list) {
      const x = p.x - cx, z = p.z - cz, k = 0.85 + r() * 0.4, yaw = r() * 6.28;
      body.push(place(x, p.y, z, yaw, k));
      // the main head, often a smaller one lower at its side
      for (let i = 0; i < (r() < 0.55 ? 2 : 1); i++) {
        const a = r() * 6.28, d = i ? 0.06 + r() * 0.025 : 0, size = (i ? 0.033 : 0.048) + r() * 0.012, which = r() < 0.5 ? 0 : 1, tip = 0.12 + r() * 0.3;
        tops[which].push(place(x + Math.cos(a) * d, p.y + HIGH * k - (i ? 0.03 : 0), z + Math.sin(a) * d, yaw + i).multiply(new THREE.Matrix4().makeRotationX(tip)).scale(new THREE.Vector3(size, size, size)));
        tint[which].push(new THREE.Color(p.color).multiplyScalar(0.82 + r() * 0.34));
      }
    }
    const lod = new THREE.LOD(), close = new THREE.Group(), away = new THREE.Group();
    close.add(instanced(leaves, mat, body, false)); heads.forEach((g, i) => { if (tops[i].length) close.add(instanced(g, mat, tops[i], false, tint[i])); });
    away.add(instanced(tuft, mat, body, false), instanced(star, mat, tops.flat(), false, tint.flat()));
    // the land lifts them in the shader, which the bounds do not know
    for (const g of [close, away]) for (const m of g.children as THREE.InstancedMesh[]) m.boundingSphere!.radius += 3;
    lod.position.set(cx, 0, cz); lod.addLevel(close, 0); lod.addLevel(away, NEAR, 0.08); scene.add(lod);
  }
}
