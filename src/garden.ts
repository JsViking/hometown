// Kindergarten 2 к3, set out by hand from street panoramas and aerial photos (used as reference only): a T-shaped two-storey house, yellow towards the drive and beige elsewhere, on a fenced plot.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { town, type P2 } from './map';
import { T, box, cyl, merge, noiseTexture, painted, sign } from './util';
import { Face } from './places';
import type { Collision } from './collision';
import { LAYER } from './view';

const PLINTH = 0.5, FH = 3.2, H = PLINTH + 2 * FH + 0.9;
const RING: P2[] = [[-76.19, 29.81], [-30.24, 16.35], [-27.6, 25.37], [-44.86, 30.42], [-38.85, 50.93], [-49.89, 54.16], [-55.89, 33.65], [-73.55, 38.83]];
const [FRONT, EAST_END, WING_E, STEM_E, STEM_END, STEM_W, WING_W, WEST_END] = RING.map((p, i) => new Face(p, RING[(i + 1) % RING.length]));
/** Along the school fence beyond the drive, the same line as LANE in yard.ts: `s` along it, `o` towards the plot. */
const lane = (s: number, o: number): P2 => [-11.16 - 0.6426 * s + 0.7662 * o, -98.15 + 0.7662 * s + 0.6426 * o];

/** Openings in the fence, cut in yard.ts: the wicket towards 2 к2 and the vehicle gate at the drive. */
export const GARDEN_GATES = { wicket: [[-22.2, 7.17], [-21.77, 8.5]] as [P2, P2], drive: [lane(152.2, 14.2), lane(147.8, 14.2)] as [P2, P2] };

const ribbon = (pts: P2[], w: number): P2[][] => pts.slice(1).map((b, i) => {
  const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, h = w / 2, e = w * 0.35;
  return [[a[0] - dx * e - dz * h, a[1] - dz * e + dx * h], [b[0] + dx * e - dz * h, b[1] + dz * e + dx * h], [b[0] + dx * e + dz * h, b[1] + dz * e - dx * h], [a[0] - dx * e + dz * h, a[1] - dz * e - dx * h]];
});
const PLAY: P2[] = [[-73, 3.6], [-62.4, -4.8], [-58.4, 1.6], [-51.8, 1.2], [-49.4, 9.6], [-66.5, 14.6]];
const PORCH: [number, number] = [15.6, 33];
const T0: P2 = [-43.1, 60.2], court = (a: number, b: number): P2 => [T0[0] + 0.748 * a - 0.663 * b, T0[1] + 0.663 * a + 0.748 * b], CW = 11, CL = 15;
const COURT: P2[] = [court(0, 0), court(CW, 0), court(CW, CL), court(0, CL)];
const PATH: P2[] = [FRONT.at(-4.6, 4.6), [-22.8, 24], [-21.2, 33], [-21.6, 42], [-27, 50.2], [-37, 55], [-49, 58.4], [-53.6, 55.6], [-59, 37.8], [-73.4, 42.1], [-77.6, 41], FRONT.at(50.5, 4)];
// surfaces without grass; the things on them are placed below
for (const pts of [PLAY, COURT]) town.areas.push({ kind: 'playground', sport: 'yard', pts, holes: [] });
export const GARDEN_GROUND = {
  /** Lets cars up to the gate over a lowered kerb. */
  asphalt: [[lane(147.6, 6), lane(152.4, 6), lane(152.4, 14.2), lane(147.6, 14.2)]] as P2[][],
  /** No kerb across the drive at the gate. */
  flush: [[lane(148.1, 12.5), lane(151.9, 12.5), lane(151.9, 18), lane(148.1, 18)]] as P2[][],
  walks: [FRONT.quad(-9, 56, 2.8, 6.4), FRONT.quad(PORCH[0] - 1.5, PORCH[1] + 1.5, 0.4, 3.4), [FRONT.at(-10.9, 5.2), FRONT.at(-8, 3), FRONT.at(-8, 6.4), FRONT.at(-10.3, 7)],
    [lane(147.6, 14), lane(152.4, 14), lane(152.4, 17), FRONT.at(58, 2.8), FRONT.at(54, 2.8), FRONT.at(54, 6.4), FRONT.at(57.5, 7), lane(147.6, 17.5)],
    ...ribbon(PATH, 2.2), ...ribbon([FRONT.at(24, 6), FRONT.at(24.5, 12.5)], 2.6), ...ribbon([FRONT.at(41, 6), FRONT.at(39.5, 12.5)], 2), ...ribbon([[-43, 56.8], court(1.5, 0.2)], 1.8)] as P2[][],
  noTrees: [FRONT.quad(-13, 62, 0, 8), FRONT.quad(8, 46, 0, 11.5), PLAY, [lane(106, 17), lane(126, 17), lane(126, 25), lane(106, 25)], COURT, [lane(145, 14), lane(155, 14), lane(155, 21), lane(145, 21)], ...ribbon(PATH, 4.4), ...ribbon([FRONT.at(24, 6), FRONT.at(24.5, 12.5)], 4)] as P2[][],
  /** [x, z, species, size]; 4 is a spruce. */
  trees: [[-82.5, 18.6, 4, 0.8], [-76.6, 17.4, 4, 0.65], [-46, 5.5, 4, 0.7], [-28, 37.6, 4, 1], [-33.6, 43, 4, 0.75], [-41.5, 1.6, 2, 0.8], [-31.5, 4.2, 3, 0.8], [-88, 36.5, 0, 0.95], [-83, 44.5, 0, 1], [-75, 50.5, 0, 0.9], [-66.5, 57.5, 0, 1], [-61.5, 48, 2, 0.7]] as [number, number, number, number][],
};

