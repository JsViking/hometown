import { LAYER } from './view';
import * as THREE from 'three/webgpu';
import { town, inPlay, centroid, rng, type Building, type P2 } from './map';
import { T, noiseTexture, box, merge, paint, place, painted, instanced, sign } from './util';
import type { Collision } from './collision';
import { yardBench, slatBench } from './yard';

/** How one bay (a vertical strip of wall) looks. */
const PLAIN = 0, TILED = 1, STAIR = 2, SMOOTH = 3;

interface Style {
  fh: number; bay: number; plinth: number; top: number;
  base: number; accent: number; plinthColor: number;
  win: [number, number]; loggia: number; seams: number;
  /** Letters repeat along the facade: W window, A window in an accent panel, L loggia, S stairwell, _ blank. */
  street: string; yard: string; end: string;
  /** Walls up to this length take the `end` letters. */
  endMax: number;
}
const S = (s: Partial<Style>): Style => ({
  fh: 2.8, bay: 3.3, plinth: 0.9, top: 0.9, base: 0xe6e5e0, accent: 0xe0b23a, plinthColor: 0x6f6e6c,
  win: [1.5, 1.45], loggia: 0xd9d9d6, seams: 1, street: 'W', yard: 'W', end: '_W_', endMax: 0, ...s,
});
const STYLES: Record<string, Style> = {
  white: S({ endMax: 20, yard: 'WWWSWWW', street: 'LWWLWWL', accent: 0xcb7a22, base: 0xcfc8b7, plinth: 1.2, plinthColor: 0x57585c }),
  blue: S({ endMax: 20, base: 0xd3d4d0, accent: 0x5b93b5, loggia: 0xb9b2a2, street: 'LAAAL', yard: 'LAASAAL', end: '____', win: [1.45, 1.45], plinth: 1.1 }),
  slab: S({ endMax: 20, base: 0xd3d5d3, loggia: 0xe6e5e0, bay: 3.06, street: 'LLLLLLLLLLLL', yard: 'WWWWWLLWWWWW', end: '_W__W', win: [1.9, 1.5], plinth: 1.2, plinthColor: 0x25272a, top: 1.4 }),
  tower: S({ endMax: 20, base: 0xc9ccca, accent: 0xa8adae, loggia: 0xb8b2a6, street: 'LWWL', yard: 'LWWL', end: 'W_LW', top: 1.6 }),
  brickYellow: S({ base: 0xe2d2a4, accent: 0xe0c48e, plinthColor: 0x7e2f27, fh: 3.2, bay: 3, seams: 0, win: [1.3, 1.75], plinth: 0.8, top: 0.5, end: 'W' }),
  school: S({ base: 0xe4e6e6, accent: 0x9dbccb, fh: 3.4, bay: 3.6, win: [2.7, 1.9], street: 'WAAW', yard: 'WAAW', end: 'WA', plinth: 0.6 }),
  campus: S({ fh: 3.3, plinth: 0.9, top: 1.7 }),
  garden: S({ fh: 3.2, plinth: 0.5, top: 0.9 }),
  nursery: S({ base: 0xe6e8e7, accent: 0xa6cbd6, fh: 3.2, bay: 3.4, win: [2.2, 1.7], street: 'WAW', yard: 'WAW', end: '_', endMax: 9, plinth: 0.5 }),
  kinder: S({ endMax: 10, base: 0xd8caa6, accent: 0xc3b48c, fh: 3.2, bay: 3.4, win: [2.2, 1.7], street: 'WWAW', yard: 'WWAW', end: '_', plinth: 0.5 }),
  market: S({ base: 0xe7e7e4, fh: 3.9, bay: 5, win: [3.6, 2.2], seams: 0, plinth: 0.4, top: 1, street: '_', yard: '_', end: '_' }),
  pavilion: S({ base: 0xd9d0b0, fh: 3.2, bay: 3.4, win: [1.8, 1.4], seams: 0, plinth: 0.3, top: 0.4, street: '_', yard: 'W_', end: '_' }),
  lodge: S({ base: 0xdcc23c, plinthColor: 0x59514b, fh: 2.9, bay: 3.4, seams: 0, plinth: 0.5, top: 0, street: '_', yard: '_', end: '_' }),
  kiosk: S({ base: 0x3a3c3e, fh: 2.6, bay: 3, seams: 0, plinth: 0.2, top: 0.2, street: '_', yard: '_', end: '_' }),
  retail: S({ base: 0x5c4438, fh: 3.2, bay: 3.4, win: [2.7, 1.9], seams: 0, plinth: 0.3, top: 0.4, street: 'W', yard: 'W_', end: 'W' }),
  cottage: S({ base: 0xc9b797, fh: 2.9, bay: 3.4, win: [1.2, 1.35], seams: 0, plinth: 0.5, top: 0, street: 'W', yard: 'W', end: 'W' }),
  industrial: S({ base: 0xa9acad, fh: 3.6, bay: 6, win: [4.2, 1.2], street: 'W', yard: 'W_', end: '_W', plinth: 0.5 }),
  service: S({ base: 0xd8d8d4, accent: 0x3c6aa0, fh: 2.9, bay: 4, seams: 0, plinth: 0.3, top: 0.2, street: '_', yard: '_', end: '_', win: [1, 1] }),
  veranda: S({ base: 0xb98a4a, fh: 2.5, bay: 3, seams: 0, plinth: 0.3, top: 0.1, street: '_', yard: '_', end: '_' }),
};

