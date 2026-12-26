// The yard of 12 к1 under its balconies: two service doors with their stairs, the ground floor, low fences and benches; after street panoramas (used as reference only).
import { mirrors } from './around';
import * as THREE from 'three/webgpu';
import type { Collision } from './collision';
import type { P2 } from './map';
import { EVENING } from './hour';
import { plantFlowers, type Plant } from './flowers';
import { masonry } from './textures';
import { yardBench, equipment } from './play';
import { BACK_121 as BACK, CELL_121 as CELL, DOORS_BACK_121, FENCES_121, BENCHES_121 } from './yard';
import { box, cyl, instanced, merge, painted, place, sign, T } from './util';

type G = THREE.BufferGeometry;
type V3 = [number, number, number];
/** The floor behind the doors: the top of the dark plinth. */
const TOP = 1.12, FLOOR = 2.8;

/** A square or round bar between two points. */
function bar(a: V3, b: V3, r: number, c: number, seg = 6) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  return cyl(r, r, l, 0, l / 2, 0, c, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
}

/** Locked steel door in two leaves over a landing of grating; the stair runs down along the wall, to the right as one faces it. */
const SIDE = { x0: -0.95, x1: 0.8, deep: 1.05, foot: 2.55 };
function steelDoor() {
  const g: G[] = [], LEAF = 0xc9cdcb, EDGE = 0xa9aeac, RAIL = 0x5d6568, { x0, x1, deep, foot } = SIDE, h = 2.12;
  // frame, a wide leaf and a narrow one, ribs pressed into them, hinges, lock and handle
  g.push(box(1.42, h + 0.1, 0.05, 0, TOP + h / 2 + 0.05, 0.02, 0x8d9391));
  for (const [x, w] of [[-0.19, 0.9], [0.46, 0.36]]) {
    g.push(box(w, h, 0.05, x, TOP + h / 2 + 0.01, 0.055, LEAF));
    for (const y of [0.55, 1.55]) for (const [dx, dy, bw, bh] of [[0, 0.4, w - 0.16, 0.018], [0, -0.4, w - 0.16, 0.018], [-(w / 2 - 0.08), 0, 0.018, 0.8], [w / 2 - 0.08, 0, 0.018, 0.8]]) g.push(box(bw, bh, 0.012, x + dx, TOP + y + dy, 0.084, EDGE));
  }
  g.push(box(0.035, h, 0.02, 0.27, TOP + h / 2, 0.085, EDGE), box(0.05, 0.2, 0.02, 0.17, TOP + 1.02, 0.09, 0x4c5254), bar([0.17, TOP + 1.05, 0.13], [0.06, TOP + 1.05, 0.13], 0.011, 0x33383a), bar([0.17, TOP + 1.05, 0.08], [0.17, TOP + 1.05, 0.135], 0.011, 0x33383a));
  for (const y of [0.3, 1.06, 1.82]) for (const x of [-0.65, 0.65]) g.push(cyl(0.02, 0.02, 0.13, x, TOP + y, 0.075, 0x70777a, 8));
  // a drip edge and a tin lamp over the door
  g.push(box(1.6, 0.03, 0.26, 0, 0, 0, 0x8b9294).rotateX(0.16).translate(0, TOP + h + 0.17, 0.13));
  // landing: angle iron round bars, on two legs and brackets
  g.push(box(x1 - x0, 0.06, 0.05, (x0 + x1) / 2, TOP - 0.03, deep, RAIL), box(x1 - x0, 0.06, 0.05, (x0 + x1) / 2, TOP - 0.03, 0.03, RAIL), box(0.05, 0.06, deep, x0, TOP - 0.03, deep / 2, RAIL), box(0.05, 0.06, deep, x1, TOP - 0.03, deep / 2, RAIL));
  for (let x = x0 + 0.05; x < x1; x += 0.05) g.push(box(0.012, 0.03, deep, x, TOP - 0.016, deep / 2, 0x6d7578));
  for (let z = 0.15; z < deep; z += 0.18) g.push(box(x1 - x0, 0.014, 0.012, (x0 + x1) / 2, TOP - 0.012, z, 0x6d7578));
  for (const x of [x0, x1]) g.push(box(0.05, TOP - 0.05, 0.05, x, TOP / 2 - 0.03, deep, RAIL), box(0.16, 0.02, 0.16, x, 0.012, deep, RAIL), bar([x, TOP - 0.06, deep], [x, TOP - 0.62, 0.04], 0.018, RAIL));
  // stair: two channels, open treads
  const n = 6, run = foot - x1, z0 = 0.14, z1 = deep;
  for (const z of [z0, z1]) g.push(bar([x1, TOP - 0.1, z], [foot, 0.02, z], 0.035, RAIL, 4));
  for (let i = 1; i <= n; i++) { const y = TOP - (i * TOP) / (n + 1), x = x1 + (run * (i - 0.5)) / n; g.push(box(run / n - 0.02, 0.03, z1 - z0, x, y, (z0 + z1) / 2, 0x737b7e)); for (let k = 0; k < 4; k++) g.push(box(0.012, 0.012, z1 - z0 - 0.06, x - 0.09 + k * 0.06, y + 0.02, (z0 + z1) / 2, 0x8b9396)); }
  // rails round the landing and down the outer side
  for (const y of [0.5, 0.98]) g.push(bar([x0, TOP + y, 0.05], [x0, TOP + y, deep], 0.018, RAIL), bar([x0, TOP + y, deep], [x1, TOP + y, deep], 0.018, RAIL), bar([x1, TOP + y, deep], [foot, y, deep], 0.018, RAIL));
  for (const [x, y] of [[x0, TOP], [(x0 + x1) / 2, TOP], [x1, TOP], [(x1 + foot) / 2, TOP / 2], [foot, 0]]) g.push(bar([x, y, deep], [x, y + 0.98, deep], 0.02, RAIL));
  return merge(g);
}

