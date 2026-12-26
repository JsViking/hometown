// Entrances of 12 к1, after street panoramas (used as reference only): deep flat-roofed lobbies of white tiles with a grey fascia of three boards,
// an open recess with a service door on the left, a front of dark steel and glass on the right, a paved landing and as many steps as the ground asks for.
import * as THREE from 'three/webgpu';
import { T, box, cyl, merge, paint, painted, noiseTexture } from './util';
import { AMOUNT, layer, masonry, nearby, onBox } from './textures';
import { plate, Sheet, fit, type Cell, type Pen } from './busstop';
import { meshSheet, notices, watched } from './entrance';
import { damp } from './weather';
import { EVENING } from './hour';
import type { Collision } from './collision';
import type { P2 } from './map';

type G = THREE.BufferGeometry;
/** Own axes: x to the right as one faces the house, z out of the wall, y from the landing; the ground lies `F` lower. */
export interface Lobby { x: number; z: number; yaw: number; no: number }
const A = -4.05, M = -2.2, B = 2.3, D = 5.6, TOP = 3.3, L = M + 0.11, R = B - 0.11, FACE = D - 0.12, EDGE = D + 1.55, TREAD = 0.32, X0 = -2.4, X1 = 2.75;
/** Steps in front of every door: the street falls towards entrance 1. */
const RISERS: Record<number, number> = { 1: 5, 2: 3, 3: 3, 4: 2, 5: 2, 6: 1, 7: 0 };
const LAMPS = [-1.35, 1.15].map((x) => new THREE.Vector3(x, TOP - 0.14, D + 0.26));
const STEEL = 0x34353a, BAR = 0x2b2c30, RAIL = 0x6f7b86, WHITE = 0xe4e3dd, FOOT = 0x4a5254;

const rod = (pts: [number, number, number][], r: number, c: number, seg = 24, round = 0.05) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', round), seg, r, 10), c);
/** A flat sheet by its edges, its face at `z`. */
const flat = (x0: number, x1: number, y0: number, y1: number, z: number, d: number, c: number, bevel = 0.004) => paint(plate(x1 - x0, y1 - y0, d, 0.004, bevel).translate((x0 + x1) / 2, (y0 + y1) / 2, z - d / 2), c);
const round = (r: number, d: number, x: number, y: number, z: number, c: number, seg = 18) => paint(new THREE.CylinderGeometry(r, r, d, seg).rotateX(Math.PI / 2).translate(x, y, z), c);

/** Panes of the front: x0, x1, y0, y1. */
const COLUMNS: P2[] = [[L + 0.1, -1.05], [-0.98, -0.05], [0.13, 1.1], [1.17, R - 0.09]];
const PANES = [...COLUMNS.map(([a, b]) => [a, b, 2.26, 3.2]), ...COLUMNS.slice(2).map(([a, b]) => [a, b, 0.95, 2.12])];

