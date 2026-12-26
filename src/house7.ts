// House 7 к1, set out by hand from two street panoramas (used as reference only): pairs of glazed loggias stand out from cream panels as boxes, round balconies sit in the corners beside them,
// two lower floors are of sand-coloured blocks. Along the street the house stands on a terrace behind a low wall with rails, with small shops and maroon canopies over the doors.
import * as THREE from 'three/webgpu';
import { town, type P2 } from './map';
import { Face } from './places';
import { masonry, patchy } from './textures';
import { box, cyl, merge, paint, painted, sign } from './util';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
const O = town.buildings.find((b) => b.num === '7 к1' && b.addr.startsWith('Псковская'))!.outer;
/** The side of the street: `s` runs from the left as seen from there. */
const FRONT = new Face(O[35], O[40]);

/** How far the boxes of loggias stand out; the first floor with a round balcony. */
export const DEEP_7 = 1.3, ROUND_FROM = 5;
// Letters from the right as seen from outside: W and N windows, E a window over an entrance, R round balconies, F a loggia in a box.
const PART: [string, number[]] = ['WNNWRFF', [3.6, 2.7, 2.7, 3.6, 2.2, 3.4, 3.4]];
const STREET: [string, number[]] = ['NWRFF' + PART[0].repeat(3) + 'WNNW_', [2.3, 2.9, 1.8, 3.2, 3.2, ...PART[1], ...PART[1], ...PART[1], 4, 3.2, 3.2, 4, 0.8]];
export function walls7(p: P2, L: number): { pat: string; widths: number[] } {
  if (Math.hypot(p[0] - O[35][0], p[1] - O[35][1]) < 0.3) return { pat: STREET[0], widths: STREET[1] };
  if (L < 6) return { pat: 'N', widths: [1] };
  if (L < 14) return { pat: 'WNW', widths: [3.6, 2.7, 3.6] };
  const k = Math.max(1, Math.round(L / 21.6)), back = p[0] < O[27][0] + 1;
  return { pat: (back ? 'WNEWRFF' : PART[0]).repeat(k), widths: Array.from({ length: k }, () => PART[1]).flat() };
}
/** The bays of the street side from the left: letter, both ends. */
const BAYS = (() => {
  const k = FRONT.L / STREET[1].reduce((a, b) => a + b, 0), out: { ch: string; s0: number; s1: number; m: number }[] = [];
  let s = FRONT.L;
  STREET[1].forEach((w, i) => { out.unshift({ ch: STREET[0][i], s0: s - w * k, s1: s, m: s - (w * k) / 2 }); s -= w * k; });
  return out;
})();
const boxes = BAYS.filter((b) => b.ch === 'F'), windows = BAYS.filter((b) => 'WN'.includes(b.ch));
/** The entrances lie under the right-hand loggia of every pair. */
const [CLINIC, PHARMACY, FLATS, FLOWERS] = [1, 3, 5, 7].map((i) => boxes[i].m);
/** Windows after each pair of boxes, four to a section. */
const win = (part: number, i: number) => windows[4 + part * 4 + i].m;
const PORCH = win(1, 1), SHOP_DOOR = (win(1, 2) + win(1, 3)) / 2 - 0.1, OFFICE = win(2, 2);

const along = (x: number, z: number): P2 => { const dx = x - FRONT.b[0], dz = z - FRONT.b[1]; return [dx * FRONT.u[0] + dz * FRONT.u[1], dx * FRONT.n[0] + dz * FRONT.n[1]]; };
/** Ground-floor bays whose window gives way to something made here. */
export const taken7 = (x: number, z: number) => { const [s, o] = along(x, z); return Math.abs(o) < 1 && [CLINIC, PHARMACY, FLATS, FLOWERS, PORCH, OFFICE].some((m) => Math.abs(m - s) < 0.6); };
/** Foot of a box of loggias: yellow at the entrance to the flats, peach elsewhere. */
export const foot7 = (x: number, z: number) => { const [s, o] = along(x, z); return Math.abs(o) < 1 && Math.abs(s - FLATS) < 4 ? 0xe6cd8b : 0xdcab78; };