/** The atelier: a blue board with yellow letters, yellow walls on both sides, a window and a door, a landing and ten brown steps straight down. */
const SHOP = { x0: -1.42, x1: 0.98, deep: 1.25, foot: 4.05, a: -0.12, b: 0.98 };
function atelier() {
  const g: G[] = [], glass: G[] = [], BROWN = 0x6b3a28, DARK = 0x4c2a1f, YEL = 0xe0b41c, BLUE = 0x1f4b86, WHITE = 0xe9ebe8, { x0, x1, deep, foot, a, b } = SHOP, mid = (a + b) / 2;
  g.push(box(x1 - x0 + 0.1, 2.5, 0.05, (x0 + x1) / 2, TOP + 1.25, 0.02, YEL));
  // cheeks that carry the canopy
  for (const x of [x0 + 0.02, x1 - 0.02]) g.push(box(0.05, 2.3, 0.62, x, TOP + 1.2, 0.31, YEL), box(0.06, 2.3, 0.04, x, TOP + 1.2, 0.63, 0xb98f12));
  // the window: a frame, a sash and a sill
  const wx = -0.76, ww = 0.96, wy = TOP + 1.32, wh = 1.5;
  for (const y of [wy - wh / 2, wy + wh / 2]) g.push(box(ww + 0.08, 0.08, 0.08, wx, y, 0.07, WHITE));
  for (const x of [wx - ww / 2, wx + 0.1, wx + ww / 2]) g.push(box(0.08, wh, 0.08, x, wy, 0.07, WHITE));
  g.push(box(ww + 0.2, 0.03, 0.18, wx, wy - wh / 2 - 0.05, 0.13, 0xd3d6d3));
  glass.push(new THREE.PlaneGeometry(ww, wh).translate(wx, wy, 0.055));
  // the door: white plastic, glass above, a panel below, a card with the hours
  const dw = 0.9, dh = 2.1;
  for (const x of [mid - dw / 2, mid + dw / 2]) g.push(box(0.09, dh, 0.09, x, TOP + dh / 2, 0.07, WHITE));
  for (const y of [0.05, 0.82, dh - 0.03]) g.push(box(dw, 0.1, 0.085, mid, TOP + y, 0.07, WHITE));
  g.push(box(dw - 0.1, 0.72, 0.05, mid, TOP + 0.43, 0.065, 0xdfe2df), bar([mid - 0.33, TOP + 0.95, 0.15], [mid - 0.33, TOP + 1.25, 0.15], 0.014, 0x9ba2a5, 8), box(0.2, 0.28, 0.006, mid + 0.1, TOP + 1.5, 0.072, 0xf3f1e6));
  for (let i = 0; i < 5; i++) g.push(box(i ? 0.13 : 0.1, 0.012, 0.004, mid + 0.1, TOP + 1.6 - i * 0.045, 0.077, i ? 0x6a6a68 : 0x9e2b25));
  glass.push(new THREE.PlaneGeometry(dw, 1.24).translate(mid, TOP + 1.44, 0.055));
  // canopy with the board
  g.push(box(x1 - x0 + 0.3, 0.05, 0.95, 0, 0, 0, 0x27568f).rotateX(0.13).translate((x0 + x1) / 2, TOP + 2.78, 0.46), box(x1 - x0 + 0.3, 0.44, 0.05, (x0 + x1) / 2, TOP + 2.56, 0.93, BLUE), box(x1 - x0 + 0.34, 0.03, 0.08, (x0 + x1) / 2, TOP + 2.79, 0.93, 0xc7cbca), box(x1 - x0 + 0.34, 0.03, 0.08, (x0 + x1) / 2, TOP + 2.33, 0.93, 0xc7cbca), box(x1 - x0 + 0.2, 0.03, 0.9, (x0 + x1) / 2, TOP + 2.36, 0.46, 0xd9dbd8));
  // boards of the landing on a brown frame
  const wood = [0x7a4a35, 0x70432f, 0x835340];
  for (let i = 0; i < 9; i++) g.push(box(x1 - x0, 0.04, deep / 9 - 0.012, (x0 + x1) / 2, TOP - 0.02, ((i + 0.5) * deep) / 9, wood[i % 3]));
  g.push(box(x1 - x0, 0.14, 0.05, (x0 + x1) / 2, TOP - 0.11, deep - 0.03, BROWN));
  for (const x of [x0 + 0.05, a, x1 - 0.05]) g.push(box(0.09, TOP - 0.04, 0.09, x, TOP / 2 - 0.02, deep - 0.08, DARK), bar([x, 0.1, deep - 0.08], [x, TOP - 0.1, 0.08], 0.02, DARK));
  // the steps between two boards on edge
  const n = 8, run = (foot - deep) / n;
  for (const x of [a, b]) g.push(bar([x, TOP - 0.12, deep], [x, 0.0, foot], 0.075, BROWN, 4));
  for (let i = 1; i <= n; i++) { const y = TOP - (i * TOP) / (n + 1), z = deep + run * (i - 0.5); g.push(box(b - a - 0.06, 0.045, run - 0.05, mid, y, z, 0x8b8379), box(b - a - 0.06, 0.05, 0.02, mid, y - 0.01, z + run / 2 - 0.03, DARK)); }
  // rails of planks: down both sides of the stair, round the landing
  const post = (x: number, y: number, z: number) => g.push(box(0.07, 1, 0.07, x, y + 0.5, z, BROWN)), slope = Math.atan2(TOP, foot - deep), l = Math.hypot(TOP, foot - deep);
  for (const x of [a, b]) { post(x, TOP - 0.02, deep - 0.05); post(x, 0, foot - 0.03); post(x, TOP / 2, (deep + foot) / 2); for (const [y, h] of [[0.98, 0.11], [0.52, 0.09]]) g.push(box(0.04, h, l, 0, 0, 0, BROWN).rotateX(slope).translate(x, TOP / 2 + y, (deep + foot) / 2)); }
  post(x0 + 0.04, TOP - 0.02, deep - 0.05); post(x0 + 0.04, TOP - 0.02, 0.7);
  for (const [y, h] of [[0.94, 0.11], [0.5, 0.09]]) g.push(box(a - x0, h, 0.04, (a + x0) / 2, TOP + y, deep - 0.05, BROWN), box(0.04, h, deep - 0.6, x0 + 0.04, TOP + y, (deep + 0.6) / 2, BROWN), box(0.04, h, deep - 0.6, x1 - 0.02, TOP + y, (deep + 0.6) / 2, BROWN));
  return { solid: merge(g), glass: merge(glass) };
}

