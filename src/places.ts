// The shops, schools and small houses around the yards, set out by hand from street panoramas and aerial photos (used as reference only).
import * as THREE from 'three/webgpu';
import { town, inPlay, isCarRoad, lineDist, type Building, type P2 } from './map';
import { masonry } from './textures';
import { box, cyl, merge, paint, painted, sign } from './util';
import type { Collision } from './collision';

/** One wall seen from outside: `s` metres from its left end, `y` up, `o` out from the wall. */
export class Face {
  readonly L: number; readonly u: P2; readonly n: P2; readonly yaw: number;
  /** `a` and `b` in the order of the building's outline. */
  constructor(a: P2, readonly b: P2) {
    this.L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.u = [(a[0] - b[0]) / this.L, (a[1] - b[1]) / this.L];
    this.n = [-this.u[1], this.u[0]];
    this.yaw = Math.atan2(this.n[0], this.n[1]);
  }
  at(s: number, o = 0): P2 { return [this.b[0] + this.u[0] * s + this.n[0] * o, this.b[1] + this.u[1] * s + this.n[1] * o]; }
  quad(s0: number, s1: number, o0: number, o1: number): P2[] { return [this.at(s0, o0), this.at(s1, o0), this.at(s1, o1), this.at(s0, o1)]; }
}

const TOWER_NE = new Face([-214.89, 19.37], [-186.94, 43.2]), TOWER_SW = new Face([-197.3, 55.3], [-223.76, 32.72]);
/** Depth of the open recess over the entrance of house 6. */
export const RECESS = 1.3;
const BAKERY = new Face([-144.31, 142.72], [-167.75, 122.39]);
const LODGE = new Face([-125.48, 163.56], [-137.37, 153.02]), LODGE_END = new Face([-117.5, 154.57], [-125.48, 163.56]), LODGE_WEST = new Face([-137.37, 153.02], [-129.38, 144.03]);
const FOUR_YARD = new Face([-173.23, 60.76], [-124.18, 6.47]), FOUR_STREET = new Face([-114.72, 15.01], [-163.78, 69.31]);
const EIGHT_YARD = new Face([-179.51, -40.85], [-228.11, 14]), EIGHT_BACK = new Face([-237.49, 5.7], [-188.89, -49.16]);

// 12 к4: the front looks at the drive behind school 12 к3, the back at house 12 к1; the glazed part stands forward there
const TWELVE = new Face([-115.5, -239.37], [-143.32, -207.68]), TWELVE_BACK = new Face([-169.1, -255.62], [-151.48, -275.7]), TWELVE_GLASS = new Face([-153.62, -277.58], [-141.84, -290.99]);
/** Along the front: middle of the bay with the gable; the gate with the wicket on its left; how far out the fence runs. */
const BAY_12 = TWELVE.L / 2, GATE_12 = { wicket: 17.3, left: 19.1, right: 25.9, o: 19.5 };
town.barriers.push(
  { style: 'bars', pts: [TWELVE.at(GATE_12.wicket - 0.2, GATE_12.o), TWELVE.at(0, GATE_12.o), TWELVE.at(0, 0.1)] },
  { style: 'bars', pts: [TWELVE.at(GATE_12.right + 0.2, GATE_12.o), TWELVE.at(TWELVE.L, GATE_12.o), TWELVE.at(TWELVE.L, 0.1)] },
);

/** Ground around the shops, added to the hand-made yards. */
export const FORECOURTS = {
  asphalt: [FOUR_YARD.quad(-15, 62, 5.2, 8.8), TWELVE.quad(17, 26.2, 5.5, 24.5)] as P2[][],
  noTrees: [TWELVE.quad(15, 28, 0, 24), [[-152, -482], [-140, -496], [-118, -488], [-128, -474]]] as P2[][],
  walks: [BAKERY.quad(-1, 31.5, 0.4, 11.4), LODGE.quad(4.5, 11.5, 0.4, 5), TOWER_NE.quad(14.7, 22, 0.4, 7.4),
    ...[FOUR_YARD, EIGHT_YARD].flatMap((f) => [0, 1, 2, 3].map((i) => f.quad((f.L * (i + 0.5)) / 4 - 1.1, (f.L * (i + 0.5)) / 4 + 1.1, 0.4, 5.3)))] as P2[][],
};