function walls(F: number) {
  const tile: G[] = [], plain: G[] = [], h = TOP + F, y = (TOP - F) / 2;
  for (const [x, s] of [[A, -1], [B, 1]] as const) {
    tile.push(box(0.1, h, D - 0.12, x + s * 0.06, y, (D - 0.12) / 2, 0xffffff));
    plain.push(box(0.1, h, D - 0.1, x - s * 0.05, y, (D - 0.1) / 2, WHITE), box(0.24, h, 0.14, x, y, D - 0.06, WHITE));
  }
  plain.push(box(0.22, h, D - 0.02, M, y, (D - 0.02) / 2, WHITE), box(M - A, h, 0.08, (A + M) / 2, y, 0.05, WHITE));
  // the dark painted foot
  for (const [w, x, z, d] of [[0.012, A + 0.006, D / 2, D - 0.1], [0.236, M, D / 2, D], [M - A, (A + M) / 2, 0.095, 0.02]] as const) plain.push(box(w, 0.32, d, x, 0.16 - F, z, FOOT));
  for (const x of [A, B]) plain.push(box(0.25, 0.32, 0.15, x, 0.16 - F, D - 0.06, FOOT));
  // ceiling with the joint of two slabs
  plain.push(box(B - A + 0.5, 0.05, D + 0.6, (A + B) / 2, TOP + 0.025, (D + 0.6) / 2, 0xd3d2cb), box(B - A, 0.004, 0.02, (A + B) / 2, TOP - 0.001, D * 0.55, 0x8f8e88));
  return { tile: merge(tile), plain: merge(plain) };
}
/** Three overlapping boards all round, every upper one a little further out, with cover strips over their joints. */
function fascia() {
  const g: G[] = [], X = (A + B) / 2, W = B - A;
  for (let i = 0; i < 3; i++) {
    const o = 0.34 + i * 0.035, y = TOP + 0.14 + i * 0.205, front = D + 0.72 + i * 0.035, c = [0x626971, 0x6b727a, 0x727981][i];
    g.push(box(W + o * 2, 0.2, 0.03, X, y, front, c));
    for (const s of [-1, 1]) g.push(box(0.03, 0.2, front, X + s * (W / 2 + o - 0.015), y, front / 2, c));
    for (const x of [-2.55, 0.55]) g.push(box(0.05, 0.2, 0.008, X + 0.9 + x, y, front + 0.018, 0x565c63));
  }
  g.push(box(W + 0.62, 0.56, D + 0.66, X, TOP + 0.33, (D + 0.66) / 2, 0x3f4449), box(W + 0.86, 0.025, D + 0.84, X, TOP + 0.665, (D + 0.84) / 2, 0x7d848b));
  // the lower edge turned in, a drip on it
  g.push(box(W + 0.66, 0.03, 0.12, X, TOP + 0.03, D + 0.66, 0x555b62));
  return merge(g);
}
/** What is made of steel under dark enamel. */
function front() {
  const g: G[] = [], rest: G[] = [], glass: G[] = [];
  // sheets: the narrow one left of the leaf, the leaf, the strip with the intercom, the sheet under the panes
  g.push(box(R - L, TOP, 0.03, (L + R) / 2, TOP / 2, FACE - 0.09, 0x141517));
  g.push(flat(L + 0.07, -1.47, 0.03, 2.16, FACE, 0.05, STEEL), flat(-1.455, -0.45, 0.03, 2.15, FACE + 0.012, 0.055, STEEL), flat(-0.44, -0.02, 0.03, 2.16, FACE, 0.05, STEEL), flat(0.1, R - 0.06, 0.03, 0.86, FACE, 0.05, STEEL));
  for (const x of [L + 0.035, 0.04, R - 0.03]) g.push(flat(x - 0.045, x + 0.045, 0, TOP, FACE + 0.035, 0.1, BAR));
  for (const x of [-1.015, 1.135]) g.push(flat(x - 0.032, x + 0.032, x > 0 ? 0.9 : 2.2, TOP, FACE + 0.028, 0.09, BAR));
  for (const [a, b, y] of [[L, R, 2.205], [L, R, TOP - 0.05], [L, R, 0.02], [0.04, R, 0.905]]) g.push(flat(a, b, y - 0.042, y + 0.042, FACE + 0.03, 0.09, BAR));
  for (const [a, b, y0, y1] of PANES) {
    glass.push(new THREE.PlaneGeometry(b - a + 0.02, y1 - y0 + 0.02).translate((a + b) / 2, (y0 + y1) / 2, FACE - 0.03));
    // beads
    for (const x of [a, b]) g.push(box(0.016, y1 - y0, 0.02, x, (y0 + y1) / 2, FACE - 0.012, 0x1c1d20)); for (const y of [y0, y1]) g.push(box(b - a, 0.016, 0.02, (a + b) / 2, y, FACE - 0.012, 0x1c1d20));
  }
  for (const y of [0.35, 1.1, 1.85]) g.push(cyl(0.014, 0.014, 0.15, -1.463, y, FACE + 0.022, BAR, 14));
  // pull, lock, closer
  rest.push(rod([[-0.53, 0.86, FACE + 0.01], [-0.53, 0.87, FACE + 0.07], [-0.53, 1.2, FACE + 0.07], [-0.53, 1.21, FACE + 0.01]], 0.013, 0x17181a), flat(-0.6, -0.5, 1.26, 1.36, FACE + 0.02, 0.01, 0x8d9296, 0.002), round(0.008, 0.008, -0.55, 1.31, FACE + 0.022, 0x0b0b0c), box(0.26, 0.06, 0.05, -0.72, 2.08, FACE + 0.035, 0x7b8084), box(0.2, 0.012, 0.02, -0.55, 2.125, FACE + 0.055, 0x6c7074));
  // intercom with its keys and reader, the camera above it, a lit call button for guests in wheelchairs lower down
  const x = -0.23;
  rest.push(flat(x - 0.07, x + 0.07, 1.28, 1.55, FACE + 0.03, 0.03, 0x8f9498), flat(x - 0.05, x + 0.05, 1.485, 1.53, FACE + 0.034, 0.006, 0x0b0f16, 0.002), round(0.012, 0.006, x, 1.305, FACE + 0.033, 0xd2d5d6));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) rest.push(round(0.0105, 0.007, x - 0.032 + c * 0.032, 1.45 - r * 0.034, FACE + 0.033, 0xd9dcde, 12));
  rest.push(flat(x - 0.045, x + 0.045, 1.64, 1.8, FACE + 0.035, 0.035, 0x0f1012, 0.008), round(0.016, 0.006, x, 1.75, FACE + 0.037, 0x05070c, 20), round(0.01, 0.005, x, 1.69, FACE + 0.037, 0xeef0f0));
  // service door in the recess
  const s = (A + M) / 2 + 0.28;
  return { steel: merge(g), rest, glass: merge(glass), service: (F: number) => [flat(s - 0.52, s + 0.52, 0.02 - F, 2.12 - F, 0.13, 0.05, 0x3c4345), flat(s - 0.46, s + 0.46, 0.05 - F, 2.06 - F, 0.15, 0.04, 0x474f50), box(0.03, 0.16, 0.05, s - 0.38, 1.05 - F, 0.17, 0x9ea3a4), round(0.012, 0.01, s - 0.38, 1.2 - F, 0.155, 0x111213), ...[0.35, 1.7].map((y) => cyl(0.012, 0.012, 0.12, s + 0.49, y - F, 0.14, 0x2c3132, 12))] };
}