// ---------------------------------------------------------------- the terrace
const TOP = 0.75, EDGE = 4.5, WAY = 3, FLOOR = 1.2;
const ENDS = [-1, 7, 86, 98];
const level = (s: number) => TOP * Math.max(0, Math.min(1, (s - ENDS[0]) / (ENDS[1] - ENDS[0]), (ENDS[3] - s) / (ENDS[3] - ENDS[2])));
export const onTerrace = (x: number, z: number, m = 0) => { const [s, o] = along(x, z); return s > ENDS[0] - m && s < ENDS[3] + m && o > -0.5 && o < EDGE + 0.3 + m; };
/** Hedges on the lawn: from, to, metres from the wall. */
const HEDGES: [number, number, number][] = [[win(0, 0) - 1, win(0, 3) + 1.4, 2], [win(1, 0) - 0.6, win(1, 0) + 0.8, 1.8], [win(1, 3) - 0.1, win(1, 3) + 1.3, 2.1], [win(2, 0) - 1, win(2, 3) + 1.2, 2.25], [win(3, 1) - 0.6, FRONT.L + 1.6, 1.7]];
export const HEDGE_7 = HEDGES.flatMap(([a, b, o]) => Array.from({ length: Math.round((b - a) / 0.5) + 1 }, (_, i) => { const s = a + i * 0.5, [x, z] = FRONT.at(s, o + 0.12 * Math.sin(i * 2.4)); return { x, z, y: level(s), k: 0.6 + 0.05 * Math.sin(i * 1.7) }; }));
export const TREE_7 = (() => { const [x, z] = FRONT.at(FRONT.L + 3.2, 1.6); return { x, z, y: level(FRONT.L + 3.2) * 0.7 }; })();
/** Cars that stand nose to the wall, in the places drawn there: middle and heading, and which kind. */
export const CARS_7 = ([[19, 2], [20, 0], [23, 4], [27, 1], [30, 0], [34, 2], [37, 4], [39, 0], [43, 1], [44, 2], [46, 6], [48, 4]] as const).map(([i, type]) => { const [x, z] = FRONT.at(-34.8 + 2.6126 * (i + 0.5), 7.35); return { x, z, yaw: Math.atan2(-FRONT.n[0], -FRONT.n[1]), type }; });

