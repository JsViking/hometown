// The shops at the foot of house 6, «Магнит» first of all, set out by hand from street panoramas and aerial photos (used as reference only).
import * as THREE from 'three/webgpu';
import { town, TURN, type P2 } from './map';
import { masonry } from './textures';
import { box, cyl, merge, painted, sign } from './util';
import { Face } from './places';
import { Halls, type Hall } from './halls';
import type { Collision } from './collision';

/** Along Псковская street, `s` from the western end; the corner with the open passage is cut off in map.ts. */
export const STREET = new Face([-193.34, 102.34], [-238.19, 64.08]);
/** Towards the car park, `s` from the corner with the street. */
const FRONT = new Face([-169, 73.79], [-193.34, 102.34]);
const WEST = new Face([-238.19, 64.08], [-225.37, 49.04]), COURT = new Face([-225.37, 49.04], [-211.58, 60.8]), POST = new Face([-211.58, 60.8], [-202.85, 50.55]), BACK = new Face([-195.9, 50.85], [-169, 73.79]);
const H = 5.3, BAND = 3.5, FLOOR = 0.85, PLINTH = 0.75;
const NICHE: [number, number] = [53.4, 57.2], RAMP: [number, number] = [35, 51.4];

// the map draws the footway along the street two metres too close to the shop
for (const r of town.roads) for (const p of r.pts) for (const q of [[-194.86, 114.03], [-245.88, 68.11]]) if (p[0] === q[0] && p[1] === q[1]) { p[0] -= 1.25; p[1] += 1.45; }

const SHRUBS = Array.from({ length: 26 }, (_, i): [number, number, number, number] => [...STREET.at(14.2 + i * 0.64, i % 2 ? 6.1 : 7.7), 5, 0.85 + ((i * 7) % 5) * 0.08]);
export const MAGNIT_GROUND = {
  asphalt: [FRONT.quad(0.5, 39, -0.6, 4), [[-168, 74.6], [-192.6, 103.2], [-194.2, 114.7], [-191.5, 117], [-158.2, 79.5]], [[-224.5, 36], [-204, 51.5], [-211.9, 60.3], [-226, 48.4]],
    // the rounded corners of the turn
    ...[-1, 1].map((k): P2[] => [TURN.at(k * 3, 4.3), ...Array.from({ length: 9 }, (_, i): P2 => { const a = (i / 8) * Math.PI / 2; return TURN.at(k * (8.7 - 5.5 * Math.cos(a)), 10 - 5.5 * Math.sin(a)); })])] as P2[][],
  /** The pavement along the windows, the ways to it from the street, and the yard between the kiosk and 2А. */
  walks: [STREET.quad(-1, 62.5, 2.6, 4.9), FRONT.quad(-4, 1.4, 0, 3), STREET.quad(-1, 8.4, 0.4, 9.5), STREET.quad(50.5, 62, 0.4, 4), STREET.quad(47, 49.4, 4.5, 10),
    [[-160.6, 99.6], [-154.6, 105.6], [-158, 109.5], [-162.3, 112], [-165.8, 116.3], [-164.4, 117.6], [-168.7, 122.6], [-175.5, 130.4], [-182, 124.8], [-174.6, 117.6], [-172.95, 119.3], [-169.9, 115.9], [-168, 108]],
    [[-183.6, 113], [-181.9, 111.2], [-175.2, 117.4], [-177, 119.2]]] as P2[][],
  flush: [STREET.quad(59.5, 65, 1.9, 5.5), FRONT.quad(-3, 1.8, -0.5, 4)] as P2[][],
  /** Grass between the kerb of the street and the footway. */
  lawns: [STREET.quad(-15, 70, 11.3, 16)] as P2[][],
  noTrees: [STREET.quad(-14, 64, 0, 16), STREET.quad(64, 96, 11, 17)] as P2[][],
  /** [x, z, species, size]; 5 is a bush. */
  trees: [...SHRUBS, ...([[10.4, 6.4, 2, 0.6], [12.4, 7.2, 3, 0.5], [22.6, 6.9, 3, 1.1], [27.4, 6.6, 2, 1.15], [33.6, 6.4, 2, 0.5], [40.2, 6.5, 2, 1.2], [44.8, 6.7, 5, 1.3], [45.5, 7.2, 5, 1.2]] as const).map(([s, o, kind, k]) => [...STREET.at(s, o), kind, k]),
    [-173.4, 103.6, 2, 1.15], [-150.2, 104.8, 3, 1], [-184.2, 118.6, 3, 0.7]] as [number, number, number, number][],
  /** Cars nose to the shops. */
  cars: [[8.6, 4.1], [11.3, 4], [14, 4.2], [16.8, 4], [26.4, 4.7], [29.3, 4.2]].map(([s, o]) => { const p = FRONT.at(s, o); return { x: p[0], z: p[1], yaw: FRONT.yaw + Math.PI, bay: true }; }),
  /** Lines between them. */
  bays: [7.2, 9.95, 12.65, 15.4, 18.15, 20.9, 25, 27.8, 30.6].map((s): [P2, P2] => [FRONT.at(s, 1.4), FRONT.at(s, 6.6)]),
};