/** White piers under the ends of the balconies, dark at the foot like the wall. */
const pier = (d: number) => merge([box(0.2, FLOOR, d, 0, TOP + FLOOR / 2, d / 2, 0xe3e4e0), box(0.21, TOP, d + 0.01, 0, TOP / 2, d / 2, 0x2a2c30)]);
/** A loggia of the ground floor that somebody bricked up: white brick over the plinth, a band of windows up to the balcony above. */
function parlour(d: number) {
  const w = CELL - 0.24, sill = TOP + 1, top = TOP + FLOOR - 0.04, g: G[] = [], glass: G[] = [], F = 0xf0f1ef;
  g.push(box(w, TOP, d, 0, TOP / 2, d / 2, 0x2a2c30), box(w, sill - TOP, d, 0, (sill + TOP) / 2, d / 2, 0xdcdcd6), box(w + 0.06, 0.03, d + 0.05, 0, sill + 0.01, d / 2, 0xc9ccca));
  // joints
  for (let i = 0; i * 0.083 < sill - TOP - 0.02; i++) {
    const y = TOP + 0.01 + i * 0.083;
    g.push(box(w + 0.004, 0.009, d + 0.004, 0, y, d / 2, 0xa9a9a2));
    for (let x = -w / 2 + (i % 2 ? 0.13 : 0.26); x < w / 2; x += 0.26) g.push(box(0.009, 0.075, 0.004, x, y + 0.042, d + 0.001, 0xb1b1aa));
  }
  const y0 = sill + 0.03, m = (y0 + top) / 2, h = top - y0;
  for (const y of [y0 + 0.03, top - 0.04]) g.push(box(w, 0.08, 0.07, 0, y, d - 0.05, F), box(0.07, 0.08, d - 0.05, -w / 2 + 0.035, y, d / 2, F), box(0.07, 0.08, d - 0.05, w / 2 - 0.035, y, d / 2, F));
  for (let i = 0; i <= 4; i++) g.push(box(0.075, h, 0.07, -w / 2 + 0.04 + (i * (w - 0.08)) / 4, m, d - 0.05, F));
  g.push(box((w - 0.08) / 4, 0.05, 0.06, -w * 0.125, top - 0.45, d - 0.05, F));
  glass.push(new THREE.PlaneGeometry(w - 0.1, h).translate(0, m, d - 0.05));
  for (const x of [-1, 1]) glass.push(new THREE.PlaneGeometry(d - 0.1, h).rotateY((x * Math.PI) / 2).translate(x * (w / 2 - 0.03), m, d / 2));
  return { solid: merge(g), glass: merge(glass) };
}