function lamps() {
  const g: G[] = [], globes: G[] = [];
  for (const l of LAMPS) { g.push(cyl(0.055, 0.065, 0.07, l.x, TOP - 0.03, l.z, 0xb9b8b0, 20)); globes.push(paint(new THREE.SphereGeometry(0.085, 24, 16).translate(l.x, l.y, l.z), 0xffffff)); }
  // the wire between them, held by clips
  g.push(rod([[LAMPS[0].x, TOP - 0.008, LAMPS[0].z], [-0.4, TOP - 0.016, LAMPS[0].z - 0.04], [0.4, TOP - 0.01, LAMPS[0].z - 0.02], [LAMPS[1].x, TOP - 0.008, LAMPS[1].z]], 0.007, 0xd8d5c8, 40));
  return { g, globes: merge(globes) };
}
/** Plank on bent legs in front of the glass; every other one has a back. */
function bench(back: boolean) {
  const g: G[] = [], z = D + 0.36, WOOD = [0x5a3322, 0x613826], LEG = 0x1d1e21;
  for (let i = 0; i < 3; i++) g.push(paint(plate(1.62, 0.115, 0.036, 0.012, 0.005).rotateX(Math.PI / 2).translate(1.12, 0.45, z - 0.125 + i * 0.125), WOOD[i % 2]));
  for (const x of [0.46, 1.78]) {
    g.push(rod([[x, 0, z + 0.2], [x, 0.24, z + 0.19], [x, 0.415, z + 0.14], [x, 0.42, z - 0.12], [x, 0.24, z - 0.17], [x, 0, z - 0.18]], 0.019, LEG, 30, 0.4), cyl(0.04, 0.04, 0.01, x, 0.005, z + 0.2, LEG, 16), cyl(0.04, 0.04, 0.01, x, 0.005, z - 0.18, LEG, 16));
    if (back) g.push(rod([[x, 0.42, z - 0.1], [x, 0.62, z - 0.18], [x, 0.9, z - 0.23]], 0.018, LEG), rod([[x, 0.62, z - 0.17], [x, 0.66, z + 0.02], [x, 0.6, z + 0.17], [x, 0.42, z + 0.16]], 0.016, LEG, 24, 0.4));
  }
  if (back) for (const y of [0.66, 0.82]) g.push(paint(plate(1.62, 0.115, 0.03, 0.012, 0.005).rotateX(-0.2).translate(1.12, y, z - 0.17 - (y - 0.62) * 0.2), WOOD[y > 0.7 ? 0 : 1]));
  return g;
}
/** Litter bin of green sheet with a round hood, on two posts. */
function bin(x: number, z: number, F: number) {
  const c = 0x1c6a3a, dark = 0x124526, y = -F, hood = new THREE.CylinderGeometry(0.17, 0.17, 0.3, 22, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  return [box(0.34, 0.52, 0.3, x, y + 0.5, z, c), box(0.36, 0.025, 0.32, x, y + 0.76, z, dark), paint(hood.rotateY(Math.PI / 2).translate(x, y + 0.86, z), c), box(0.24, 0.1, 0.012, x, y + 0.82, z + 0.152, 0x0c0d0c), ...[-0.18, 0.18].map((o) => cyl(0.018, 0.018, 0.92, x + o, y + 0.46, z, dark, 12))];
}

/** Landing, steps, rails and the ways for prams. `stone` is walked on; the rest is of painted metal. */
function stairs(n: number, F: number, ramp: boolean) {
  const stone: G[] = [], metal: G[] = [], rise = n ? F / n : F, foot = EDGE + Math.max(0, n - 1) * TREAD;
  stone.push(box(X1 - X0, F, EDGE - D + 0.12, (X0 + X1) / 2, -F / 2, (EDGE + D - 0.12) / 2, 0xffffff));
  for (let i = 1; i < n; i++) { const h = F - i * rise, out = i * 0.1; stone.push(box(X1 - X0 + out, h, TREAD + 0.01, (X0 + X1 - out) / 2, h / 2 - F, EDGE + TREAD * (i - 0.5), 0xffffff)); }
  // grates to wipe one's feet on
  for (const x of [-0.95, 0.02]) { metal.push(box(0.82, 0.006, 0.42, x, 0.002, D + 0.62, 0x17181a)); for (let i = 0; i < 20; i++) metal.push(box(0.006, 0.012, 0.4, x - 0.39 + i * 0.041, 0.007, D + 0.62, 0x5c6266)); }
  if (n > 1) {
    const slope = (z: number) => -Math.max(0, z - EDGE + 0.05) * (F / (foot - EDGE + 0.17));
    for (const [x, from] of [[X0 + 0.1, D + 0.04], [X1 - 0.1, D + 0.5]] as const) {
      const end = foot + 0.12, line = (h: number, z1 = end): [number, number, number][] => [[x, h, from], [x, h, EDGE - 0.05], [x, h + slope(z1), z1]];
      metal.push(rod([...line(0.9), [x, 0.82 + slope(end), end + 0.13], [x, 0.7 + slope(end), end + 0.13]], 0.022, RAIL, 60), rod(line(0.45), 0.013, RAIL, 50));
      for (const [z, y] of [[from + 0.03, 0], [EDGE - 0.08, 0], [end, -F]]) { const top = 0.9 + slope(z); metal.push(cyl(0.018, 0.018, top - y, x, (top + y) / 2, z, RAIL, 14), cyl(0.045, 0.045, 0.008, x, y + 0.004, z, RAIL, 18)); }
    }
  }
  if (n && !ramp) {
    // two channels for the wheels of a pram
    const run = Math.max(0.75, foot - EDGE + 0.45), a = Math.atan2(F, run), long = Math.hypot(F, run) + 0.12;
    for (const x of [-1.95, -1.45]) for (const [w, h, dx, dy] of [[0.17, 0.008, 0, 0], [0.008, 0.05, -0.085, 0.025], [0.008, 0.05, 0.085, 0.025]]) metal.push(box(w, h, long, dx, dy, 0, 0x565d63).rotateX(a).translate(x, -F / 2 + 0.03, EDGE + run / 2 - 0.04));
  }
  return { stone: merge(stone), metal, foot };
}
const SLOPE = { x0: 3.4, x1: 4.45, z0: D + 1.1, z1: D + 3.25 };
/** Ramp of expanded metal beside the steps of entrance 1, with a little bridge to the landing. */
function sideRamp(F: number) {
  const { x0, x1, z0, z1 } = SLOPE, g: G[] = [], long = Math.hypot(z1 - z0, F), a = Math.atan2(F, z1 - z0), w = x1 - x0, x = (x0 + x1) / 2;
  const mesh = merge([new THREE.PlaneGeometry(w, long).rotateX(-Math.PI / 2).rotateX(a).translate(x, -F / 2 + 0.01, (z0 + z1) / 2), new THREE.PlaneGeometry(x1 - X1 + 0.02, z0 - D - 0.05).rotateX(-Math.PI / 2).translate((x1 + X1) / 2, 0.005, (z0 + D + 0.05) / 2)]);
  for (const e of [x0, x1]) {
    g.push(box(0.05, 0.07, long, 0, -0.03, 0, RAIL).rotateX(a).translate(e, -F / 2, (z0 + z1) / 2));
    for (const h of [0.45, 0.9]) g.push(rod(e === x1 ? [[e, h, D + 0.08], [e, h, z0], [e, h - F, z1]] : [[e, h, z0], [e, h - F, z1]], h > 0.5 ? 0.022 : 0.013, RAIL, 50));
    for (const t of [0, 0.5, 1]) { const y = -F * t; g.push(cyl(0.018, 0.018, 0.9 + F + y, e, (0.9 + y - F) / 2, z0 + (z1 - z0) * t, RAIL, 14)); }
  }
  for (const h of [0.45, 0.9]) g.push(rod([[X1, h, D + 0.08], [x1, h, D + 0.08]], h > 0.5 ? 0.022 : 0.013, RAIL, 10));
  g.push(cyl(0.018, 0.018, 0.9 + F, x1, (0.9 - F) / 2, D + 0.08, RAIL, 14), box(x1 - X1, 0.06, 0.05, (x1 + X1) / 2, -0.03, D + 0.08, RAIL), box(x1 - X1, 0.06, 0.05, (x1 + X1) / 2, -0.03, z0, RAIL));
  return { mesh, g };
}

// ---- materials
/** Light of the two globes under the roof, evenings only. */
const glow = (c: any) => LAMPS.reduce((s: any, l) => { const d = T.positionGeometry.sub(T.vec3(l.x, l.y - 0.2, l.z)); return s.add(T.vec3(1, 0.84, 0.6).mul(EVENING ? 0.34 : 0).div(d.dot(d).add(0.35))); }, T.vec3(0)).mul(c);
const colour = () => T.attribute('color', 'vec3');
const lit = (m: any) => { m.emissiveNode = glow(m.colorNode ? colour().mul(m.colorNode) : colour()); return m; };

/** White upright tiles over the dark tiled foot of the house; some are newer, some have lost their glaze. */
function tiles() {
  const m = new THREE.MeshStandardNodeMaterial(), { positionGeometry: p, positionWorld: w, normalGeometry: n, texture, vec2, vec3, float, mix, smoothstep, step, fract, floor, min, abs, fwidth, hash } = T;
  const u = mix(p.x, p.z, step(0.5, abs(n.x))), q = vec2(u.div(0.2), p.y.div(0.4)), f = fract(q), id = floor(q), near = smoothstep(0.35, 0.08, fwidth(q.x));
  const joint = smoothstep(0.02, 0.05, min(min(f.x, f.x.oneMinus()), min(f.y, f.y.oneMinus()).mul(2))).oneMinus().mul(near), one = hash(id.x.add(id.y.mul(57)).add(400));
  const a = texture(noiseTexture(), vec2(w.x.add(w.z).mul(0.21), w.y.mul(0.05))), b = texture(noiseTexture(), vec2(u, p.y).mul(0.6)), skin = onBox(layer('plaster'), 1.6);
  let c = vec3(0.735, 0.74, 0.72).mul(one.mul(0.13).add(0.9)).mul(mix(vec3(1), skin.ratio, AMOUNT.mul(nearby(20, 0.2)).mul(0.35)));
  c = c.mul(smoothstep(0.45, 0.75, a.g).mul(0.2).oneMinus()); // runs from the roof
  c = mix(c, vec3(0.42, 0.37, 0.3), smoothstep(0.93, 0.95, one).mul(smoothstep(0.5, 0.62, b.g)).mul(0.8)); // chipped
  c = mix(c, vec3(0.2, 0.195, 0.185), joint.mul(0.8));
  c = c.mul(smoothstep(0.55, -0.6, p.y).mul(0.3).mul(b.r.add(0.4)).oneMinus());
  m.colorNode = c; m.roughnessNode = float(0.32).add(joint.mul(0.5)).add(b.g.mul(0.15)); return m;
}
/** Dark enamel with a hammered skin, rubbed round the handle, dusty and rusty at the foot. */
function enamel() {
  const m = painted(0.4, 0.15), { positionGeometry: p, normalWorldGeometry: n, normalGeometry: ng, positionWorld: w, texture, vec2, vec3, float, mix, smoothstep, abs, cameraViewMatrix, vec4 } = T, near = nearby(12, 0);
  const q = vec2(p.x.add(w.x.mul(0.13)), p.y), a = texture(noiseTexture(), q.mul(0.5)), b = texture(noiseTexture(), q.mul(vec2(2.1, 0.8)));
  const fine = (d: any) => texture(noiseTexture(64), q.add(d).mul(1.2)).r, e = 0.0016, f0 = fine(vec2(0, 0)), slope = vec2(f0.sub(fine(vec2(e, 0))), f0.sub(fine(vec2(0, e)))).mul(1.1).mul(near);
  let c = vec3(1).mul(a.r.mul(0.35).add(0.84)).mul(mix(float(1), f0.mul(0.6).add(0.7), near));
  c = c.mul(smoothstep(0.4, 0.05, vec2(p.x.add(0.5).mul(1.2), p.y.sub(1.1).mul(0.7)).length().add(a.g.sub(0.5).mul(0.3))).mul(0.3).oneMinus());
  const dust = smoothstep(0.5, 0, p.y).mul(b.r).mul(0.9), rust = smoothstep(0.6, 0.68, b.b.add(smoothstep(0.14, 0, p.y).mul(0.2))).mul(smoothstep(0.3, 0.04, p.y));
  const out = mix(c.mul(colour()), vec3(0.17, 0.155, 0.13), dust.mul(0.55)), done = mix(out, vec3(0.17, 0.075, 0.032).mul(b.g.add(0.5)), rust.mul(0.8));
  m.vertexColors = false; m.colorNode = done; m.roughnessNode = float(0.36).add(a.b.mul(0.2)).add(rust.mul(0.35)).add(dust.mul(0.3));
  const right = vec3(n.z, 0, n.x.negate()); m.normalNode = cameraViewMatrix.mul(vec4(n.add(right.mul(slope.x).add(vec3(0, 1, 0).mul(slope.y)).mul(smoothstep(0.7, 0.9, abs(ng.z)))).normalize(), 0)).xyz.normalize();
  m.emissiveNode = glow(done); return m;
}
/** Sandy paving slabs on the landing; the steps have worn yellow paint along their edges, or none. */
function steps(rise: number, yellow: boolean) {
  const m = new THREE.MeshStandardNodeMaterial(), { positionGeometry: p, positionWorld: w, normalGeometry: n, texture, vec2, vec3, float, mix, smoothstep, step, fract, floor, min, mod, hash, abs } = T, top = step(0.6, n.y), near = nearby(16, 0.15), skin = onBox(layer('concrete'), 1.4), k = AMOUNT.mul(nearby(30, 0.25));
  // bricks laid in twos, crosswise
  const S = 0.2, id = floor(p.xz.div(S)), f = fract(p.xz.div(S)), odd = mod(id.x.add(id.y), 2), half = mix(fract(f.x.mul(2)), fract(f.y.mul(2)), odd), other = mix(f.y, f.x, odd), edge = min(min(half, half.oneMinus()).mul(S / 2), min(other, other.oneMinus()).mul(S));
  const tone = hash(id.x.mul(2).add(id.y.mul(91)).add(mix(step(0.5, f.x), step(0.5, f.y), odd)).add(900)), a = texture(noiseTexture(), w.xz.mul(0.23)), b = texture(noiseTexture(), w.xz.mul(0.9));
  const bricks = vec3(0.36, 0.285, 0.175).mul(tone.mul(0.3).add(0.8)).mul(smoothstep(0.0015, 0.006, edge).oneMinus().mul(near).mul(0.6).oneMinus()).mul(smoothstep(0.42, 0.62, a.r.mul(0.6).add(b.g.mul(0.4))).mul(0.42).oneMinus());
  const grey = vec3(0.25, 0.245, 0.23).mul(b.r.mul(0.4).add(0.8));
  // yellow along the nose and down the face, worn off where people walk
  const v = texture(noiseTexture(), vec2(p.x.add(p.z), p.y.add(w.x)).mul(vec2(1.3, 1.9))), nose = float(EDGE), depth = p.z.sub(nose), into = mix(nose.sub(p.z), fract(depth.negate().div(TREAD)).mul(TREAD), step(0, depth)), line = smoothstep(0.17, 0.15, into);
  const worn = smoothstep(0.42, 0.5, v.r.mul(0.6).add(b.g.mul(0.35)).add(smoothstep(1.2, 0.2, abs(p.x.add(0.6))).mul(0.12)).sub(0.02));
  const gold = vec3(0.52, 0.33, 0.055).mul(v.g.mul(0.5).add(0.7)), painted_ = (c: any, on: any) => (yellow ? mix(c, gold, on.mul(worn.oneMinus().mul(0.92))) : c);
  const face = painted_(grey.mul(smoothstep(0, 0.35, fract(p.y.negate().div(rise)).oneMinus()).mul(0.25).add(0.75)), step(0.001, float(rise)));
  const walk = painted_(mix(bricks, grey, step(0.001, depth)), line);
  const c = mix(face, walk, top).mul(mix(vec3(1), skin.ratio, k.mul(0.8))).mul(damp(0.66));
  m.colorNode = c; m.normalNode = skin.normal(k.mul(0.8)); m.roughnessNode = float(0.88).mul(damp(0.55)); m.emissiveNode = glow(c); return m;
}
/** Glass with a lobby seen behind it: a pale wall over green panels, a white inner door with panes, a tiled floor. The rays are followed to a wall a little way in. */
function pane() {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.05, color: 0x0b0e10, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.03 }), { positionGeometry: p, positionWorld: w, cameraPosition, normalWorldGeometry: n, vec3, vec2, float, mix, smoothstep, step, abs, fract, texture } = T;
  const v = w.sub(cameraPosition).normalize(), into = v.dot(n).negate().max(0.08), DEEP = 1.7, right = vec3(n.z, 0, n.x.negate()), t = float(DEEP).div(into), y1 = p.y.add(v.y.mul(t));
  // the ray meets the floor or the ceiling first, or the wall
  const down = p.y.div(v.y.negate().max(0.001)), up = float(TOP - 0.2).sub(p.y).div(v.y.max(0.001)), hit = t.min(down).min(up), x = p.x.add(v.dot(right).mul(hit)), y = p.y.add(v.y.mul(hit)), in_ = into.mul(hit).div(DEEP);
  const bar = (c: number, h: number, q: any) => smoothstep(h, h - 0.012, abs(q.sub(c))), wall = mix(vec3(0.16, 0.25, 0.22), vec3(0.42, 0.42, 0.38), smoothstep(1.48, 1.5, y));
  const frame = bar(-1.5, 0.06, x).max(bar(-0.5, 0.06, x)).max(bar(0.5, 0.06, x)).max(bar(1.5, 0.05, x)).max(bar(2.1, 0.06, y)).max(bar(0.95, 0.05, y)).mul(step(y, 2.16)).mul(step(abs(x), 1.56)), door = step(abs(x), 1.5).mul(step(y, 2.1));
  let c = mix(wall, vec3(0.06, 0.07, 0.07), door); c = mix(c, vec3(0.6, 0.6, 0.57), frame);
  const floor = step(down, t.min(up)), tile = fract(vec2(x, in_.mul(DEEP)).div(0.3)), lines = step(0.05, tile.x).mul(step(0.05, tile.y));
  c = mix(c, vec3(0.2, 0.17, 0.14).mul(lines.mul(0.25).add(0.75)), floor); c = mix(c, vec3(0.45), step(up, t.min(down)));
  const dust = texture(noiseTexture(), vec2(p.x.add(w.z.mul(0.1)), p.y).mul(vec2(0.5, 0.9))).g;
  m.emissiveNode = c.mul(EVENING ? vec3(0.95, 0.76, 0.5) : vec3(0.1, 0.115, 0.125)).mul(in_.mul(EVENING ? -0.25 : -0.55).add(1)).add(vec3(0.012).mul(dust)); m.colorNode = vec3(0.02, 0.026, 0.028).add(dust.mul(0.02)); return m;
}