export function buildGarden(scene: THREE.Scene, col: Collision) {
  const solid: THREE.BufferGeometry[] = [], fine: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], clads = new Map<number, THREE.BufferGeometry[]>();
  const put = (w: Face, g: THREE.BufferGeometry, s: number, o: number, list = solid) => { const [x, z] = w.at(s, o); list.push(g.rotateY(w.yaw).translate(x, 0, z)); };
  const slab = (w: Face, wd: number, h: number, d: number, s: number, y: number, o: number, c: number, list = solid) => put(w, box(wd, h, d, 0, y, 0, c), s, o, list);
  const wall = (w: Face, s: number, o: number, wd: number, d: number, h: number) => { const [x, z] = w.at(s, o); col.box(x, z, wd / 2, d / 2, w.yaw, h); };
  /** Facade panels 60 cm square with dark joints. */
  const clad = (w: Face, s0: number, s1: number, y0: number, y1: number, o: number, c: number) => {
    const g = new THREE.PlaneGeometry(s1 - s0, y1 - y0).translate(0, (y0 + y1) / 2, 0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, s0 + uv.getX(i) * (s1 - s0), y0 + uv.getY(i) * (y1 - y0));
    put(w, g, (s0 + s1) / 2, o, clads.get(c) ?? clads.set(c, []).get(c)!);
  };
  let nth = 0;
  const win = (w: Face, s: number, y: number, wd: number, h: number, lights: number, o = 0.06) => {
    const FR = 0xf3f3ef, m = y + h / 2;
    put(w, box(wd, h, 0.02, 0, m, 0, [0x2d3a45, 0x35424c, 0x7f8a8e, 0x2a3640, 0x55626b][nth++ * 7 % 5]), s, o, glass);
    for (const q of [y + 0.04, y + h - 0.04]) slab(w, wd, 0.08, 0.07, s, q, o + 0.03, FR, fine);
    for (let i = 0; i <= lights; i++) slab(w, 0.07, h, 0.07, s - wd / 2 + 0.035 + ((wd - 0.07) * i) / lights, m, o + 0.03, FR, fine);
    if (lights > 1) slab(w, wd, 0.05, 0.06, s, y + h * 0.72, o + 0.03, FR, fine);
    slab(w, wd + 0.12, 0.04, 0.16, s, y - 0.02, o + 0.08, 0x9da1a3, fine);
  };
  const door = (w: Face, s: number, y: number, wd: number, h: number, c: number, o = 0.08) => { slab(w, wd + 0.2, h + 0.1, 0.08, s, y + (h + 0.1) / 2, o - 0.03, 0xd9dad8); slab(w, wd, h, 0.08, s, y + h / 2, o, c); slab(w, 0.05, 0.3, 0.06, s + wd * 0.34, y + 1.05, o + 0.06, 0xc9cccd); };

  // ---- the yellow front
  const YEL = 0xeccb00, WHITE = 0xdfe2e3, WING = 7.2, L = FRONT.L, W0 = PLINTH + 0.85, W1 = W0 + FH;
  for (const [s0, s1] of [[0, WING], [L - WING, L]]) {
    const m = (s0 + s1) / 2;
    slab(FRONT, WING, H + 0.35, 0.5, m, (H + 0.35) / 2, 0.09, 0xb8960f);
    clad(FRONT, s0 + 0.8, s1 - 0.8, PLINTH, H + 0.35, 0.36, YEL);
    for (const s of [s0 + 0.4, s1 - 0.4]) { slab(FRONT, 0.8, H + 0.45, 0.6, s, (H + 0.45) / 2, 0.14, WHITE); clad(FRONT, s - 0.4, s + 0.4, PLINTH, H + 0.45, 0.45, WHITE); }
    for (const y of [W0, W1]) win(FRONT, m, y, 4.6, 1.75, 4, 0.38);
    slab(FRONT, WING + 0.1, 0.08, 0.7, m, H + 0.45, 0.12, 0x8f9496);
    slab(FRONT, WING - 1.6, PLINTH, 0.3, m, PLINTH / 2, 0.24, 0x5f6062);
  }
  clad(FRONT, WING, L - WING, PLINTH + FH, H, 0.04, YEL);
  clad(FRONT, WING, PORCH[0], PLINTH, PLINTH + FH, 0.04, YEL); clad(FRONT, PORCH[1], L - WING, PLINTH, PLINTH + FH, 0.04, YEL);
  clad(FRONT, PORCH[0], PORCH[1], PLINTH, PLINTH + FH, 0.04, WHITE);
  slab(FRONT, L - 2 * WING, 0.1, 0.4, L / 2, H + 0.05, 0.05, 0x8f9496);
  const n = 9, bay = (L - 2 * WING) / n, doors = [3, 5];
  for (let i = 0; i < n; i++) {
    const s = WING + bay * (i + 0.5);
    win(FRONT, s, W1, 1.9, 1.7, 2);
    if (doors.includes(i)) { door(FRONT, s, PLINTH, 1.5, 2.2, 0x4d3a30); slab(FRONT, 0.03, 2.2, 0.1, s, PLINTH + 1.1, 0.09, 0x2f241e); } else win(FRONT, s, W0, 1.9, 1.7, 2);
  }
  // the white porch along the middle: a deep canopy on posts over a low platform
  const pm = (PORCH[0] + PORCH[1]) / 2, pw = PORCH[1] - PORCH[0];
  slab(FRONT, pw, 0.5, 2.7, pm, PLINTH + FH - 0.05, 1.35, WHITE); slab(FRONT, pw + 0.1, 0.06, 2.8, pm, PLINTH + FH + 0.22, 1.38, 0x9aa7ab);
  slab(FRONT, pw, 0.3, 2.3, pm, 0.15, 1.15, 0x9a9b98); slab(FRONT, pw + 0.6, 0.15, 2.9, pm, 0.075, 1.45, 0xa6a7a3);
  for (let i = 0; i <= 5; i++) { const s = PORCH[0] + 0.2 + ((pw - 0.4) * i) / 5; slab(FRONT, 0.36, PLINTH + FH - 0.3, 0.36, s, (PLINTH + FH - 0.3) / 2, 2.35, WHITE); wall(FRONT, s, 2.35, 0.36, 0.36, 3); }
  slab(FRONT, L, PLINTH, 0.16, L / 2, PLINTH / 2, 0.02, 0x5f6062);
  // the flag by the west wing
  const fs = L - WING - 0.8;
  put(FRONT, box(0.04, 2, 0.04, 0, 0, 0, 0xd8dadb).rotateX(0.75).translate(0, 4.6, 0.75), fs, 0);
  [0xf4f4f2, 0x1f4fa8, 0xc8231f].forEach((c, i) => put(FRONT, box(0.02, 0.28, 0.95, 0, 5 - i * 0.28, 0, c), fs, 1.35 - 0.1 * i));

  // ---- the beige sides: large panels with thin joints
  const side = (w: Face, base: number, bays: string, wd = 1.7, lights = 2, h = 1.6) => {
    slab(w, w.L, H - PLINTH, 0.12, w.L / 2, (H + PLINTH) / 2, 0, base); slab(w, w.L, PLINTH, 0.2, w.L / 2, PLINTH / 2, 0.02, 0x66625c);
    slab(w, w.L + 0.2, 0.1, 0.4, w.L / 2, H + 0.05, 0.05, 0x8f9496);
    const seam = new THREE.Color(base).multiplyScalar(0.62).getHex(), k = bays.length, b = w.L / k;
    for (const y of [PLINTH + FH, PLINTH + 2 * FH]) slab(w, w.L, 0.03, 0.02, w.L / 2, y, 0.062, seam, fine);
    for (let i = 0; i < k; i++) {
      if (i) slab(w, 0.03, H - PLINTH, 0.02, b * i, (H + PLINTH) / 2, 0.062, seam, fine);
      if (bays[i] === 'W') for (const y of [W0, W1]) win(w, b * (i + 0.5), y, Math.min(wd, b - 0.5), h, lights, 0.08);
      if (bays[i] === 's') for (const y of [W0 + 0.3, W1 + 0.3]) win(w, b * (i + 0.5), y, 0.9, 1.1, 1, 0.08);
    }
  };
  const BEIGE = 0xc9b28f, PALE = 0xd7d5cd, BROWN = 0x5a3026, IRON = 0x4c3a34;
  side(EAST_END, BEIGE, '...'); side(WING_E, BEIGE, 'WWsWW'); side(STEM_E, BEIGE, '.WWsWW'); side(STEM_END, PALE, 'WW', 4.4, 4, 1.8); side(STEM_W, PALE, 'WWWWWW'); side(WING_W, PALE, 'WWWWW'); side(WEST_END, PALE, '...');
  clad(WEST_END, 0, 0.9, PLINTH, H, 0.075, YEL); clad(EAST_END, EAST_END.L - 0.7, EAST_END.L, PLINTH, H, 0.075, WHITE);
  /** An iron stair to the upper door; it comes down towards the left end for -1, the right one for 1. */
  const stair = (w: Face, s: number, to: number) => {
    const y = PLINTH + FH, run = 3.3, a = s + to * 0.8, l = Math.hypot(run, y), mid = a + (to * run) / 2, turn = -to * Math.atan2(y, run);
    door(w, s, PLINTH - 0.3, 1, 2.1, BROWN, 0.1); door(w, s, y, 1, 2.1, BROWN, 0.1);
    slab(w, 1.6, 0.07, 1.1, s, y - 0.04, 0.65, IRON); slab(w, 1.4, 0.2, 1.1, s, 0.1, 0.65, 0x9a9b98);
    for (const o of [0.2, 1.1]) put(w, box(l, 0.16, 0.05, 0, 0, 0, IRON).rotateZ(turn).translate(0, y / 2, 0), mid, o);
    put(w, box(l, 0.05, 0.05, 0, 0, 0, IRON).rotateZ(turn).translate(0, y / 2 + 1, 0), mid, 1.1);
    for (let i = 1; i < 15; i++) slab(w, 0.25, 0.04, 0.85, a + (to * run * i) / 15, y * (1 - i / 15), 0.65, IRON);
    slab(w, 1.6, 0.05, 0.05, s, y + 1, 1.17, IRON); slab(w, 0.05, 0.05, 1, s - to * 0.8, y + 1, 0.67, IRON);
    for (const q of [s - to * 0.75, a]) slab(w, 0.07, y + 1, 0.07, q, (y + 1) / 2, 1.15, IRON);
    for (const t of [0.35, 0.7, 1]) slab(w, 0.04, 1, 0.04, a + to * run * t, y * (1 - t) + 0.5, 1.1, IRON);
    wall(w, mid, 0.65, run, 1, 2.6);
  };
  stair(EAST_END, 5.9, -1); stair(STEM_E, 4.4, -1); stair(WEST_END, 3.6, 1);

  // vents on the flat roof
  for (const [s, o] of [[5, -3], [11, -6], [17.5, -3.4], [23.5, -5.5], [30, -3.2], [36, -6], [42, -3.6]]) slab(FRONT, 0.8, 0.9, 2.3, s, H + 0.3, o, 0xa9aba8);
  for (const [s, o] of [[4, -4], [8.5, -7], [12.5, -3.6], [17, -6.5]]) slab(STEM_E, 2.2, 0.9, 0.8, s, H + 0.3, o, 0xa9aba8);
  col.ring(RING, H);

  // ---- the plot
  const at = (g: THREE.BufferGeometry, [x, z]: P2, yaw: number, y = 0) => solid.push(g.rotateY(yaw).translate(x, y, z));
  // shelter for the children's walks beside the drive: a green roof on posts, low yellow boarding on three sides
  const GREEN = 0x2a8b4c, YB = 0xd9b21a, vm = lane(116.3, 20.3), VL = 12.6, VD = 3.4;
  const v: THREE.BufferGeometry[] = [box(VL + 0.8, 0.07, VD / 2 + 0.5, 0, 0, 0, 0x4fa77f).rotateX(0.14).translate(0, 2.82, VD / 4 + 0.1), box(VL + 0.8, 0.07, VD / 2 + 0.5, 0, 0, 0, 0x4fa77f).rotateX(-0.14).translate(0, 2.82, -VD / 4 - 0.1), box(VL, 0.1, VD, 0, 0.06, 0, 0x8d6b45)];
  for (let i = 0; i <= 5; i++) for (const z of [-VD / 2, VD / 2]) v.push(box(0.1, 2.7, 0.1, -VL / 2 + (VL * i) / 5, 1.35, z, GREEN));
  for (const z of [-VD / 2, VD / 2]) v.push(box(VL, 0.12, 0.08, 0, 2.6, z, GREEN));
  v.push(box(VL, 1.35, 0.05, 0, 0.85, -VD / 2, YB), box(VL, 0.06, 0.09, 0, 1.55, -VD / 2, GREEN), box(VL - 0.6, 0.06, 0.4, 0, 0.5, -VD / 2 + 0.3, 0xc79a5a));
  for (const x of [-VL / 2, VL / 2]) v.push(box(0.05, 1.35, VD, x, 0.85, 0, YB), box(0.09, 0.06, VD, x, 1.55, 0, GREEN));
  // the open side looks at the house
  const toHouse = Math.atan2(0.7662, 0.6426);
  for (const g of v) at(g, vm, toHouse);
  { const p = lane(110, 18.6), q = lane(122.6, 18.6), p2 = lane(110, 22), q2 = lane(122.6, 22); col.segment(p[0], p[1], q[0], q[1], 1.6); col.segment(p[0], p[1], p2[0], p2[1], 1.6); col.segment(q[0], q[1], q2[0], q2[1], 1.6); }

  // play things: a round sandbox under a mushroom, a slide, a playhouse, a boat, another sandbox behind the house
  const RED = 0xc8352b, BLUE = 0x2f6fb0, ORANGE = 0xe08a1e, WOOD = 0xc79a5a;
  const sandbox = () => { const g = [cyl(1.45, 1.45, 0.14, 0, 0.09, 0, 0xc9b183, 8), cyl(0.07, 0.07, 1.9, 0, 0.95, 0, 0xe9e9e4), cyl(1.15, 0.1, 0.6, 0, 2.05, 0, RED, 12)]; for (let i = 0; i < 8; i++) g.push(box(1.24, 0.3, 0.14, 0, 0.15, 1.45, i % 2 ? BLUE : ORANGE).rotateY((i * Math.PI) / 4 + Math.PI / 8)); return g; };
  const slide = () => [...[-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((z) => box(0.09, 2.5, 0.09, x, 1.25, z, GREEN))), box(1.15, 0.07, 1.15, 0, 1.2, 0, WOOD), box(1.4, 0.07, 1.4, 0, 2.5, 0, RED), box(0.55, 0.05, 2.5, 0, 0, 0, YB).rotateX(0.48).translate(0, 0.65, 1.6), ...[-0.28, 0.28].map((x) => box(0.04, 0.18, 2.5, 0, 0.08, 0, RED).rotateX(0.48).translate(x, 0.65, 1.6)), ...[0.25, 0.55, 0.85].map((y) => box(0.9, 0.05, 0.08, 0, y, -0.62, RED))];
  const house = () => [box(1.7, 1.2, 0.05, 0, 0.65, -0.7, BLUE), box(0.05, 1.2, 1.4, -0.85, 0.65, 0, RED), box(0.05, 1.2, 1.4, 0.85, 0.65, 0, RED), box(0.5, 1.2, 0.05, -0.6, 0.65, 0.7, BLUE), box(0.5, 1.2, 0.05, 0.6, 0.65, 0.7, BLUE), box(2, 0.05, 1, 0, 0, 0, RED).rotateX(0.6).translate(0, 1.55, 0.4), box(2, 0.05, 1, 0, 0, 0, BLUE).rotateX(-0.6).translate(0, 1.55, -0.4)];
  const boat = () => [box(2.6, 0.5, 0.06, 0, 0.35, 0.55, ORANGE), box(2.6, 0.5, 0.06, 0, 0.35, -0.55, ORANGE), box(0.06, 0.5, 1.1, -1.3, 0.35, 0, BLUE), box(0.06, 0.7, 1.1, 1.3, 0.45, 0, BLUE), box(0.4, 0.05, 1.05, -0.4, 0.42, 0, WOOD), box(0.07, 1.9, 0.07, 0.4, 0.95, 0, WOOD), box(0.7, 0.5, 0.03, 0.05, 1.6, 0, RED)];
  for (const [g, x, z, yw, hx, hz] of [[sandbox(), -61, 1.8, 0, 1.3, 1.3], [slide(), -54.6, 5.4, 2.6, 0.6, 1.7], [house(), -57.6, 9, 2.8, 0.9, 0.75], [boat(), -65, 11.3, 0.3, 1.35, 0.6], [sandbox(), -66.5, 48.6, 0, 1.3, 1.3], [slide(), -62.4, 53.2, 0.8, 0.6, 1.7], [sandbox(), -33.6, 35.6, 0, 1.3, 1.3]] as [THREE.BufferGeometry[], number, number, number, number, number][]) { for (const p of g) at(p, [x, z], yw, 0.02); col.box(x, z, hx, hz, yw, 1); }

  // the ball court behind the house, inside tall blue mesh with a gap at the path
  const NET = 0x2a55b0, HN = 3;
  COURT.forEach((p, i) => {
    const q = COURT[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l, yw = Math.atan2(-dz, dx), m = Math.round(l / 2.75), w = l / m;
    for (let k = 0; k < m; k++) {
      const c: P2 = [p[0] + dx * w * (k + 0.5), p[1] + dz * w * (k + 0.5)];
      solid.push(cyl(0.045, 0.045, HN + 0.1, p[0] + dx * w * k, HN / 2, p[1] + dz * w * k, NET, 6));
      at(box(w, 0.05, 0.05, 0, HN, 0, NET), c, yw);
      if (i === 0 && k === 0) continue;
      const g: THREE.BufferGeometry[] = [box(w, 0.045, 0.045, 0, 0.12, 0, NET)];
      for (let y = 0.6; y < HN; y += 0.48) g.push(box(w, 0.014, 0.014, 0, y, 0, NET));
      for (let j = 1; j < 11; j++) g.push(box(0.014, HN - 0.1, 0.014, -w / 2 + (w * j) / 11, HN / 2 + 0.05, 0, NET));
      for (const h of g) fine.push(h.rotateY(yw).translate(c[0], 0, c[1]));
      col.segment(c[0] - (dx * w) / 2, c[1] - (dz * w) / 2, c[0] + (dx * w) / 2, c[1] + (dz * w) / 2, HN);
    }
  });

  // ---- gates in the green fence
  const FG = 0x1f9440, MESH = 0x1aa08a;
  const leaf = (w: number, brace: number) => {
    const g = [box(w, 1.75, 0.02, w / 2, 1.05, 0, MESH), box(w, 0.07, 0.08, w / 2, 1.95, 0, FG), box(w, 0.07, 0.08, w / 2, 0.16, 0, FG), box(0.07, 1.86, 0.08, 0.035, 1.05, 0, FG), box(0.07, 1.86, 0.08, w - 0.035, 1.05, 0, FG)];
    for (let x = 0.17; x < w; x += 0.17) g.push(box(0.025, 1.75, 0.07, x, 1.05, 0, FG));
    if (brace) g.push(box(Math.hypot(w, 1.75), 0.05, 0.075, 0, 0, 0, FG).rotateZ(brace * Math.atan2(1.75, w)).translate(w / 2, 1.05, 0));
    return g;
  };
  for (const [p, q] of [GARDEN_GATES.wicket, GARDEN_GATES.drive]) for (const e of [p, q]) { solid.push(box(0.12, 2.15, 0.12, e[0], 1.07, e[1], FG)); col.disc(e[0], e[1], 0.08); }
  {
    const [p, q] = GARDEN_GATES.drive, l = Math.hypot(q[0] - p[0], q[1] - p[1]), yw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    for (const g of leaf(l / 2 - 0.08, 1)) at(g, p, yw); for (const g of leaf(l / 2 - 0.08, 1)) at(g, q, yw + Math.PI);
    col.segment(p[0], p[1], q[0], q[1], 2);
    // signs face the drive
    const out: P2 = [-0.7662, -0.6426], face = Math.atan2(out[0], out[1]);
    for (const [t, h, text, bg, fg, wd] of [[0.3, 1.25, 'ДЕТИ', '#e8b71a', '#1d1d1b', 0.6], [0.72, 1.35, 'Проезд не загораживать', '#f2efe9', '#a3231d', 0.7]] as const) {
      const m = sign(text, wd, 0.3, bg, fg); m.position.set(p[0] + (q[0] - p[0]) * t + out[0] * 0.07, h, p[1] + (q[1] - p[1]) * t + out[1] * 0.07); m.rotation.y = face; scene.add(m);
    }
    // a rubber hump before the gate
    for (let i = 0; i < 8; i++) { const c = lane(148.25 + i * 0.5, 9.4); at(box(0.5, 0.05, 0.4, 0, 0.03, 0, i % 2 ? 0xd9a81c : 0x26282a), c, yw); }
  }
  {
    // the wicket stands open, folded into the plot
    const [p, q] = GARDEN_GATES.wicket, open = Math.atan2(-(q[1] - p[1]), q[0] - p[0]) - 1.75;
    for (const g of leaf(1.3, 0)) at(g, p, open);
    col.segment(p[0], p[1], p[0] + Math.cos(open) * 1.3, p[1] - Math.sin(open) * 1.3, 1.9);
    const m = sign('Школа № 1573 · здание № 6', 1.5, 0.34, '#f1f1ec', '#26384a'); m.position.set(q[0] + 0.33 + 0.1, 1.45, q[1] + 1.02 - 0.03); m.rotation.y = Math.atan2(0.9527, -0.304); scene.add(m);
  }
  // school crossing sign on the lawn by the pavement
  {
    const p = lane(98, 12.7), yw = Math.atan2(0.6426, -0.7662);
    for (const g of [cyl(0.035, 0.035, 2.8, 0, 1.4, 0, 0x9aa0a3), box(0.8, 0.8, 0.03, 0, 2.5, 0.05, 0xcfe32a), cyl(0.4, 0.4, 0.02, 0, 0, 0, RED, 3).rotateX(Math.PI / 2).translate(0, 2.45, 0.075), cyl(0.27, 0.27, 0.02, 0, 0, 0, 0xf4f4f2, 3).rotateX(Math.PI / 2).translate(0, 2.45, 0.085), box(0.06, 0.17, 0.02, -0.05, 2.43, 0.1, 0x1d1d1b), box(0.06, 0.14, 0.02, 0.06, 2.42, 0.1, 0x1d1d1b)]) at(g, p, yw);
    col.disc(p[0], p[1], 0.06);
  }
  { const m = sign('Псковская ул., 2 к3', 1.9, 0.36, '#1f3f8f', '#ffffff'), [x, z] = EAST_END.at(1.9, 0.1); m.position.set(x, 6.1, z); m.rotation.y = EAST_END.yaw; scene.add(m); }

  // ---- meshes
  const mat = painted(); mat.side = THREE.DoubleSide;
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  add(merge(solid), mat, true); add(merge(fine), mat, false).layers.set(LAYER.detail);
  add(merge(glass), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.55 }), false);
  const { uv, fract, min, smoothstep, mix, color, texture, positionWorld } = T, noise = (k: number) => texture(noiseTexture(), positionWorld.xz.mul(k));
  for (const [hex, list] of clads) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.4 }), t = fract(uv().div(0.6)), e = min(min(t.x, t.y), min(t.x.oneMinus(), t.y.oneMinus()));
    m.colorNode = mix(color(hex).mul(0.5), color(hex), smoothstep(0.008, 0.03, e));
    add(mergeGeometries(list), m, false);
  }
  const flat = (pts: P2[], y: number, node: unknown) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.96 }); m.colorNode = node as typeof m.colorNode;
    add(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0), m, false);
  };
  flat(PLAY, 0.02, mix(T.vec3(0.4, 0.29, 0.17), T.vec3(0.5, 0.39, 0.25), noise(0.09).g).mul(noise(0.9).r.mul(0.4).add(0.75)));
  flat(COURT, 0.025, color(0x3b6b48).mul(noise(0.6).r.mul(0.4).add(0.8)));
  const line = (a0: number, b0: number, a1: number, b1: number) => { const p = court((a0 + a1) / 2, (b0 + b1) / 2), l = Math.hypot(a1 - a0, b1 - b0); lines.push(box(a1 !== a0 ? l : 0.06, 0.01, a1 !== a0 ? 0.06 : l, 0, 0, 0, 0xe8e8e2).rotateY(-Math.atan2(0.663, 0.748)).translate(p[0], 0.035, p[1])); };
  const lines: THREE.BufferGeometry[] = [];
  line(0.5, 0.5, CW - 0.5, 0.5); line(0.5, CL - 0.5, CW - 0.5, CL - 0.5); line(0.5, CL / 2, CW - 0.5, CL / 2); line(0.5, 0.5, 0.5, CL - 0.5); line(CW - 0.5, 0.5, CW - 0.5, CL - 0.5);
  add(merge(lines), mat, false);
}
