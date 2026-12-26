import { CARS_7 } from './house7';
import { YARD, yardCars, own121, own122, CARS_121, CARS_122 } from './yard';
import { BAKERY } from './places';
import { STREET_CARS } from './magnit';
import * as THREE from 'three/webgpu';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { town, inPlay, inCore, along, isCarRoad, lineDist, segDist, inside, rng, type P2 } from './map';
import { lotBays } from './markings';
import { T, box, cyl, merge, paint, painted } from './util';
import { BLACK, MIRRORS, MODEL, SEAT, WIPERS, bow } from './carkit';
import { DETAILED, RIMS, RIM_OF, finish, rimGeo, weld, type Rim } from './cardetail';
import type { Fine, Packed } from './carworker';
import type { OwnModel } from './ownmodels';
import { XTRAIL, xtrailGeo } from './xtrail';
import { CARAVAN } from './caravan';
import { CARNIVAL } from './carnival';
import { UAZ } from './uaz';
import { HATCH, SEDAN, SUV, VAN } from './everyday';
import { E34, JAZZ, PASSAT, SORENTO } from './models';
import { Cockpit, column, lampGlow, steeringWheel } from './cockpit';
import { glassDrops, SEATED, SWEEP, WET, WIPER } from './weather';
import type { Collision } from './collision';
import { ARCH, roofOf, section, smooth, type Shape, type Station } from './carbody';
import type { View } from './view';
import type { Surface } from './surface';

/** The last type is the player's own car and is never parked around the district. */
const SHAPES = [SEDAN, HATCH, SUV, VAN, SORENTO, JAZZ, PASSAT, E34, CARAVAN, UAZ, CARNIVAL, XTRAIL];
/** Painted so dark that they need a material of their own. */
const DARK = new Set([XTRAIL, PASSAT, E34]);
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
  return { body: bow(sh, mk(body, 0.5)), glass: bow(sh, mk(glass, 0.5)), trim: bow(sh, merge(trim)) };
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
  7: [0x064238], // Oxfordgrün 324 metallic
  8: [0x7b939b],
  9: [0x5b6650, 0x5b6650, 0x8f9896, 0xe6e4da], // khaki green, grey, white
  10: [0xefefec, 0x15161a, 0x3d4247, 0x1c2c44],
};
/** Round bumpers along the car, close enough that no corner of another car fits between two of them. */
const CIRCLES = [-0.7, -0.35, 0, 0.35, 0.7];
/** Engine power over mass by car type, W/kg, and engine revs per m/s in each gear. */
const POWER = [44, 42, 48, 30, 52, 46, 46, 60, 55, 30, 62, 54], RPM = [540, 310, 205, 148, 112];

/** How far, in metres, the finest and the close models reach. */
const NEXT = 15, CLOSE = 38;
const ABOUT = new THREE.Matrix4().makeRotationY(Math.PI);
const BLADE = 8; // pieces of a moving wiper
const bladeGeo = () => { const n = 4 * BLADE * 6, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 0 ? 0 : i % 3 === 1 ? 0.85 : 0.5)), 3)); return paint(g, BLACK); };