export const heightOf = (b: Building) => { const s = STYLES[b.style]; return s.plinth + b.levels * s.fh + s.top; };

function wallMaterial() {
  const { attribute, texture, mix, smoothstep, fract, abs, step, vec2, vec3, float, min, positionWorld } = T;
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.88 });
  // face: metres from the bay's left edge, height, bay width, kind; grid: floor height, plinth, seams, far windows
  const face = attribute('face', 'vec4'), grid = attribute('grid', 'vec4');
  const base = attribute('base', 'vec3'), accent = attribute('accent', 'vec3'), plinthC = attribute('plinthC', 'vec3');
  const u = face.x, y = face.y, w = face.z, kind = face.w;
  const f = y.sub(grid.y).div(grid.x), cell = fract(f), s = u.div(w);
  const n = texture(noiseTexture(), vec2(positionWorld.x.add(positionWorld.z), y).mul(0.045));
  const streak = texture(noiseTexture(), vec2(positionWorld.x.add(positionWorld.z).mul(0.16), y.mul(0.012)));
  const edge = min(min(s, s.oneMinus()).mul(w), min(cell, cell.oneMinus()).mul(grid.x));
  const seam = smoothstep(0.012, 0.035, edge);
  const inCell = smoothstep(0.1, 0.13, edge);
  const tiles = fract(vec2(u.div(0.3), y.div(0.3))), tj = min(min(tiles.x, tiles.y), min(tiles.x.oneMinus(), tiles.y.oneMinus()));
  const tiled = mix(accent.mul(1.35), accent, smoothstep(0.02, 0.1, tj)).mul(n.g.mul(0.3).add(0.85));
  // stairwell: accent field with light vertical ribs and a cross rib on every floor
  const rib = smoothstep(0.42, 0.45, abs(fract(s.mul(3)).sub(0.5))).max(smoothstep(0.455, 0.47, abs(cell.sub(0.5))));
  // 2 к2 has five thin ribs, and the cross ribs run along the floor slabs
  const own = step(grid.w, -0.5), five = smoothstep(0.13, 0.1, abs(fract(s.sub(0.035).div(0.19)).sub(0.5))).mul(step(abs(s.sub(0.51)), 0.44));
  const stair = mix(accent, vec3(0.8), mix(rib, five.max(smoothstep(0.478, 0.484, abs(cell.sub(0.5)))), own));
  const is = (k: number) => step(abs(kind.sub(k)), 0.5);
  const above = smoothstep(0, 0.01, f);
  let c = base.mul(n.r.mul(0.12).add(0.94));
  c = mix(c, tiled, is(TILED).mul(inCell).mul(above));
  c = mix(c, stair, is(STAIR).mul(step(1, f)));
  c = c.mul(mix(float(1), seam.mul(0.38).add(0.62), grid.z.mul(is(STAIR).oneMinus())));
  c = c.mul(streak.b.mul(0.2).add(0.88));
  // painted windows for buildings in the distance
  const wx = smoothstep(0.24, 0.22, abs(s.sub(0.5))), wy = smoothstep(0.27, 0.25, abs(cell.sub(0.55)));
  const farWin = wx.mul(wy).mul(grid.w.max(0)).mul(above);
  c = mix(c, vec3(0.1, 0.13, 0.17), farWin);
  // whitewashed ground floor
  c = mix(c, vec3(0.8, 0.8, 0.77).mul(n.r.mul(0.14).add(0.9)).mul(seam.mul(0.2).add(0.8)), step(grid.w, -0.5).mul(step(f, 1)));
  const plinth = plinthC.mul(n.a.mul(0.3).add(0.8)).mul(mix(float(1), smoothstep(0.01, 0.05, tj).mul(0.3).add(0.7), own));
  mat.colorNode = mix(plinth, c, step(grid.y, y));
  mat.roughnessNode = mix(float(0.9), float(0.25), farWin);
  return mat;
}

