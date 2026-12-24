import * as THREE from 'three/webgpu';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { town, inPlay, along, isCarRoad, lineDist, segDist, rng } from './map';
import { box, cyl, merge, paint, painted } from './util';
import type { Collision } from './collision';

/** One cross-section of the body: position along the car, floor, half width, belt line, roof line, roof half width. */
type Station = [z: number, low: number, hw: number, belt: number, roof: number, rw: number];
interface Shape { name: string; stations: Station[]; glassFrom: number; glassTo: number; pillars: number[]; wheel: number; axles: [number, number]; half: number; hw: number }

const SEDAN: Shape = {
  name: 'седан', half: 2.25, hw: 0.88, wheel: 0.32, axles: [-1.32, 1.38], glassFrom: -0.95, glassTo: 0.42, pillars: [-0.25],
  stations: [[-2.25, 0.42, 0.74, 0.84, 0.87, 0.66], [-2.12, 0.27, 0.84, 0.95, 0.98, 0.72], [-1.62, 0.22, 0.88, 0.98, 1.01, 0.76], [-0.95, 0.2, 0.88, 0.97, 1.4, 0.6], [-0.25, 0.2, 0.88, 0.95, 1.46, 0.62], [0.42, 0.2, 0.88, 0.94, 1.41, 0.6], [1.12, 0.22, 0.88, 0.92, 0.95, 0.76], [1.9, 0.24, 0.86, 0.82, 0.86, 0.72], [2.18, 0.3, 0.79, 0.68, 0.72, 0.62], [2.25, 0.42, 0.7, 0.6, 0.62, 0.56]],
};
const HATCH: Shape = {
  name: 'хэтчбек', half: 2.02, hw: 0.87, wheel: 0.31, axles: [-1.2, 1.28], glassFrom: -1.45, glassTo: 0.4, pillars: [-0.92, -0.2],
  stations: [[-2.02, 0.42, 0.74, 0.9, 0.93, 0.66], [-1.92, 0.27, 0.84, 0.98, 1.06, 0.7], [-1.45, 0.2, 0.87, 0.98, 1.44, 0.58], [-0.2, 0.2, 0.87, 0.95, 1.5, 0.62], [0.4, 0.2, 0.87, 0.94, 1.44, 0.6], [1.12, 0.22, 0.87, 0.93, 0.96, 0.75], [1.72, 0.24, 0.85, 0.84, 0.87, 0.7], [1.96, 0.3, 0.78, 0.7, 0.74, 0.62], [2.02, 0.42, 0.7, 0.62, 0.64, 0.56]],
};
const SUV: Shape = {
  name: 'внедорожник', half: 2.3, hw: 0.94, wheel: 0.38, axles: [-1.38, 1.4], glassFrom: -1.95, glassTo: 0.4, pillars: [-1.05, -0.2],
  stations: [[-2.3, 0.5, 0.82, 1.02, 1.08, 0.72], [-2.22, 0.36, 0.91, 1.1, 1.18, 0.74], [-1.95, 0.32, 0.94, 1.12, 1.7, 0.66], [-0.2, 0.3, 0.94, 1.09, 1.77, 0.68], [0.4, 0.3, 0.94, 1.08, 1.7, 0.66], [1.05, 0.32, 0.94, 1.07, 1.11, 0.82], [1.95, 0.34, 0.92, 0.98, 1.02, 0.78], [2.24, 0.42, 0.85, 0.84, 0.88, 0.7], [2.3, 0.52, 0.76, 0.74, 0.76, 0.64]],
};
const VAN: Shape = {
  name: 'фургон', half: 2.75, hw: 1.0, wheel: 0.36, axles: [-1.75, 1.75], glassFrom: 0.75, glassTo: 1.55, pillars: [],
  stations: [[-2.75, 0.45, 0.95, 1.2, 2.3, 0.84], [-2.7, 0.35, 1.0, 1.22, 2.42, 0.88], [0.75, 0.32, 1.0, 1.22, 2.42, 0.88], [1.55, 0.32, 1.0, 1.16, 2.2, 0.82], [2.15, 0.34, 0.99, 1.08, 1.14, 0.86], [2.62, 0.4, 0.94, 0.9, 0.95, 0.78], [2.75, 0.52, 0.84, 0.74, 0.76, 0.68]],
};
const SHAPES = [SEDAN, HATCH, SUV, VAN];