export function buildPlaces(scene: THREE.Scene, col: Collision) {
  const solid: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  const put = (f: Face, g: THREE.BufferGeometry, s: number, o = 0, list = solid) => { const [x, z] = f.at(s, o); list.push(g.rotateY(f.yaw).translate(x, 0, z)); };
  const slab = (f: Face, w: number, h: number, d: number, s: number, y: number, o: number, c: number) => put(f, box(w, h, d, 0, y, 0, c), s, o);
  const wall = (f: Face, s: number, o: number, w: number, d: number, h: number) => { const [x, z] = f.at(s, o); col.box(x, z, w / 2, d / 2, f.yaw, h); };
  const text = (f: Face, t: string, w: number, h: number, bg: string, fg: string, s: number, y: number, o: number) => {
    const m = sign(t, w, h, bg, fg), [x, z] = f.at(s, o);
    m.userData.board.matt = true;
    m.position.set(x, y, z); m.rotation.y = f.yaw; scene.add(m);
  };
  const window = (f: Face, s: number, y: number, w: number, h: number, o = 0.06, frame = 0xe9eae8) => {
    slab(f, w + 0.14, h + 0.14, 0.06, s, y, o, frame);
    put(f, box(w, h, 0.03, 0, y, 0, 0x5a6872), s, o + 0.03, glass);
    for (let k = 1; k < Math.round(w / 1.1); k++) slab(f, 0.06, h, 0.05, s - w / 2 + (w * k) / Math.round(w / 1.1), y, o + 0.03, frame);
  };
  const door = (f: Face, s: number, y: number, w = 1.1, h = 2.2, c = 0x33373b, o = 0.08) => { slab(f, w, h, 0.08, s, y + h / 2, o, c); slab(f, 0.05, 0.35, 0.06, s + w * 0.32, y + h * 0.48, o + 0.06, 0xc4c8ca); };
  const steps = (f: Face, s: number, w: number, top: number, o: number, c: number, edge?: number) => {
    const n = Math.max(1, Math.round(top / 0.17));
    for (let i = 0; i < n; i++) { const h = top - (i * top) / n; slab(f, w, h, 0.32, s, h / 2, o + 0.16 + i * 0.32, c); if (edge !== undefined) slab(f, w, 0.02, 0.32, s, h + 0.01, o + 0.16 + i * 0.32, edge); }
    return n * 0.32;
  };
  const rail = (f: Face, s: number, o0: number, o1: number, y0: number, y1: number, c: number) => {
    const l = Math.hypot(o1 - o0, y1 - y0), g = box(0.05, 0.05, l, 0, 0, 0, c).rotateX(Math.atan2(y0 - y1, o1 - o0)).translate(0, (y0 + y1) / 2 + 0.95, 0);
    put(f, g, s, (o0 + o1) / 2);
    for (const [o, y] of [[o0, y0], [o1, y1]]) slab(f, 0.05, 0.95, 0.05, s, y + 0.47, o, c);
  };
  /** A flat panel through points given as [s, y, o]. */
  const sheet = (f: Face, pts: [number, number, number][], c: number) => {
    const g = new THREE.BufferGeometry(), p = pts.map(([s, y, o]) => { const q = f.at(s, o); return [q[0], y, q[1]]; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(p.length * 2).fill(0), 2));
    g.setIndex(p.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
    g.computeVertexNormals();
    // normals look up or outwards, whichever way the points were listed
    const n = g.attributes.normal, up = n.getY(0) * 2 + n.getX(0) * f.n[0] + n.getZ(0) * f.n[1];
    if (up < 0) { g.setIndex(p.slice(2).flatMap((_, i) => [0, i + 2, i + 1])); g.computeVertexNormals(); }
    solid.push(paint(g, c));
  };
  /** Outside stair to the first floor along a blank end wall. */
  const fireStair = (f: Face, c: number, doorColor: number) => {
    const s1 = f.L - 2.4, s0 = Math.max(0.4, s1 - 4.6), y = 3.5, l = Math.hypot(s1 - s0, y), a = Math.atan2(y, s1 - s0);
    door(f, f.L - 1.5, 0.15, 1, 2.1, doorColor); door(f, f.L - 1.5, y + 0.05, 1, 2.1, doorColor);
    slab(f, 2.2, 0.08, 1.15, f.L - 1.4, y, 0.65, c);
    for (const o of [0.2, 1.1]) {
      put(f, box(l, 0.16, 0.05, 0, 0, 0, c).rotateZ(a).translate(0, y / 2, 0), (s0 + s1) / 2, o);
      if (o > 1) { put(f, box(l, 0.05, 0.05, 0, 0, 0, c).rotateZ(a).translate(0, y / 2 + 1, 0), (s0 + s1) / 2, o); slab(f, 2.2, 0.05, 0.05, f.L - 1.4, y + 1, o, c); }
    }
    for (let i = 1; i < 14; i++) slab(f, 0.28, 0.04, 0.85, s0 + ((s1 - s0) * i) / 14, (y * i) / 14, 0.65, c);
    for (const s of [f.L - 0.4, s1]) slab(f, 0.08, y, 0.08, s, y / 2, 1.1, c);
    for (const s of [f.L - 0.4, f.L - 1.4, s1, (s0 + s1) / 2]) slab(f, 0.04, 1, 0.04, s, (s < s1 ? y / 2 : y) + 0.5, 1.1, c);
    wall(f, f.L / 2 + 1, 0.65, 6.4, 1, 3);
  };

  // ------------------------------------------------ house 6: the tower
  const white = 0xe2e3e1, canopy = 0x8b95a0;
  {
    // front, from a photo: an open recess the height of the house, and before it three walls under a grey canopy
    const f = TOWER_NE, m = f.L / 2, W = f.L / 6, D = RECESS, FH = 2.8, FOOT = 1.2, TOP = 3.9, LAND = 1.35, METAL = 0x4a5257, STONE = 0x9a9b99, H = FOOT + 14 * FH + 1.4;
    for (const q of [-1, 1]) slab(f, 0.12, H - 0.05, D, m + q * (W / 2 - 0.06), H / 2, -D / 2, 0xd3d6d6);
    slab(f, W, 1.5, 0.2, m, H - 0.76, -0.1, 0xc2c7ca);
    for (let fl = 1; fl < 14; fl++) {
      const y = FOOT + fl * FH;
      slab(f, W - 0.2, 0.18, D + 0.08, m, y - 0.02, -D / 2 + 0.04, 0xcfd1d0);
      for (const [x, w] of [[-1.55, 0.85], [-0.2, 0.85], [1.35, 0.65]]) window(f, m + x, y + 1.55, w, 1.35, -D + 0.03, 0xc9cccc);
      if (fl === 1) continue; // here the canopy serves as the floor
      // parapet of weathered ribbed concrete
      slab(f, W - 0.3, 0.86, 0.07, m, y + 0.55, 0.07, 0x74756f); slab(f, W - 0.22, 0.1, 0.16, m, y + 1.02, 0.08, 0x8f908a); slab(f, W - 0.22, 0.08, 0.14, m, y + 0.12, 0.08, 0xa9aaa5);
      for (let x = -W / 2 + 0.24; x < W / 2 - 0.2; x += 0.236) slab(f, 0.13, 0.8, 0.06, m + x, y + 0.55, 0.12, 0xa6a7a1);
      for (const q of [-1, 1]) slab(f, 0.3, 0.5, 0.2, m + q * (W / 2 - 0.02), y + 0.1, 0.1, 0x9b9c96);
    }
    // white ledge over the dark plinth
    for (const [s0, s1] of [[0, m - W / 2], [m + W / 2, f.L]]) slab(f, s1 - s0, 0.3, 0.1, (s0 + s1) / 2, FOOT + 0.02, 0.05, white);
    // canopy: grey sheets over a white soffit
    const X = 3.22, out = 3.2;
    slab(f, 7.1, 0.46, out + 0.25, m, TOP + 0.25, (out + 0.25) / 2, canopy); slab(f, 7.16, 0.04, out + 0.3, m, TOP + 0.49, (out + 0.3) / 2, 0x6d767e); slab(f, 6.9, 0.05, out + D, m, TOP, (out - D) / 2, white);
    for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) slab(f, 0.012, 0.46, 0.01, m + x, TOP + 0.25, out + 0.255, 0x727c86);
    for (const x of [-1.9, -0.9, 0.3, 2.3]) slab(f, 0.18, 0.05, 0.18, m + x, TOP - 0.05, 1.4, 0xf2f2ee);
    for (const [x, o0] of [[-X, 0], [1.3, -D], [X, 0]]) { slab(f, 0.36, TOP, out - o0, m + x, TOP / 2, (out + o0) / 2, white); wall(f, m + x, (out + o0) / 2, 0.36, out - o0, 3); }
    // landing with the door and a barred window, a stair with yellow treads
    const x0 = -W / 2 + 0.12, x1 = 1.12, e = -0.95, w = 2.2, edge = 0.3;
    slab(f, x1 - x0, LAND, D + edge, m + (x0 + x1) / 2, LAND / 2, (edge - D) / 2, 0xd0d2d1); slab(f, x1 - x0, 0.04, D + edge + 0.04, m + (x0 + x1) / 2, LAND, (edge - D) / 2, 0x7d5a4c);
    slab(f, 1.36, 2.26, 0.06, m - 0.75, LAND + 1.13, -D + 0.04, 0x565e5f); door(f, m - 0.75, LAND + 0.02, 1.22, 2.15, 0x3b4344, -D + 0.08);
    slab(f, 0.16, 0.36, 0.05, m + 0.07, LAND + 1.35, -D + 0.04, 0xb9bec1); text(f, 'Псковская 6 · кв. 1–112', 1.3, 0.2, '#e6e6e2', '#33373b', m - 0.75, LAND + 2.36, -D + 0.09);
    window(f, m + 0.72, LAND + 1.5, 0.46, 1.25, -D + 0.03, 0x50585a);
    for (const y of [-0.42, -0.14, 0.14, 0.42]) for (const t of [-0.75, 0.75]) put(f, box(0.022, 0.42, 0.022, 0, 0, 0, 0xd5d8d8).rotateZ(t).translate(0, LAND + 1.5 + y, 0), m + 0.72, -D + 0.1);
    const foot = edge + steps(f, m + e, w, LAND, edge, STONE, 0xe0b01e), slope = (o: number) => LAND * Math.min(1, (foot - o) / (foot - edge - 0.32));
    for (const q of [-1, 1]) {
      const s = m + e + q * (w / 2 + 0.03), l = Math.hypot(foot - edge, LAND), a = Math.atan2(LAND, foot - edge);
      for (const h of [0.45, 0.7, 0.95]) put(f, box(0.04, 0.04, l, 0, 0, 0, METAL).rotateX(a).translate(0, LAND / 2 + h, 0), s, (edge + foot) / 2);
      for (const o of [edge, (edge + foot) / 2, foot]) slab(f, 0.05, 0.95, 0.05, s, slope(o) * (o === edge ? 1 : 0.94) + 0.47, o, METAL);
      const [a0, a1] = f.at(s, edge), [b0, b1] = f.at(s, foot); col.segment(a0, a1, b0, b1, 2.4);
      // rail along the free edge of the landing
      const far = q < 0 ? m + x0 : m + x1, mid = (s + far) / 2, len = Math.abs(far - s);
      for (const h of [0.35, 0.65, 0.95]) slab(f, len, 0.04, 0.04, mid, LAND + h, edge - 0.05, METAL);
      for (const p of [s, far]) slab(f, 0.05, 0.95, 0.05, p, LAND + 0.47, edge - 0.05, METAL);
      const [c0, c1] = f.at(far, edge); col.segment(a0, a1, c0, c1, 2.4);
    }
    col.floor(f.at(m + (x0 + x1) / 2, -D), f.at(m + (x0 + x1) / 2, edge), (x1 - x0) / 2, LAND); col.floor(f.at(m + e, edge), f.at(m + e, edge + 0.32), w / 2, LAND); col.floor(f.at(m + e, foot), f.at(m + e, edge + 0.32), w / 2, 0, LAND);
    { const [a0, a1] = f.at(m + e - w / 2, foot), [b0, b1] = f.at(m + e + w / 2, foot); col.segment(a0, a1, b0, b1, 0.15); }
    // hatch under the landing, the service door behind the middle wall
    slab(f, 0.7, 1.1, 0.04, m + 0.72, 0.6, edge + 0.02, 0x39424a); door(f, m + 2.25, 0.05, 1, 2.1, 0x2b3034, -D + 0.08);
    // air conditioners under some windows
    for (const [k, fl, d] of [[8, 1, 0.7], [7, 2, -0.8], [3, 0, 0.9], [1, 3, 0.2], [10, 4, 0.5], [2, 6, -0.6], [9, 8, 0.4], [4, 5, 0.6]]) { const s = (f.L * (k + 0.5)) / 12 + d, y = FOOT + fl * FH + 0.42; slab(f, 0.8, 0.55, 0.32, s, y, 0.24, 0xe4e5e2); put(f, cyl(0.2, 0.2, 0.02, 0, 0, 0, 0x55595b, 16).rotateX(Math.PI / 2).translate(-0.12, y, 0), s, 0.41); }
  }
  {
    // back entrance beside the shop
    const f = TOWER_SW, s = 14, w = 5.2;
    slab(f, w, 0.45, 3.2, s, 3.35, 1.6, canopy); slab(f, w, 3.1, 0.1, s, 1.55, 0.06, white); door(f, s - 0.6, 0.15, 1.3, 2.2, 0x3a3d40, 0.14);
    for (const o of [-w / 2 + 0.2, w / 2 - 0.2]) { slab(f, 0.4, 3.15, 2.4, s + o, 1.57, 1.75, white); wall(f, s + o, 1.75, 0.4, 2.4, 3); }
  }

  // ------------------------------------------------ 2А: bakery, grocery and the green pavilion
  const K = BAKERY, BROWN = 0x46322b;
  const outline = (b: Building, h: number, y: number, c: number, o = 0.1) => b.outer.forEach((p, i) => { const q = b.outer[(i + 1) % b.outer.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) return; const f = new Face(p, q); slab(f, f.L + o * 2, h, 0.24, f.L / 2, y, o, c); });
  const find = (num: string) => town.buildings.find((b) => b.num === num && b.addr.startsWith('Псковская'))!;
  outline(find('2А'), 0.95, 3.5, BROWN);
  // the bar at the western end: teal boards under a row of dark windows, on three walls
  const TEAL = 0x157a72, POSTS = 0x1d3a38, bar = find('2А').outer;
  for (const [i, n] of [[0, 3], [1, 1], [2, 3]]) {
    const f = new Face(bar[i], bar[i + 1]), w = f.L / n;
    slab(f, f.L, 2.95, 0.08, f.L / 2, 1.47, 0.04, TEAL); slab(f, f.L + 0.2, 1, 0.34, f.L / 2, 3.52, 0.17, 0x2f4644);
    for (let k = 0; k <= n; k++) slab(f, 0.16, 2.95, 0.14, w * k, 1.47, 0.08, POSTS);
    for (let k = 0; k < n; k++) window(f, w * (k + 0.5), 1.85, w - 0.3, 1.6, 0.1, POSTS);
  }
  slab(K, 11, 2.9, 0.1, 5.5, 1.45, 0.05, TEAL); slab(K, 11.1, 0.98, 0.3, 5.5, 3.5, 0.16, 0x2f4644);
  for (const s of [2, 5, 8]) { window(K, s, 1.75, 1.9, 1.5, 0.12, POSTS); }
  door(K, 10.1, 0.1, 1, 2.2, 0x0f5f59, 0.12);
  slab(K, K.L - 11, 2.9, 0.08, (K.L + 11) / 2, 1.45, 0.04, 0xded6b6); for (const s of [11.2, 17.2, 23.4, K.L - 0.2]) slab(K, 0.45, 2.95, 0.16, s, 1.47, 0.08, BROWN);
  slab(K, K.L - 10.9, 1, 0.55, (K.L + 11) / 2, 3.5, 0.28, BROWN);
  text(K, 'РЕМОНТ ОБУВИ', 3.6, 0.62, '#46322b', '#e8e2d2', 13.3, 3.5, 0.57); text(K, 'Мини-пекарня · Выпечка', 6, 0.75, '#46322b', '#f2dfb8', 19.3, 3.5, 0.57); text(K, 'Гастроном', 4.6, 0.8, '#46322b', '#f2dfb8', 26.8, 3.5, 0.57);
  for (const s of [16, 22.8, 29.8]) put(K, cyl(0.3, 0.3, 0.05, 0, 0, 0, 0xd9a545, 18).rotateX(Math.PI / 2).translate(0, 3.5, 0), s, 0.58);
  window(K, 14.6, 1.6, 3.4, 2.1, 0.1, 0x5a4538); window(K, 21.4, 1.6, 2.8, 2.1, 0.1, 0x5a4538); door(K, 18.9, 0.1, 1.2, 2.4, 0x2b2522, 0.1); door(K, 26.6, 0.1, 1.3, 2.4, 0x2b2522, 0.1); text(K, 'ВЫПЕЧКА', 1.6, 0.4, '#b3231d', '#ffe9b0', 21.4, 2.4, 0.18);
  // marigold beds in low painted walls
  const flowers: THREE.BufferGeometry[] = [];
  for (const [s0, s1] of [[0.5, 14.5], [16.8, 28]]) {
    const w = s1 - s0, m = (s0 + s1) / 2, o = 7.7, c = 0x93a2ab;
    for (const k of [-1.1, 1.1]) slab(K, w, 0.46, 0.18, m, 0.23, o + k, c);
    for (const s of [s0, s1]) slab(K, 0.18, 0.46, 2.38, s, 0.23, o, c);
    slab(K, w - 0.2, 0.36, 2.1, m, 0.18, o, 0x33411d);
    for (let s = s0 + 0.25; s < s1 - 0.15; s += 0.27) for (let k = -0.9; k <= 0.95; k += 0.26) {
      const j = Math.sin(s * 91.7 + k * 47.3) * 43758.5, t = j - Math.floor(j), g = new THREE.OctahedronGeometry(0.1 + t * 0.05).scale(1, 0.6, 1).translate((t - 0.5) * 0.16, 0.43 + t * 0.09, 0);
      put(K, paint(g, t < 0.28 ? 0xe9b01c : t < 0.8 ? 0xe2650f : 0xb83a0c), s, o + k, flowers);
    }
    wall(K, m, o, w, 2.4, 0.46);
  }
  // the ice cream kiosk
  const kiosk = town.buildings.find((b) => b.style === 'kiosk');
  if (kiosk) {
    outline(kiosk, 0.6, 2.75, 0x26282a);
    kiosk.outer.forEach((p, i) => {
      const f = new Face(p, kiosk.outer[(i + 1) % kiosk.outer.length]);
      if (f.L < 2) return;
      for (const s of [0.3, f.L - 0.3]) slab(f, 0.7, 2.5, 0.1, s, 1.25, 0.05, 0xb07a3e);
      window(f, f.L / 2, 1.5, Math.min(2.6, f.L - 1.8), 1.3, 0.07, 0x26282a);
      if (f.n[1] > 0.4 && f.n[0] < 0) text(f, 'МОРОЖЕНОЕ', Math.min(3.4, f.L - 0.4), 0.42, '#26282a', '#ffffff', f.L / 2, 2.75, 0.24);
    });
  }

  // ------------------------------------------------ 2Б: yellow house under a steep brown roof
  const H = LODGE, ROOF = 0x4b302a, YELLOW = 0xdcc23c, D = 12, eave = 3.1, ridge = 9.6, k = (ridge - eave) / (D / 2 + 0.7);
  sheet(H, [[-0.6, eave, 0.7], [H.L + 0.6, eave, 0.7], [H.L + 0.6, ridge, -D / 2], [-0.6, ridge, -D / 2]], ROOF);
  sheet(H, [[-0.6, eave, -D - 0.7], [H.L + 0.6, eave, -D - 0.7], [H.L + 0.6, ridge, -D / 2], [-0.6, ridge, -D / 2]], ROOF);
  const top = ridge - 0.12, low = eave + k * 0.7 - 0.12;
  for (const s of [0.02, H.L - 0.02]) sheet(H, [[s, low, 0], [s, top, -D / 2], [s, low, -D]], YELLOW);
  for (const s of [-0.6, H.L + 0.6]) for (const o of [0.7, -D - 0.7]) { const l = Math.hypot(D / 2 + 0.7, ridge - eave), a = Math.atan2(ridge - eave, D / 2 + 0.7) * (o > 0 ? 1 : -1); put(H, box(0.1, 0.24, l, 0, 0, 0, 0x3a2521).rotateX(a).translate(0, (eave + ridge) / 2, 0), s, (o - D / 2) / 2); }
  // porch gable over the arched door
  const e = H.L / 2, g0 = 2.5, gy = 6.6;
  slab(H, 4.2, 3.4, 1.2, e, 1.7, 0.6, YELLOW); sheet(H, [[e - 2.1, 3.4, 1.21], [e + 2.1, 3.4, 1.21], [e, gy - 0.35, 1.21]], YELLOW);
  for (const q of [-1, 1]) sheet(H, [[e + q * g0, 3, 1.6], [e, gy, 1.6], [e, gy, -(gy - eave) / k + 0.7], [e + q * g0, 3, 0.7]], ROOF);
  slab(H, 1.8, 1.7, 0.06, e, 1.25, 1.22, 0x2a2320); put(H, paint(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 20).rotateX(Math.PI / 2).translate(0, 2.1, 0), 0x2a2320), e, 1.22);
  const down = 1.2 + 0.9 + steps(H, e, 3, 0.4, 2.1, 0xa58f7c); slab(H, 3, 0.4, 0.9, e, 0.2, 1.65, 0xa58f7c);
  for (const q of [-1.6, 1.6]) { rail(H, e + q, 1.3, down + 0.1, 0.4, 0, 0xc4242a); rail(H, e + q, 1.3, down + 0.1, 0, -0.4, 0xc4242a); }
  wall(H, e, down / 2, 4.2, down, 0.8);
  text(H, 'ПРОДУКТЫ', 2.8, 0.42, '#dcc23c', '#c4242a', e, 3.45, 1.24);
  window(H, 3, 1.8, 2.2, 1.4); window(H, H.L - 3, 1.8, 2.2, 1.4); window(LODGE_WEST, 6, 5.4, 1.3, 1.2); window(LODGE_WEST, 3.4, 1.8, 1.8, 1.4); window(LODGE_WEST, 8.6, 1.8, 1.8, 1.4);
  slab(H, H.L + 0.1, 0.5, 0.12, e, 0.25, 0.04, 0x59514b); door(LODGE_END, LODGE_END.L - 1.5, 3.55, 1, 2, 0x5a3b28);
  fireStair(LODGE_END, 0xb98a32, 0x5a3b28);

  // ------------------------------------------------ houses 4 and 8: entrances and balconies
  const porch = (f: Face, s: number, no: string) => {
    slab(f, 1.72, 2.95, 0.08, s, 1.5, 0.04, 0xd3a071); door(f, s, 0.2, 1.2, 2.15, 0x2c3634, 0.1);
    slab(f, 2.6, 0.12, 1.7, s, 2.95, 0.85, 0x9da1a3); slab(f, 1.9, 0.2, 1.5, s, 0.1, 0.75, 0xa3a09a);
    for (const q of [-1.1, 1.1]) put(f, box(0.08, 0.08, 1.9, 0, 0, 0, 0x33383a).rotateX(-0.75).translate(0, 2.25, 0), s + q, 0.72);
    text(f, no, 1.1, 0.2, '#e6e6e2', '#33373b', s, 2.52, 0.16);
  };
  for (const f of [FOUR_YARD, EIGHT_YARD]) for (let i = 0; i < 4; i++) { const n = f === FOUR_YARD ? i : 3 - i; porch(f, (f.L * (i + 0.5)) / 4, `Подъезд ${n + 1} · кв. ${n * 12 + 1}–${n * 12 + 12}`); }
  [FOUR_YARD, FOUR_STREET, EIGHT_YARD, EIGHT_BACK].forEach((f, fi) => {
    const bay = f.L / 24;
    for (let i = 0; i < 24; i++) if (i % 6 === 1 || i % 6 === 4) for (let fl = 1; fl < 4; fl++) {
      const s = bay * (i + 0.5), y = 0.8 + fl * 3.2 + 0.3, c = [0xd9d4c6, 0xc9b79a, 0xb9a58c, 0xe4e1d8][(i * 7 + fl * 5 + fi * 3) % 4];
      slab(f, 2.6, 0.14, 1, s, y, 0.5, 0xb8b4aa); slab(f, 2.6, 0.95, 0.05, s, y + 0.55, 0.98, c); slab(f, 2.6, 0.05, 0.08, s, y + 1.05, 0.98, 0x8c8a84);
      for (const q of [-1.28, 1.28]) slab(f, 0.05, 0.95, 0.96, s + q, y + 0.55, 0.5, c);
      for (const q of [-1, 1]) slab(f, 0.1, 0.3, 0.8, s + q, y - 0.2, 0.4, 0xb8b4aa);
      // about a third of them are glazed
      if ((i * 5 + fl * 3 + fi) % 3 === 0) { put(f, box(2.56, 1.35, 0.03, 0, y + 1.75, 0, 0x5a6872), s, 0.98, glass); for (const q of [-1.28, -0.43, 0.43, 1.28]) slab(f, 0.06, 1.4, 0.07, s + q, y + 1.75, 0.98, 0xf0f0ee); slab(f, 2.66, 0.07, 1.06, s, y + 2.46, 0.5, 0x9da1a3); for (const q of [-1.28, 1.28]) put(f, box(0.03, 1.35, 0.94, 0, y + 1.75, 0, 0x5a6872), s + q, 0.5, glass); }
    }
    for (const s of [0.25, f.L / 2 + bay, f.L - 0.25]) slab(f, 0.12, 13.4, 0.12, s, 6.9, 0.1, 0x8d9294);
  });

  // ------------------------------------------------ kindergartens: stairs on the blank ends
  const ends = (b: Building, max: number) => b.outer.map((p, i) => new Face(p, b.outer[(i + 1) % b.outer.length])).filter((f) => f.L > 7 && f.L < max);
  for (const f of ends(find('10 к2'), 9)) fireStair(f, 0x3f78ad, 0x8d99a3);

  // ------------------------------------------------ boiler houses, substations: a gate towards the nearest drive and a roof edge
  for (const b of town.buildings) {
    if (b.style !== 'service') continue;
    const [x, z] = b.outer[0];
    if (!inPlay(x, z, 20)) continue;
    const H0 = 3.4, faces = b.outer.map((p, i) => new Face(p, b.outer[(i + 1) % b.outer.length])).filter((f) => f.L > 3.2);
    outline(b, 0.18, H0 - 0.05, 0x55595b, 0.08);
    const near = faces.map((f) => { const p = f.at(f.L / 2, 2); return [Math.min(...town.roads.filter(isCarRoad).map((r) => lineDist(p[0], p[1], r.pts))) - f.L * 0.12, f] as const; }).sort((m, n) => m[0] - n[0])[0]?.[1];
    if (!near) continue;
    slab(near, 2.5, 2.6, 0.1, near.L / 2, 1.35, 0.06, 0x4d5257); slab(near, 0.03, 2.6, 0.12, near.L / 2, 1.35, 0.07, 0x2d3134);
    if (near.L > 9) { door(near, near.L / 2 + 3.4, 0.1, 1, 2.1, 0x5d6469); slab(near, 1, 0.8, 0.5, near.L / 2 - 3, 2.6, 0.25, 0xc3c5c6); }
  }

  // ------------------------------------------------ 12 к4: a blue two-storey house with a gable over the entrance
  {
    const b = find('12 к4'), F = TWELVE, M = BAY_12, H = 8.5, OUT = 0.9, CREAM = 0xd8ccb0, BLUE = 0x44658c, DARK = 0x2a2422, ROOF = 0xaab0b5, BLACK = 0x1d1f21, BRICK = 0x5d3c31;
    outline(b, 0.26, H - 0.62, CREAM, 0.05); outline(b, 0.14, H - 0.02, 0x3a4046, 0.12);
    const pane = (f: Face, s: number, y: number, w: number, h: number, o = 0) => {
      window(f, s, y, w, h, 0.06 + o); slab(f, w, 0.05, 0.05, s, y + h * 0.2, o + 0.1, 0xe9eae8); slab(f, 0.05, h * 0.7, 0.05, s, y - h * 0.15, o + 0.1, 0xe9eae8); slab(f, w + 0.3, 0.05, 0.18, s, y - h / 2 - 0.09, o + 0.09, 0xd9dcdc);
    };
    // front: a cream belt between the floors, the middle standing forward
    slab(F, 9.4, H, OUT, M, H / 2, OUT / 2, BLUE); slab(F, 9.44, 0.8, OUT + 0.04, M, 0.4, OUT / 2, 0xc4b396);
    slab(F, 9.5, 0.26, OUT + 0.06, M, H - 0.62, OUT / 2, CREAM); slab(F, 9.5, 0.16, OUT + 0.06, M, 4.35, OUT / 2, CREAM); slab(F, F.L, 0.16, 0.05, M, 4.35, 0.03, CREAM);
    wall(F, M, OUT / 2, 9.4, OUT, H);
    for (const s of [-2.75, 0, 2.75]) pane(F, M + s, 6.1, 1.3, 1.8, OUT);
    for (const s of [-3.4, 3.4]) pane(F, M + s, 2.65, 1.1, 1.7, OUT);
    for (const k of [5.9, 9, 12.1, 15.2, 18.3]) for (const s of [M - k, M + k]) for (const y of [2.65, 6.1]) pane(F, s, y, 1.3, 1.8);
    // tile joints of the front, and gutters where the middle steps forward
    for (const y of [1.55, 3.4, 5.1, 7]) { slab(F, F.L, 0.02, 0.02, M, y, 0.01, 0x36506f); slab(F, 9.42, 0.02, 0.02, M, y, OUT + 0.01, 0x36506f); }
    for (const s of [M - 4.95, M + 4.95, 0.3, F.L - 0.3]) slab(F, 0.11, H - 0.6, 0.11, s, H / 2, 0.12, 0xd5d8d8);
    // hipped roof of pale metal over the front part, with raised seams and skylights
    const RY = 11.7, back = -15.6, mid = back / 2, e = 0.55, hip = 6.5, y0 = H + 0.06, slope = Math.atan2(RY - y0, e - mid), run = Math.hypot(RY - y0, e - mid);
    sheet(F, [[-e, y0, e], [F.L + e, y0, e], [F.L - hip, RY, mid], [hip, RY, mid]], ROOF); sheet(F, [[-e, y0, back - 0.2], [F.L + e, y0, back - 0.2], [F.L - hip, RY, mid], [hip, RY, mid]], ROOF);
    for (const [a, r] of [[-e, hip], [F.L + e, F.L - hip]]) sheet(F, [[a, y0, e], [a, y0, back - 0.2], [r, RY, mid]], ROOF);
    slab(F, F.L + 2 * e, 0.16, e, M, y0 - 0.09, e / 2, 0xe2e2dc); slab(F, F.L - 2 * hip, 0.1, 0.3, M, RY + 0.02, mid, 0x8f959a);
    for (let s = 0.4; s < F.L; s += 0.8) {
      const t = Math.min(1, (s + e) / (hip + e), (F.L + e - s) / (hip + e)), l = run * t; // the seams near the ends stop at the hip
      if (Math.abs(s - M) < 1 || l < 0.5) continue;
      put(F, box(0.035, 0.05, l, 0, 0.025, -l / 2, 0x969ca1).rotateX(slope).translate(0, y0, 0), s, e);
    }
    for (const s of [M - 13.5, M - 8.2, M + 8.2, M + 13.5]) { put(F, box(0.9, 0.12, 1.3, 0, 0.06, -4, 0x4a4f54).rotateX(slope).translate(0, y0, 0), s, e); put(F, box(0.72, 0.03, 1.1, 0, 0.14, -4, 0x5a6872).rotateX(slope).translate(0, y0, 0), s, e, glass); }
    // the gable: dark boards round a white field with a window
    const GW = 5.5, GY = 11.45, g0 = H - 0.1, tilt = Math.atan2(GY - g0, GW), long = Math.hypot(GY - g0, GW), face = OUT + 0.05;
    for (const k of [-1, 1]) {
      sheet(F, [[M + k * (GW + 0.2), g0 - 0.02, face + 0.55], [M, GY + 0.1, face + 0.55], [M, GY + 0.1, mid], [M + k * (GW + 0.2), g0 - 0.02, mid]], ROOF);
      put(F, box(long + 0.25, 0.42, 0.62, 0, -0.22, 0, DARK).rotateZ(-k * tilt).translate((k * GW) / 2, (g0 + GY) / 2 + 0.05, 0), M, face + 0.24);
    }
    sheet(F, [[M - GW, g0, face], [M + GW, g0, face], [M, GY, face]], DARK); sheet(F, [[M - 3.6, g0 + 0.42, face + 0.03], [M + 3.6, g0 + 0.42, face + 0.03], [M, GY - 0.62, face + 0.03]], 0xdfe3e6);
    pane(F, M, g0 + 1.02, 1.5, 1.05, face); slab(F, 2 * GW + 0.3, 0.24, 0.6, M, g0 - 0.02, face + 0.2, DARK);
    // the entrance: a landing with steps on its whole width under an arched canopy
    const top = 0.8, landing = OUT + 2.4, foot = landing + steps(F, M, 6, top, landing, 0x6d4a3e);
    slab(F, 8.6, top, 2.4, M, top / 2, OUT + 1.2, 0x8c8780); slab(F, 2.5, 2.9, 0.1, M, top + 1.45, OUT + 0.05, CREAM);
    slab(F, 1.8, 2.45, 0.1, M, top + 1.22, OUT + 0.1, 0x365a86); slab(F, 0.04, 2.4, 0.03, M, top + 1.2, OUT + 0.16, 0x17375f); for (const s of [-0.12, 0.12]) slab(F, 0.04, 0.5, 0.08, M + s, top + 1.1, OUT + 0.19, 0xc4c8ca);
    col.floor(F.at(M, OUT), F.at(M, landing), 4.3, top); col.floor(F.at(M, foot), F.at(M, landing), 3, 0, top);
    for (const k of [-1, 1]) {
      const p = [F.at(M + k * 4.3, OUT), F.at(M + k * 4.3, landing), F.at(M + k * 3, landing), F.at(M + k * 3, foot)];
      for (let i = 0; i < 3; i++) col.segment(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], i < 2 ? 1.7 : 0.3);
      for (const [a, c] of [[OUT, landing]]) for (const y of [0.45, 0.95]) slab(F, 0.05, 0.05, c - a, M + k * 4.2, top + y, (a + c) / 2, BLACK);
      for (const y of [0.45, 0.95]) slab(F, 1.2, 0.05, 0.05, M + k * 3.6, top + y, landing - 0.05, BLACK);
      rail(F, M + k * 3, landing, foot, top, 0, BLACK);
      for (const s of [4.25, 3]) slab(F, 0.09, s > 4 ? 2.75 : 3.15, 0.09, M + k * s, top + (s > 4 ? 1.37 : 1.57), landing - 0.08, BLACK);
    }
    const arc = (t: number): [number, number] => [M + 4.9 * t, 3.5 + 0.95 * (1 - t * t)], N = 14, far = landing + 0.7;
    for (let i = 0; i < N; i++) {
      const [s0, a] = arc((2 * i) / N - 1), [s1, c] = arc((2 * i + 2) / N - 1), l = Math.hypot(s1 - s0, c - a), turn = Math.atan2(c - a, s1 - s0);
      sheet(F, [[s0, a, OUT], [s1, c, OUT], [s1, c, far], [s0, a, far]], 0x3b2f2b);
      for (const o of [OUT + 0.05, (OUT + far) / 2, far]) put(F, box(l + 0.02, 0.1, 0.07, 0, 0, 0, BLACK).rotateZ(turn).translate(0, (a + c) / 2 - 0.05, 0), (s0 + s1) / 2, o);
    }
    for (const o of [OUT + 0.1, far]) slab(F, 9.6, 0.07, 0.07, M, 3.48, o, BLACK);
    // brick posts, the closed gate, and a wicket that stands open under a little roof
    const { wicket, left, right, o } = GATE_12;
    for (const s of [wicket, left, right]) { slab(F, 0.45, 2.3, 0.45, s, 1.15, o, BRICK); slab(F, 0.55, 0.08, 0.55, s, 2.34, o, 0x3d3a3c); wall(F, s, o, 0.45, 0.45, 2.3); }
    slab(F, left - wicket + 0.9, 0.12, 1, (wicket + left) / 2, 2.46, o, 0x40384a);
    const leaf = (s0: number, s1: number) => {
      for (const y of [0.12, 0.62, 1.95]) slab(F, s1 - s0, 0.06, 0.05, (s0 + s1) / 2, y, o, BLACK);
      slab(F, s1 - s0, 0.46, 0.02, (s0 + s1) / 2, 0.37, o, BLACK);
      for (let s = s0; s <= s1 + 0.01; s += (s1 - s0) / 22) slab(F, 0.025, 1.9, 0.025, s, 1.05, o, BLACK);
    };
    leaf(left + 0.27, (left + right) / 2 - 0.03); leaf((left + right) / 2 + 0.03, right - 0.27);
    { const a = F.at(left, o), c = F.at(right, o); col.segment(a[0], a[1], c[0], c[1], 1.9); }
    slab(F, 0.5, 0.35, 0.02, (left + right) / 2 - 0.4, 1.5, o + 0.04, 0xe8eaec);
    for (let i = 0; i < 9; i++) slab(F, 0.025, 1.85, 0.025, wicket + 0.25, 1.05, o - 0.25 - i * 0.12, BLACK);
    for (const y of [0.15, 1.95]) slab(F, 0.05, 0.05, 1, wicket + 0.25, y, o - 0.72, BLACK);

    // back: windows on the upper floor only, coolers on the blank wall
    const B = TWELVE_BACK, G = TWELVE_GLASS, cooler = (f: Face, s: number, y: number) => { slab(f, 0.85, 0.6, 0.32, s, y, 0.26, 0xdcdcd6); put(f, cyl(0.22, 0.22, 0.02, 0, 0, 0, 0x5b5f60, 16).rotateX(Math.PI / 2).translate(0.1, y, 0), s, 0.43); };
    for (const s of [7.6, 11.6, 15.6, 19.6, 23.6]) pane(B, s, 6.1, 1.25, 1.9);
    slab(B, B.L, 0.05, 0.03, B.L / 2, 4.25, 0.02, 0x2c425c); cooler(B, 0.7, 4.3);
    slab(B, 2.1, 0.08, 0.7, 12.6, 3.5, 0.35, 0xd9d3c4); for (const s of [11.6, 13.6]) slab(B, 0.06, 1.4, 0.6, s, 2.8, 0.32, 0xd9d3c4); for (const y of [2.15, 2.5, 2.85]) slab(B, 2, 0.05, 0.04, 12.6, y, 0.62, 0xb9b09a);
    cooler(B, 12.6, 2.6);
    // the glazed part: a band of panes on each floor
    for (const [y, h] of [[2.2, 2.7], [6.05, 2.3]]) { window(G, 9.6, y, 15.4, h, 0.06, 0xc9cccb); slab(G, 15.4, 0.06, 0.05, 9.6, y + h * 0.22, 0.12, 0xc9cccb); slab(G, 15.4, 0.06, 0.05, 9.6, y - h * 0.22, 0.12, 0xc9cccb); }
    cooler(G, 11.6, 4.3); cooler(G, 12.7, 4.3);
    // a white iron stair up to a door at its far end
    const WHITE = 0xdadcda, ly = 4.2, len = 5.2, down = Math.atan2(ly, len);
    door(G, 0.85, ly, 0.9, 2.1, 0xd5d8d8); slab(G, 1.7, 0.08, 1.3, 0.85, ly, 0.72, WHITE);
    for (const q of [0.12, 1.32]) {
      put(G, box(Math.hypot(ly, len), 0.2, 0.05, 0, 0, 0, WHITE).rotateZ(down).translate(-len / 2, ly / 2, 0), 0, q);
      for (const h of [0.5, 1]) put(G, box(Math.hypot(ly, len), 0.04, 0.04, 0, 0, 0, WHITE).rotateZ(down).translate(-len / 2, ly / 2 + h, 0), 0, q);
      for (let i = 0; i <= 4; i++) slab(G, 0.04, 1, 0.04, -(len * i) / 4, ly - (ly * i) / 4 + 0.5, q, WHITE);
    }
    for (let i = 1; i < 20; i++) slab(G, 0.27, 0.04, 1.2, -(len * i) / 20, ly - (ly * i) / 20, 0.72, WHITE);
    for (const y of [0.5, 1]) slab(G, 1.7, 0.04, 0.04, 0.85, ly + y, 1.34, WHITE);
    for (const s of [0.05, 1.65]) slab(G, 0.08, ly + 1, 0.08, s, (ly + 1) / 2, 1.34, WHITE);
    wall(G, -len / 2 + 0.6, 0.72, len + 2, 1.3, 2.2);
    // a knee-high fence with crossed bars along the drive
    const low = (f: Face, s0: number, s1: number, at: number) => {
      const n = Math.round((s1 - s0) / 1.9), w = (s1 - s0) / n, a = Math.atan2(0.36, w);
      for (let i = 0; i <= n; i++) slab(f, 0.05, 0.62, 0.05, s0 + w * i, 0.31, at, BLACK);
      for (const y of [0.16, 0.54]) slab(f, s1 - s0, 0.03, 0.03, (s0 + s1) / 2, y, at, BLACK);
      for (let i = 0; i < n; i++) for (const k of [-1, 1]) put(f, box(Math.hypot(w, 0.36), 0.02, 0.02, 0, 0, 0, BLACK).rotateZ(k * a).translate(0, 0.35, 0), s0 + w * (i + 0.5), at);
      const p = f.at(s0, at), q = f.at(s1, at); col.segment(p[0], p[1], q[0], q[1], 0.6);
    };
    low(B, -15, B.L, 5.2);
    // the other walls have plain rows of windows
    const special = [F, B, G].map((f) => f.b);
    b.outer.forEach((p, i) => {
      const f = new Face(p, b.outer[(i + 1) % b.outer.length]);
      if (f.L < 5 || special.some((q) => Math.hypot(q[0] - f.b[0], q[1] - f.b[1]) < 0.1)) return;
      const n = Math.floor(f.L / 3.4);
      for (let k = 0; k < n; k++) for (const y of [2.65, 6.1]) pane(f, (f.L * (k + 0.5)) / n, y, 1.3, 1.8);
    });
  }

  // ------------------------------------------------ 9 к1: shop windows under a blue fascia; the shop at its foot
  {
    const b = find('9 к1'), BLUE = 0x2c5aa0, foot = town.buildings.find((h) => h.style === 'cafe')!;
    b.outer.forEach((p, i) => {
      const f = new Face(p, b.outer[(i + 1) % b.outer.length]);
      if (f.L < 4 || i === 1) return;
      slab(f, f.L, 0.7, 0.3, f.L / 2, 3.95, 0.15, BLUE);
      const n = Math.max(1, Math.round(f.L / 4.2));
      for (let k = 0; k < n; k++) { const s = (f.L * (k + 0.5)) / n; if (i === 0 && k % 4 === 1) { door(f, s, 0.5, 1.7, 2.6, 0x4a6f9c); slab(f, 3, 0.5, 1.6, s, 0.25, 0.8, 0x8f908e); slab(f, 3, 0.25, 1.95, s, 0.125, 0.98, 0x8f908e); } else window(f, s, 2.2, 3, 2.1, 0.06, 0x3c6399); }
    });
    const east = new Face(b.outer[0], b.outer[1]);
    text(east, 'СТОМАТОЛОГИЯ', 5, 0.55, '#2c5aa0', '#ffffff', east.L * 0.3, 3.95, 0.32); text(east, 'ПАРИКМАХЕРСКАЯ', 5.4, 0.55, '#2c5aa0', '#ffffff', east.L * 0.72, 3.95, 0.32);
    outline(foot, 0.5, 5.05, 0x4a4d50, 0.12);
    foot.outer.forEach((p, i) => {
      if (i === 4) return; // the wall towards the tower
      const f = new Face(p, foot.outer[(i + 1) % foot.outer.length]), n = Math.max(1, Math.floor(f.L / 3.6));
      for (let k = 0; k < n; k++) window(f, (f.L * (k + 0.5)) / n, 2.45, 3.1, 2.5, 0.06, 0x2d3033);
    });
    const front = new Face(foot.outer[1], foot.outer[2]), side = new Face(foot.outer[2], foot.outer[3]);
    text(front, 'ВкусВилл', 5.2, 0.95, '#2f9a4b', '#ffffff', front.L / 2, 4.35, 0.2); text(side, 'ВкусВилл · Кафе', 7, 0.95, '#2f9a4b', '#ffffff', side.L / 2, 4.35, 0.2);
    door(front, front.L / 2, 0.15, 1.8, 2.4, 0x2d3033, 0.14); slab(front, 3.4, 0.15, 1.6, front.L / 2, 0.075, 0.8, 0x8f908e);
  }

  // ------------------------------------------------ 7 к1: signs over the shops by the street
  {
    const o = find('7 к1').outer, f = (i: number) => new Face(o[i], o[i + 1]);
    for (const [i, t, c] of [[34, 'СТОМАТОЛОГИЯ', '#1f7f5c'], [35, 'ЦВЕТЫ', '#7a2f63'], [37, 'ПОЧТА', '#2a5ba8'], [38, 'ПРОДУКТЫ', '#b5562a']] as const) {
      const w = f(i), s = w.L / 2;
      text(w, t, 4.6, 0.6, c, '#ffffff', s, 3.6, 1.55); door(w, s, 0.6, 1.5, 2.3, 0x3a3f43); slab(w, 3.4, 0.12, 1.5, s, 3.2, 0.75, 0x8a5a3a);
      slab(w, 2.6, 0.6, 1.2, s, 0.3, 0.6, 0xa8a49a); slab(w, 2.6, 0.4, 1.55, s, 0.2, 0.78, 0xa8a49a); slab(w, 2.6, 0.2, 1.9, s, 0.1, 0.95, 0xa8a49a);
    }
  }

  // ------------------------------------------------ school 11: the portico, the number on the gym, strips of glass over the stairs
  {
    const o = find('11').outer, f = (i: number) => new Face(o[i], o[(i + 1) % o.length]), H = 13.1, PALE = 0xe6dabd, TEAL = 0x2f9c94;
    outline(find('11'), 0.22, H - 0.1, 0x6d6f6c, 0.1);
    const south = f(26), gym = f(10), round = f(13), corner = f(9);
    for (const s of [south.L * 0.27, south.L * 0.73]) { put(south, box(2.3, 9.6, 0.05, 0, 6.2, 0, 0x4e6f8a), s, 0.12, glass); for (const x of [-1.15, -0.38, 0.38, 1.15]) slab(south, 0.08, 9.6, 0.1, s + x, 6.2, 0.14, 0xe9eae8); for (let y = 1.4; y < 11.2; y += 1.4) slab(south, 2.3, 0.07, 0.1, s, y, 0.14, 0xe9eae8); }
    // the portico: a tall frame of plaster with the glazed entrance in its depth
    const P = f(15), s = P.L / 2, d = 2.6;
    slab(P, P.L + 0.6, 2, d, s, H + 0.2, d / 2, PALE); for (const x of [0.25, P.L - 0.25]) { slab(P, 0.7, H, 0.7, x, H / 2, d - 0.35, PALE); wall(P, x, d - 0.35, 0.7, 0.7, 3); }
    put(P, box(4.4, 10, 0.05, 0, 5.6, 0, 0x4e6f8a), s, 0.12, glass); for (const x of [-2.2, -0.75, 0.75, 2.2]) slab(P, 0.09, 10, 0.1, s + x, 5.6, 0.14, 0xe9eae8); for (const y of [3, 5.4, 7.8, 10.6]) slab(P, 4.4, 0.09, 0.1, s, y, 0.14, 0xe9eae8);
    door(P, s, 0.35, 1.7, 2.3, 0xdcdedd, 0.16); slab(P, 6, 0.3, d, s, 0.15, d / 2, 0x9b9c99);
    // a round emblem on the blank wall
    for (const [r, c, q] of [[1.5, TEAL, 0.05], [1.05, PALE, 0.07], [0.7, TEAL, 0.09]] as const) put(round, cyl(r, r, 0.05, 0, 0, 0, c, 28).rotateX(Math.PI / 2).translate(0, 7.6, 0), round.L * 0.35, q);
    text(gym, '1573', 4.6, 1.5, '#e0d2b0', '#2f9c94', gym.L * 0.3, 9.4, 0.06);
    window(gym, gym.L / 2, 2, gym.L - 3, 1.6);
    for (const x of [3, 5.4, 7.8]) { slab(corner, 0.55, 7.4, 0.06, x, 6.6, 0.03, 0x8fa9b5); slab(corner, 0.3, 0.3, 0.06, x, 11.3, 0.03, 0xa5583e); }
    slab(corner, 1.3, H - 1.6, 0.5, corner.L - 1.2, (H - 1.6) / 2, 0.25, 0x9aa0a0);
  }

  // ------------------------------------------------ 11 к2: a sign and a canopy; 13: show windows under a dark ledge
  {
    const o = find('11 к2').outer, f = new Face(o[3], o[0]), s = f.L / 2;
    slab(f, 6, 0.3, 2.6, s, 3.4, 1.3, 0x3f6d9f); for (const x of [-2.6, 2.6]) { slab(f, 0.22, 3.3, 0.22, s + x, 1.65, 2.3, 0xd8dad9); wall(f, s + x, 2.3, 0.22, 0.22, 3); }
    door(f, s, 0.15, 1.8, 2.4, 0xdcdedd); slab(f, 6, 0.15, 2.6, s, 0.075, 1.3, 0x9b9c99); text(f, 'ПОЛИКЛИНИКА', 5, 0.7, '#f1f3f3', '#2c5f9c', s, 4.05, 0.2);
    outline(find('11 к2'), 0.2, 15.9, 0x7f7c75, 0.08);
    const c = find('13').outer, south = new Face(c[3], c[0]), east = new Face(c[2], c[3]);
    for (const [w, from, to] of [[south, 0, south.L], [east, 0, east.L]] as const) {
      // the western half is a car park with open floors
      const deck = w === south ? to * 0.55 : 0, mid = (a: number, b: number) => (a + b) / 2;
      const a = w === south && w.at(0)[0] < w.at(w.L)[0] ? deck : from, b = w === south && a === from ? to - deck : to;
      slab(w, b - a, 0.7, 1.4, mid(a, b), 6.2, 0.7, 0x2b2e32); window(w, mid(a, b), 3.1, b - a - 1, 5, 0.06, 0x6a7074);
      if (!deck) continue;
      const e = a === from ? b : 0, g = a === from ? to : a;
      slab(w, g - e, 14.4, 0.1, mid(e, g), 7.2, 0.05, 0x8d9297);
      for (const y of [4.6, 8, 11.4]) slab(w, g - e - 1, 1.5, 0.06, mid(e, g), y, 0.09, 0x24272a);
      text(w, 'GEELY', 7, 1.5, '#3b3f44', '#e8eaec', mid(a, b), 10.2, 0.08);
    }
  }

  const mat = masonry(2, THREE.DoubleSide);
  const add = (g: THREE.BufferGeometry[], m: THREE.Material, cast: boolean) => { const mesh = new THREE.Mesh(merge(g), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  add(solid, mat, true); add(flowers.map((g) => { g.deleteAttribute('uv'); return g; }), mat, false);
  add(glass, painted(0.06, 0.55), false);
}