/** Grilles before the ground-floor windows: diamonds, or upright bars with a row of rings. */
function grille(kind: 0 | 1, c: number) {
  const W = 1.62, H = 1.62, g: G[] = [], z = 0.13;
  for (const y of [-H / 2, H / 2]) g.push(box(W, 0.025, 0.025, 0, y, z, c));
  for (const x of [-W / 2, W / 2]) g.push(box(0.025, H, 0.025, x, 0, z, c));
  for (const x of [-W / 2, W / 2]) for (const y of [-H / 2 + 0.2, H / 2 - 0.2]) g.push(box(0.02, 0.02, z, x, y, z / 2, c));
  if (kind) {
    for (let i = 1; i < 11; i++) g.push(box(0.014, H, 0.014, -W / 2 + (i * W) / 11, 0, z, c));
    for (const y of [-0.42, 0.42]) g.push(box(W, 0.02, 0.012, 0, y, z, c));
  } else {
    // bars both ways across the frame, each cut where it meets the edge
    const step = 0.27;
    for (let k = -H + step; k < W; k += step) for (const m of [1, -1]) {
      const u0 = Math.max(0, k), u1 = Math.min(W, k + H); if (u1 - u0 < 0.05) continue;
      const p = (u: number): V3 => [m * (u - W / 2), u - k - H / 2, z]; g.push(bar(p(u0), p(u1), 0.008, c, 4));
    }
  }
  return merge(g);
}