// ---------------------------------------------------------------- pieces repeated on every floor
const CREAM = 0xf3dfb2, PIER = 0xf0e5cb;
/** One floor of a glazed loggia in its box. */
export function boxLoggia(w: number, fh: number, frame: number) {
  const D = DEEP_7, SILL = 1.12, HEAD = fh - 0.2, W = w - 0.42, g: G[] = [box(w, 0.14, D - 0.04, 0, 0.07, D / 2 - 0.02, 0xcdc6ae), box(W, SILL - 0.05, 0.1, 0, SILL / 2 + 0.03, D - 0.09, CREAM), box(W, 0.03, 0.14, 0, SILL, D - 0.06, 0xb9b6ab), box(W, 0.2, 0.1, 0, fh - 0.1, D - 0.09, CREAM), box(W, 0.035, 0.11, 0, 0.02, D - 0.1, 0x6d6553)];
  for (const k of [-1, 1]) g.push(box(0.21, fh, 0.16, k * (w / 2 - 0.105), fh / 2, D - 0.08, PIER), box(0.1, fh, D - 0.1, k * (w / 2 - 0.05), fh / 2, D / 2 - 0.05, CREAM), box(0.02, fh, 0.02, k * (w / 2 - 0.22), fh / 2, D - 0.03, 0x6d6553));
  const y = (SILL + HEAD) / 2, h = HEAD - SILL, z = D - 0.07;
  for (const e of [SILL + 0.05, HEAD - 0.03]) g.push(box(W, 0.07, 0.08, 0, e, z, frame));
  for (let i = 0; i <= 4; i++) g.push(box(i % 4 ? 0.06 : 0.08, h, 0.08, -W / 2 + (W * i) / 4, y, z, frame));
  g.push(box(W / 4, 0.05, 0.075, -W * 0.375, HEAD - 0.42, z, frame));
  return { solid: merge(g), glass: new THREE.PlaneGeometry(W, h).translate(0, y, z) as G };
}
/** One floor of a round balcony, glazed or left open. */
export function roundBalcony(w: number, fh: number, glazed: boolean) {
  const N = 12, R = w / 2 - 0.08, D = 1.12, SILL = 1.08, g: G[] = [], glass: G[] = [], at = (i: number): P2 => [-R * Math.cos((Math.PI * i) / N), D * Math.sin((Math.PI * i) / N)];
  const plan = (k: number, c: number, y: number, h: number) => { const s = new THREE.Shape(Array.from({ length: N + 1 }, (_, i) => new THREE.Vector2(at(i)[0] * k, at(i)[1] * k))); g.push(paint(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + h, 0), c)); };
  plan(1, 0xd8d0b6, 0, 0.16);
  for (let i = 0; i < N; i++) {
    const [p, q] = [at(i), at(i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.atan2(p[1] - q[1], q[0] - p[0]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, add = (o: G, list = g) => list.push(o.rotateY(turn).translate(x, 0, z));
    add(box(l + 0.03, SILL - 0.08, 0.08, 0, SILL / 2 + 0.04, 0, 0xe6dfc6)); add(box(l + 0.05, 0.05, 0.14, 0, SILL + 0.02, 0, 0xcac2a8)); add(box(l + 0.04, 0.04, 0.11, 0, 0.2, 0, 0xb9b198));
    if (!glazed) continue;
    add(box(l + 0.03, 0.24, 0.07, 0, fh - 0.12, 0, 0xe6dfc6)); add(new THREE.PlaneGeometry(l, fh - SILL - 0.24).translate(0, (fh + SILL - 0.24) / 2, 0), glass);
    if (i % 3 === 0) add(box(0.06, fh - SILL - 0.2, 0.07, -l / 2, (fh + SILL - 0.2) / 2, 0, 0xf0f0ee));
  }
  // a door and a narrow window in the wall behind
  g.push(box(0.78, 2.1, 0.05, -0.2, 1.2, 0.03, 0xeeeeea), box(0.62, 1.1, 0.02, -0.2, 1.62, 0.06, 0x232a2f), box(0.5, 1.2, 0.05, 0.5, 1.6, 0.03, 0xeeeeea), box(0.38, 1.06, 0.02, 0.5, 1.6, 0.06, 0x232a2f));
  return { solid: merge(g), glass: glazed ? merge(glass) : undefined };
}

export function buildHouse7(scene: THREE.Scene, col: Collision) {
  const f = FRONT, solid: G[] = [], fine: G[] = [], D = DEEP_7;
  const MAROON = 0x5b2529, PEACH = 0xdcab78, STEEL = 0x9fa5a8, STONE = 0xa39f96, BROWN = 0x8c5b3a;
  const put = (g: G, s: number, o = 0, list = solid) => { const [x, z] = f.at(s, o); list.push(g.rotateY(f.yaw).translate(x, 0, z)); };
  const slab = (w: number, h: number, d: number, s: number, y: number, o: number, c: number, list = solid) => put(box(w, h, d, 0, y, 0, c), s, o, list);
  const text = (t: string, w: number, h: number, bg: string, fg: string, s: number, y: number, o: number, on = f) => { const m = sign(t, w, h, bg, fg), [x, z] = on.at(s, o); m.userData.board.matt = true; m.position.set(x, y, z); m.rotation.y = on.yaw; scene.add(m); };

  // ---- the terrace: lawn, a path behind the rails, the wall towards the parked cars
  const lawn: number[] = [], N = ENDS[3] - ENDS[0];
  const quad = (a: [number, number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { const [s, y, o] = a[i], [x, z] = f.at(s, o); lawn.push(x, y, z); } };
  for (let i = 0; i < N; i++) {
    const s = ENDS[0] + i, a = level(s), b = level(s + 1), past = s + 0.5 > f.L || s < 0, rise = Math.atan2(b - a, 1), l = Math.hypot(1, b - a), m = s + 0.5, y = (a + b) / 2;
    if (past) quad([[s, a, WAY], [s + 1, b, WAY], [s + 1, 0, -1.5], [s, 0, -1.5]]); else quad([[s, a, WAY], [s + 1, b, WAY], [s + 1, b, 0], [s, a, 0]]);
    const tilt = (h: number, d: number, up: number, c: number) => box(l + 0.01, h, d, 0, 0, 0, c).rotateZ(rise).translate(0, y + up, 0);
    put(tilt(0.1, EDGE - WAY, -0.035, 0x98948a), m, (EDGE + WAY) / 2);
    put(tilt(0.05, 0.08, 0.03, 0xb1ada3), m, WAY);
    if (y > 0.04) { const w = new THREE.Shape([[-0.505, -0.1], [0.505, -0.1], [0.505, b + 0.06], [-0.505, a + 0.06]].map(([x, v]) => new THREE.Vector2(x, v))); put(paint(new THREE.ExtrudeGeometry(w, { depth: 0.24, bevelEnabled: false }), 0xe2c69c), m, EDGE - 0.12); put(tilt(0.05, 0.3, 0.075, 0xc9b79a), m, EDGE); }
    // rails: two round tubes and three thin bars between posts
    for (const [h, r] of [[0.98, 0.026], [0.84, 0.013], [0.66, 0.013], [0.48, 0.013], [0.3, 0.022]]) put(cyl(r, r, l + 0.02, 0, 0, 0, STEEL, 8).rotateZ(Math.PI / 2 + rise).translate(0, y + h, 0), m, EDGE, fine);
    if (i % 2 === 0) put(cyl(0.028, 0.028, 0.95, 0, a + 0.52, 0, STEEL, 8), s, EDGE, fine);
    if (i % 6 === 3) slab(0.62, 0.1, 0.02, m, y + 0.57, EDGE + 0.02, 0xb4babd, fine);
  }
  const turf = new THREE.BufferGeometry(); turf.setAttribute('position', new THREE.Float32BufferAttribute(lawn, 3)); turf.computeVertexNormals();
  const green = new THREE.Mesh(turf, patchy(new THREE.Color(0.06, 0.115, 0.022), new THREE.Color(0.12, 0.185, 0.04), 'grass')); green.receiveShadow = true; scene.add(green);
  for (const [a, b] of [[ENDS[0], ENDS[1]], [ENDS[1], ENDS[2]], [ENDS[2], ENDS[3]]]) { col.floor(f.at(a, EDGE / 2), f.at(b, EDGE / 2), EDGE / 2, level(a), level(b)); col.segment(...f.at(a, EDGE), ...f.at(b, EDGE), 1.75); }

  // ---- entrances: a landing before the box, steps between sloping cheeks, a corrugated canopy
  const canopy = (m: number, w: number, o: number, deep: number, c = MAROON) => {
    slab(w, 0.52, deep, m, 4.27, o + deep / 2, c); slab(w + 0.06, 0.04, deep + 0.05, m, 4.55, o + deep / 2 + 0.01, 0x3d1a1d); slab(w - 0.1, 0.03, deep - 0.05, m, 4, o + deep / 2, 0xd9d2c4);
    for (let x = -w / 2 + 0.09; x < w / 2; x += 0.18) slab(0.07, 0.5, 0.03, m + x, 4.27, o + deep + 0.012, new THREE.Color(c).multiplyScalar(1.35).getHex(), fine);
    for (const e of [-1, 1]) for (let z = 0.12; z < deep; z += 0.18) slab(0.03, 0.5, 0.07, m + e * (w / 2 + 0.01), 4.27, o + z, new THREE.Color(c).multiplyScalar(1.35).getHex(), fine);
  };
  const steps = (m: number, o: number, cheek = PEACH, half = 1.12) => {
    const LAND = 0.75, RUN = 0.3, end = o + LAND + RUN * 2;
    slab(half * 2, FLOOR, LAND, m, FLOOR / 2, o + LAND / 2, STONE); for (const [i, h] of [1.05, 0.9].entries()) { slab(half * 2, h, RUN, m, h / 2, o + LAND + RUN * (i + 0.5), STONE); slab(half * 2, 0.012, 0.05, m, h + 0.005, o + LAND + RUN * (i + 1) - 0.04, 0xc9b98e, fine); }
    slab(half * 2, 0.02, WAY - end + 0.1, m, TOP + 0.012, (end + WAY) / 2, 0x98948a);
    const reach = Math.min(1.75, WAY - o + 0.05), high = 0.95, low = 0.22, side = new THREE.Shape([[0, 0], [reach, 0], [reach, TOP + low], [0.35, FLOOR + high], [0, FLOOR + high]].map(([x, y]) => new THREE.Vector2(x, y)));
    const fall = FLOOR + high - TOP - low, len = Math.hypot(reach - 0.35, fall);
    for (const e of [-1, 1]) {
      put(paint(new THREE.ExtrudeGeometry(side, { depth: 0.24, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.12, 0, 0), cheek), m + e * (half + 0.12), o);
      put(box(0.3, 0.05, len + 0.04, 0, 0, 0, BROWN).rotateX(Math.atan2(fall, reach - 0.35)).translate(0, (FLOOR + high + TOP + low) / 2 + 0.02, 0), m + e * (half + 0.12), o + (reach + 0.35) / 2); slab(0.3, 0.05, 0.4, m + e * (half + 0.12), FLOOR + high + 0.02, o + 0.18, BROWN);
      col.segment(...f.at(m + e * (half + 0.12), o), ...f.at(m + e * (half + 0.12), o + reach), 2.2);
    }
    col.floor(f.at(m, o), f.at(m, o + LAND), half, FLOOR); col.floor(f.at(m, end), f.at(m, o + LAND), half, TOP, FLOOR);
    const lamp = m === FLOWERS ? 3.9 : 3.72; slab(0.3, 0.12, 0.14, m, lamp, o + 0.07, 0xb9bcb8, fine); slab(0.2, 0.09, 0.1, m, lamp - 0.02, o + 0.1, 0xf3efdc, fine);
  };
  const steelDoor = (m: number, o: number, c: number, w = 1.15) => {
    slab(w + 0.14, 2.2, 0.06, m, FLOOR + 1.1, o + 0.02, 0x3b3532); slab(w, 2.1, 0.08, m, FLOOR + 1.06, o + 0.04, c); slab(0.02, 2.05, 0.09, m + w * 0.18, FLOOR + 1.05, o + 0.042, 0x1d1a19, fine);
    for (const y of [0.55, 1.5]) slab(w * 0.5, 0.75, 0.02, m - w * 0.12, FLOOR + y, o + 0.085, new THREE.Color(c).multiplyScalar(1.25).getHex(), fine);
    slab(0.04, 0.3, 0.06, m + w * 0.08, FLOOR + 1.08, o + 0.11, 0xc6cacc, fine);
  };
  /** An outdoor unit beside a window, a dish on the wall. */
  const cooler = (s: number, y: number, o = 0) => { slab(0.8, 0.56, 0.3, s, y, o + 0.22, 0xe2e1da, fine); put(cyl(0.21, 0.21, 0.02, 0, 0, 0, 0x4c5254, 18).rotateX(Math.PI / 2).translate(-0.12, y, 0), s, o + 0.375, fine); for (const e of [-0.28, 0.28]) slab(0.04, 0.04, 0.36, s + e, y - 0.3, o + 0.18, 0x85898a, fine); };
  for (const m of [CLINIC, PHARMACY, FLATS, FLOWERS]) steps(m, D, m === FLATS ? 0xe6cd8b : PEACH);
  // grilles on the window beside each door, a dark hatch below it
  boxes.forEach((b, i) => { if (i % 2) return; const w = 2.3; for (let k = 0; k <= 12; k++) slab(0.02, 1.4, 0.02, b.m - w / 2 + (w * k) / 12, 2.74, D + 0.11, 0x8d8f8c, fine); for (const y of [2.1, 2.74, 3.38]) slab(w, 0.02, 0.02, b.m, y, D + 0.11, 0x8d8f8c, fine); slab(b.s1 - b.s0 - 0.5, 0.62, 0.04, b.m, TOP + 0.36, D + 0.005, 0x8a4f33); });

  canopy(CLINIC, 3.3, D, 0.95); steelDoor(CLINIC, D, 0x6e6b72);
  canopy(FLATS, 3.5, D, 1); steelDoor(FLATS, D, 0x4a2322, 1.3); slab(0.24, 0.34, 0.1, FLATS + 1.12, 2.75, D + 0.05, 0xb79a72, fine);
  // «аптечный пункт»: a white sign that runs on past the canopy, a green cross
  canopy(PHARMACY, 3.3, D, 0.95); steelDoor(PHARMACY, D, 0x8d9296); slab(3.1, 0.62, 0.08, PHARMACY - 1.6, 4.27, D + 1.03, 0xf1f3ef); text('АПТЕЧНЫЙ ПУНКТ', 3, 0.56, '#f4f6f2', '#12803f', PHARMACY - 1.6, 4.27, D + 1.08);
  for (const [w, h] of [[0.75, 0.25], [0.25, 0.75]]) slab(w, h, 0.12, PHARMACY - 1.45, 3.1, D + 0.3, 0x12803f, fine); slab(0.05, 0.05, 0.3, PHARMACY - 1.45, 3.1, D + 0.15, STEEL, fine);
  // «Цветы»: letters on a dark canopy with a white disc, the hairdresser's name under it, an open door with posters
  canopy(FLOWERS, 3.7, D, 0.9, 0x46242a); text('ЦВЕТЫ', 2.7, 0.62, '#3a2024', '#f7f5f0', FLOWERS + 0.42, 4.3, D + 0.96); slab(2.76, 0.66, 0.04, FLOWERS + 0.42, 4.3, D + 0.93, 0x3a2024);
  put(cyl(0.34, 0.34, 0.06, 0, 0, 0, 0xe8eeee, 28).rotateX(Math.PI / 2).translate(0, 4.32, 0), FLOWERS - 1.35, D + 0.96); text('ПАРИКМАХЕРСКАЯ', 2.5, 0.27, '#dcab78', '#a01f36', FLOWERS, 3.6, D + 0.02);
  slab(1.9, 2.2, 0.06, FLOWERS, FLOOR + 1.1, D + 0.02, 0x6d2f34); slab(0.82, 2.05, 0.04, FLOWERS - 0.12, FLOOR + 1.03, D + 0.045, 0x120f0f); slab(0.7, 2.05, 0.05, FLOWERS + 0.62, FLOOR + 1.03, D + 0.06, 0x7a363b);
  slab(0.56, 1.3, 0.02, FLOWERS + 0.62, FLOOR + 1.25, D + 0.095, 0x5b3a7c, fine); slab(0.52, 0.62, 0.02, FLOWERS + 0.62, FLOOR + 1.2, D + 0.105, 0xf1d437, fine); text('ФОТО', 0.5, 0.18, '#5b3a7c', '#f1d437', FLOWERS + 0.62, FLOOR + 1.74, D + 0.11); slab(0.34, 0.2, 0.02, FLOWERS + 0.62, FLOOR + 1.12, D + 0.118, 0x6b7076, fine); slab(0.26, 0.5, 0.02, FLOWERS - 0.76, FLOOR + 1.45, D + 0.06, 0xeceae4, fine);
  const [photo, last] = [win(3, 0), win(3, 1)]; text('ФОТО', 0.95, 0.28, '#e8cd93', '#d99a10', photo, 3.85, 0.05);
  // roller boxes and flower boxes at the windows of the shop
  for (const [m, w] of [[photo, 2.2], [last, 1.4]]) { slab(w + 0.2, 0.2, 0.2, m, 3.58, 0.12, 0x5a5552); for (const e of [-1, 1]) slab(0.09, 1.5, 0.14, m + e * (w / 2 + 0.05), 2.78, 0.08, 0x5a5552); slab(w * 0.55, 0.17, 0.2, m + w * 0.18, 2.06, 0.22, 0xa23a26); }
  cooler((photo + last) / 2 + 0.2, 2.75); slab(0.8, 0.42, 0.04, photo - 0.1, 1.2, 0.02, 0x2a2b2b); for (let k = 0; k < 7; k++) slab(0.02, 0.4, 0.03, photo - 0.43 + k * 0.11, 1.2, 0.05, 0x8d8f8c, fine);

  // a porch that stands out between the windows
  slab(3, 4, 1.25, PORCH, 2, 0.625, PEACH); { const [x, z] = f.at(PORCH, 0.62); col.box(x, z, 1.5, 0.62, f.yaw, 4); } canopy(PORCH - 0.1, 3.1, 1.25, 0.7); steelDoor(PORCH + 0.25, 1.25, 0x7b7680); steps(PORCH + 0.25, 1.25, PEACH, 1);

  // doors above the lawn with a steel stair to the left: the grocery and an office
  const stair = (m: number, back: number) => {
    const W = 0.75, n = 3, run = 0.3, foot = m - W - n * run;
    slab(W * 2, 0.06, 1.15, m, FLOOR - 0.03, 0.6, 0x6d7072); for (const [x, o] of [[-W, 1.1], [W, 1.1], [W, 0.1]]) slab(0.06, FLOOR - TOP, 0.06, m + x, (FLOOR + TOP) / 2, o, 0x4d5052);
    for (let i = 0; i < n; i++) slab(run + 0.02, 0.04, 1.05, m - W - run * (i + 0.5), FLOOR - (0.45 * (i + 1)) / (n + 1), 0.6, 0x6d7072);
    const post = (s: number, y: number) => slab(0.035, 0.95, 0.035, s, y + 0.47, 1.14, back, fine), slope = Math.atan2(FLOOR - TOP, n * run), l = Math.hypot(FLOOR - TOP, n * run);
    post(m + W, FLOOR); post(m, FLOOR); post(m - W, FLOOR); post(foot, TOP);
    for (const h of [0.35, 0.65, 0.95]) { slab(W * 2, 0.03, 0.03, m, FLOOR + h, 1.14, back, fine); put(box(l, 0.03, 0.03, 0, 0, 0, back).rotateZ(slope).translate(0, (FLOOR + TOP) / 2 + h, 0), (m - W + foot) / 2, 1.14, fine); slab(0.03, 0.03, 1.1, m + W, FLOOR + h, 0.6, back, fine); }
    col.floor(f.at(m, 0), f.at(m, 1.15), W, FLOOR); col.floor(f.at(foot, 0.6), f.at(m - W, 0.6), 0.55, TOP, FLOOR);
    col.segment(...f.at(foot, 1.15), ...f.at(m + W, 1.15), 2.2); col.segment(...f.at(m + W, 0), ...f.at(m + W, 1.15), 2.2);
  };
  stair(SHOP_DOOR, 0x33302f); slab(0.98, 2.15, 0.07, SHOP_DOOR, FLOOR + 1.08, 0.03, 0xeceeec); slab(0.72, 1.15, 0.03, SHOP_DOOR, FLOOR + 1.4, 0.075, 0x2c353b); slab(0.72, 0.55, 0.02, SHOP_DOOR, FLOOR + 0.42, 0.075, 0xd9dcda, fine); slab(0.04, 0.3, 0.06, SHOP_DOOR + 0.38, FLOOR + 1.05, 0.1, 0x8d9296, fine);
  slab(2.7, 0.5, 1, SHOP_DOOR - 0.1, 4.2, 0.5, 0x2a2522); text('ПРОДУКТЫ', 2.6, 0.52, '#1e1b18', '#f3c61f', SHOP_DOOR - 0.1, 4.2, 1.02); for (const e of [-1.35, 1.15]) slab(0.05, 4, 0.05, SHOP_DOOR + e, 2.2, 0.97, 0x33302f, fine);
  slab(1.75, 0.62, 0.05, win(1, 2) - 0.2, 3.62, 0.08, 0xd01f33); text('АРЕНДА', 1.7, 0.58, '#d01f33', '#ffffff', win(1, 2) - 0.2, 3.62, 0.115);
  slab(0.9, 1, 0.02, win(1, 3) - 0.35, 2.8, 0.09, 0xe3a72c, fine);
  stair(OFFICE, 0xa9adaf); slab(1.1, 2.2, 0.06, OFFICE, FLOOR + 1.1, 0.02, 0x5b565c); slab(1, 2.1, 0.08, OFFICE, FLOOR + 1.06, 0.03, 0x8b858f); slab(0.04, 0.24, 0.06, OFFICE + 0.38, FLOOR + 1.02, 0.1, 0xc6cacc, fine);
  const hair = win(2, 3); slab(4.3, 0.62, 0.08, hair - 0.42, 4.02, 0.05, 0x24211f); text('Парикмахерская', 3.2, 0.56, '#24211f', '#eebd1c', hair - 0.02, 4.02, 0.1); put(cyl(0.17, 0.17, 0.02, 0, 0, 0, 0xeebd1c, 20).rotateX(Math.PI / 2).translate(0, 4.07, 0), hair - 2.05, 0.1, fine);
  cooler(OFFICE - 1.35, 2.95); cooler(win(2, 0) + 1.6, 2.95); cooler(win(2, 0) - 1.5, 2.8); cooler(win(0, 0) + 1.5, 2.6); cooler(win(0, 0) - 1.5, 2.6); cooler(win(1, 0) - 1.45, 3.1);
  for (const [s, y] of [[win(2, 1) + 1.35, 5.7], [win(1, 0) + 1.6, 5.8]]) put(paint(new THREE.SphereGeometry(0.6, 22, 6, 0, 6.2832, 0, 0.75).rotateX(-Math.PI / 2 - 0.3).translate(0, y, 0), 0xdadbd6), s, 0.72, fine), put(box(0.03, 0.03, 0.5, 0, 0, 0, 0x8d9296).rotateX(-0.5).translate(0, y - 0.12, 0), s, 0.42, fine), slab(0.07, 0.07, 0.12, s, y + 0.06, 0.72, 0xb9bcb8, fine);
  // a long grey board whose letters cannot be read on the photos
  slab(4.2, 0.42, 0.08, (win(0, 2) + win(0, 3)) / 2, 4.05, 0.05, 0x9d958c);

  // the dentist round the corner
  {
    const w = new Face(O[33], O[34]), s = w.L * 0.55, on = (g: G, o: number) => { const [x, z] = w.at(s, o); solid.push(g.rotateY(w.yaw).translate(x, 0, z)); };
    on(box(3.4, 0.6, 0.9, 0, 4.25, 0, 0x1c7a4a), D + 0.45); text('СТОМАТОЛОГИЯ', 3.3, 0.55, '#1c7a4a', '#ffffff', s, 4.25, D + 0.93, w); on(box(1.2, 2.2, 0.08, 0, 1.7, 0, 0x3a3f43), D + 0.05);
    for (const [h, o] of [[0.6, 0.6], [0.4, 0.95], [0.2, 1.3]]) on(box(2.6, h, o * 2, 0, h / 2, 0, STONE), D);
  }

  const add = (g: G[], m: THREE.Material, cast: boolean) => { const mesh = new THREE.Mesh(merge(g), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  add(solid, masonry(2, THREE.DoubleSide), true); add(fine, painted(0.6, 0, THREE.DoubleSide), true);
}
