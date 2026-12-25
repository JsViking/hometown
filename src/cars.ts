import { YARD, yardCars } from './yard';
import { BAKERY } from './places';
import { STREET_CARS } from './magnit';
import * as THREE from 'three/webgpu';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { town, inPlay, inCore, along, isCarRoad, lineDist, segDist, inside, rng, type P2 } from './map';
import { lotBays } from './markings';
import { T, box, cyl, merge, paint, painted } from './util';
import { BLACK, CHROME, RED, SEAT, WIPERS } from './carkit';
import { Cockpit, column, lampGlow, steeringWheel } from './cockpit';
import { glassDrops, SEATED, SWEEP, WET, WIPER } from './weather';
import type { Collision } from './collision';
import { ARCH, roofOf, section, smooth, type Shape, type Station } from './carbody';
import type { View } from './view';
import type { Surface } from './surface';
import { XTRAIL, xtrailGeo } from './xtrail';
import { CARAVAN, caravanGeo } from './caravan';
import { CARNIVAL, carnivalGeo } from './carnival';
import { UAZ, uazGeo } from './uaz';
import { HATCH, SEDAN, SUV, VAN, hatchGeo, sedanGeo, suvGeo, vanGeo } from './everyday';
import { E34, JAZZ, PASSAT, SORENTO, e34Geo, jazzGeo, passatGeo, sorentoGeo } from './models';

/** The last type is the player's own car and is never parked around the district. */
const SHAPES = [SEDAN, HATCH, SUV, VAN, SORENTO, JAZZ, PASSAT, E34, CARAVAN, UAZ, CARNIVAL, XTRAIL];
/** Painted so dark that they need a material of their own. */
const DARK = new Set([XTRAIL, PASSAT, E34]);
/** Close-up models; the far version is swept from the same cross-sections. */
const DETAILED = new Map([[SORENTO, sorentoGeo], [JAZZ, jazzGeo], [PASSAT, passatGeo], [E34, e34Geo], [CARAVAN, caravanGeo], [UAZ, uazGeo], [CARNIVAL, carnivalGeo], [SEDAN, sedanGeo], [HATCH, hatchGeo], [SUV, suvGeo], [VAN, vanGeo]]);

/** Simple version for the distance. */
function carGeo(sh: Shape) {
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
    for (let i = 0; i <= 5; i++) zs.push(a - R * Math.cos((i / 5) * Math.PI));
    zs.push(a - R - 0.004, a + R + 0.004);
  }
  for (let z = -H; z < H; z += 0.6) zs.push(z);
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