/** Vans and cars standing along the street by the shops. */
export const STREET_CARS = [{ a: 17, b: 3.3, van: true }, { a: 23.6, b: 3.4, van: false }].map(({ a, b, van }) => { const [x, z] = TURN.at(a, b); return { x, z, yaw: TURN.yaw + Math.PI, van }; });

/** What stands at the turn from the street: the signpost to the schools, a wooden pole with a wire, road signs. */
function buildTurn(scene: THREE.Scene, col: Collision) {
  const g: THREE.BufferGeometry[] = [], NAVY = 0x1c2450, POLE = 0x5d6165, back = TURN.yaw + Math.PI;
  const put = (p: THREE.BufferGeometry, a: number, b: number) => { const [x, z] = TURN.at(a, b); g.push(p.rotateY(back).translate(x, 0, z)); };
  // seen from the shop the boards spread to both sides of the post; local +x is the viewer's right
  const board = (t: string, x: number, y: number, w: number, h: number) => {
    const m = sign(t, w, h, '#1c2450', '#e8ebf4', true), [px, pz] = TURN.at(-5.4, 7.3);
    m.userData.board.matt = true; m.rotation.y = back;
    m.position.set(px + Math.cos(back) * x + Math.sin(back) * 0.035, y, pz - Math.sin(back) * x + Math.cos(back) * 0.035); scene.add(m);
  };
  put(merge([cyl(0.055, 0.045, 3.25, 0, 1.6, 0, POLE), cyl(0.09, 0.08, 0.2, 0, 0.1, 0, POLE), box(0.17, 0.17, 0.17, 0, 3.3, 0, NAVY), box(1, 0.36, 0.05, -0.56, 2.92, 0, NAVY), box(1, 0.36, 0.05, 0.56, 2.92, 0, NAVY)]), -5.4, 7.3);
  board('← Гимназия № 1573', -0.56, 2.98, 0.94, 0.17); board('High school № 1573', -0.56, 2.82, 0.94, 0.09); board('↑ Школа № 1449', 0.56, 2.98, 0.94, 0.17); board('School № 1449', 0.56, 2.82, 0.94, 0.09);
  col.disc(...TURN.at(-5.4, 7.3), 0.06);
  // a wooden pole on the lawn, its wire goes over the street to the trees and back to the shops
  put(cyl(0.13, 0.09, 7.4, 0, 3.7, 0, 0x4c3a2e), 9.2, 16.2); col.disc(...TURN.at(9.2, 16.2), 0.13);
  const wire = (p: P2, q: P2, y0: number, y1: number) => {
    const n = 10, at = (t: number) => new THREE.Vector3(p[0] + (q[0] - p[0]) * t, y0 + (y1 - y0) * t - 2.4 * t * (1 - t), p[1] + (q[1] - p[1]) * t);
    for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n), l = a.distanceTo(b), m = new THREE.Matrix4().lookAt(b, a, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5)); g.push(box(0.025, 0.025, l, 0, 0, 0, 0x1a1b1c).applyMatrix4(m)); }
  };
  put(cyl(0.12, 0.09, 7.6, 0, 3.8, 0, 0x4c3a2e), 27, -8.4); col.disc(...TURN.at(27, -8.4), 0.13);
  wire(TURN.at(9.2, 16.2), TURN.at(27, -8.4), 7.2, 7.4); wire(TURN.at(9.2, 16.2), [-163.2, 117.8], 7.2, 4.9);
  // no parking, on the railway side
  const RED = 0xc22a26, BLUE = 0x1f56a8, plate = (r: number, d: number, c: number) => cyl(r, r, 0.02, 0, 0, 0, c, 20).rotateX(Math.PI / 2).translate(0, 2.7, d);
  put(merge([cyl(0.035, 0.035, 3, 0, 1.5, 0, 0x9aa0a3), plate(0.35, 0.04, RED), plate(0.28, 0.05, BLUE), box(0.6, 0.07, 0.02, 0, 0, 0, RED).rotateZ(Math.PI / 4).translate(0, 2.7, 0.065), box(0.35, 0.6, 0.03, 0, 1.95, 0.045, 0xeef0ee), box(0.05, 0.4, 0.02, 0, 1.95, 0.065, 0x1a1b1c)]), 21, -5.6);
  col.disc(...TURN.at(21, -5.6), 0.05);
  const m = new THREE.Mesh(merge(g), painted()); m.castShadow = m.receiveShadow = true; scene.add(m);
}