function glassMaterial() {
  const { mix, step, vec3, hash, instanceIndex, float, positionGeometry, fract, smoothstep, abs, texture, positionWorld } = T;
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.06, metalness: 0.55 });
  const h = hash(instanceIndex), h2 = hash(instanceIndex.add(911));
  // some windows have curtains or blinds behind the pane
  const curtain = step(0.52, h).mul(step(0.18, abs(positionGeometry.x).add(h2.mul(0.35))));
  const folds = texture(noiseTexture(), positionWorld.xz.mul(1.7)).r.mul(0.35).add(0.7);
  const cloth = mix(vec3(0.62, 0.6, 0.55), vec3(0.42, 0.45, 0.5), h2).mul(folds);
  mat.colorNode = mix(vec3(0.3, 0.36, 0.42).mul(h2.mul(0.5).add(0.6)), cloth, curtain.mul(0.75));
  mat.metalnessNode = mix(float(0.65), float(0.12), curtain);
  return mat;
}

const FRAME = 0xf0f0ee;
function windowGeo(w: number, h: number) {
  const t = 0.07, d = 0.07, parts = [
    box(w, t, d, 0, h / 2, 0.02, FRAME), box(w, t, d, 0, -h / 2, 0.02, FRAME),
    box(t, h, d, -w / 2, 0, 0.02, FRAME), box(t, h, d, w / 2, 0, 0.02, FRAME),
    box(w + 0.16, 0.035, 0.2, 0, -h / 2 - 0.05, 0.07, 0xb9bcbe),
  ];
  const cuts = w > 2.4 ? [-w / 6, w / 6] : w > 1.1 ? [w * 0.12] : [];
  for (const x of cuts) parts.push(box(0.06, h, d, x, 0, 0.02, FRAME));
  return { solid: merge(parts), glass: new THREE.PlaneGeometry(w, h).translate(0, 0, 0.022) };
}
function loggiaGeo(w: number, fh: number) {
  const d = 1.1, sill = 1.05, W = w - 0.12, solid = [
    box(w, 0.16, d + 0.06, 0, 0.08, d / 2, 0xb4b3ae), // slab
    box(W, sill - 0.16, 0.08, 0, sill / 2 + 0.08, d, 0xffffff), // parapet, tinted per building
    box(0.1, fh, d, -w / 2 + 0.05, fh / 2, d / 2, 0xffffff), box(0.1, fh, d, w / 2 - 0.05, fh / 2, d / 2, 0xffffff),
    box(W, 0.06, 0.08, 0, sill, d, FRAME), box(W, 0.08, 0.08, 0, fh - 0.04, d, FRAME),
  ];
  for (let i = 0; i <= 3; i++) solid.push(box(0.06, fh - sill, 0.07, -W / 2 + (W * i) / 3, (fh + sill) / 2, d, FRAME));
  return { solid: merge(solid), glass: new THREE.PlaneGeometry(W, fh - sill).translate(0, (fh + sill) / 2, d) };
}
function porchGeo(accent: number) {
  // concrete canopy, a side wall on the right, a grille on the left, double door, tiled platform with painted steps
  const tile = 0x9a5a47, paint = 0xe0b01e, bars = 0x7d8a76, dark = 0x4a4f53;
  const g = [box(6.6, 0.42, 3, 0, 3.27, 1.4, 0xa4a6a4), box(6.8, 0.07, 3.15, 0, 3.5, 1.4, 0x7d8082), box(0.3, 2.75, 2.5, 2.6, 1.7, 1.25, accent),
    box(1.5, 2.75, 0.25, -0.55, 1.7, 0.12, accent), box(0.55, 2.75, 0.25, 2.2, 1.7, 0.12, accent), box(1.75, 0.5, 0.25, 1.05, 2.82, 0.12, accent),
    box(1.75, 2.25, 0.1, 1.05, 1.47, 0.14, dark), box(0.03, 2.2, 0.12, 1.05, 1.47, 0.15, 0x2c3033), box(0.05, 0.4, 0.07, 1.22, 1.4, 0.22, 0xc9ccce), box(0.13, 0.2, 0.05, 0.02, 1.55, 0.27, 0x9fa5a8),
    box(0.6, 0.85, 0.05, -0.6, 1.85, 0.27, 0xb52a22), box(0.5, 0.66, 0.02, -0.6, 1.83, 0.3, 0xe9e6da),
    box(6, 0.36, 2.7, 0, 0.18, 1.35, tile), box(6.1, 0.1, 0.16, 0, 0.32, 2.7, paint), box(0.16, 0.1, 2.7, -3, 0.32, 1.35, paint), box(0.16, 0.1, 2.7, 3, 0.32, 1.35, paint),
    box(4.4, 0.18, 0.4, 0, 0.09, 2.95, tile), box(4.4, 0.05, 0.42, 0, 0.17, 2.96, paint)];
  for (let i = 0; i <= 6; i++) g.push(box(0.05, 2.7, 0.05, -2.75, 1.7, 0.2 + i * 0.38, bars));
  for (const y of [0.75, 1.5, 2.25]) g.push(box(0.05, 0.05, 2.4, -2.75, y, 1.3, bars));
  for (let i = 0; i <= 3; i++) g.push(box(0.05, 2.7, 0.05, -2.7 + i * 0.38, 1.7, 2.5, bars));
  g.push(box(1.2, 0.05, 0.05, -2.15, 1.5, 2.5, bars), box(1.2, 0.05, 0.05, -2.15, 2.25, 2.5, bars));
  return merge(g);
}