type Rim = 'plain' | 'split' | 'turbine' | 'star' | 'six' | 'steel';
/** Rims of the real models. */
const RIMS: Rim[] = ['plain', 'split', 'turbine', 'star', 'six', 'steel'], RIM_OF = new Map<Shape, Rim>([[XTRAIL, 'split'], [E34, 'turbine'], [PASSAT, 'star'], [SORENTO, 'split'], [JAZZ, 'steel'], [CARAVAN, 'six'], [UAZ, 'steel'], [CARNIVAL, 'split'], [SUV, 'split'], [VAN, 'steel']]);
/** Unit-radius wheel, axle along x: tyre with grooves, dished rim, brake disc and the spokes of the model. */
function rimGeo(kind: Rim) {
  const lathe = (p: [number, number][], c: number, seg = 40) => paint(new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(Math.PI / 2), c);
  const SILVER = 0xb4b9bd, DARK = 0x1b1c1e, g: THREE.BufferGeometry[] = [];
  const half: [number, number][] = [[0.63, 0.29], [0.7, 0.325], [0.76, 0.318], [0.775, 0.332], [0.88, 0.335], [0.955, 0.3], [0.99, 0.24], [1, 0.19], [0.972, 0.185], [0.972, 0.155], [1, 0.15], [1, 0.05], [0.972, 0.045], [0.972, 0.015], [1, 0.01]];
  g.push(lathe([...half, ...half.map(([r, x]): [number, number] => [r, -x]).reverse()], 0x151516));
  g.push(lathe([[0.655, -0.31], [0.625, -0.318], [0.6, -0.27], [0.585, -0.1], [0.585, 0.1], [0.6, 0.27], [0.625, 0.318], [0.655, 0.31]], SILVER));
  /** One spoke as a tapered bar from the hub to the rim, turned by `a` and leaning by `lean`. */
  const bar = (s: number, a: number, w0: number, w1: number, lean = 0, r0 = 0.1, r1 = 0.6, c = SILVER) => {
    const b = new THREE.BoxGeometry(0.075, r1 - r0, 1), p = b.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / (r1 - r0) + 0.5, r = r0 + t * (r1 - r0); p.setXYZ(i, p.getX(i) + s * (0.2 + 0.045 * Math.sin(t * Math.PI * 0.6)), r, p.getZ(i) * (w0 + (w1 - w0) * t) + lean * t); }
    b.computeVertexNormals();
    g.push(paint(b.rotateX(a), c));
  };
  for (const s of [-1, 1]) {
    if (kind === 'steel') { // pressed steel: dished, with a ring of cooling slots and a black cap
      g.push(lathe([[0, s * 0.2], [0.13, s * 0.2], [0.17, s * 0.15], [0.33, s * 0.15], [0.4, s * 0.21], [0.52, s * 0.2], [0.585, s * 0.13]], SILVER));
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.push(cyl(0.036, 0.036, 0.012, 0, 0, 0, DARK, 10).scale(1, 1, 1.35).rotateZ(Math.PI / 2).translate(s * 0.207, 0.468, 0).rotateX(a)); }
      for (let i = 0; i < 4; i++) { const a = ((i + 0.5) * Math.PI) / 2; g.push(cyl(0.03, 0.03, 0.04, 0, 0, 0, 0x7f8487, 6).rotateZ(Math.PI / 2).translate(s * 0.165, Math.cos(a) * 0.25, Math.sin(a) * 0.25)); }
      g.push(cyl(0.11, 0.12, 0.05, 0, 0, 0, 0x2b3034, 16).rotateZ(-s * Math.PI / 2).translate(s * 0.215, 0, 0));
      continue;
    }
    g.push(lathe([[0, s * 0.05], [0.45, s * 0.05], [0.45, s * 0.02]], 0x7f8487), box(0.09, 0.2, 0.16, s * 0.06, 0.38, 0, 0x4a4e52).rotateX(1.9)); // disc and caliper
    const n = kind === 'turbine' ? 20 : kind === 'six' ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      if (kind === 'turbine') bar(s, a, 0.028, 0.036, 0.09 * s, 0.17, 0.61, 0xa9aeb2);
      else if (kind === 'star') bar(s, a, 0.21, 0.13);
      else if (kind === 'six') bar(s, a, 0.22, 0.09);
      else if (kind === 'split') for (const o of [-1, 1]) bar(s, a, 0.075, 0.055, o * 0.085, 0.12);
      else for (const o of [-0.13, 0.13]) bar(s, a + o, 0.085, 0.075);
    }
    const hub = kind === 'turbine' ? 0.19 : 0.15;
    g.push(cyl(hub, hub * 0.92, 0.06, 0, 0, 0, SILVER, 20).rotateZ(-s * Math.PI / 2).translate(s * 0.235, 0, 0), cyl(0.085, 0.08, 0.02, 0, 0, 0, kind === 'turbine' ? 0x1f6fb5 : 0x2b3034, 16).rotateZ(-s * Math.PI / 2).translate(s * 0.272, 0, 0));
    for (let i = 0; i < 5; i++) { const a = ((i + 0.5) * Math.PI * 2) / 5; g.push(cyl(0.016, 0.016, 0.03, 0, 0, 0, DARK, 6).rotateZ(Math.PI / 2).translate(s * 0.255, Math.cos(a) * 0.118, Math.sin(a) * 0.118)); }
  }
  return merge(g);
}
/** Surface of trim parts by their colour: roughness and metalness for every vertex, so one material draws rubber, plastic, lenses and chrome. */
const FINISH = new Map<number, [number, number]>([
  ...[CHROME, 0xd5dbdf, 0xe6edf1, 0xe3eaef, 0x9fb2bf, 0xdfe6ea].map((c): [number, [number, number]] => [c, [0.14, 0.85]]), [0xb4b9bd, [0.3, 0.6]], [0xa9aeb2, [0.3, 0.6]], [0x7f8487, [0.35, 0.7]],
  ...[RED, 0xd98420, 0xb7c1c8, 0x59636b, 0xf0d8d4, 0xe9dcd8, 0x7a0a0e].map((c): [number, [number, number]] => [c, [0.12, 0]]), [BLACK, [0.5, 0]], [0x151516, [0.88, 0]]]);
function finish(g: THREE.BufferGeometry) {
  const c = g.attributes.color, out = new Float32Array(c.count * 2), col = new THREE.Color();
  for (let i = 0; i < c.count; i++) out.set(FINISH.get(col.fromBufferAttribute(c, i).getHex()) ?? [0.5, 0], i * 2);
  g.setAttribute('finish', new THREE.BufferAttribute(out, 2));
  return g;
}
/** Plain wheel for cars in the distance. */
function wheelGeo() {
  return merge([paint(new THREE.CylinderGeometry(1, 1, 0.62, 12).rotateZ(Math.PI / 2), 0x151516), paint(new THREE.CylinderGeometry(0.62, 0.62, 0.66, 10).rotateZ(Math.PI / 2), 0x8d9296)]);
}