export class Cars {
  list: Car[] = [];
  /** Starts building the finest models; call once the scene is running. */
  refine = () => {};
  /** Meshes per detail level (0 next to the player, 1 close, 2 far), then per car type. */
  private parts: { body: THREE.InstancedMesh; glass: THREE.InstancedMesh; trim: THREE.InstancedMesh; more?: THREE.InstancedMesh[] }[][] = [[], [], []];
  /** Finest wheels by rim, close ones by rim, then the distant ones. */
  private wheels: THREE.InstancedMesh[] = [];
  private steering!: THREE.InstancedMesh;
  readonly cockpit: Cockpit;
  /** Puts a ready model (see ownmodels.ts) in the place of ours. */
  adopt!: (name: string, m: OwnModel) => void;
  private adopted = new Map<number, { track: number; wheels: THREE.InstancedMesh[][] }>();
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
    // Oxfordgrün 324 metallic after a photo of the real paint: a deep green that is nearly black-blue in the shade and flares up teal in the sun, with fine flakes under the lacquer
    const greenMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.36, metalness: 0.78, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
    { const { positionGeometry: p, vec3, mix, smoothstep, hash, floor } = T, flake = hash(floor(p.mul(1100)).dot(vec3(1, 157, 1193)).add(4e6)), near = smoothstep(1.1, 0.45, T.fwidth(p.mul(1100)).length()), face = T.normalView.dot(T.positionViewDirection).abs();
      greenMat.colorNode = mix(vec3(0.4, 0.55, 0.95), vec3(1.1, 1.2, 1.08), smoothstep(0.15, 0.95, face)).mul(mix(1, flake.mul(flake).mul(0.75).add(0.75), near)); }
    const glassMat = painted(0.03, 0.6, THREE.DoubleSide);
    const trimMat = painted(); trimMat.side = THREE.DoubleSide;
    trimMat.roughnessNode = T.attribute('finish', 'vec2').x; trimMat.metalnessNode = T.attribute('finish', 'vec2').y;
    // see-through glass of the detailed models: nearly clear face on, a mirror at a flat angle; lamp covers are clearer still, tinted panes much darker
    const clearMat = painted(0.03, 0, THREE.DoubleSide);
    clearMat.transparent = true; clearMat.depthWrite = false;
    // a lamp cover has no colour of its own: it only mirrors, or the lamp behind it would look milky
    clearMat.colorNode = T.vertexColor().rgb.mul(T.mix(1, 0.05, T.step(0.4, T.vertexColor().g)));
    const edge = T.normalView.dot(T.positionViewDirection).abs().oneMinus().pow(3);
    const drops = glassDrops();
    clearMat.opacityNode = T.mix(0.42, 0.1, T.step(0.4, T.vertexColor().g)).add(T.step(T.vertexColor().g, 0.006).mul(0.42)).add(edge.mul(0.5)).mul(SEATED.mul(T.smoothstep(2.4, 1.6, T.positionWorld.distance(T.cameraPosition))).mul(0.85).oneMinus()).max(drops.x.mul(0.6));
    clearMat.emissiveNode = T.vec3(0.9, 0.96, 1).mul(drops.x.mul(drops.y.mul(0.62).add(0.07)));
    for (const [m, k] of [[paintMat, 0.42], [blackMat, 0.42], [greenMat, 0.5], [glassMat, 0.6], [clearMat, 0.7], [trimMat, 0.28]] as const) { m.envMap = scene.environment; m.envMapIntensity = k; }
    this.shiny = [paintMat, blackMat, greenMat, glassMat, clearMat].map((m) => [m, m.envMapIntensity]);
    // light that finds its way into the cabin, seen only from the driver's seat
    const indoors = SEATED.mul(T.smoothstep(2.2, 1.2, T.positionWorld.distance(T.cameraPosition)));
    trimMat.emissiveNode = T.vertexColor().rgb.mul(0.5).add(0.006).mul(indoors).add(lampGlow()); blackMat.emissiveNode = T.vec3(0.035, 0.036, 0.038).mul(indoors); paintMat.emissiveNode = T.vec3(0.05).mul(indoors); greenMat.emissiveNode = T.vec3(0.01, 0.03, 0.025).mul(indoors);
    // the sky map has no ground, so surfaces that look down would glow: shade them by hand
    for (const m of [paintMat, blackMat, greenMat, trimMat]) m.aoNode = T.smoothstep(-0.75, 0.1, T.normalWorld.y).mul(0.8).add(0.2);
    // at a flat angle a bonnet mirrors the trees and houses along the street, not the bright rim of the sky
    // and a side seen from above mirrors the asphalt: only what looks up over the roofs catches the sky, so the light breaks along the shoulder line
    const sky = T.smoothstep(-0.12, 0.42, T.reflectVector.y).mul(0.92).add(0.08);
    for (const m of [paintMat, blackMat, greenMat]) { m.clearcoatNode = T.float(1).sub(edge.mul(0.55)).mul(sky); m.specularIntensityNode = m === blackMat ? T.float(0) : sky; }
    for (const m of [glassMat, clearMat]) m.aoNode = sky;
    const r = rng(21);
    for (const c of this.list) c.color.setHex(c === this.list[0] ? 0x0b0c0e : c.type === 3 ? 0xeeeeec : (LIVERY[c.type] ?? COLORS)[(r() * (LIVERY[c.type] ?? COLORS).length) | 0]);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) => {
      const mesh = new THREE.InstancedMesh(g, m, Math.max(1, n));
      mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    const own = SHAPES.indexOf(XTRAIL), count = SHAPES.map((_, t) => this.list.filter((c) => c.type === t).length);
    const meshes = (t: number, g: { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; trim: THREE.BufferGeometry }, cast: boolean) => {
      const body = add(g.body, SHAPES[t] === E34 ? greenMat : DARK.has(SHAPES[t]) ? blackMat : paintMat, count[t], true);
      body.setColorAt(0, new THREE.Color());
      return { body, glass: g.glass.hasAttribute('color') ? add(g.glass, clearMat, count[t], true) : add(paint(g.glass, 0x39444c), glassMat, count[t], true), trim: add(g.trim, trimMat, count[t], cast) };
    };
    SHAPES.forEach((s, t) => {
      MODEL.fine = t === own; // there is one of these, and it is always near
      const g = t === own ? xtrailGeo() : DETAILED.get(s)!();
      this.parts[0][t] = this.parts[1][t] = meshes(t, { body: weld(g.body), glass: weld(g.glass), trim: weld(finish(g.trim)) }, true);
      if (t === own) { this.parts[2][t] = this.parts[0][t]; return; }
      const far = carGeo(s); this.parts[2][t] = meshes(t, { ...far, trim: finish(far.trim) }, false);
    });
    const rim = (r: Rim, g: THREE.BufferGeometry) => add(g, trimMat, this.list.filter((c) => (RIM_OF.get(c.shape) ?? 'plain') === r).length * 4, true);
    const rims = RIMS.map((r) => rim(r, weld(finish(rimGeo(r))))); this.wheels.push(...rims, ...rims);
    // the finest models take seconds to build: a second thread does it after the start, and each takes its place when it is ready
    this.refine = () => {
      const unpack = (p: Packed) => { const g = new THREE.BufferGeometry(); for (const [name, a, size] of p.attributes) g.setAttribute(name, new THREE.BufferAttribute(a, size)); g.setIndex(new THREE.BufferAttribute(p.index, 1)); return g; };
      const worker = new Worker(new URL('./carworker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Fine | null>) => {
        if (!data) worker.terminate();
        else if (data.rim) this.wheels[RIMS.indexOf(data.rim)] = rim(data.rim, unpack(data.wheel));
        else { const t = SHAPES.findIndex((s) => s.name === data.name); if (this.adopted.has(t)) return; this.parts[0][t] = meshes(t, { body: unpack(data.body), glass: unpack(data.glass), trim: unpack(data.trim) }, true); }
      };
      worker.onerror = () => worker.terminate(); // the simpler models simply stay
    };
    this.adopt = (name, m) => {
      const t = SHAPES.findIndex((s) => s.name === name), sh = SHAPES[t], n = count[t]; if (t < 0 || !n) return;
      for (const p of new Set(this.parts.map((l) => l[t]))) for (const o of [p.body, p.glass, p.trim]) { scene.remove(o); o.geometry.dispose(); o.dispose(); }
      const more = m.pictures.map(({ geometry, material }) => { material.envMap = scene.environment; material.envMapIntensity = 0.35; material.aoNode = T.smoothstep(-0.75, 0.1, T.normalWorld.y).mul(0.8).add(0.2); material.emissiveNode = T.materialColor.rgb.mul(0.4).mul(indoors); if (material.userData.lacquer) { const q = material as THREE.MeshPhysicalNodeMaterial; q.clearcoatNode = paintMat.clearcoatNode; q.specularIntensityNode = paintMat.specularIntensityNode; q.envMapIntensity = 0.42; } const o = add(geometry, material, n, !material.transparent); if (m.tints && /paint|bump/i.test(material.name)) { o.userData.tinted = true; o.setColorAt(0, new THREE.Color()); } return o; });
      const none = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3)).setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
      m.lods.forEach((g, lod) => { this.parts[lod][t] = { ...meshes(t, { body: g.body ?? none(), glass: g.glass ?? none(), trim: m.live && lod < 2 ? weld(merge([g.trim.toNonIndexed(), finish(m.live.extras.clone())])) : g.trim }, true), more: lod < 2 ? more : [] }; });
      if (m.tints) { const r = rng(33); for (const c of this.list) if (c.type === t) c.color.setHex(m.tints[(r() * m.tints.length) | 0]); }
      const turned = m.wheelPictures.map(({ geometry, material }) => { material.envMap = scene.environment; material.envMapIntensity = 0.3; return add(geometry, material, n * 4, true); });
      this.adopted.set(t, { track: m.hub.x, wheels: m.wheels.map((g, lod) => [...(g ? [add(g, trimMat, n * 4, lod < 2)] : []), ...(lod < 2 ? turned : [])]) });
      // the body is a little different from ours, and has wipers, a dashboard and a steering wheel of its own
      sh.axles = [m.hub.zr, m.hub.zf]; sh.wheel = m.hub.R; sh.half = m.length / 2;
      WIPERS.delete(sh); this.eyes.set(sh, m.eye);
      if (m.live) { SEAT.set(sh, m.live.seat); MIRRORS.set(sh, m.live.mirrors); WIPERS.set(sh, m.live.wipers); this.cockpit.refit(sh); } else this.bare.add(sh);
      if (this.parked[t]) this.parked[t].count = 0, this.parked[t].visible = false, delete this.parked[t];
      if (m.live) this.parked[t] = add(finish(m.live.wipers.parked), trimMat, n, false);
      for (const c of this.list) if (c.type === t) c.dirty = true;
    };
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
        const yaw = Math.atan2(dx, dz) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.05, type = kind(); // drawn in any case, so the other cars stay as they are
        if (!own121(X, Z) && !own122(X, Z)) add(X, Z, yaw, type);
      });
    } };
    rows(r, kind, (x, z) => inCore(x, z, 10), true);
    const q = rng(78);
    rows(q, () => { const t = q(); return t < 0.27 ? 0 : t < 0.42 ? 1 : t < 0.56 ? 2 : t < 0.62 ? 3 : t < 0.77 ? 4 : t < 0.85 ? 5 : 6; }, (x, z) => inPlay(x, z, 10) && !inCore(x, z, 10), false);
    for (const c of [...CARS_121, ...CARS_122]) add(c.x, c.z, c.yaw, c.type);
    // nose to the terrace of 7 к1
    for (const c of CARS_7) if (!this.list.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 4.6 && !CARS_7.some((d) => d.x === o.x && d.z === o.z))) add(c.x, c.z, c.yaw, c.type);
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
  /** Cars with an inside of their own: our steering wheel and instruments stay out. */
  private bare = new Set<Shape>();
  /** Eyes of the driver in such a car: to the left of the middle, up, forward. */
  readonly eyes = new Map<Shape, [number, number, number]>();
  /** Whoever sits in `c` sees its instruments and mirrors; null hides them. */
  sit(c: Car | null) { this.seated = c; this.cockpit.show(c && !this.bare.has(c.shape) ? c.shape : null); }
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
        const r = c.shape.wheel, own = this.adopted.get(c.type);
        c.wheels[k * 2 + j].compose(this.p.set(s * (own?.track ?? c.shape.hw - 0.115), r + c.wheelY[k * 2 + j], a), this.q.setFromEuler(this.e.set(c.roll, k ? c.steer : 0, 0)), this.sc.set(own ? r : r * 0.98, r, r)).premultiply(this.m);
        if (own && s < 0) c.wheels[k * 2 + j].multiply(ABOUT); // the outer side of the rim faces out
      }));
    }
    // what belongs to the car being driven moves in the same frame as the car
    if (this.wiping) { this.moving.setMatrixAt(0, this.wiping.frame); this.moving.instanceMatrix.needsUpdate = true; }
    if (this.seated) this.cockpit.place(this.seated.frame, this.seated.x, this.seated.y, this.seated.z, this.seated.yaw, this.seated.shape.half);
    if (!any) return;
    this.steering.count = 0;
    const own = [...this.adopted.values()].flatMap((a) => a.wheels.flat());
    for (const w of [...this.wheels, ...own, ...this.parked]) if (w) w.count = 0;
    for (const lod of [0, 1, 2]) { for (const p of this.parts[lod]) { p.body.count = p.glass.count = p.trim.count = 0; for (const m of p.more ?? []) m.count = 0; } }
    for (const c of this.list) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d > 280 || !view.sees(c.x, 0.8, c.z, 4.5)) continue; // the ball also covers the car's shadow
      const lod = d < NEXT ? 0 : d < CLOSE ? 1 : 2, p = this.parts[lod][c.type], i = p.body.count, mine = this.adopted.get(c.type)?.wheels[lod], w = this.wheels[lod === 2 ? RIMS.length * 2 : lod * RIMS.length + RIMS.indexOf(RIM_OF.get(c.shape) ?? 'plain')];
      for (const m of [p.body, p.glass, p.trim]) { m.setMatrixAt(i, c.frame); m.count = i + 1; }
      p.body.setColorAt(i, c.color);
      // two levels of detail share these, so each keeps its own count
      for (const m of p.more ?? []) { if (m.userData.tinted) m.setColorAt(m.count, c.color); m.setMatrixAt(m.count++, c.frame); }
      const rest = this.parked[c.type];
      if (rest && lod < 2 && c !== this.wiping) rest.setMatrixAt(rest.count++, c.frame);
      if (lod < 2 && SEAT.has(c.shape) && !this.bare.has(c.shape)) this.steering.setMatrixAt(this.steering.count++, column(c.shape, c.steer, c.frame));
      for (const o of mine?.length ? mine : [w]) for (const q of c.wheels) o.setMatrixAt(o.count++, q);
    }
    for (const m of [this.steering, ...this.wheels, ...own, ...this.parked.filter(Boolean), ...this.parts.flat().flatMap((p) => [p.body, p.glass, p.trim, ...(p.more ?? [])])]) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