/** How far the entrances of 2 к2 stand to the right of their stairwells. */
export const PORCH_SHIFT = 2.4;
/** Entrance of 2 к2, from a photo: a wide canopy on one post, a lattice before the side door, a concrete platform with steps and a steel ramp. */
function porchWhite() {
  const DARK = 0x353b3b, SAND = 0xd6a35c, CONCRETE = 0x8f9294, LATTICE = 0x6a7267, WHITE = 0xe9eae8, F = 0.48, TOP = 2.95, g: THREE.BufferGeometry[] = [];
  const plate = (w: number, h: number, y: number, c: number) => {
    const s = new THREE.Shape(([[-2.5, 0], [2.5, 0], [w, 2.3], [w, 3], [-w, 3], [-w, 2.3]] as const).map(([x, z]) => new THREE.Vector2(x, z)));
    return paint(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + h, 0), c);
  };
  g.push(plate(3.1, 0.34, TOP + 0.06, 0x7f868b), plate(3.02, 0.06, TOP, WHITE), plate(3.14, 0.04, TOP + 0.4, 0x666c70));
  // the wall under it with two steel doors
  g.push(box(4.7, TOP, 0.1, 0, TOP / 2, 0.05, SAND), box(1.8, 2.3, 0.08, 0.8, F + 1.15, 0.13, DARK), box(1.62, 0.26, 0.04, 0.8, F + 2.1, 0.17, 0x6d7a80), box(1.8, 0.05, 0.1, 0.8, F + 1.93, 0.14, 0x262b2b), box(0.03, 1.9, 0.1, 0.62, F + 0.96, 0.14, 0x1f2323),
    box(0.17, 0.42, 0.04, 0.14, F + 1.25, 0.19, 0xb9bec1), box(0.11, 0.1, 0.03, 0.14, F + 1.35, 0.215, 0x2d5fa0), box(0.04, 0.3, 0.07, 0.75, F + 1.05, 0.21, 0xc9ccce),
    box(1.15, 1.9, 0.08, -1.25, F + 0.95, 0.13, DARK), box(0.05, 0.22, 0.07, -1.0, F + 1, 0.2, 0xc9ccce), box(0.95, 0.07, 0.12, 0.7, TOP - 0.06, 0.9, 0xf2f2ee));
  // platform, two steps, a sloping steel sheet over their right end
  g.push(box(5.9, F - 0.03, 2.5, 0, (F - 0.03) / 2, 1.25, CONCRETE), box(5.7, 0.04, 2.4, 0, F - 0.015, 1.22, 0x7c6f60));
  for (const [h, z] of [[0.32, 2.66], [0.16, 2.98]]) g.push(box(2.9, h, 0.32, 0.85, h / 2, z, 0xa0a3a3));
  const run = 1.5, a = Math.atan2(F - 0.02, run), l = Math.hypot(run, F);
  g.push(box(1.15, 0.04, l, 0, 0, 0, 0x8a7a6b).rotateX(a).translate(1.85, F / 2 + 0.03, 2.4 + run / 2));
  for (const x of [1.29, 2.41]) g.push(box(0.05, 0.1, l, 0, 0, 0, 0xa2a7a9).rotateX(a).translate(x, F / 2 + 0.05, 2.4 + run / 2));
  // post, handrail, lattice
  g.push(box(0.18, TOP - F, 0.24, -0.42, (TOP + F) / 2, 2.1, WHITE));
  g.push(box(0.05, 0.9, 0.05, -0.42, F + 0.45, 2.42, 0x7c8184), box(0.05, 0.9, 0.05, -0.42, 0.45, 3.1, 0x7c8184), box(0.05, 0.05, 0.84, 0, 0, 0, 0x7c8184).rotateX(Math.atan2(F, 0.68)).translate(-0.42, 0.9 + F / 2, 2.76));
  const xs = [-1.82, -1.52, -1.24, -0.96, -0.68];
  for (const x of xs) g.push(box(0.05, TOP - F, 0.05, x, (TOP + F) / 2, 2.1, LATTICE));
  [[0.3, 1.05, 1.75, 2.4], [0.55, 0.8, 1.5, 2.1], [0.2, 1.2, 1.9, 2.4], [0.7, 1.0, 1.65, 2.15]].forEach((ys, i) => ys.forEach((y) => g.push(box(xs[i + 1] - xs[i], 0.05, 0.04, (xs[i] + xs[i + 1]) / 2, F + y, 2.1, LATTICE))));
  return merge(g);
}