export interface Car {
  shape: Shape; type: number;
  x: number; z: number; yaw: number; vx: number; vz: number;
  steer: number; roll: number; dirty: boolean;
  /** Pedals 0..1, engine speed, gear (-1 reverse) and the pauses while changing gear or direction. */
  gas: number; brake: number; rpm: number; gear: number; shift: number; wait: number;
  /** Body on its springs: height, nose-down angle, lean, their speeds, wheel heights and felt acceleration. */
  y: number; vy: number; dive: number; vdive: number; lean: number; vlean: number; wheelY: number[]; push: number; calm: boolean; rest: number;
  /** For sound and camera: tyre slip 0..1, last knock from the road, last hit against something (m/s). */
  skid: number; jolt: number; hit: number;
  color: THREE.Color; frame: THREE.Matrix4; wheels: THREE.Matrix4[];
}
export interface Drive { throttle: number; steer: number; handbrake: boolean }

const COLORS = [0xf2f2f0, 0xf2f2f0, 0xe6e7e8, 0x15161a, 0x15161a, 0x2a2d31, 0x83888d, 0xa9adb1, 0x5c6166, 0x142a52, 0x1f4f94, 0x6e1218, 0x8f8676, 0x20402f, 0xf0b400];
/** How full the car parks are, 0..1. */
const PARKED = 0.55;
/** Factory colours of the real models; the rest take any of COLORS. */
const LIVERY: Record<number, number[]> = {
  4: [0xf0f0ee, 0xf0f0ee, 0xa9adb1, 0x15161a, 0x1c2c44, 0x8f8676], 5: [0xb3241c, 0xb3241c, 0xe9e8e2, 0x2f5f8f, 0xa9adb1], 6: [0x0b0c0e],
  7: [0x1b4327], // Oxford Green metallic
  8: [0x7b939b],
  9: [0x5b6650, 0x5b6650, 0x8f9896, 0xe6e4da], // khaki green, grey, white
  10: [0xefefec, 0x15161a, 0x3d4247, 0x1c2c44],
};
/** Round bumpers along the car, close enough that no corner of another car fits between two of them. */
const CIRCLES = [-0.7, -0.35, 0, 0.35, 0.7];
/** Engine power over mass by car type, W/kg, and engine revs per m/s in each gear. */
const POWER = [44, 42, 48, 30, 52, 46, 46, 60, 55, 30, 62, 54], RPM = [540, 310, 205, 148, 112];

const BLADE = 8; // pieces of a moving wiper
const bladeGeo = () => { const n = 4 * BLADE * 6, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 0 ? 0 : i % 3 === 1 ? 0.85 : 0.5)), 3)); return paint(g, BLACK); };

export class Cars {
  list: Car[] = [];
  /** Meshes per detail level (0 close, 1 far), then per car type. */
  private parts: { body: THREE.InstancedMesh; glass: THREE.InstancedMesh; trim: THREE.InstancedMesh }[][] = [[], []];
  /** Close wheels by rim, then the distant ones. */
  private wheels: THREE.InstancedMesh[] = [];
  private steering!: THREE.InstancedMesh;
  readonly cockpit: Cockpit;
  /** Resting wipers by car type, and the pair that moves on the car being driven. */
  private parked: THREE.InstancedMesh[] = []; private moving!: THREE.InstancedMesh; private wiping: Car | null = null;