export function buildYard12(scene: THREE.Scene, col: Collision) {
  const mat = painted(0.6), wall = masonry(), fine: G[] = [], walls: G[] = [], panes: G[] = [], lit: G[] = [], bulbs: G[] = [], [shop, steel] = DOORS_BACK_121;
  const M = (s: number, o = 0, y = 0) => { const [x, z] = BACK.at(s, o); return place(x, y, z, YAW); }, YAW = Math.atan2(BACK.n[0], BACK.n[1]);
  // local +x runs against the strip
  const spot = (s: number) => (x: number, o: number): P2 => BACK.at(s - x, o);
  const edge = (at: (x: number, o: number) => P2, x0: number, o0: number, x1: number, o1: number, h: number) => { const a = at(x0, o0), b = at(x1, o1); col.segment(a[0], a[1], b[0], b[1], h); };

  { // the atelier
    const { solid, glass } = atelier(), at = spot(shop), { x0, x1, deep, foot, a, b } = SHOP, c = (a + b) / 2;
    walls.push(solid.applyMatrix4(M(shop))); lit.push(glass.applyMatrix4(M(shop)));
    col.floor(at((x0 + x1) / 2, 0), at((x0 + x1) / 2, deep), (x1 - x0) / 2, TOP); col.floor(at(c, foot), at(c, deep), (b - a) / 2, 0, TOP);
    edge(at, x0, 0, x0, deep, 2); edge(at, x0, deep, a, deep, 2); edge(at, x1, 0, x1, deep, 2); for (const x of [a, b]) edge(at, x, deep, x, foot, 2); edge(at, a, foot, b, foot, 0.1);
    const board = sign('АТЕЛЬЕ', 2.1, 0.36, '#1f4b86', '#f0c422'); board.applyMatrix4(M(shop - (x0 + x1) / 2, 0.96, TOP + 2.56)); scene.add(board);
    bulbs.push(box(0.6, 0.03, 0.12, (x0 + x1) / 2, TOP + 2.33, 0.5).applyMatrix4(M(shop)));
  }
  { // the steel door
    const at = spot(steel), { x0, x1, deep, foot } = SIDE;
    fine.push(steelDoor().applyMatrix4(M(steel)));
    col.floor(at((x0 + x1) / 2, 0), at((x0 + x1) / 2, deep), (x1 - x0) / 2, TOP); col.floor(at(foot, deep / 2 + 0.05), at(x1, deep / 2 + 0.05), deep / 2, 0, TOP);
    edge(at, x0, 0, x0, deep, 2); edge(at, x0, deep, foot, deep, 2); edge(at, foot, 0, foot, deep, 0.1);
    fine.push(cyl(0.1, 0.12, 0.1, 0, TOP + 2.62, 0.12, 0x6e7577, 12).applyMatrix4(M(steel))); bulbs.push(cyl(0.075, 0.05, 0.09, 0, TOP + 2.53, 0.12, 0xffffff, 12).applyMatrix4(M(steel)));
  }

  // piers beside the outer balconies of each group, and rooms made of loggias
  const cell = (k: number) => (k + 0.5) * CELL, deep: THREE.Matrix4[] = [], shallow: THREE.Matrix4[] = [], block = (s: number, w: number, d: number) => { const p = BACK.at(s, d / 2); col.box(p[0], p[1], w / 2, d / 2, YAW, 3.5); };
  for (let i = 0; i < 6; i++) for (const [k, inner] of [[3 + i * 7, 4 + i * 7], ...(i < 5 ? [[7 + i * 7, 6 + i * 7]] : [])]) { deep.push(M(inner * CELL)); shallow.push(M(k * CELL)); block(inner * CELL, 0.2, 1.3); block(k * CELL, 0.2, 0.55); }
  scene.add(instanced(pier(1.3), wall, deep), instanced(pier(0.55), wall, shallow));
  for (const [k, d, home] of [[11, 0.8, 1], [12, 0.8, 0], [17, 1.36, 0], [26, 0.8, 1], [33, 0.8, 0], [38, 1.36, 1]]) { const { solid, glass } = parlour(d); walls.push(solid.applyMatrix4(M(cell(k)))); (home ? lit : panes).push(glass.applyMatrix4(M(cell(k)))); block(cell(k), CELL - 0.24, d); }

  // grilles; the windows of the ground floor have their middles here
  const y = 1.1 + FLOOR * 0.55, sets: [number[], 0 | 1, number][] = [[[7, 15, 22, 23, 35], 0, 0xd9dcda], [[0, 2, 16, 28, 36], 0, 0x34383a], [[3, 14, 19, 24, 31, 40], 1, 0x3b3f41], [[5, 20, 37], 1, 0xd3d6d4]];
  for (const [ks, kind, c] of sets) scene.add(instanced(grille(kind, c), mat, ks.map((k) => M(cell(k), 0.02, y)), false));
  // vents in the plinth
  for (let k = 2; k < 40; k += 6) fine.push(box(0.32, 0.22, 0.02, 0, 0.62, 0.01, 0x17191b).applyMatrix4(M(cell(k)))), fine.push(...[-0.08, 0, 0.08].map((x) => box(0.012, 0.22, 0.02, x, 0.62, 0.02, 0x5a6062).applyMatrix4(M(cell(k)))));

  // low fences of pipe along the lawns on the other side of the drive
  const PIPE = 0x24282a, posts: THREE.Matrix4[] = [];
  for (const [p, q] of FENCES_121) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 2)), at = (t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let i = 0; i <= n; i++) posts.push(place(at(i / n)[0], 0, at(i / n)[1]));
    // in lengths between the posts, so the fence follows the land
    for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); for (const y of [0.42, 0.78]) fine.push(bar([a[0], y, a[1]], [b[0], y, b[1]], 0.021, PIPE, 8)); }
    col.segment(p[0], p[1], q[0], q[1], 0.8);
  }
  scene.add(instanced(merge([cyl(0.026, 0.026, 0.8, 0, 0.4, 0, PIPE, 8), cyl(0.05, 0.05, 0.015, 0, 0.008, 0, PIPE, 8)]), mat, posts));

  // a well on the lawn: a concrete ring under a painted lid
  { const [x, z] = BACK.at(65.7, 5); walls.push(cyl(0.62, 0.6, 0.3, x, 0.13, z, 0x9b9c97, 24), cyl(0.44, 0.44, 0.05, x, 0.3, z, 0x2f7472, 24), cyl(0.33, 0.33, 0.02, x, 0.33, z, 0x3a8683, 24)); col.disc(x, z, 0.6); }

  const seats = BENCHES_121.map(([x, z, yaw]) => { col.box(x, z, 1.05, 0.35, yaw, 0.9); return place(x, 0.01, z, yaw); });
  scene.add(instanced(yardBench(), equipment(), seats));

  // flowers somebody planted on both sides of the way to the atelier
  const flowers: Plant[] = [], tones = [0xe8e4ec, 0xd9468c, 0xe6b422, 0x8e4fb5, 0xd8472f];
  for (const side of [-1, 1]) for (let i = 0; i < 46; i++) { const v = (k: number) => { const q = Math.sin(i * 12.9898 + side * 78.233 + k * 37.719) * 43758.5453; return q - Math.floor(q); }, [x, z] = BACK.at(shop - 0.43 + side * (0.95 + v(1) * 0.75), 4.3 + v(2) * 3); flowers.push({ x, y: 0, z, color: tones[(v(3) * 5) | 0] }); }
  plantFlowers(scene, flowers);

  const add = (g: G[], m: THREE.Material, cast = true) => { const mesh = new THREE.Mesh(merge(g.map((q) => (q.index ? q.toNonIndexed() : q))), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  const pane = mirrors(new THREE.MeshStandardNodeMaterial({ color: 0x54646b, roughness: 0.07, metalness: 0.6 }), 2.2), bulb = new THREE.MeshStandardNodeMaterial({ color: 0xd9d8cc, roughness: 0.3 });
  // in the evening the atelier is still at work, and somebody sits in one or two of the rooms
  const open = pane.clone(), warm = T.vec3(0.95, 0.66, 0.36);
  if (EVENING) open.emissiveNode = warm.mul(T.smoothstep(TOP + 0.4, TOP + 2.2, T.positionGeometry.y).mul(0.6).add(0.4));
  bulb.emissiveNode = EVENING ? T.vec3(4.4, 3.6, 2.4) : T.vec3(0.06);
  add(walls, wall); add(fine, mat); add(panes, pane, false); add(lit, open, false); add(bulbs, bulb, false);
}