/** Body outline from sill to roof centre, right half. Quads between points 5-6 are side glass, 8-10 the screens. */
function section(sh: Shape, s: Station) {
  const [z, low, hw, belt, roof, rw] = s, h = belt - low;
  let arch = 0;
  for (const a of sh.axles) {
    const R = sh.wheel + ARCH, d = Math.abs(z - a);
    if (d <= R) arch = Math.max(arch, sh.wheel + Math.sqrt(Math.max(0, R * R - d * d)));
  }
  const bx = hw * 0.955, ex = rw, ey = roof - 0.05, mix = (t: number): [number, number] => [bx + (ex - bx) * t, belt + (ey - belt) * t];
  const half: [number, number][] = [[hw * 0.86, low], [hw * 0.975, low + 0.05], [hw * 0.995, low + h * 0.36], [hw, low + h * 0.7], [bx, belt], mix(0.08), mix(0.9), [ex, ey], [rw * 0.93, roof - 0.014], [rw * 0.55, roof + 0.012], [0, roof + 0.025]];
  for (let i = 0; i < 4; i++) half[i][1] = Math.max(half[i][1], arch);
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])].map(([x, y]) => [x, y, z]);
}
const ARCH = 0.055;

/** Monotone cubic through the hand-placed stations: smooth curves without bulges. */
function smooth(st: Station[]) {
  const n = st.length, slope = (i: number, k: number) => (st[i + 1][k] - st[i][k]) / (st[i + 1][0] - st[i][0]);
  const tan = st.map((_, i) => st[0].map((__, k) => {
    if (i === 0) return slope(0, k);
    if (i === n - 1) return slope(n - 2, k);
    const a = slope(i - 1, k), b = slope(i, k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  return (z: number): Station => {
    let i = 0;
    while (i < n - 2 && st[i + 1][0] < z) i++;
    const h = st[i + 1][0] - st[i][0], t = Math.max(0, Math.min(1, (z - st[i][0]) / h)), t2 = t * t, t3 = t2 * t;
    return st[i].map((v, k) => (k === 0 ? z : (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * tan[i][k] + (3 * t2 - 2 * t3) * st[i + 1][k] + (t3 - t2) * h * tan[i + 1][k])) as Station;
  };
}

function carGeo(sh: Shape, fine: boolean) {
  const src = [...sh.stations].sort((a, b) => a[0] - b[0]).map((q) => [...q] as Station);
  // full-width bumpers with rounded corners
  for (const [i, w, lift] of [[0, 0.91, 0.03], [1, 0.975, 0], [src.length - 1, 0.89, 0.03], [src.length - 2, 0.965, 0]] as const) {
    const q = src[i]; q[2] = Math.max(q[2], sh.hw * w); q[5] = Math.max(q[5], q[2] * 0.84); q[1] = Math.min(q[1], sh.stations[3][1] + 0.05 + lift);
  }
  const at = smooth(src), H = sh.half;
  // sloping stretches of the roof line are the front and rear screens
  const screens: [number, number][] = [];
  for (let i = 0; i + 1 < src.length; i++) if (Math.abs(src[i][4] - src[i + 1][4]) > 0.28) screens.push([src[i][0] + 0.05, src[i + 1][0] - 0.05]);
  const cuts = sh.pillars.flatMap((p) => [p - 0.04, p + 0.04]), lampF = H - 0.34, lampR = -H + 0.2;
  const zs = [...src.map((s) => s[0]), ...screens.flat(), ...cuts, sh.glassFrom + 0.06, sh.glassTo - 0.02, lampF, lampR, H - 0.05];
  for (const a of sh.axles) {
    const R = sh.wheel + ARCH;
    const n = fine ? 14 : 5;
    for (let i = 0; i <= n; i++) zs.push(a - R * Math.cos((i / n) * Math.PI));
    zs.push(a - R - 0.004, a + R + 0.004);
  }
  for (let z = -H; z < H; z += fine ? 0.09 : 0.6) zs.push(z);
  const list = zs.sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1] > 0.0015);
  const rings = list.map((z) => section(sh, at(z))), M = rings[0].length;
  const body: number[] = [], glass: number[] = [], head: number[] = [], tail: number[] = [], under: number[] = [], lines: number[] = [];
  const quad = (o: number[], a: number[], b: number[], c: number[], d: number[]) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < rings.length; i++) {
    const z = (list[i] + list[i + 1]) / 2, screen = screens.some(([a, b]) => z > a && z < b);
    const side = z > sh.glassFrom + 0.06 && z < sh.glassTo - 0.02 && !sh.pillars.some((p) => Math.abs(z - p) < 0.04);
    for (let k = 0; k + 1 < M; k++) {
      const m = k < 10 ? k : M - 2 - k; // same index on both halves
      const out = (m === 5 && side) || (m >= 8 && screen) ? glass : m === 3 && z > lampF ? head : m === 3 && z < lampR ? tail : m === 0 ? under : body;
      quad(out, rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
    }
    quad(under, rings[i][M - 1], rings[i][0], rings[i + 1][0], rings[i + 1][M - 1]);
  }
  for (const [r, flip] of [[rings[0], true], [rings.at(-1)!, false]] as const)
    for (let k = 1; k + 1 < M; k++) body.push(...(flip ? [...r[0], ...r[k + 1], ...r[k]] : [...r[0], ...r[k], ...r[k + 1]]));
  // door gaps follow the curve of the side, bonnet and boot gaps run across
  const doors = sh.pillars.length ? [sh.glassTo + 0.38, ...sh.pillars.filter((p) => p > sh.axles[0] + 0.6), sh.axles[0] + sh.wheel + 0.2] : [0.72, 1.62];
  for (const z of doors) {
    const a = section(sh, at(z - 0.006)), b = section(sh, at(z + 0.006));
    for (const s of [0, 1]) for (let k = 1; k < 4; k++) {
      const i = s ? M - 1 - k : k, j = s ? i - 1 : i + 1, o = (p: number[]) => [p[0] * 1.004, p[1], p[2]];
      quad(lines, o(a[i]), o(a[j]), o(b[j]), o(b[i]));
    }
  }
  const mk = (p: number[], crease: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return toCreasedNormals(mergeVertices(g, 1e-4), crease);
  };
  const trim = [paint(mk(head, 0.6), 0xc9d3dc), paint(mk(tail, 0.6), 0xa80a0d), paint(mk(under, 0.6), 0x101011), paint(mk(lines, 0.6), 0x0c0c0d), ...details(sh, at)];
  return { body: mk(body, 0.5), glass: mk(glass, 0.5), trim: merge(trim) };
}

function details(sh: Shape, at: (z: number) => Station) {
  const H = sh.half, w = sh.hw, g: THREE.BufferGeometry[] = [], F = at(H), R = at(-H);
  const front = (F[1] + F[3]) / 2, back = (R[1] + R[3]) / 2, gw = F[2];
  // inner structure hides daylight between the wheel arches
  g.push(box(w * 1.34, 0.46, H * 2 - 0.5, 0, sh.wheel + 0.13, 0, 0x0b0b0c));
  g.push(box(gw * 1.15, 0.1, 0.03, 0, F[3] - 0.05, H + 0.005, 0x0f1011), box(gw * 1.15, 0.012, 0.04, 0, F[3] - 0.05, H + 0.01, 0xb9bec2), box(0.1, 0.07, 0.03, 0, F[3] - 0.045, H + 0.02, 0xd5d9dc));
  g.push(box(gw * 1.5, 0.09, 0.05, 0, F[1] - 0.02, H - 0.02, 0x141516), box(R[2] * 1.6, 0.12, 0.05, 0, R[1] - 0.02, -H + 0.02, 0x141516));
  g.push(box(0.52, 0.11, 0.015, 0, front - 0.03, H + 0.02, 0xeceae4), box(0.52, 0.11, 0.015, 0, back + 0.02, -H - 0.01, 0xeceae4));
  for (const s of [-1, 1]) {
    const mz = sh.glassTo + 0.12, my = at(mz)[3] + 0.09;
    g.push(box(0.19, 0.12, 0.08, s * (w + 0.1), my, mz, 0x1b1c1e), box(0.12, 0.03, 0.04, s * (w - 0.01), my - 0.05, mz, 0x1b1c1e), box(0.16, 0.095, 0.006, s * (w + 0.1), my, mz - 0.043, 0x9fb2bf));
    for (const p of sh.pillars.length ? [sh.pillars.at(-1)! + 0.16, sh.axles[0] + sh.wheel + 0.38] : [0.95]) g.push(box(0.025, 0.028, 0.17, s * (w + 0.008), at(p)[3] - 0.11, p, 0x2a2c2f));
    g.push(cyl(0.03, 0.03, 0.12, s * w * 0.55, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(0, R[1] - 0.05, -H + 0.02));
  }
  return g;
}

/** Unit-radius wheel, axle along x: rounded tyre, rim lip and five split spokes. */
function wheelGeo(fine: boolean) {
  if (!fine) return merge([paint(new THREE.CylinderGeometry(1, 1, 0.62, 12).rotateZ(Math.PI / 2), 0x151516), paint(new THREE.CylinderGeometry(0.62, 0.62, 0.66, 10).rotateZ(Math.PI / 2), 0x8d9296)]);
  const lathe = (p: [number, number][], c: number, seg = 32) => paint(new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(Math.PI / 2), c);
  const g = [lathe([[0.66, -0.3], [0.9, -0.32], [0.98, -0.25], [1, -0.12], [1, 0.12], [0.98, 0.25], [0.9, 0.32], [0.66, 0.3]], 0x151516),
    lathe([[0.7, -0.29], [0.66, -0.31], [0.62, -0.26], [0.6, 0], [0.62, 0.26], [0.66, 0.31], [0.7, 0.29]], 0xb4b9bd), lathe([[0, 0.02], [0.61, 0.02]], 0x1b1c1e), lathe([[0, -0.02], [0.61, -0.02]], 0x1b1c1e)];
  for (const s of [-1, 1]) {
    g.push(cyl(0.13, 0.11, 0.1, 0, 0, 0, 0x9ba1a5, 14).rotateZ(Math.PI / 2).translate(s * 0.22, 0, 0));
    for (let i = 0; i < 5; i++) for (const o of [-0.13, 0.13]) g.push(box(0.07, 0.56, 0.085, s * 0.21, 0.36, 0, 0x9ba1a5).rotateX((i * Math.PI * 2) / 5 + o));
  }
  return merge(g);
}

export interface Car {
  shape: Shape; type: number;
  x: number; z: number; yaw: number; vx: number; vz: number;
  steer: number; roll: number; lean: number; dirty: boolean;
  color: THREE.Color; frame: THREE.Matrix4; wheels: THREE.Matrix4[];
}
export interface Drive { throttle: number; steer: number; handbrake: boolean }

const COLORS = [0xf2f2f0, 0xf2f2f0, 0xe6e7e8, 0x15161a, 0x15161a, 0x2a2d31, 0x83888d, 0xa9adb1, 0x5c6166, 0x142a52, 0x1f4f94, 0x6e1218, 0x8f8676, 0x20402f, 0xf0b400];
const CIRCLES = [-0.68, 0, 0.68];

export class Cars {
  list: Car[] = [];
  /** Meshes per detail level (0 close, 1 far), then per car type. */
  private parts: { body: THREE.InstancedMesh; glass: THREE.InstancedMesh; trim: THREE.InstancedMesh }[][] = [[], []];
  private wheels: THREE.InstancedMesh[] = [];
  private seen = { x: 1e9, z: 0 };

  constructor(scene: THREE.Scene, private col: Collision, spawn: { x: number; z: number; yaw: number }) {
    this.park(spawn);
    const paintMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.42, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    const glassMat = new THREE.MeshStandardNodeMaterial({ color: 0x39444c, roughness: 0.03, metalness: 0.6, side: THREE.DoubleSide });
    const trimMat = painted(); trimMat.roughness = 0.35; trimMat.side = THREE.DoubleSide;
    for (const [m, k] of [[paintMat, 0.3], [glassMat, 0.6]] as const) { m.envMap = scene.environment; m.envMapIntensity = k; }
    const r = rng(21);
    for (const c of this.list) c.color.setHex(c === this.list[0] ? 0x1f4f94 : c.type === 3 ? 0xeeeeec : COLORS[(r() * COLORS.length) | 0]);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) => {
      const mesh = new THREE.InstancedMesh(g, m, Math.max(1, n));
      mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    for (const lod of [0, 1]) {
      SHAPES.forEach((s, t) => {
        const g = carGeo(s, lod === 0), n = this.list.filter((c) => c.type === t).length, body = add(g.body, paintMat, n, true);
        body.setColorAt(0, new THREE.Color());
        this.parts[lod].push({ body, glass: add(g.glass, glassMat, n, true), trim: add(g.trim, trimMat, n, lod === 0) });
      });
      this.wheels.push(add(wheelGeo(lod === 0), trimMat, this.list.length * 4, lod === 0));
    }
  }

  private park(spawn: { x: number; z: number; yaw: number }) {
    const r = rng(77);
    const add = (x: number, z: number, yaw: number, type: number) => this.list.push({ shape: SHAPES[type], type, x, z, yaw, vx: 0, vz: 0, steer: 0, roll: 0, lean: 0, dirty: true, color: new THREE.Color(), frame: new THREE.Matrix4(), wheels: [0, 1, 2, 3].map(() => new THREE.Matrix4()) });
    add(spawn.x, spawn.z, spawn.yaw, 0);
    for (const road of town.roads) {
      if (road.kind !== 'service') continue;
      const side = r() < 0.5 ? 1 : -1;
      along(road.pts, 6.1, 4, (x, z, dx, dz) => {
        if (r() < 0.3) return;
        const o = side * (road.width / 2 - 0.95), X = x - dz * o, Z = z + dx * o;
        if (!inPlay(X, Z, 10)) return;
        // keep junctions, entrances and walls clear
        if (town.roads.some((q) => q !== road && !q.tunnel && lineDist(X, Z, q.pts) < (isCarRoad(q) ? q.width / 2 + 4 : 2.4))) return;
        if (town.buildings.some((b) => lineDist(X, Z, [...b.outer, b.outer[0]]) < 1.6)) return;
        if (this.list.some((c) => Math.hypot(c.x - X, c.z - Z) < 5.6)) return;
        if (Math.hypot(X - spawn.x, Z - spawn.z) < 15) return; // room to pull out
        const t = r();
        add(X, Z, Math.atan2(dx, dz) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.05, t < 0.42 ? 0 : t < 0.66 ? 1 : t < 0.92 ? 2 : 3);
      });
    }
  }

  nearest(x: number, z: number, max: number) {
    let best: Car | null = null, d = max;
    for (const c of this.list) {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), l = c.shape.half * 0.7;
      const e = segDist(x, z, [c.x - s * l, c.z - k * l], [c.x + s * l, c.z + k * l]);
      if (e < d) { d = e; best = c; }
    }
    return best;
  }

  /** Keeps a walking person out of car bodies. */
  pushOut(x: number, z: number, r: number, y: number): [number, number] {
    for (const c of this.list) {
      if (y > c.shape.stations[3][4] || Math.abs(c.x - x) > 4 || Math.abs(c.z - z) > 4) continue;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z;
      const u = dx * k - dz * s, v = dx * s + dz * k, hx = c.shape.hw + r, hz = c.shape.half + r;
      if (Math.abs(u) >= hx || Math.abs(v) >= hz) continue;
      if (hx - Math.abs(u) < hz - Math.abs(v)) { const n = Math.sign(u) * hx; x = c.x + n * k + v * s; z = c.z - n * s + v * k; }
      else { const n = Math.sign(v) * hz; x = c.x + u * k + n * s; z = c.z - u * s + n * k; }
    }
    return [x, z];
  }

  speed(c: Car) { return c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw); }

  step(active: Car | null, d: Drive, dt: number, offroad: (x: number, z: number) => boolean) {
    for (const c of this.list) {
      if (c !== active && Math.abs(c.vx) + Math.abs(c.vz) < 0.02) continue;
      const mine = c === active, s = Math.sin(c.yaw), k = Math.cos(c.yaw);
      let f = c.vx * s + c.vz * k, l = c.vx * k - c.vz * s;
      const grass = offroad(c.x, c.z), wb = c.shape.axles[1] - c.shape.axles[0];
      if (mine) {
        const limit = grass ? 9 : c.type === 3 ? 27 : 36, th = d.throttle;
        if (th * f < -0.1) f += Math.sign(th) * 11 * dt; // braking
        else if (th > 0) f += 5.6 * Math.max(0, 1 - f / limit) * dt;
        else if (th < 0) f -= 3.5 * Math.max(0, 1 + f / 8) * dt;
        const maxSteer = 0.58 / (1 + Math.abs(f) * 0.075);
        c.steer += (d.steer * maxSteer - c.steer) * Math.min(1, dt * 7);
      }
      const drag = 0.25 + Math.abs(f) * 0.012 + (grass ? 1.6 : 0) + (mine ? 0 : 5);
      f -= Math.sign(f) * Math.min(Math.abs(f), drag * dt);
      if (mine && d.handbrake) f -= Math.sign(f) * Math.min(Math.abs(f), 5.5 * dt);
      l *= Math.exp(-(mine && d.handbrake ? 1.7 : grass ? 4.5 : 9) * dt);
      const turn = (f / wb) * Math.tan(c.steer) * (mine && d.handbrake ? 1.5 : 1);
      c.yaw += turn * dt;
      c.lean += (-turn * f * 0.006 - c.lean) * Math.min(1, dt * 6);
      c.vx = f * s + l * k; c.vz = f * k - l * s;
      c.x += c.vx * dt; c.z += c.vz * dt;
      c.roll += (f * dt) / c.shape.wheel;
      this.collide(c);
      c.dirty = true;
    }
  }

  private collide(c: Car) {
    const r = c.shape.hw * 0.96;
    for (const o of CIRCLES) {
      const off = o * c.shape.half, s = Math.sin(c.yaw) * off, k = Math.cos(c.yaw) * off;
      const bump = (nx: number, nz: number, px: number, pz: number, share: number) => {
        c.x += px * share; c.z += pz * share;
        const vn = c.vx * nx + c.vz * nz;
        if (vn < 0) { c.vx -= vn * 1.2 * nx * share; c.vz -= vn * 1.2 * nz * share; }
        c.yaw += (k * nx - s * nz) * Math.min(0.02, Math.hypot(px, pz) * 0.12);
        return vn;
      };
      const h = this.col.resolve(c.x + s, c.z + k, r);
      if (h.hit) bump(h.nx, h.nz, h.x - c.x - s, h.z - c.z - k, 1);
      for (const q of this.list) {
        if (q === c || Math.abs(q.x - c.x) > 6 || Math.abs(q.z - c.z) > 6) continue;
        for (const o2 of CIRCLES) {
          const qx = q.x + Math.sin(q.yaw) * o2 * q.shape.half, qz = q.z + Math.cos(q.yaw) * o2 * q.shape.half;
          const dx = c.x + s - qx, dz = c.z + k - qz, dist = Math.hypot(dx, dz), min = r + q.shape.hw * 0.96;
          if (dist >= min || dist < 1e-4) continue;
          const nx = dx / dist, nz = dz / dist, vn = bump(nx, nz, nx * (min - dist), nz * (min - dist), 0.65);
          if (vn < -0.5) { q.vx += vn * nx * 0.55; q.vz += vn * nz * 0.55; }
        }
      }
    }
  }

  private m = new THREE.Matrix4(); private w = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private p = new THREE.Vector3(); private sc = new THREE.Vector3(1, 1, 1);
  /** Uploads car transforms, choosing the detail level by distance from the viewer. */
  sync(x: number, z: number) {
    let any = Math.hypot(x - this.seen.x, z - this.seen.z) > 4;
    for (const c of this.list) {
      if (!c.dirty) continue;
      c.dirty = false; any = true;
      c.frame.compose(this.p.set(c.x, 0, c.z), this.q.setFromEuler(this.e.set(0, c.yaw, c.lean)), this.sc.set(1, 1, 1));
      this.m.compose(this.p.set(c.x, 0, c.z), this.q.setFromEuler(this.e.set(0, c.yaw, 0)), this.sc);
      c.shape.axles.forEach((a, k) => [-1, 1].forEach((s, j) => {
        const r = c.shape.wheel;
        c.wheels[k * 2 + j].compose(this.p.set(s * (c.shape.hw - 0.115), r, a), this.q.setFromEuler(this.e.set(c.roll, k ? c.steer : 0, 0)), this.sc.set(r * 0.98, r, r)).premultiply(this.m);
      }));
    }
    if (!any) return;
    this.seen = { x, z };
    for (const lod of [0, 1]) { this.wheels[lod].count = 0; for (const p of this.parts[lod]) p.body.count = p.glass.count = p.trim.count = 0; }
    for (const c of this.list) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d > 280) continue;
      const lod = d < 32 ? 0 : 1, p = this.parts[lod][c.type], i = p.body.count, w = this.wheels[lod];
      for (const m of [p.body, p.glass, p.trim]) { m.setMatrixAt(i, c.frame); m.count = i + 1; }
      p.body.setColorAt(i, c.color);
      for (const q of c.wheels) w.setMatrixAt(w.count++, q);
    }
    for (const lod of [0, 1]) for (const m of [this.wheels[lod], ...this.parts[lod].flatMap((p) => [p.body, p.glass, p.trim])]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