  constructor(scene: THREE.Scene, private col: Collision, spawn: { x: number; z: number; yaw: number }, asphalt: (x: number, z: number) => boolean, level: (x: number, z: number) => number) {
    this.park(spawn);
    // leave free places: only this share of the parked cars stays
    const keep = rng(5);
    this.list = this.list.filter((_, i) => !i || keep() < PARKED);
    // whoever stands in the middle of the car park by the sports field takes the nearest painted place
    const bays = lotBays(), LOT: P2[] = [[-167.64, -20.05], [-152.05, -37.23], [-124.53, -12.28], [-140.11, 4.91]];
    for (const c of this.list.slice(1)) {
      if (!inside(c.x, c.z, LOT) || !bays.length) continue;
      bays.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
      Object.assign(c, bays.shift());
    }
    // nobody parks across a kerb: drop cars with more than one corner off the asphalt
    this.list = this.list.filter((c, i) => {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), l = c.shape.half - 0.2, w = c.shape.hw - 0.15;
      return !i || [[l, w], [l, -w], [-l, w], [-l, -w]].filter(([a, b]) => !asphalt(c.x + s * a + k * b, c.z + k * a - s * b)).length < 2;
    });
    // nor inside a fence
    this.list = this.list.filter((c, i) => !i || ![-1.6, 0, 1.6].some((k) => col.resolve(c.x + Math.sin(c.yaw) * k, c.z + Math.cos(c.yaw) * k, 0.8).hit));
    for (const p of STREET_CARS) this.add(p.x, p.z, p.yaw, p.van ? SHAPES.indexOf(VAN) : 1);
    // by the kerb before the shops of 2А, their right side to the pavement
    for (const [s, type] of [[3.5, 1], [10.5, 0], [22, 1]]) for (let o = 11; o < 27; o += 0.25) {
      const p = BAKERY.at(s, o), q = BAKERY.at(s, o + 2);
      if (!asphalt(...p) || !asphalt(...q)) continue;
      const c = BAKERY.at(s, o + 1.15); this.add(c[0], c[1], Math.atan2(-BAKERY.n[1], BAKERY.n[0]), type); break;
    }
    // the seven real models from the yard always wait next to the start
    const [own1, ...rest] = this.list, model = (sh: Shape, c?: Car) => { if (c) { c.shape = sh; c.type = SHAPES.indexOf(sh); } };
    rest.filter((c) => c.shape !== VAN).sort((a, b) => Math.hypot(a.x - own1.x, a.z - own1.z) - Math.hypot(b.x - own1.x, b.z - own1.z)).slice(0, 7).forEach((c, i) => model([JAZZ, PASSAT, SORENTO, E34, CARAVAN, UAZ, CARNIVAL][i], c));
    // and a few more of the last two about the district
    this.list.slice(1).forEach((c, i) => { if (c.type < 3 && i % 23 === 11) model(UAZ, c); else if (c.type < 3 && i % 19 === 7) model(CARNIVAL, c); });
    // these two are wider than what the places were measured for: a little further from the kerb
    for (const c of this.list) if (c.shape === UAZ || c.shape === CARNIVAL) {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), w = c.shape.hw + 0.1, off = (q: number) => c.shape.axles.some((l) => !asphalt(c.x + s * l + k * w * q, c.z + k * l - s * w * q)), a = off(1), b = off(-1);
      if (a !== b) { const d = a ? -0.22 : 0.22; c.x += k * d; c.z -= s * d; }
    }
    for (const c of this.list) this.rest(c, level);
    const paintMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.42, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
    // black paint: lacquer only, with weak reflections, because the sky map has no dark ground and would turn the sides grey
    const blackMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.6, metalness: 0, specularIntensity: 0, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
    const glassMat = painted(0.03, 0.6, THREE.DoubleSide);
    const trimMat = painted(); trimMat.side = THREE.DoubleSide;
    trimMat.roughnessNode = T.attribute('finish', 'vec2').x; trimMat.metalnessNode = T.attribute('finish', 'vec2').y;
    // see-through glass of the detailed models: nearly clear face on, a mirror at a flat angle; lamp covers are clearer still, tinted panes much darker
    const clearMat = painted(0.03, 0, THREE.DoubleSide);
    clearMat.transparent = true; clearMat.depthWrite = false;
    const edge = T.normalView.dot(T.positionViewDirection).abs().oneMinus().pow(3);
    const drops = glassDrops();
    clearMat.opacityNode = T.mix(0.42, 0.1, T.step(0.4, T.vertexColor().g)).add(T.step(T.vertexColor().g, 0.006).mul(0.42)).add(edge.mul(0.5)).mul(SEATED.mul(T.smoothstep(2.4, 1.6, T.positionWorld.distance(T.cameraPosition))).mul(0.85).oneMinus()).max(drops.x.mul(0.6));
    clearMat.emissiveNode = T.vec3(0.9, 0.96, 1).mul(drops.x.mul(drops.y.mul(0.62).add(0.07)));
    for (const [m, k] of [[paintMat, 0.3], [blackMat, 0.13], [glassMat, 0.6], [clearMat, 0.7], [trimMat, 0.28]] as const) { m.envMap = scene.environment; m.envMapIntensity = k; }
    this.shiny = [paintMat, blackMat, glassMat, clearMat].map((m) => [m, m.envMapIntensity]);
    // light that finds its way into the cabin, seen only from the driver's seat
    const indoors = SEATED.mul(T.smoothstep(2.2, 1.2, T.positionWorld.distance(T.cameraPosition)));
    trimMat.emissiveNode = T.vertexColor().rgb.mul(0.5).add(0.006).mul(indoors).add(lampGlow()); blackMat.emissiveNode = T.vec3(0.035, 0.036, 0.038).mul(indoors); paintMat.emissiveNode = T.vec3(0.05).mul(indoors);
    // the sky map has no ground, so surfaces that look down would glow: shade them by hand
    for (const m of [paintMat, blackMat, trimMat]) m.aoNode = T.smoothstep(-0.75, 0.1, T.normalWorld.y).mul(0.8).add(0.2);
    // at a flat angle a bonnet mirrors the trees and houses along the street, not the bright rim of the sky
    for (const m of [paintMat, blackMat]) m.clearcoatNode = T.float(1).sub(edge.mul(m === blackMat ? 0.85 : 0.6));
    const r = rng(21);
    for (const c of this.list) c.color.setHex(c === this.list[0] ? 0x0b0c0e : c.type === 3 ? 0xeeeeec : (LIVERY[c.type] ?? COLORS)[(r() * (LIVERY[c.type] ?? COLORS).length) | 0]);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) => {
      const mesh = new THREE.InstancedMesh(g, m, Math.max(1, n));
      mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    let own: ReturnType<typeof xtrailGeo> | undefined;
    for (const lod of [0, 1]) {
      SHAPES.forEach((s, t) => {
        const g = s === XTRAIL ? (own ??= xtrailGeo()) : lod === 0 ? DETAILED.get(s)!() : carGeo(s), n = this.list.filter((c) => c.type === t).length, body = add(g.body, DARK.has(s) ? blackMat : paintMat, n, true);
        body.setColorAt(0, new THREE.Color());
        this.parts[lod].push({ body, glass: g.glass.hasAttribute('color') ? add(g.glass, clearMat, n, true) : add(paint(g.glass, 0x39444c), glassMat, n, true), trim: add(finish(g.trim), trimMat, n, lod === 0) });
      });
    }
    for (const r of RIMS) this.wheels.push(add(finish(rimGeo(r)), trimMat, this.list.filter((c) => (RIM_OF.get(c.shape) ?? 'plain') === r).length * 4, true));
    SHAPES.forEach((s, t) => { const w = WIPERS.get(s); if (w) this.parked[t] = add(finish(w.parked), trimMat, this.list.filter((c) => c.type === t).length, false); });
    this.steering = add(finish(steeringWheel()), trimMat, this.list.length, false);
    this.cockpit = new Cockpit(scene);
    this.moving = add(finish(bladeGeo()), trimMat, 1, false);
    this.wheels.push(add(finish(wheelGeo()), trimMat, this.list.length * 4, false));
  }

  private add = (x: number, z: number, yaw: number, type: number) => this.list.push({ shape: SHAPES[type], type, x, z, yaw, vx: 0, vz: 0, steer: 0, roll: 0, dirty: true, gas: 0, brake: 0, rpm: 780, gear: 1, shift: 0, wait: 0, y: 0, vy: 0, dive: 0, vdive: 0, lean: 0, vlean: 0, wheelY: [0, 0, 0, 0], push: 0, calm: true, rest: 0, skid: 0, jolt: 0, hit: 0, color: new THREE.Color(), frame: new THREE.Matrix4(), wheels: [0, 1, 2, 3].map(() => new THREE.Matrix4()) });

  private park(spawn: { x: number; z: number; yaw: number }) {
    const r = rng(77);
    const add = this.add;
    add(spawn.x, spawn.z, spawn.yaw, SHAPES.indexOf(XTRAIL));
    const kind = (short = false) => { let t = r(); while (short && t >= 0.56 && t < 0.62) t = r(); // vans are too long for a bay
      return t < 0.27 ? 0 : t < 0.42 ? 1 : t < 0.56 ? 2 : t < 0.62 ? 3 : t < 0.77 ? 4 : t < 0.85 ? 5 : 6; };
    for (const p of yardCars()) add(p.x, p.z, p.yaw, kind(p.bay));
    const rows = (r: () => number, kind: () => number, here: (x: number, z: number) => boolean, first: boolean) => { for (const road of town.roads) {
      if (road.kind !== 'service' || (first && road.north)) continue;
      const side = r() < 0.5 ? 1 : -1;
      along(road.pts, 6.1, 4, (x, z, dx, dz) => {
        if (r() < 0.3) return;
        const o = side * (road.width / 2 - 0.95), X = x - dz * o, Z = z + dx * o;
        if (!here(X, Z) || YARD.own(X, Z)) return;
        // keep junctions, entrances and walls clear
        if (town.roads.some((q) => q !== road && !q.tunnel && lineDist(X, Z, q.pts) < (isCarRoad(q) ? q.width / 2 + 4 : 2.4))) return;
        if (town.buildings.some((b) => lineDist(X, Z, [...b.outer, b.outer[0]]) < 1.6)) return;
        if (this.list.some((c) => Math.hypot(c.x - X, c.z - Z) < 5.6)) return;
        if (Math.hypot(X - spawn.x, Z - spawn.z) < 15) return; // room to pull out
        add(X, Z, Math.atan2(dx, dz) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.05, kind());
      });
    } };
    rows(r, kind, (x, z) => inCore(x, z, 10), true);
    const q = rng(78);
    rows(q, () => { const t = q(); return t < 0.27 ? 0 : t < 0.42 ? 1 : t < 0.56 ? 2 : t < 0.62 ? 3 : t < 0.77 ? 4 : t < 0.85 ? 5 : 6; }, (x, z) => inPlay(x, z, 10) && !inCore(x, z, 10), false);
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
      if (y > roofOf(c.shape) || Math.abs(c.x - x) > 4 || Math.abs(c.z - z) > 4) continue;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z;
      const u = dx * k - dz * s, v = dx * s + dz * k, hx = c.shape.hw + r, hz = c.shape.half + r;
      if (Math.abs(u) >= hx || Math.abs(v) >= hz) continue;
      if (hx - Math.abs(u) < hz - Math.abs(v)) { const n = Math.sign(u) * hx; x = c.x + n * k + v * s; z = c.z - n * s + v * k; }
      else { const n = Math.sign(v) * hz; x = c.x + u * k + n * s; z = c.z - u * s + n * k; }
    }
    return [x, z];
  }

  speed(c: Car) { return c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw); }

  step(active: Car | null, d: Drive, dt: number, ground: Surface) {
    for (const c of this.list) {
      if (c !== active && c.calm && Math.abs(c.vx) + Math.abs(c.vz) < 0.02) continue;
      const mine = c === active, s = Math.sin(c.yaw), k = Math.cos(c.yaw);
      let f = c.vx * s + c.vz * k, l = c.vx * k - c.vz * s;
      const was = f, grass = ground.grass(c.x, c.z), wb = c.shape.axles[1] - c.shape.axles[0], hand = mine && d.handbrake;
      if (mine) f = this.drive(c, d, f, wb, grass, dt);
      else { c.gas = c.brake = 0; f -= Math.sign(f) * Math.min(Math.abs(f), 5 * dt); }
      if (hand) f -= Math.sign(f) * Math.min(Math.abs(f), 5.5 * dt);

      // tyres pull the car back in line, but only as hard as they grip
      const grip = (hand ? 3.2 : grass ? 5 : 8.8) * (1 - WET.value * 0.28) * dt;
      l -= Math.max(-grip, Math.min(grip, l * Math.min(1, 10 * dt)));
      const turn = (f / wb) * Math.tan(c.steer) * (hand ? 1.45 : 1);
      c.yaw += turn * dt;
      c.skid += (Math.min(1, Math.max(0, Math.abs(l) - 1.1) * 0.45 + (hand && Math.abs(f) > 2 ? 0.5 : 0)) - c.skid) * Math.min(1, dt * 12);
      c.vx = f * s + l * k; c.vz = f * k - l * s;
      c.x += c.vx * dt; c.z += c.vz * dt;
      c.roll += hand ? 0 : (f * dt) / c.shape.wheel;
      this.collide(c);
      c.push += ((f - was) / dt - c.push) * Math.min(1, dt * 14);
      this.suspension(c, turn * f, ground, dt);
      c.dirty = true;
    }
  }

  /** Pedals, engine, gearbox and steering of the car being driven; returns the new forward speed. */
  private drive(c: Car, d: Drive, f: number, wb: number, grass: boolean, dt: number) {
    const v = Math.abs(f), th = d.throttle, ease = (x: number, to: number, up: number, down: number) => x + Math.max(-down * dt, Math.min(up * dt, to - x));
    // S brakes first; reverse engages after a short stop, and the same the other way round
    const braking = th !== 0 && th * f < -0.25;
    if (braking) c.wait = 0.22; else c.wait = Math.max(0, c.wait - dt);
    c.gas = ease(c.gas, braking || c.wait > 0 ? 0 : Math.abs(th), 2.6, 6);
    c.brake = ease(c.brake, braking ? 1 : 0, 4.5, 9);

    if (th < 0 && f < 0.3 && c.wait === 0) c.gear = -1; else if (c.gear < 0 && th > 0 && f > -0.3) c.gear = 1;
    const ratio = RPM[Math.max(0, c.gear - 1)];
    c.shift = Math.max(0, c.shift - dt);
    if (c.gear > 0 && c.shift === 0) {
      if (c.gear < RPM.length && v * ratio > 2300 + 3300 * c.gas) { c.gear++; c.shift = 0.28; }
      else if (c.gear > 1 && v * RPM[c.gear - 2] < 1500 + 2900 * c.gas) { c.gear--; c.shift = 0.2; }
    }
    // the torque converter lets the engine rev above wheel speed when pulling away
    const rev = Math.max(780 + c.gas * 1500 * Math.max(0, 1 - v / 7), v * RPM[Math.max(0, c.gear - 1)]);
    c.rpm += (Math.min(6300, rev) - c.rpm) * Math.min(1, dt * 9);

    const power = POWER[c.type] * (c.shift > 0 ? 0.45 : 1), pull = c.gas * Math.min(4.3, power / Math.max(3, v)) * (grass ? 0.6 : 1);
    if (th >= 0 && c.gear > 0) f += pull * dt; else if (c.gear < 0) f -= pull * 0.7 * Math.max(0, 1 + f / 7) * dt;
    const drag = 0.12 + (1 - c.gas) * Math.min(1, v / 2) * (0.35 + v * 0.02) + v * v * 0.00055 + (grass ? 1.1 + v * 0.12 : 0) + c.brake * (grass ? 5 : 8.4);
    f -= Math.sign(f) * Math.min(Math.abs(f), drag * dt);

    // wheels turn less at speed: never more than the tyres can hold
    const lock = Math.min(0.6, Math.atan(((grass ? 4.2 : 7.4) * wb) / Math.max(1, v * v))), want = d.steer * lock;
    const rate = (Math.abs(want) < Math.abs(c.steer) || want * c.steer < 0 ? 2.6 : 1.5) / (1 + v * 0.07);
    c.steer = Math.max(-lock - 0.02, Math.min(lock + 0.02, ease(c.steer, want, rate, rate)));
    return f;
  }

  /** Body on springs over four wheels that follow kerbs and bumps. */
  private suspension(c: Car, side: number, ground: Surface, dt: number) {
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), [rear, front] = c.shape.axles, w = c.shape.hw - 0.115;
    let kick = 0;
    [rear, front].forEach((a, i) => [-1, 1].forEach((o, j) => {
      const n = i * 2 + j, to = ground.height(c.x + s * a + k * o * w, c.z + k * a - s * o * w), dh = (to - c.wheelY[n]) * Math.min(1, dt * 28);
      c.wheelY[n] += dh; kick = Math.max(kick, Math.abs(dh / dt));
    }));
    const [bl, br, fl, fr] = c.wheelY, y = (bl + br + fl + fr) / 4;
    const dive = -c.push * 0.0052 - (fl + fr - bl - br) / 2 / (front - rear), lean = -side * 0.0068 + (br + fr - bl - fl) / 2 / (2 * w);
    const spring = (x: number, v: number, to: number, w0: number, damp: number) => v + ((to - x) * w0 * w0 - 2 * damp * w0 * v) * dt;
    c.vy = spring(c.y, c.vy, y, 13, 0.42); c.y += c.vy * dt;
    c.vdive = spring(c.dive, c.vdive, dive, 9.5, 0.4); c.dive += c.vdive * dt;
    c.vlean = spring(c.lean, c.vlean, lean, 9, 0.45); c.lean += c.vlean * dt;
    // sharp knocks, once per wheel strike
    c.rest = Math.max(0, c.rest - dt);
    if (kick > 0.6 && c.rest === 0) { c.jolt = Math.min(1.4, kick * 0.35 * Math.min(1, 0.25 + Math.hypot(c.vx, c.vz) / 9)); c.rest = 0.09; }
    c.calm = Math.abs(c.vy) + Math.abs(c.vdive) + Math.abs(c.vlean) + Math.abs(c.dive - dive) + Math.abs(c.lean - lean) + Math.abs(c.push) * 0.01 < 0.003;
  }

  /** Puts a parked car on its wheels, already settled. */
  private rest(c: Car, level: (x: number, z: number) => number) {
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), [rear, front] = c.shape.axles, w = c.shape.hw - 0.115;
    c.wheelY = [rear, front].flatMap((a) => [-1, 1].map((o) => level(c.x + s * a + k * o * w, c.z + k * a - s * o * w)));
    const [bl, br, fl, fr] = c.wheelY;
    c.y = (bl + br + fl + fr) / 4; c.dive = -(fl + fr - bl - br) / 2 / (front - rear); c.lean = (br + fr - bl - fl) / 2 / (2 * w);
  }

  private collide(c: Car) {
    const r = c.shape.hw * 0.96;
    for (const o of CIRCLES) {
      const off = o * c.shape.half, s = Math.sin(c.yaw) * off, k = Math.cos(c.yaw) * off;
      const bump = (nx: number, nz: number, px: number, pz: number, share: number) => {
        c.x += px * share; c.z += pz * share;
        const vn = c.vx * nx + c.vz * nz;
        c.hit = Math.max(c.hit, -vn);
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
  private shiny: [{ envMapIntensity: number }, number][] = [];
  /** Under an even grey sky wet paint shows more of it. */
  gloss(k: number) { this.shiny.forEach(([m, v], i) => { m.envMapIntensity = v * (i < 2 ? k : 1); }); }
  private seated: Car | null = null;
  /** Whoever sits in `c` sees its instruments and mirrors; null hides them. */
  sit(c: Car | null) { this.seated = c; this.cockpit.show(c?.shape ?? null); }
  /** Moves the wipers of `c`; null lays them down. `phase` 0..1 is there and back. */
  wipe(c: Car | null, phase: number) {
    const w = c && WIPERS.get(c.shape), on = w ? c : null;
    if (on !== this.wiping) { for (const q of [on, this.wiping]) if (q) q.dirty = true; this.wiping = on; }
    WIPER.on.value = on ? 1 : 0; this.moving.visible = !!on; this.moving.count = on ? 1 : 0;
    if (!on || !w) return;
    // the screen as a slope: from the roots of the blades to half a metre further up the glass
    const y0 = w.topAt(0, w.z - 0.04), dz = 0.4, dy = w.topAt(0, w.z - 0.04 - dz) - y0, l = Math.hypot(dy, dz), run = dz / l, rise = dy / l, a = SWEEP * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2)), k = Math.cos(a), s = Math.sin(a);
    WIPER.car.value.set(on.x, on.z); WIPER.roots.value.set(...w.roots); WIPER.low.value = y0; WIPER.rise.value = rise; WIPER.reach.value = w.reach; WIPER.phase.value = phase;
    const p = this.moving.geometry.attributes.position as THREE.BufferAttribute;
    let i = 0;
    const put = (root: number, r: number, side: number, lift: number) => {
      const up = s * r + k * side, x = root - k * r + s * side, z = w.z - 0.04 - up * run;
      p.setXYZ(i++, x, Math.max(w.topAt(x, z), y0 + up * rise - 0.05) + lift, z);
    };
    for (const root of w.roots) for (const [r0, r1, wide, lift] of [[0.07, w.reach, 0.007, 0.018], [-0.03, w.reach * 0.55, 0.009, 0.03]]) for (let n = 0; n < BLADE; n++) {
      const u = r0 + ((r1 - r0) * n) / BLADE, v = r0 + ((r1 - r0) * (n + 1)) / BLADE;
      for (const [q, e] of [[u, -1], [v, -1], [v, 1], [u, -1], [v, 1], [u, 1]]) put(root, q, e * wide, lift);
    }
    p.needsUpdate = true;
  }
  /** Uploads car transforms, choosing the detail level by distance from the viewer. */
  sync(view: View, moved: boolean) {
    const { x, z } = view.at;
    let any = moved;
    for (const c of this.list) {
      if (!c.dirty) continue;
      c.dirty = false; any = true;
      c.frame.compose(this.p.set(c.x, c.y, c.z), this.q.setFromEuler(this.e.set(c.dive, c.yaw, c.lean)), this.sc.set(1, 1, 1));
      this.m.compose(this.p.set(c.x, 0, c.z), this.q.setFromEuler(this.e.set(0, c.yaw, 0)), this.sc);
      c.shape.axles.forEach((a, k) => [-1, 1].forEach((s, j) => {
        const r = c.shape.wheel;
        c.wheels[k * 2 + j].compose(this.p.set(s * (c.shape.hw - 0.115), r + c.wheelY[k * 2 + j], a), this.q.setFromEuler(this.e.set(c.roll, k ? c.steer : 0, 0)), this.sc.set(r * 0.98, r, r)).premultiply(this.m);
      }));
    }
    // what belongs to the car being driven moves in the same frame as the car
    if (this.wiping) { this.moving.setMatrixAt(0, this.wiping.frame); this.moving.instanceMatrix.needsUpdate = true; }
    if (this.seated) this.cockpit.place(this.seated.frame, this.seated.x, this.seated.y, this.seated.z, this.seated.yaw, this.seated.shape.half);
    if (!any) return;
    this.steering.count = 0;
    for (const w of [...this.wheels, ...this.parked]) if (w) w.count = 0;
    for (const lod of [0, 1]) { for (const p of this.parts[lod]) p.body.count = p.glass.count = p.trim.count = 0; }
    for (const c of this.list) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d > 280 || !view.sees(c.x, 0.8, c.z, 4.5)) continue; // the ball also covers the car's shadow
      const lod = d < 32 ? 0 : 1, p = this.parts[lod][c.type], i = p.body.count, w = this.wheels[lod ? RIMS.length : RIMS.indexOf(RIM_OF.get(c.shape) ?? 'plain')];
      for (const m of [p.body, p.glass, p.trim]) { m.setMatrixAt(i, c.frame); m.count = i + 1; }
      p.body.setColorAt(i, c.color);
      const rest = this.parked[c.type];
      if (rest && !lod && c !== this.wiping) rest.setMatrixAt(rest.count++, c.frame);
      if (!lod && SEAT.has(c.shape)) this.steering.setMatrixAt(this.steering.count++, column(c.shape, c.steer, c.frame));
      for (const q of c.wheels) w.setMatrixAt(w.count++, q);
    }
    for (const m of [this.steering, ...this.wheels, ...this.parked.filter(Boolean), ...this.parts.flat().flatMap((p) => [p.body, p.glass, p.trim])]) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