export function buildMagnit(scene: THREE.Scene, col: Collision) {
  buildTurn(scene, col);
  const solid: THREE.BufferGeometry[] = [], fine: THREE.BufferGeometry[] = [], halls = new Halls();
  const put = (f: Face, g: THREE.BufferGeometry, s: number, o = 0, list = solid) => { const [x, z] = f.at(s, o); list.push(g.rotateY(f.yaw).translate(x, 0, z)); };
  const slab = (f: Face, w: number, h: number, d: number, s: number, y: number, o: number, c: number, list = solid) => put(f, box(w, h, d, 0, y, 0, c), s, o, list);
  /** The same by its edges: from s0 to s1 and from y0 to y1. */
  const panel = (f: Face, s0: number, s1: number, y0: number, y1: number, o: number, d: number, c: number, list = solid) => slab(f, s1 - s0, y1 - y0, d, (s0 + s1) / 2, (y0 + y1) / 2, o, c, list);
  const wall = (f: Face, s0: number, s1: number, o0: number, o1: number, h: number) => { const [x, z] = f.at((s0 + s1) / 2, (o0 + o1) / 2); col.box(x, z, (s1 - s0) / 2, (o1 - o0) / 2, f.yaw, h); };
  const text = (f: Face, t: string, w: number, h: number, bg: string, fg: string, s: number, y: number, o: number) => {
    const m = sign(t, w, h, bg, fg), [x, z] = f.at(s, o);
    m.userData.board.matt = true;
    m.position.set(x, y, z); m.rotation.y = f.yaw; scene.add(m);
  };
  const WHITE = 0xe4e6e7, RED = 0xd3121b, REDS = '#d3121b', SEAM = 0xa9adb0, DARK = 0x24272a, STEEL = 0x9ba1a5, STONE = 0xa7a49d, YELLOW = 0xd2a92c;
  const window = (f: Face, s: number, y0: number, y1: number, w: number, o: number, room: Hall, frame = 0xe9eae8, parts = 2, cross = 0) => {
    halls.pane(f, s - w / 2, s + w / 2, y0, y1, o + 0.015, room);
    for (const y of [y0, y1]) slab(f, w + 0.08, 0.08, 0.08, s, y, o + 0.03, frame, fine);
    for (let i = 0; i <= parts; i++) slab(f, 0.08, y1 - y0, 0.08, s - w / 2 + (w * i) / parts, (y0 + y1) / 2, o + 0.03, frame, fine);
    if (cross) slab(f, w, 0.07, 0.07, s, y0 + (y1 - y0) * cross, o + 0.03, frame, fine);
  };
  const door = (f: Face, s: number, y: number, w: number, h: number, c: number, o: number) => { slab(f, w, h, 0.07, s, y + h / 2, o, c); slab(f, 0.05, 0.35, 0.05, s + w * 0.34, y + 1.05, o + 0.06, 0xc4c8ca, fine); };
  /** Steps down from `top`, starting `o` metres from the wall; returns where they end. */
  const steps = (f: Face, s: number, w: number, top: number, o: number, c: number, edge?: (i: number, n: number) => boolean, risers = false) => {
    const n = Math.round(top / 0.17), run = 0.32;
    for (let i = 1; i < n; i++) {
      const h = top - (i * top) / n, at = o + run * (i - 0.5);
      slab(f, w, h, run, s, h / 2, at, c);
      if (risers) slab(f, w - 0.01, top / n - 0.03, 0.02, s, h - top / n / 2, at + run / 2 + 0.003, YELLOW, fine);
      if (edge?.(i, n)) slab(f, w, 0.02, run, s, h + 0.005, at, YELLOW, fine);
    }
    return o + run * (n - 1);
  };
  /** Handrail square to the wall, along a stair. */
  const rail = (f: Face, s: number, o0: number, o1: number, y0: number, y1: number) => {
    const l = Math.hypot(o1 - o0, y1 - y0), a = Math.atan2(y0 - y1, o1 - o0);
    for (const h of [0.5, 0.95]) put(f, box(0.045, 0.045, l, 0, 0, 0, STEEL).rotateX(a).translate(0, (y0 + y1) / 2 + h, 0), s, (o0 + o1) / 2, fine);
    for (const [o, y] of [[o0, y0], [o1, y1]]) slab(f, 0.045, 0.97, 0.045, s, y + 0.48, o, STEEL, fine);
  };
  const bin = (f: Face, s: number, o: number) => { put(f, cyl(0.15, 0.19, 0.55, 0, 0.28, 0, 0x2f3336), s, o); };
  /** Louvred white box around an air conditioner. */
  const cage = (s: number, w: number, h = 2.1) => {
    panel(STREET, s - w / 2, s + w / 2, 0.15, h, 0.62, 0.9, 0xccd0d2);
    for (let y = 0.25; y < h; y += 0.14) slab(STREET, w + 0.04, 0.05, 0.98, s, y, 0.62, 0xe9ebec, fine);
    wall(STREET, s - w / 2, s + w / 2, 0, 1.1, h);
  };
  /** Red band with a white parapet above, over a whole wall. */
  const band = (f: Face, s0: number, s1: number, names: [number, number][] = []) => {
    panel(f, s0, s1, BAND, 4.7, 0.2, 0.5, RED); panel(f, s0, s1, 4.7, H + 0.05, 0.18, 0.5, WHITE); panel(f, s0, s1, H + 0.05, H + 0.12, 0.16, 0.56, 0xb9bdc0);
    for (let s = s0 + 2; s < s1 - 0.5; s += 2) { if (!names.some(([a, b]) => s > a && s < b)) panel(f, s - 0.012, s + 0.012, BAND, 4.7, 0.452, 0.01, 0xa30d15, fine); panel(f, s - 0.012, s + 0.012, 4.7, H, 0.432, 0.01, SEAM, fine); }
  };
  /** White panels with seams over a dark foot. */
  const white = (f: Face, s0: number, s1: number, o = 0.16, foot = true) => {
    panel(f, s0, s1, foot ? PLINTH : 0, BAND, o, 0.24, WHITE);
    if (foot) panel(f, s0, s1, 0, PLINTH, o - 0.02, 0.24, DARK);
    for (let y = 1.45; y < BAND - 0.2; y += 0.7) panel(f, s0, s1, y - 0.012, y + 0.012, o + 0.122, 0.01, SEAM, fine);
    for (let s = s0 + 1.8; s < s1 - 0.6; s += 1.8) panel(f, s - 0.012, s + 0.012, foot ? PLINTH : 0, BAND, o + 0.122, 0.01, SEAM, fine);
  };

  /** What is behind the windows, by the names over them. */
  const MARKET: Hall = { kind: 'magnit', s0: 8, s1: 45.2, floor: FLOOR, high: 2.9, deep: 9, middle: 5, close: 2 }, KITCHEN: Hall = { kind: 'kitchen', s0: 45.4, s1: 52.6, floor: FLOOR, high: 2.9, middle: 2 };
  const FARM: Hall = { kind: 'farm', s0: 7.4, s1: 16.8, floor: 0.75, high: 3.1 };

  // ---- along the street: windows between white piers
  const L = STREET.L, windows = [15.2, 17.6, 23.2, 26.7, 36.4, 38.8, 41.2, 43.9, 47.2, 50], W = 1.7;
  band(STREET, 0, L, [[48.7, 51.1], [53.7, 57.1]]); band(WEST, 0, WEST.L); white(WEST, 0, WEST.L);
  const holes: [number, number][] = [[1.5, 7], [11.8, 13.2], ...windows.map((s): [number, number] => [s - W / 2, s + W / 2]), NICHE].sort((a, b) => a[0] - b[0]) as [number, number][];
  let from = 0;
  for (const [a, b] of [...holes, [L + 0.05, L + 0.05]]) { if (a - from > 0.05) white(STREET, from, a); from = b; }
  for (const s of windows) { window(STREET, s, 1.35, BAND, W, 0.05, s > 45 ? KITCHEN : MARKET, 0xe9eae8, 2, 0.38); panel(STREET, s - W / 2, s + W / 2, PLINTH, 1.32, 0.05, 0.1, WHITE); panel(STREET, s - W / 2, s + W / 2, 0, PLINTH, 0.04, 0.1, DARK); slab(STREET, W, 0.05, 0.25, s, 1.32, 0.12, 0xc3c7c9, fine); }
  cage(10.2, 1.7); cage(20.4, 1.4); cage(31.6, 2.4);
  // staff door on small steps
  panel(STREET, 11.8, 13.2, 0, BAND, 0.02, 0.06, WHITE); window(STREET, 12.5, 0.55, 2.75, 1, 0.07, { ...MARKET, floor: 0.5, close: 0 }, 0xe9eae8, 1, 0.4); slab(STREET, 1.5, 0.5, 0.9, 12.5, 0.25, 0.45, STONE);
  { const end = steps(STREET, 12.5, 1.5, 0.5, 0.9, STONE); for (const s of [11.8, 13.2]) rail(STREET, s, 0.8, end, 0.5, 0); wall(STREET, 11.7, 13.3, 0, end, 0.6); }
  // delivery gate under a canopy on two square posts
  panel(STREET, 1.5, 7, 0, BAND, 0.02, 0.06, WHITE); door(STREET, 4.3, 0.25, 2.2, 2.9, 0xeceeee, 0.08); panel(STREET, 4.29, 4.31, 0.25, 3.15, 0.13, 0.01, SEAM, fine);
  slab(STREET, 5.4, 0.25, 2.3, 4.3, 0.12, 1.15, STONE); slab(STREET, 6.2, 0.14, 2.7, 4.3, 4.85, 1.75, 0xd5d8da); slab(STREET, 6.3, 0.05, 2.8, 4.3, 4.94, 1.75, 0x8f9598);
  for (const s of [1.7, 6.9]) { slab(STREET, 0.34, 4.8, 0.34, s, 2.4, 2.75, WHITE); wall(STREET, s - 0.17, s + 0.17, 2.58, 2.92, 3); }
  wall(STREET, 1.6, 7, 0, 2.3, 0.25);
  text(STREET, 'Псковская ул., 6', 2.2, 0.42, '#14408c', '#ffffff', 33.6, 3, 0.3);

  // ---- the open passage through the corner: up from the car park, past the shop's door, and down to the street or onto the ramp
  const [n0, n1] = NICHE, nm = (n0 + n1) / 2, nw = n1 - n0, DEEP = 3.3, back = -DEEP + 0.06, PORCH = 1.5, e0 = 1.5, e1 = 3.2, em = (e0 + e1) / 2, NEAR = 0.3;
  const line = (f: Face, s0: number, o0: number, s1: number, o1: number, h = 2) => { const a = f.at(s0, o0), b = f.at(s1, o1); col.segment(a[0], a[1], b[0], b[1], h); };
  panel(STREET, n0, n1, 0, FLOOR, (PORCH - DEEP) / 2, PORCH + DEEP, STONE); panel(FRONT, e0, DEEP, 0, FLOOR, (NEAR - L + n1) / 2, NEAR + L - n1, STONE);
  panel(STREET, n0, L - 0.05, BAND, H, -DEEP / 2 - 0.02, DEEP, WHITE); panel(STREET, n0, L, H, H + 0.04, -DEEP / 2, DEEP, 0x4a4a4c);
  panel(STREET, n0, L - 0.02, FLOOR, BAND, back, 0.1, WHITE); for (const y of [1.45, 2.15, 2.85]) panel(STREET, n0, L - 0.02, y - 0.012, y + 0.012, back + 0.055, 0.01, SEAM, fine);
  window(STREET, nm + 0.4, FLOOR + 0.05, 3.2, 2.2, back + 0.08, { kind: 'pharmacy', s0: n0 - 1, s1: L + 1.5, floor: FLOOR, high: 2.75 }, 0xdfe2e4, 2, 0.88); slab(STREET, 0.05, 0.5, 0.06, nm + 0.52, 1.95, back + 0.18, STEEL, fine); slab(STREET, 0.05, 0.5, 0.06, nm + 0.28, 1.95, back + 0.18, STEEL, fine);
  // the pier left standing on the corner
  panel(STREET, n1, L - 0.03, 0, BAND, -e0 / 2, e0, WHITE); wall(FRONT, -0.1, e0, n1 - L, 0.1, H);
  // the way into «Магнит» at the far end, in a red surround
  const far = n0 - L;
  white(FRONT, 0.05, DEEP - 0.05, far - 0.05); panel(FRONT, 1.55, DEEP - 0.08, FLOOR, 3.3, far + 0.1, 0.06, RED);
  window(FRONT, 2.65, FLOOR + 0.04, 2.95, 0.95, far + 0.14, { kind: 'magnit', s0: -1.5, s1: 11, floor: FLOOR, high: 2.75, deep: 9, middle: 5, close: 1.8 }, 0x4b5156, 1); slab(FRONT, 0.04, 0.4, 0.05, 2.3, 1.95, far + 0.22, STEEL, fine);
  for (const [s, y] of [[1.87, 2.35], [1.87, 1.95]]) slab(FRONT, 0.22, 0.3, 0.01, s, y, far + 0.137, 0xf2f2ee, fine);
  for (const s of [nm - 0.9, nm + 0.9]) slab(STREET, 0.9, 0.04, 0.14, s, BAND - 0.02, -1.6, 0xf6f6f2, fine);
  text(STREET, 'АПТЕКА', 3.2, 0.9, REDS, '#0c8a45', 55.4, 4.15, 0.46); text(STREET, 'Кухня', 2.2, 0.85, REDS, '#ffffff', 49.9, 4.15, 0.46);
  const foot = steps(STREET, nm, nw + 0.2, FLOOR, PORCH, STONE, (i, n) => i === 1 || i === n - 1);
  slab(STREET, nw, 0.02, 0.3, nm, FLOOR + 0.005, PORCH - 0.15, YELLOW, fine);
  for (const s of [n0 - 0.05, n1 + 0.05]) { rail(STREET, s, PORCH + 0.05, foot + 0.05, FLOOR, 0); line(STREET, s, PORCH, s, foot); }
  rail(STREET, n1 + 0.05, 0.35, PORCH, FLOOR, FLOOR); line(STREET, n1 + 0.05, 0, n1 + 0.05, PORCH);
  line(STREET, n0, foot, n1, foot, 0.15);
  col.floor(STREET.at(nm, -DEEP), STREET.at(nm, PORCH), nw / 2, FLOOR); col.floor(STREET.at(nm, foot), STREET.at(nm, PORCH), nw / 2, 0, FLOOR);
  bin(STREET, n0 - 0.5, 2.2); bin(STREET, n1 + 0.6, 1.7);
  // green crosses on the corner
  for (const [y, k] of [[4.25, 1], [3.55, 0.7]]) for (const [h, d] of [[0.75, 0.25], [0.25, 0.75]]) slab(STREET, 0.12, h * k, d * k, L - 0.35, y, 0.9, 0x0c8a45);
  slab(STREET, 0.05, 0.05, 0.5, L - 0.35, 4.25, 0.6, STEEL);

  // ---- the ramp along the windows
  const [r0, r1] = RAMP, run = r1 - r0, slope = Math.atan2(FLOOR, run), long = Math.hypot(run, FLOOR), rm = (r0 + r1) / 2, out = 1.75, mid = 1.02;
  put(STREET, box(long, 0.1, 1.5, 0, 0, 0, 0x9c9a95).rotateZ(slope).translate(0, FLOOR / 2 - 0.05, 0), rm, mid);
  panel(STREET, r1, n0, 0, FLOOR, mid - 0.2, 1.9, STONE);
  for (let s = r0 + 0.5; s < r1; s += 0.25) { const h = (FLOOR * (s - r0)) / run; slab(STREET, 0.25, h, 0.05, s, h / 2, out, Math.round(s * 4) % 2 ? 0x8d979d : 0xa3adb2); }
  for (const o of [0.32, out]) {
    for (const h of [0.3, 0.6, 0.95]) put(STREET, box(long, 0.045, 0.045, 0, 0, 0, STEEL).rotateZ(slope).translate(0, FLOOR / 2 + h, 0), rm, o, fine);
    for (let i = 0; i <= 11; i++) { const t = i / 11; slab(STREET, 0.045, 0.97, 0.045, r0 + run * t, FLOOR * t + 0.48, o, STEEL, fine); }
  }
  for (const h of [0.3, 0.6, 0.95]) slab(STREET, n0 - r1, 0.045, 0.045, (n0 + r1) / 2, FLOOR + h, out, STEEL, fine);
  line(STREET, r0, out + 0.05, n0, out + 0.05); line(STREET, r0, 0.3, r1, 0.3); line(STREET, r0, 0.3, r0, out, 0.15);
  col.floor(STREET.at(r0, mid), STREET.at(r1, mid), 0.8, 0, FLOOR); col.floor(STREET.at(r1, 0.9), STREET.at(n0, 0.9), 0.9, FLOOR);

  // ---- «Магнит» towards the car park
  const M = 7.2;
  band(FRONT, -0.45, M, [[1, 6.5]]); white(FRONT, -0.28, e0); white(FRONT, e1, M);
  // the round-cornered logo with its letter, then the name
  for (const [w, h, s, y] of [[0.62, 0.1, 1.55, 4.5], [0.62, 0.1, 1.55, 3.7], [0.1, 0.62, 1.15, 4.1], [0.1, 0.62, 1.95, 4.1]]) slab(FRONT, w, h, 0.08, s, y, 0.49, 0xf4f4f4);
  for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) put(FRONT, box(0.17, 0.1, 0.08, 0, 0, 0, 0xf4f4f4).rotateZ(-a * b * Math.PI / 4).translate(0, 4.1 + b * 0.35, 0), 1.55 + a * 0.35, 0.49);
  text(FRONT, 'М', 0.62, 0.62, REDS, '#ffffff', 1.55, 4.09, 0.47); text(FRONT, 'МАГНИТ', 4, 1.15, REDS, '#ffffff', 4.45, 4.06, 0.47);
  {
    const end = steps(FRONT, em, 2.4, FLOOR, NEAR, STONE, undefined, true);
    slab(FRONT, 2.4, FLOOR, 0.02, em, FLOOR / 2, NEAR - 0.01, STONE); slab(FRONT, 2.39, 0.14, 0.02, em, FLOOR - 0.085, NEAR + 0.003, YELLOW, fine);
    for (const s of [e0 - 0.1, e1 + 0.1]) { rail(FRONT, s, NEAR, end, FLOOR, 0); line(FRONT, s, 0, s, end); }
    line(FRONT, e0, end, e1, end, 0.15); slab(FRONT, 1.8, 0.012, 0.5, em, 0.01, end + 0.4, 0x6d7072, fine);
    col.floor(FRONT.at(em, n1 - L), FRONT.at(em, NEAR), 1, FLOOR); col.floor(FRONT.at(em, end), FRONT.at(em, NEAR), 1, 0, FLOOR);
  }
  for (const s of [4.9, 5.7]) slab(FRONT, 0.045, 0.8, 0.045, s, 0.4, 1, STEEL, fine);
  slab(FRONT, 0.84, 0.045, 0.045, 5.3, 0.8, 1, STEEL, fine);

  // ---- the row of small shops: cream panels in black frames
  const F = FRONT, E = FRONT.L, CREAM = 0xd9d6c4, INNER = 0xcfc9a8, JOINT = 0xaaa793;
  panel(F, M, E, PLINTH, 5.02, 0.02, 0.12, CREAM); panel(F, M, E, 0, PLINTH, 0.02, 0.16, DARK); panel(F, M, E + 0.1, 5.02, 5.2, 0.05, 0.2, DARK); panel(F, M, E + 0.1, 5.2, H + 0.1, 0.02, 0.2, 0xb9bdc0);
  for (let s = M + 1.2; s < E; s += 1.2) panel(F, s - 0.01, s + 0.01, PLINTH, 5.02, 0.082, 0.01, JOINT, fine);
  for (let y = 1.45; y < 4.9; y += 0.7) panel(F, M, E, y - 0.01, y + 0.01, 0.082, 0.01, JOINT, fine);
  const frame = (s0: number, s1: number, y1: number, left = true, right = true) => {
    panel(F, s0, s1, PLINTH, y1, 0.07, 0.05, INNER); panel(F, s0, s1, y1, y1 + 0.16, 0.12, 0.16, DARK);
    if (left) panel(F, s0 - 0.08, s0 + 0.08, 0, y1 + 0.16, 0.12, 0.16, DARK);
    if (right) panel(F, s1 - 0.08, s1 + 0.08, 0, y1 + 0.16, 0.12, 0.16, DARK);
  };
  panel(F, M - 0.02, M + 0.16, 0, 5.1, 0.1, 0.2, DARK); panel(F, E - 0.1, E + 0.08, 0, 5.1, 0.08, 0.2, DARK);
  frame(M, 11.2, 3.75, false); window(F, 9.4, 2.9, 3.6, 3.2, 0.1, FARM, 0x33373a, 5);
  frame(12.2, 16.5, 3.85); window(F, 14.4, 2.95, 3.7, 3.7, 0.1, FARM, 0x33373a, 5); slab(F, 4.3, 0.1, 0.9, 14.35, 2.62, 0.5, 0xe3dfcd); door(F, 15.85, 0.25, 0.9, 2, 0x26292c, 0.12);
  slab(F, 0.55, 0.42, 0.03, 19.6, 2.35, 0.1, 0xd9c21e);
  frame(20.4, 23, 3.85); slab(F, 2.3, 2.8, 0.06, 21.7, 2.4, 0.1, 0xb06a34); window(F, 21.7, 0.98, 3.15, 1.8, 0.15, { kind: 'greens', s0: 20, s1: 24.5, floor: 0.85, high: 2.8, middle: 1.3 }, 0x8d9296, 2); slab(F, 3, 0.95, 1, 21.9, 0.475, 0.5, 0x8a7565);
  { const end = steps(F, 21.9, 3, 0.95, 1, 0x8a7565); wall(F, 20.4, 23.4, 0, end, 0.95); }
  // air conditioners behind a grille
  for (const s of [24.9, 26.5]) { slab(F, 1.4, 1.2, 0.8, s, 2.3, 0.75, 0xc9cbc6); slab(F, 1.2, 1.3, 0.7, s, 0.8, 0.75, 0xdcdedb); put(F, cyl(0.42, 0.42, 0.04, 0, 0, 0, 0x2d3033, 18).rotateX(Math.PI / 2).translate(0, 2.3, 0), s, 1.17); }
  for (let s = 23.8; s < 27.7; s += 0.2) slab(F, 0.03, 3.3, 0.03, s, 1.7, 1.45, 0xa58f62, fine);
  for (const s of [23.8, 27.6]) for (let o = 0.2; o < 1.45; o += 0.2) slab(F, 0.03, 3.3, 0.03, s, 1.7, o, 0xa58f62, fine);
  for (const y of [0.1, 1.7, 3.35]) { slab(F, 3.84, 0.05, 0.05, 25.7, y, 1.45, 0xa58f62, fine); for (const s of [23.8, 27.6]) slab(F, 0.05, 0.05, 1.35, s, y, 0.75, 0xa58f62, fine); }
  wall(F, 23.8, 27.6, 0, 1.5, 3);
  frame(28.8, 30.4, 3.7); slab(F, 1.3, 2.3, 0.04, 29.6, 2.4, 0.12, 0x1f6b35); slab(F, 1, 0.7, 0.03, 29.6, 2.9, 0.15, 0xe07a1c);
  frame(31.6, 36.4, 3.85); door(F, 33.2, PLINTH, 1, 2.2, 0x5a2f26, 0.13); door(F, 35, PLINTH, 1, 2.2, 0x5a2f26, 0.13); slab(F, 3.6, PLINTH, 1.1, 34.3, PLINTH / 2, 0.55, STONE);
  { const end = steps(F, 34.3, 3.6, PLINTH, 1.1, STONE); wall(F, 32.5, 36.1, 0, end, 0.75); }
  const BG = '#d9d6c4';
  text(F, 'ФЕРМЕРСКИЕ ПРОДУКТЫ', 7.2, 0.72, BG, '#12803a', 12.1, 4.48, 0.1); text(F, 'ОВОЩИ ФРУКТЫ', 3.7, 0.5, BG, '#2a9420', 18.4, 4.5, 0.1);
  for (let s = 9; s < E; s += 4) { put(F, box(0.03, 0.03, 0.9, 0, 0, 0, 0x3a3e41).rotateX(-0.35).translate(0, 5.5, 0), s, 0.5, fine); slab(F, 0.28, 0.1, 0.18, s, 5.66, 0.95, 0x3a3e41, fine); }

  // ---- the back passage and the little court under the tower
  panel(BACK, 0, BACK.L - 6, PLINTH, 5.02, 0.02, 0.1, 0xcabf97); panel(BACK, 0, BACK.L, 5.02, 5.2, 0.05, 0.2, DARK); panel(BACK, 0, BACK.L - 6, 0, PLINTH, 0.02, 0.14, DARK);
  for (let s = 3; s < BACK.L - 10; s += 4.4) { window(BACK, s, 2.7, 3.9, 2.6, 0.08, { ...MARKET, s0: 0, s1: BACK.L, floor: 0.75, high: 3.3, close: 0 }, 0x6d6248, 2); for (let i = -5; i <= 5; i++) slab(BACK, 0.03, 1.4, 0.03, s + i * 0.24, 3.3, 0.18, 0x5b5340, fine); }
  const C = COURT;
  panel(C, 4.4, C.L, 0, 2.9, 0.02, 0.06, 0x9a4b31); panel(C, 0, 4.4, 0, 2.9, 0.02, 0.1, 0xc4c5c0); panel(C, 0, C.L, 2.9, 5.2, 0.05, 0.16, 0xa9a9a2); panel(C, 0, C.L, 5.2, H + 0.05, 0.05, 0.24, 0x7d8082);
  for (let y = 0.3; y < 2.8; y += 0.3) panel(C, 4.4, C.L, y - 0.008, y + 0.008, 0.052, 0.01, 0x7e3b26, fine);
  door(C, 8.4, 0.05, 1, 2.2, 0x24272a, 0.08); slab(C, 0.9, 0.9, 0.04, 13.4, 1.5, 0.06, 0x7f2f22); panel(C, 3.9, 4.3, 0, 2.9, 0.14, 0.2, 0xb5b6b1);
  for (const s of [1.3, 1.75]) slab(C, 0.05, 3.6, 0.05, s, 4.3, 0.35, 0x3f4447, fine);
  for (let y = 2.7; y < 6; y += 0.32) slab(C, 0.45, 0.04, 0.04, 1.52, y, 0.35, 0x3f4447, fine);
  const Q = POST, SALON: Hall = { kind: 'salon', s0: Q.L - 6.4, s1: Q.L - 0.2, middle: 2.6 }; panel(Q, Q.L - 6.4, Q.L, 0, 5.1, 0.03, 0.07, 0xc79a58); panel(Q, 0, Q.L, 5.1, H + 0.05, 0.08, 0.2, 0x3a3630);
  text(Q, 'ПОЧТА РОССИИ', 4.6, 0.6, '#cfd2d2', '#1b4fa0', 3.4, 4.3, 0.1); text(Q, 'САЛОН КРАСОТЫ', 4.4, 0.5, '#c79a58', '#b0203a', Q.L - 3.2, 4.2, 0.09);
  window(Q, 2.4, 1.3, 2.9, 2.2, 0.06, { kind: 'post', s0: 0.3, s1: 6.6 }); window(Q, Q.L - 5.3, 1.2, 2.9, 1.2, 0.1, SALON, 0xe9eae8, 1); window(Q, Q.L - 1.1, 1.2, 2.9, 1.2, 0.1, SALON, 0xe9eae8, 1); door(Q, Q.L - 3.2, 0.15, 1.2, 2.4, 0x24272a, 0.1); door(Q, 5, 0.15, 1.1, 2.2, 0x4e565c, 0.08);
  // painted hatching where cars must not stand
  for (let s = 5; s < C.L - 0.4; s += 1.1) put(C, box(0.5, 0.012, 3.4, 0, 0.012, 0, 0x9c5a50).rotateY(0.5), s, 2.2, fine);
  for (let s = 1.5; s < 9; s += 0.9) slab(BACK, 0.4, 0.012, 4, s, 0.012, 2.6, 0x9c5a50, fine);

  // ---- on the roof
  slab(F, 12.6, 1.25, 7.8, 25.2, H + 0.6, -11.3, 0xb9bab5); slab(F, 12.8, 0.1, 8, 25.2, H + 1.27, -11.3, 0x8f9496);
  slab(F, 1.1, 1, 4.8, 22.3, H + 0.45, -21, 0xb5b7b6); slab(F, 1.1, 1, 4, 10.6, H + 0.45, -10.9, 0xb5b7b6); slab(F, 1.6, 0.8, 2, 22.4, H + 0.35, -33.1, 0xc4c6c5);

  // ---- around: a stone litter bin on the lawn, and «no stopping» by the passage
  { const [x, z] = STREET.at(61.6, 7.6); solid.push(cyl(0.3, 0.3, 0.95, x, 0.47, z, 0x737a80, 14), cyl(0.36, 0.36, 0.1, x, 0.98, z, 0x8a9197, 14)); col.disc(x, z, 0.33); }
  {
    const [x, z] = [-162.2, 72.4], g = [cyl(0.035, 0.035, 3, 0, 1.5, 0, 0x9aa0a3)];
    g.push(cyl(0.35, 0.35, 0.03, 0, 0, 0, 0xc22a26, 20).rotateX(Math.PI / 2).translate(0, 2.7, 0.05), cyl(0.28, 0.28, 0.03, 0, 0, 0, 0x1f56a8, 20).rotateX(Math.PI / 2).translate(0, 2.7, 0.06));
    for (const a of [-1, 1]) g.push(box(0.6, 0.07, 0.02, 0, 0, 0.08, 0xc22a26).rotateZ((a * Math.PI) / 4).translate(0, 2.7, 0));
    g.push(box(0.62, 0.3, 0.03, 0, 2.15, 0.05, 0xf0f1ef), box(0.4, 0.07, 0.02, 0, 2.15, 0.07, 0x24272a));
    solid.push(merge(g).rotateY(FRONT.yaw).translate(x, 0, z)); col.disc(x, z, 0.06);
  }

  const mat = masonry(), add = (g: THREE.BufferGeometry[], m: THREE.Material, cast: boolean) => { const mesh = new THREE.Mesh(merge(g), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  add(solid, mat, true); add(fine, mat, false); halls.build(scene);
}