// ---- prints
function numberPlate(g: Pen, w: number, h: number, no: number) {
  g.fillStyle = '#d9d2a4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8d8764'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  g.fillStyle = '#23211c'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, `ПОДЪЕЗД № ${no}`, w / 2, h * 0.33, 46, w * 0.84, 700); fit(g, `кв. ${64 * (no - 1) + 1} - ${64 * no}`, w / 2, h * 0.7, 44, w * 0.8, 700);
  for (const x of [13, w - 13]) { g.fillStyle = '#6d6850'; g.beginPath(); g.arc(x, h / 2, 4, 0, 7); g.fill(); }
}
function ways(g: Pen, w: number, h: number) { // the blue sign of a way without barriers
  g.fillStyle = '#1b63c0'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(w * 0.46, h * 0.2, 8, 0, 7); g.fill();
  g.beginPath(); g.moveTo(w * 0.46, h * 0.32); g.lineTo(w * 0.48, h * 0.55); g.lineTo(w * 0.7, h * 0.56); g.lineTo(w * 0.82, h * 0.8); g.stroke(); g.beginPath(); g.arc(w * 0.44, h * 0.64, w * 0.22, 0.2, 4.2); g.stroke();
}
function service(g: Pen, w: number, h: number) { g.fillStyle = '#e8d21f'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2612'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ДОМОФОН', w / 2, 20, 22, w - 12, 700); for (let i = 0; i < 4; i++) g.fillRect(12, 42 + i * 13, w - 24 - (i % 2) * 20, 4); }