/** Drops points that lie on a straight line, so a facade split into sections becomes one wall. */
function simplify(ring: P2[]) {
  return ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const ux = p[0] - a[0], uz = p[1] - a[1], vx = b[0] - p[0], vz = b[1] - p[1];
    return Math.abs(ux * vz - uz * vx) > 0.04 * Math.hypot(ux, uz) * Math.hypot(vx, vz);
  });
}

function hipRoof(b: Building, y: number, color: number, over = 0.5) {
  const ring = simplify(b.outer);
  let best = 0, ang = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ang = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
  const c = Math.cos(ang), s = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  u0 -= over; u1 += over; v0 -= over; v1 += over;
  const half = Math.min(u1 - u0, v1 - v0) / 2, h = half * 0.55, vm = (v0 + v1) / 2, inset = Math.min(half, (u1 - u0) / 2 - 0.2);
  const P = (u: number, v: number, yy: number) => [u * c - v * s, yy, u * s + v * c];
  const A = P(u0, v0, y), B = P(u1, v0, y), C = P(u1, v1, y), D = P(u0, v1, y), R0 = P(u0 + inset, vm, y + h), R1 = P(u1 - inset, vm, y + h);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([A, R1, B, A, R0, R1, C, R0, D, C, R1, R0, B, R1, C, D, R0, A, A, B, C, A, C, D].flat(), 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(paint(geo, color), painted(0.8, 0, THREE.DoubleSide));
}

export function buildBuildings(scene: THREE.Scene, col: Collision) {
  const wallMat = wallMaterial(), glassMat = glassMaterial(), solidMat = painted();
  const roofs: THREE.BufferGeometry[][] = [[], []], lifts: THREE.BufferGeometry[][] = [[], []]; // near the player, far away
  const roofMat = new THREE.MeshStandardNodeMaterial({ color: 0x4a4a4c, roughness: 0.95 });
  const winCache = new Map<string, ReturnType<typeof windowGeo>>();
  const attrs = { position: [] as number[], normal: [] as number[], face: [] as number[], grid: [] as number[], base: [] as number[], accent: [] as number[], plinthC: [] as number[] };
  const farAttrs = structuredClone(attrs);
  const porch = porchWhite(), porchBlue = porchGeo(0x9aa6ad), porches: THREE.Matrix4[] = [], porchesBlue: THREE.Matrix4[] = [], benches: THREE.Matrix4[] = [], benchesWhite: THREE.Matrix4[] = [];
  const C = new THREE.Color();

  for (const b of town.buildings) {
    const st = STYLES[b.style], [cx, cz] = centroid(b.outer), near = inPlay(cx, cz, 40), H = heightOf(b), rand = rng(b.id);
    const out = near ? attrs : farAttrs;
    let baseHex = st.base;
    if (b.style === 'cottage') baseHex = [0xc9b797, 0xb06a4a, 0xd9d3c2, 0x8a6b4f, 0xa9b3a0, 0xe0c890][(rand() * 6) | 0];
    if (b.style === 'service') baseHex = [0xdcdcd8, 0xc3c7c9, 0x9fb1c4, 0xd5cbb6][(rand() * 4) | 0];
    const base = C.setHex(baseHex).toArray(), accent = C.setHex(st.accent).toArray(), plinthC = C.setHex(st.plinthColor).toArray();
    const wins = new Map<string, THREE.Matrix4[]>(), logs = new Map<string, THREE.Matrix4[]>();
    const put = (m: Map<string, THREE.Matrix4[]>, k: string, x: THREE.Matrix4) => (m.get(k) ?? m.set(k, []).get(k)!).push(x);

    const rings = [simplify(b.outer), ...b.holes.map(simplify)];
    const own = b.style === 'campus' || b.style === 'garden'; // their walls are made by hand in school.ts and garden.ts
    if (!own && inPlay(cx, cz, 120)) rings.forEach((r) => col.ring(r, H));
    let labelled = 0;
    if (!own) rings.forEach((ring, ri) => ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 0.05) return;
      const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, nx = dz, nz = -dx, yaw = Math.atan2(nx, nz);
      const long = L > 20, white = b.style === 'white';
      // the yard side of 2 к2 looks west; elsewhere it looks towards the block's middle
      const yard = b.num === '2 к2' ? nx < 0 : (-120 - (p[0] + q[0]) / 2) * nx + (-20 - (p[1] + q[1]) / 2) * nz > 0;
      const pat = L <= st.endMax ? st.end : yard ? st.yard : st.street;
      let n = Math.max(1, Math.round(L / st.bay));
      if (long && pat.length > 4) n = Math.max(1, Math.round(n / pat.length)) * pat.length;
      if (L < 1.6) n = 1;
      const w = L / n;
      for (let k = 0; k < n; k++) {
        const ch = L < 1.6 ? '_' : pat[k % pat.length];
        const kind = ch === 'A' ? TILED : ch === 'S' ? STAIR : st.seams ? PLAIN : SMOOTH;
        const x0 = p[0] + dx * w * k, z0 = p[1] + dz * w * k, x1 = x0 + dx * w, z1 = z0 + dz * w;
        for (const [X, Y, Z, U] of [[x0, 0, z0, 0], [x0, H, z0, 0], [x1, H, z1, w], [x0, 0, z0, 0], [x1, H, z1, w], [x1, 0, z1, w]]) {
          out.position.push(X, Y, Z); out.normal.push(nx, 0, nz); out.face.push(U, Y, w, kind);
          out.grid.push(st.fh, st.plinth, st.seams, !near && ch !== '_' ? 1 : b.num === '2 к2' && yard && long ? -1 : 0);
          out.base.push(...base); out.accent.push(...accent); out.plinthC.push(...plinthC);
        }
        if (!near || ch === '_') continue;
        const mx = x0 + (dx * w) / 2, mz = z0 + (dz * w) / 2;
        for (let f = 0; f < b.levels; f++) {
          const y = st.plinth + f * st.fh;
          if (ch === 'L') { put(logs, w.toFixed(2), place(mx, y, mz, yaw)); continue; }
          if (ch === 'S') {
            if (f === 0) continue;
            if (white) { for (const o of [-0.16, 1.08]) put(wins, '0.6x0.85', place(mx + dx * o + nx * 0.02, y + st.fh * 0.3, mz + dz * o + nz * 0.02, yaw)); continue; }
            for (const o of [-1, 1]) put(wins, '0.75x0.9', place(mx + dx * o * w * 0.17 + nx * 0.02, y + st.fh * 0.5, mz + dz * o * w * 0.17 + nz * 0.02, yaw));
            continue;
          }
          if (white && f === 0 && yard && pat[(k + n - 1) % pat.length] === 'S') continue; // the entrance is here
          const ww = Math.min(st.win[0], w - 0.7);
          if (ww < 0.5) continue;
          put(wins, `${ww.toFixed(1)}x${st.win[1]}`, place(mx + nx * 0.02, y + st.fh * 0.55, mz + nz * 0.02, yaw));
        }
        if (ch === 'S') {
          const rx = nz, rz = -nx; // local +x of the porch
          if (white) {
            const X = mx + rx * PORCH_SHIFT, Z = mz + rz * PORCH_SHIFT;
            porches.push(place(X, 0, Z, yaw));
            // the lattice and the post, the bench on the left of the path with a litter bin at its far end
            col.box(X - rx * 1.1 + nx * 2.1, Z - rz * 1.1 + nz * 2.1, 0.78, 0.12, yaw, 3);
            const bx = X - rx * 3.9 + nx * 4.6, bz = Z - rz * 3.9 + nz * 4.6;
            benchesWhite.push(place(bx, 0, bz, yaw + Math.PI / 2 - 0.12));
            col.box(bx + nx * 0.25, bz + nz * 0.25, 1.45, 0.35, yaw + Math.PI / 2, 0.9);
            continue;
          }
          porchesBlue.push(place(mx, 0, mz, yaw));
          // a bench on that side of the path, facing the drive: the pavement of 2 к1 runs close to the wall, so it stands on the lawn
          const a = 5.6, o = 2.8, bx = mx + rx * a + nx * o, bz = mz + rz * a + nz * o;
          benches.push(place(bx, 0, bz, yaw));
          col.box(bx, bz, 1, 0.3, yaw, 0.9);
          for (const o of [2.6, -2.75]) col.box(mx + rx * o + nx * 1.25, mz + rz * o + nz * 1.25, 0.15, 1.25, yaw, 3);
        }
      }
      // house number plates near the corners
      if (near && ri === 0 && b.num && L > 12 && labelled < 4) {
        labelled++;
        const plate = sign(`Псковская ул., ${b.num}`, 2.6, 0.5, '#14408c', '#ffffff');
        plate.position.set(p[0] + dx * 1.7 + nx * 0.06, Math.min(3.6, H - 0.7), p[1] + dz * 1.7 + nz * 0.06);
        plate.rotation.y = yaw;
        scene.add(plate);
      }
    }));

    for (const [k, ms] of wins) {
      if (!winCache.has(k)) { const [w, h] = k.split('x').map(Number); winCache.set(k, windowGeo(w, h)); }
      const g = winCache.get(k)!;
      const frames = instanced(g.solid, solidMat, ms, false), panes = instanced(g.glass, glassMat, ms, false);
      frames.layers.set(LAYER.detail); panes.layers.set(LAYER.detail);
      scene.add(frames, panes);
    }
    for (const [k, ms] of logs) {
      const g = loggiaGeo(+k, st.fh), tint = new THREE.Color(st.loggia);
      scene.add(instanced(g.solid, solidMat, ms, true, ms.map(() => tint)), instanced(g.glass, glassMat, ms, false));
    }

    // roof slab, then a pitched roof or lift housings on top
    const shape = new THREE.Shape(rings[0].map(([x, z]) => new THREE.Vector2(x, -z)));
    rings.slice(1).forEach((h) => shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z)))));
    roofs[near ? 0 : 1].push(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, H - 0.02, 0));
    if (b.style === 'brickYellow' || b.style === 'cottage' || b.style === 'veranda') {
      const r = hipRoof(b, H, b.style === 'brickYellow' ? (b.num === '8' ? 0x8d9599 : 0x8a4c40) : [0x6b3a30, 0x4d5358, 0x3f5a48, 0x7a4a3a][(rand() * 4) | 0], b.style === 'brickYellow' ? 0.7 : 0.4);
      r.castShadow = near; r.receiveShadow = true;
      scene.add(r);
    }
    if (b.levels >= 12) {
      const g = lifts[near ? 0 : 1];
      const ring = rings[0];
      let bi = 0, bl = 0;
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > bl) { bl = l; bi = i; } });
      const p = ring[bi], q = ring[(bi + 1) % ring.length], dx = (q[0] - p[0]) / bl, dz = (q[1] - p[1]) / bl;
      for (let s = 11.6; s < bl - 5; s += 23.2) g.push(box(5, 2.4, 4, 0, 0, 0, 0xc4c3be).rotateY(Math.atan2(dz, -dx)).translate(p[0] + dx * s - dz * 6, H + 1.2, p[1] + dz * s + dx * 6));
    }
  }

  for (const [sets, mat] of [[roofs, roofMat], [lifts, solidMat]] as const) sets.forEach((g, far) => {
    if (!g.length) return;
    const m = new THREE.Mesh(merge(g), mat);
    m.castShadow = !far; m.receiveShadow = true;
    scene.add(m);
  });
  for (const [a, near] of [[attrs, true], [farAttrs, false]] as const) {
    const geo = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(a)) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, k === 'face' || k === 'grid' ? 4 : 3));
    const m = new THREE.Mesh(geo, wallMat);
    m.castShadow = near; m.receiveShadow = true;
    scene.add(m);
  }
  scene.add(instanced(porch, solidMat, porches), instanced(porchBlue, solidMat, porchesBlue), instanced(yardBench(), solidMat, benches), instanced(slatBench(), solidMat, benchesWhite));
}