export function buildLobbies(scene: THREE.Scene, col: Collision, list: Lobby[]) {
  if (!list.length) return;
  const boards = fascia(), { steel, rest, glass, service: serviceDoor } = front(), { g: lampParts, globes } = lamps();
  const tileMat = tiles(), wallMat = lit(masonry()), boardMat = painted(0.45, 0.2), steelMat = enamel(), paneMat = pane(), dull = lit(painted(0.5, 0.15)), stepMats = new Map<string, THREE.Material>();
  { const { positionWorld: w, texture, vec2, smoothstep, float } = T, a = texture(noiseTexture(), vec2(w.x.add(w.z).mul(0.6), w.y.mul(0.12))), b = texture(noiseTexture(), vec2(w.x.sub(w.z), w.y).mul(0.17)); boardMat.colorNode = T.vec3(1).mul(a.g.mul(0.3).add(0.78)).mul(smoothstep(0.5, 0.7, b.r).mul(0.22).oneMinus()); boardMat.roughnessNode = float(0.42).add(a.r.mul(0.25)); }
  const bulb = new THREE.MeshStandardNodeMaterial({ color: 0xd9d8cc, roughness: 0.25 }); bulb.emissiveNode = EVENING ? T.vec3(4.4, 3.6, 2.4) : T.vec3(0.07);
  const sheet = new Sheet(2048, 1100), cells = list.map((l) => sheet.add(320, 170, (g) => numberPlate(g, 320, 170, l.no)));
  const seen = sheet.add(150, 220, (g) => watched(g, 150, 220)), blue = sheet.add(100, 100, (g) => ways(g, 100, 100)), yellow = sheet.add(120, 100, (g) => service(g, 120, 100)), board = sheet.add(560, 1000, (g) => notices(g, 560, 1000));
  const show = (c: Cell, w: number, h: number, x: number, y: number, z: number, turn = 0) => { const g = new THREE.PlaneGeometry(w, h).rotateZ(turn).translate(x, y, z), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (c.x + uv.getX(k) * c.w) / sheet.W, 1 - (c.y + (1 - uv.getY(k)) * c.h) / sheet.H); return g; };
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  const print = new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.4 }); print.emissiveNode = glow(T.texture(t).rgb);

  list.forEach((l, i) => {
    const n = RISERS[l.no], F = n ? n * 0.15 + 0.02 : 0.05, ramp = l.no === 1, { tile, plain } = walls(F), { stone, metal, foot } = stairs(n, F, ramp);
    const put = (g: G, m: THREE.Material, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(l.x, F, l.z); o.rotation.y = l.yaw; o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
    const kind = `${n && F / n}/${l.no !== 3}`; if (!stepMats.has(kind)) stepMats.set(kind, steps(n ? F / n : F, l.no !== 3));
    const small: G[] = [...rest, ...lampParts, ...metal, ...serviceDoor(F), ...bench(l.no % 2 === 1), ...bin(ramp ? 3.08 : 3.15, ramp ? D + 2 : D + 0.75, F)];
    const paper = [show(cells[i], 0.25, 0.133, -0.23, 2.03, FACE + 0.004), show(blue, 0.075, 0.075, -0.2, 1.9, FACE + 0.004), show(seen, 0.09, 0.132, -0.34, 1.66, FACE + 0.004, 0.03), show(yellow, 0.07, 0.058, -0.33, 1.52, FACE + 0.004, -0.12)];
    if (ramp) { // the letter box on the pier
      small.push(paint(plate(0.42, 0.5, 0.26, 0.03, 0.012).translate(M, 1.45, D + 0.14), 0x1d3f9e), box(0.44, 0.03, 0.28, M, 1.71, D + 0.14, 0x17337f), box(0.28, 0.025, 0.012, M, 1.6, D + 0.272, 0x0c0e14), box(0.3, 0.12, 0.004, M, 1.42, D + 0.271, 0xe8eaee));
      const r = sideRamp(F); small.push(...r.g); put(r.mesh, meshSheet(1.05, 2.3));
    }
    if (l.no === 2) { // a notice board on the lawn by the corner
      const x = 5.4, z = D + 4.4; for (const o of [-0.68, 0.68]) small.push(box(0.05, 1.95, 0.05, x + o, 0.975 - F, z, 0x7f878c)); small.push(box(1.4, 1.14, 0.05, x, 1.36 - F, z, 0x8b9398), box(1.3, 1.04, 0.01, x, 1.36 - F, z + 0.028, 0xc7ccd0));
      for (const o of [-0.32, 0.32]) paper.push(show(board, 0.58, 0.98, x + o, 1.36 - F, z + 0.036));
    }
    put(tile, tileMat); put(plain, wallMat); put(boards, boardMat); put(steel, steelMat); put(glass, paneMat, false); put(globes, bulb, false); put(stone, stepMats.get(kind)!); put(merge(small), dull); put(merge(paper), print, false);

    // to walk on and to bump into
    const c = Math.cos(l.yaw), s = Math.sin(l.yaw), at = (x: number, z: number): P2 => [l.x + x * c + z * s, l.z - x * s + z * c], solid = (x0: number, x1: number, z0: number, z1: number, h: number) => { const p = at((x0 + x1) / 2, (z0 + z1) / 2); col.box(p[0], p[1], (x1 - x0) / 2, (z1 - z0) / 2, l.yaw, h); };
    const edge = (x0: number, z0: number, x1: number, z1: number, h: number) => { const a = at(x0, z0), b = at(x1, z1); col.segment(a[0], a[1], b[0], b[1], h); };
    solid(A - 0.11, A + 0.11, 0, D, 3); solid(M - 0.11, B + 0.11, 0, D, 3); solid(0.3, 1.94, D, D + 0.6, F + 0.5);
    const b = at(ramp ? 3.08 : 3.15, ramp ? D + 2 : D + 0.75); col.disc(b[0], b[1], 0.2);
    const mid = (X0 + X1) / 2, half = (X1 - X0) / 2;
    if (!n) { col.floor(at(mid, D), at(mid, EDGE), half, F); return; }
    const end = foot + 0.16;
    col.floor(at(mid, D), at(mid, EDGE - 0.1), half, F); col.floor(at(mid, end), at(mid, EDGE - 0.1), half, 0, F); edge(X0, end, X1, end, 0.13);
    if (n > 1) { edge(X0 + 0.1, D, X0 + 0.1, foot + 0.2, F + 0.9); edge(X1 - 0.1, D + (ramp ? 1.1 : 0.5), X1 - 0.1, foot + 0.2, F + 0.9); }
    if (ramp) {
      const { x0, x1, z0, z1 } = SLOPE, m = (x0 + x1) / 2;
      col.floor(at((X1 + x1) / 2, D), at((X1 + x1) / 2, z0), (x1 - X1) / 2 + 0.05, F); col.floor(at(m, z1 + 0.1), at(m, z0), (x1 - x0) / 2, 0, F);
      edge(x1, D, x1, z1, F + 0.9); edge(x0, z0, x0, z1, F + 0.9); edge(X1, z0, x0, z0, F + 0.9); edge(X1, D + 0.05, x1, D + 0.05, F + 0.9); edge(x0, z1 + 0.05, x1, z1 + 0.05, 0.13);
    }
  });
}
