// School 12 к3, set out by hand from street panoramas and aerial photos (used as reference only): a square block around a courtyard, open to the south through an arcade.
import { plantFlowers, type Plant } from './flowers';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { town, inside, type P2 } from './map';
import { masonry } from './textures';
import { T, box, cyl, instanced, merge, paint, painted, place, sign, tiled } from './util';
import { Face } from './places';
import type { Collision } from './collision';
import { LAYER } from './view';
import { equipment, yardBench } from './play';

const PLINTH = 0.9, FH = 3.3, FLOORS = 3, TOP = 1.7, H = PLINTH + FLOORS * FH + TOP, BAY = 2.9, OUT = 0.28, EDGE = 0.45;
const f = (a: P2, b: P2) => new Face(a, b);
const SOUTH = f([-37.8, -100.71], [-82.33, -87.63]), NORTH = f([-98.76, -146.06], [-51.78, -159.87]), WEST = f([-95.73, -92.96], [-107.24, -132.13]), EAST = f([-38.71, -151.17], [-26.51, -109.65]);
const YARD_W = f([-88.39, -133.41], [-78.79, -100.7]), YARD_S = f([-78.79, -100.7], [-46.62, -110.16]), YARD_E = f([-46.62, -110.16], [-56.22, -142.86]), YARD_N = f([-56.22, -142.86], [-88.39, -133.41]);
/** The arcade runs from the fourth to the thirteenth of the south front's sixteen bays. */
const BAYS = 16, STEP = (SOUTH.L - 2 * EDGE) / BAYS, A0 = EDGE + 3 * STEP, A1 = EDGE + 13 * STEP, DEPTH = 11.54, HEAD = 3.6;
const SHEDS: [P2, number, number, number][] = [[[-72, -167], 8.6, 5, 3], [[-84, -160.8], 4.6, 2.6, 1.9]];
const PITCH: P2[] = [[-140.3, -102.58], [-94.43, -65.76], [-113.98, -41.41], [-159.84, -78.24]];

const courtyard: P2[] = [[-88.39, -133.41], [-78.79, -100.7], [-46.62, -110.16], [-56.22, -142.86]];
export const SCHOOL_GROUND = {
  walks: [courtyard, SOUTH.quad(A0, A1, -DEPTH - 0.5, 0.5), SOUTH.quad(-1, SOUTH.L + 1, 0.2, 8.6), WEST.quad(-6, WEST.L + 2, 1.4, 4.8), NORTH.quad(-2, NORTH.L + 2, 0.5, 4.8), EAST.quad(-6, EAST.L + 2, 1.6, 4.6),
    [[-107.5, -131], [-113.4, -132.9], [-107.6, -148.4], [-98.5, -152], [-97, -147]], [[-112.6, -141], [-110.6, -145.4], [-116.6, -150.2], [-118.6, -146]]] as P2[][],
  noTrees: [NORTH.quad(-6, NORTH.L + 6, 0, 6), WEST.quad(-8, WEST.L + 8, 0, 6), EAST.quad(-8, EAST.L + 8, 0, 6), SOUTH.quad(-4, SOUTH.L + 4, 0, 25), [[-121, -156], [-114, -159], [-104, -141], [-113, -137]], ...SHEDS.map(([[x, z]]) => [[x - 7, z - 5], [x + 7, z - 5], [x + 7, z + 5], [x - 7, z + 5]] as P2[])] as P2[][],
};

/** Width of the openings in the fence. */
const GATE = 2.5;
/** The fence as it was before the gates were cut into it. */
const FENCE_RING: P2[] = [];
/** Where the paths go through the fence: the middle, the direction of the fence and the number of its side. The fence ends at the posts. */
const SCHOOL_GATES: { at: P2; dx: number; dz: number; side: number }[] = [];
{
  // the path to the northern corner ran along the fence; it turns to go straight through
  const path = town.roads.find((r) => r.kind === 'footway' && r.pts.some((p) => p[0] === -103.47 && p[1] === -150.28))!, i = path.pts.findIndex((p) => p[0] === -103.47);
  path.pts.splice(i + 1, 0, [-44, -172.5], [-38.9, -173.7], [-38, -175.8], [-37, -177.4]);
  const n = town.barriers.findIndex((b) => b.style === 'school' && inside(-67, -122, b.pts)), fence = town.barriers[n], runs: P2[][] = [[fence.pts[0]]];
  FENCE_RING.push(...fence.pts);
  for (let side = 0; side + 1 < fence.pts.length; side++) {
    const a = fence.pts[side], b = fence.pts[side + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, cuts: number[] = [];
    for (const r of town.roads) if (r.kind === 'footway') for (let k = 0; k + 1 < r.pts.length; k++) {
      const p = r.pts[k], q = r.pts[k + 1], vx = q[0] - p[0], vz = q[1] - p[1], det = dx * -vz + dz * vx;
      if (Math.abs(det) < 1e-6) continue;
      const t = ((p[0] - a[0]) * -vz + (p[1] - a[1]) * vx) / det, u = (dx * (p[1] - a[1]) - dz * (p[0] - a[0])) / det;
      if (t > 2 && t < L - 2 && u >= 0 && u <= 1 && !cuts.some((c) => Math.abs(c - t) < 5)) cuts.push(t);
    }
    for (const t of cuts.sort((p, q) => p - q)) {
      const on = (s: number): P2 => [a[0] + dx * s, a[1] + dz * s];
      SCHOOL_GATES.push({ at: on(t), dx, dz, side }); runs[runs.length - 1].push(on(t - GATE / 2)); runs.push([on(t + GATE / 2)]);
    }
    runs[runs.length - 1].push(b);
  }
  town.barriers.splice(n, 1, ...runs.map((pts) => ({ ...fence, pts })));
}

/** A concrete panel one bay wide: a flat rim and slopes falling to an opening of iw x ih whose middle is at height iy. */
function panelGeo(h: number, iw: number, ih: number, iy: number) {
  const w = BAY - 0.03, y1 = h - 0.015, y0 = 0.015, rim = 0.14, pos: number[] = [];
  const O = [[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]], M = [[-w / 2 + rim, y0 + rim], [w / 2 - rim, y0 + rim], [w / 2 - rim, y1 - rim], [-w / 2 + rim, y1 - rim]];
  const I = [[-iw / 2, iy - ih / 2], [iw / 2, iy - ih / 2], [iw / 2, iy + ih / 2], [-iw / 2, iy + ih / 2]];
  for (const [P, zp, Q, zq] of [[O, OUT, M, OUT], [M, OUT, I, 0.05]] as const) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = [...P[i], zp], b = [...P[j], zp], c = [...Q[j], zq], d = [...Q[i], zq];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return paint(g, 0xffffff);
}
const WIN = [2.05, 2.05, 1.72] as const, SMALL = [2.1, 0.78, 0.86] as const;

export function buildSchool(scene: THREE.Scene, col: Collision) {
  const solid: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], tiles: THREE.BufferGeometry[] = [], tilesPale: THREE.BufferGeometry[] = [];
  const panels: THREE.Matrix4[] = [], tints: THREE.Color[] = [], tops: THREE.Matrix4[] = [], topTints: THREE.Color[] = [], windows: THREE.Matrix4[] = [], stairs: THREE.Matrix4[] = [];
  const put = (w: Face, g: THREE.BufferGeometry, s: number, o = 0, list = solid) => { const [x, z] = w.at(s, o); list.push(g.rotateY(w.yaw).translate(x, 0, z)); };
  const slab = (w: Face, wd: number, h: number, d: number, s: number, y: number, o: number, c: number) => put(w, box(wd, h, d, 0, y, 0, c), s, o);
  const wall = (w: Face, s: number, o: number, wd: number, d: number, h: number) => { const [x, z] = w.at(s, o); col.box(x, z, wd / 2, d / 2, w.yaw, h); };
  const line = (w: Face, s0: number, o0: number, s1: number, o1: number, h: number) => { const a = w.at(s0, o0), b = w.at(s1, o1); col.segment(a[0], a[1], b[0], b[1], h); };
  const tile = (w: Face, wd: number, h: number, s: number, y: number, o: number, list = tiles) => {
    const g = new THREE.PlaneGeometry(wd, h).translate(0, y, 0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wd, uv.getY(i) * h);
    put(w, g, s, o, list);
  };
  const text = (w: Face, t: string, wd: number, h: number, bg: string, fg: string, s: number, y: number, o: number) => {
    const m = sign(t, wd, h, bg, fg), [x, z] = w.at(s, o);
    m.userData.board.matt = true;
    m.position.set(x, y, z); m.rotation.y = w.yaw; scene.add(m);
  };
  const door = (w: Face, s: number, y: number, wd: number, h: number, c: number, o = 0.3) => { slab(w, wd + 0.2, h + 0.1, 0.08, s, y + (h + 0.1) / 2, o - 0.04, 0xb9bdbf); slab(w, wd, h, 0.08, s, y + h / 2, o, c); slab(w, 0.05, 0.4, 0.07, s + wd * 0.32, y + 1.05, o + 0.05, 0xc9ccce); };
  const rail = (w: Face, s0: number, o0: number, y0: number, s1: number, o1: number, y1: number, c = 0x2f3336) => {
    const a = w.at(s0, o0), b = w.at(s1, o1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.22)), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (const h of [0.12, 1]) solid.push(box(Math.hypot(l, y1 - y0), 0.05, 0.05, 0, 0, 0, c).rotateZ(Math.atan2(y1 - y0, l)).rotateY(yaw).translate((a[0] + b[0]) / 2, (y0 + y1) / 2 + h, (a[1] + b[1]) / 2));
    for (let i = 0; i <= n; i++) { const t = i / n; solid.push(box(0.025, 0.95, 0.025, a[0] + (b[0] - a[0]) * t, y0 + (y1 - y0) * t + 0.52, a[1] + (b[1] - a[1]) * t, c)); }
  };
  /** Steps going out from the wall, or along it when `along` is +1 or -1. */
  const steps = (w: Face, s: number, wd: number, top: number, o: number, along = 0) => {
    const n = Math.round(top / 0.16);
    for (let i = 0; i < n; i++) { const h = top - (i * top) / n; along ? slab(w, 0.32, h, wd, s + along * (0.16 + i * 0.32), h / 2, o, 0x9a9b98) : slab(w, wd, h, 0.32, s, h / 2, o + 0.16 + i * 0.32, 0x9a9b98); }
    return n * 0.32;
  };

  // ---- walls. Letters per bay from the left: W window, T tiled blank, G stair glazing, . nothing here
  const WHITE = 0xf1f1ec, GREY = 0xd2d0c8, BLUE = 0x55a2dd, PALE = 0xa9cfee;
  const facade = (w: Face, rows: string[], tint: (bay: number, floor: number) => number, pale = false, edge = EDGE) => {
    const n = rows[0].length, bw = (w.L - 2 * edge) / n, c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const s = edge + bw * (k + 0.5), [x, z] = w.at(s);
      for (let fl = 0; fl < FLOORS; fl++) {
        const ch = rows[fl][k], y = PLINTH + fl * FH;
        if (ch === '.') continue;
        slab(w, bw, FH, 0.06, s, y + FH / 2, -0.04, 0x77756f);
        if (ch === 'G') { stairs.push(place(x, y, z, w.yaw, bw / BAY, 1, 1)); continue; }
        panels.push(place(x, y, z, w.yaw, bw / BAY, 1, 1)); tints.push(c.setHex(tint(k, fl)).clone());
        if (ch === 'W') windows.push(place(x, y + WIN[2], z, w.yaw, bw / BAY, 1, 1)); else tile(w, (WIN[0] * bw) / BAY, WIN[1], s, y + WIN[2], 0.055);
      }
      tops.push(place(x, H - TOP, z, w.yaw, bw / BAY, 1, 1)); topTints.push(c.setHex(pale ? WHITE : tint(k, 9)).clone());
      tile(w, (SMALL[0] * bw) / BAY, SMALL[1], s, H - TOP + SMALL[2], 0.055, pale ? tilesPale : tiles);
    }
    slab(w, w.L + 0.6, 0.12, 0.5, w.L / 2, H + 0.05, 0.1, 0xa7abad); slab(w, w.L, TOP, 0.06, w.L / 2, H - TOP / 2, -0.04, 0x77756f);
    if (edge) for (const s of [edge / 2 - OUT / 2, w.L - edge / 2 + OUT / 2]) { slab(w, edge + OUT - 0.02, H - PLINTH, OUT - 0.02, s, (H + PLINTH) / 2, OUT / 2 - 0.01, 0x86b3ba); tile(w, edge + OUT, H - PLINTH, s, (H + PLINTH) / 2, OUT + 0.005, pale ? tilesPale : tiles); }
  };
  const plinth = (w: Face, s0: number, s1: number, c = 0x55534f) => slab(w, s1 - s0, PLINTH, 0.24, (s0 + s1) / 2, PLINTH / 2, 0.06, c);
  const aged = () => GREY, white = () => WHITE, W = (n: number) => 'W'.repeat(n);

  const blue: Record<string, number> = { '0,0': BLUE, '1,0': BLUE, '13,0': PALE, '15,0': BLUE, '3,1': PALE, '8,1': PALE, '11,1': PALE, '13,1': PALE, '14,1': PALE, '1,2': BLUE, '4,2': PALE, '5,2': PALE, '10,2': BLUE, '12,2': BLUE, '15,2': BLUE };
  facade(SOUTH, ['WWW..........WWW', W(16), W(16)], (k, fl) => blue[`${k},${fl}`] ?? WHITE, true);
  facade(NORTH, ['.' + W(14) + '..', 'T' + W(15) + 'T', W(17)].map((r) => r.slice(0, 17)), aged);
  facade(WEST, [W(14), W(14), W(14)], aged); facade(EAST, [W(15), W(15), W(15)], () => 0xe4e3dd);
  const blanks: [P2, P2, string][] = [
    [[-107.24, -132.13], [-95.67, -135.53], 'GTTT'], [[-95.67, -135.53], [-98.76, -146.06], 'TTTT'], [[-51.78, -159.87], [-48.39, -148.33], 'TTTT'], [[-48.39, -148.33], [-38.71, -151.17], 'TTG'],
    [[-26.51, -109.65], [-39.32, -105.89], 'GTTT'], [[-39.32, -105.89], [-37.8, -100.71], 'TT'], [[-82.33, -87.63], [-84.84, -96.16], 'TTT'], [[-84.84, -96.16], [-95.73, -92.96], 'TTTG'],
  ];
  const corners = blanks.map(([a, b, r]) => { const w = f(a, b); facade(w, [r, r, r], aged); plinth(w, 0, w.L); return w; });
  facade(YARD_W, ['WGGGGGGGGGGW', 'WGGGGGGGGGGW', 'WGGGGGGGGGGW'], white, false, 0); facade(YARD_E, [W(12), W(12), W(12)], white, false, 0);
  facade(YARD_N, [W(11), W(11), W(11)], (k, fl) => ((k * 5 + fl * 3) % 7 === 0 ? PALE : WHITE), false, 0);
  // the courtyard side of the arcade: the passage lies between these two points of its wall
  const q0 = 2.93, q1 = q0 + (A1 - A0);
  facade(YARD_S, ['...........', W(11), W(11)], white, false, 0);
  for (const [s0, s1] of [[0, q0], [q1, YARD_S.L]]) { slab(YARD_S, s1 - s0, PLINTH + FH, 0.3, (s0 + s1) / 2, (PLINTH + FH) / 2, 0, WHITE); }
  slab(YARD_S, YARD_S.L, PLINTH + FH - HEAD, 0.36, YARD_S.L / 2, (PLINTH + FH + HEAD) / 2, 0.1, PALE);
  for (const w of [WEST, EAST, NORTH, YARD_W, YARD_E, YARD_N]) plinth(w, 0, w.L);
  plinth(SOUTH, 0, A0 - 0.2, 0x7b7a76); plinth(SOUTH, A1 + 0.2, SOUTH.L, 0x7b7a76);

  // ---- the arcade
  const mid = (A0 + A1) / 2, wide = A1 - A0, POST = 0x4b98d6, BARS = 0x2c57a0, gate = 3;
  slab(SOUTH, wide + 0.5, PLINTH + FH - HEAD, 0.36, mid, (PLINTH + FH + HEAD) / 2, 0.12, PALE);
  slab(SOUTH, wide, 0.2, DEPTH, mid, PLINTH + FH - 0.1, -DEPTH / 2, 0xdfe4e6);
  for (const s of [A0, A1]) { slab(SOUTH, 0.3, PLINTH + FH, DEPTH, s, (PLINTH + FH) / 2, -DEPTH / 2, 0xe8ecee); slab(SOUTH, 0.36, 1.3, DEPTH - 0.4, s, 0.65, -DEPTH / 2, 0x7fb4dd); }
  for (let i = 0; i <= 5; i++) {
    const s = A0 + (wide * i) / 5;
    for (const o of [0.05, -DEPTH]) { slab(SOUTH, 0.45, HEAD, 0.5, s, HEAD / 2, o, POST); if (i && i < 5) wall(SOUTH, s, o, 0.45, 0.5, 3); }
    if (i && i < 5) { slab(SOUTH, 0.4, HEAD + 0.4, 0.4, s, (HEAD + 0.4) / 2, -DEPTH / 2, 0xe8ecee); wall(SOUTH, s, -DEPTH / 2, 0.4, 0.4, 3); }
    if (i === 5) break;
    const s0 = s + 0.22, s1 = s + wide / 5 - 0.22;
    const grille = (a: number, b: number) => { for (let x = a; x <= b + 0.01; x += 0.17) slab(SOUTH, 0.035, HEAD - 0.1, 0.035, x, HEAD / 2, 0, BARS); for (const y of [0.15, 1.7, 3.4]) slab(SOUTH, b - a, 0.06, 0.05, (a + b) / 2, y, 0, BARS); line(SOUTH, a, 0, b, 0, 3); };
    // the fourth opening has its gate folded back into the passage
    if (i === gate) {
      grille(s0, s0 + 1.1); grille(s1 - 1.1, s1);
      for (const x of [s0 + 1.1, s1 - 1.1]) { for (let o = 0; o < 1.5; o += 0.17) slab(SOUTH, 0.035, 2.5, 0.035, x, 1.35, -o, BARS); for (const y of [0.15, 1.35, 2.55]) slab(SOUTH, 0.05, 0.06, 1.5, x, y, -0.75, BARS); line(SOUTH, x, 0, x, -1.5, 3); }
      for (let x = s0 + 1.1; x < s1 - 1.05; x += 0.17) slab(SOUTH, 0.035, HEAD - 2.65, 0.035, x, (HEAD + 2.65) / 2, 0, BARS);
      slab(SOUTH, s1 - s0, 0.06, 0.05, (s0 + s1) / 2, 2.65, 0, BARS);
    } else grille(s0, s1);
  }

  // ---- solid outline, open where the arcade is
  const edge = (w: Face, s0 = 0, s1 = w.L) => line(w, s0, 0.1, s1, 0.1, H);
  for (const w of [NORTH, WEST, EAST, YARD_W, YARD_E, YARD_N, ...corners]) edge(w);
  edge(SOUTH, 0, A0); edge(SOUTH, A1); edge(YARD_S, 0, q0); edge(YARD_S, q1);
  for (const s of [A0, A1]) line(SOUTH, s, 0, s, -DEPTH, H);

  // ---- northern porches: a railed platform at each end of the front
  const nb = (NORTH.L - 2 * EDGE) / 17, at = (k: number) => EDGE + nb * (k + 0.5), P = PLINTH - 0.05;
  for (const [ks, along] of [[[0, 1, 2], 1], [[16, 15, 14], -1]] as const) {
    const sa = Math.min(at(ks[0]), at(ks[2])) - nb / 2, sb = Math.max(at(ks[0]), at(ks[2])) + nb / 2, end = along > 0 ? sb : sa;
    slab(NORTH, sb - sa, P, 1.9, (sa + sb) / 2, P / 2, 1.1, 0x8d8c88);
    const run = steps(NORTH, end, 1.7, P, 1.1, along);
    rail(NORTH, sa + 0.05, 2, P, sb - 0.05, 2, P); rail(NORTH, end, 2, P, end + along * run, 2, 0);
    wall(NORTH, (sa + sb) / 2 + (along * run) / 2, 1.1, sb - sa + run, 1.9, P);
  }
  const blankDoor = (k: number, d: () => void) => { const s = at(k); slab(NORTH, nb - 0.02, FH, 0.26, s, PLINTH + FH / 2, 0.13, GREY); d(); };
  blankDoor(0, () => { door(NORTH, at(0) - 0.55, P, 0.95, 2.15, 0x3a4044); window0(NORTH, at(0) + 0.65, P + 1.6, 0.9, 1.6); });
  blankDoor(15, () => { door(NORTH, at(15), P, 1, 2.1, 0x7d868c); });
  blankDoor(16, () => { door(NORTH, at(16) + 0.1, P, 1.7, 2.3, 0x3a4044); });
  function window0(w: Face, s: number, y: number, wd: number, h: number, o = 0.3) { slab(w, wd + 0.12, h + 0.12, 0.05, s, y, o - 0.01, 0xf0f0ee); put(w, box(wd, h, 0.03, 0, y, 0, 0x53626d), s, o + 0.02, glass); if (wd > 1.1) for (let i = 1; i < Math.round(wd / 0.8); i++) slab(w, 0.06, h, 0.04, s - wd / 2 + (wd * i) / Math.round(wd / 0.8), y, o + 0.03, 0xf0f0ee); }
  // concrete porch at the southern end of the west front, over the plinth
  { const s = WEST.L - 4; slab(WEST, 5, 1.3, 2.4, s, 0.65, 1.4, 0xa5a39c); const run = steps(WEST, s - 2.5, 1.8, 1.25, 1.4, -1); rail(WEST, s - 2.4, 2.5, 1.3, s + 2.4, 2.5, 1.3); rail(WEST, s + 2.4, 2.5, 1.3, s + 2.4, 0.4, 1.3); wall(WEST, s - run / 2, 1.4, 5 + run, 2.4, 1.3); }

  // ---- courtyard: glazed lobby in front of the north wing, a porch in the west, a blue awning in the corner
  {
    const Y = YARD_N, s0 = 16.5, L = 12, s = s0 + L / 2, D = 4.6, white1 = 0xf4f4f1;
    slab(Y, L, 3, D, s, 1.5, D / 2, white1); slab(Y, L + 0.05, 0.4, D + 0.05, s, 0.2, D / 2, 0x7b7a76);
    const roof = new THREE.Shape([new THREE.Vector2(-L / 2 - 0.4, 0), new THREE.Vector2(L / 2 + 0.4, 0), new THREE.Vector2(0, 1.35)]);
    put(Y, paint(new THREE.ExtrudeGeometry(roof, { depth: D + 0.4, bevelEnabled: false }).translate(0, 3, 0), 0xe9ebea), s);
    slab(Y, L + 0.9, 0.14, 0.1, s, 3.02, D + 0.45, BLUE);
    for (const k of [-4.2, -2.4, 2.4, 4.2]) window0(Y, s + k, 1.65, 1.2, 1.3, D + 0.02);
    door(Y, s, 0.12, 1.9, 2.3, 0x47545d, D + 0.04); slab(Y, 3, 0.12, 1.3, s, 0.06, D + 0.65, 0x9a9b98);
    line(Y, s0, D, s0 + L, D, 3); line(Y, s0, 0, s0, D, 3); line(Y, s0 + L, 0, s0 + L, D, 3);
    text(Y, 'ШКОЛА № 1573', 3.4, 0.45, '#f4f4f1', '#2c57a0', s, 2.72, D + 0.04);
    // canopy over the second door, near the western corner
    const c = 9; slab(Y, 6.4, 0.16, 4.6, c, 3, 2.4, 0xeceeed); for (const k of [-3, 3]) { slab(Y, 0.12, 2.95, 0.12, c + k, 1.47, 4.5, 0x8e9499); wall(Y, c + k, 4.5, 0.15, 0.15, 3); }
    slab(Y, 2.6, P, 1.7, c, P / 2, 0.95, 0x8d8c88); slab(Y, 2.6, 2.7, 0.2, c, P + 1.35, 0.22, white1); door(Y, c, P, 1.7, 2.3, 0x47545d, 0.36); const run = steps(Y, c, 2.6, P, 1.8); wall(Y, c, 0.9 + run / 2, 2.6, 1.8 + run, P);
    const E = YARD_E, e = 5.6;
    slab(E, 8.4, 0.1, 3.6, e, 2.8, 2.4, 0x3f86cc); for (const k of [-4, 0, 4]) { slab(E, 0.1, 2.75, 0.1, e + k, 1.37, 4, 0x2c57a0); wall(E, e + k, 4, 0.12, 0.12, 3); }
    for (const [w, t] of [[YARD_W, 13], [E, 14], [E, 22]] as const) { slab(w, 2, 0.08, 0.42, t, 0.46, 1.4, 0x9a6a3a); for (const k of [-0.8, 0.8]) slab(w, 0.08, 0.44, 0.38, t + k, 0.22, 1.4, 0x3a3e41); wall(w, t, 1.4, 2, 0.42, 0.5); }
    // entrance from the west wing
    const V = YARD_W, v = 9; slab(V, 3.4, 0.16, 2, v, 3.1, 1.1, 0xeceeed); for (const k of [-1.5, 1.5]) { slab(V, 0.12, 3, 0.12, v + k, 1.5, 1.95, 0x8e9499); wall(V, v + k, 1.95, 0.15, 0.15, 3); }
    slab(V, 2.4, PLINTH + 2.6, 0.24, v, (PLINTH + 2.6) / 2, 0.3, white1); door(V, v, 0.12, 1.7, 2.3, 0x47545d, 0.46);
  }

  // ---- in front: flower beds, benches, address plate
  const flowers: Plant[] = [], bed = (w: Face, s0: number, s1: number, o0: number, o1: number, cs: number[], kerb = true) => {
    const soil = kerb ? 0.16 : 0.09, rim = kerb ? 0.24 : 0.13;
    slab(w, s1 - s0, soil, o1 - o0, (s0 + s1) / 2, soil / 2, (o0 + o1) / 2, 0x3a2e20);
    if (kerb) for (const o of [o0, o1]) slab(w, s1 - s0 + 0.1, 0.2, 0.1, (s0 + s1) / 2, 0.1, o, 0xb4b3ae);
    for (let s = s0 + 0.2; s < s1 - 0.15; s += 0.17) for (let o = o0 + rim; o < o1 - rim + 0.05; o += 0.16) { const j = Math.sin(s * 91.7 + o * 47.3) * 43758.5, t = j - Math.floor(j); const [x, z] = w.at(s + (t - 0.5) * 0.12, o + (((t * 7.3) % 1) - 0.5) * 0.1); flowers.push({ x, y: soil, z, color: cs[(t * cs.length) | 0] }); }
  };
  bed(SOUTH, 0.5, 13, 2.6, 4.2, [0xee6a08, 0xf2b40c, 0xcf3f06]); wall(SOUTH, 6.75, 3.4, 12.5, 1.6, 0.25);
  for (const [s0, s1] of [[14, 20.5], [25.5, SOUTH.L + 2]]) bed(SOUTH, s0, s1, 8.9, 9.8, [0xf4c010, 0xf7d232], false);
  const seat = yardBench([0x9a6a3a, 0x8f6235, 0xa57341], 0x3a3e41, false), seats: THREE.Matrix4[] = [];
  for (const s of [18, 24, 36, 42]) { const [x, z] = SOUTH.at(s, 7.62); seats.push(place(x, 0, z, SOUTH.yaw + Math.PI)); wall(SOUTH, s, 7.65, 1.9, 0.5, 0.9); }
  scene.add(instanced(seat, equipment(), seats));
  text(SOUTH, 'Псковская ул., 12 к3', 2.4, 0.42, '#14408c', '#ffffff', 1.9, PLINTH + FH + 0.05, OUT + 0.05);
  text(NORTH, 'Псковская ул., 12 к3', 2.4, 0.42, '#14408c', '#ffffff', 8, PLINTH + FH, OUT + 0.05);

  // ---- sheds behind the school
  for (const [[x, z], w, d, h] of SHEDS) {
    const y = NORTH.yaw, g = [box(w, h, d, 0, h / 2, 0, 0x1a6a4c), box(w + 0.4, 0.16, d + 0.4, 0, h + 0.08, 0, 0x5a564f), box(2.2, h - 0.5, 0.06, w * 0.15, (h - 0.5) / 2, -d / 2 - 0.02, 0x15583f), box(0.04, h - 0.5, 0.08, w * 0.15, (h - 0.5) / 2, -d / 2 - 0.02, 0x0d3a2a)];
    for (const p of g) solid.push(p.rotateY(y).translate(x, 0, z));
    col.box(x, z, w / 2, d / 2, y, h);
  }

  // ---- sports ground: high mesh fence on posts, and markings
  const net = 0x2d5a45, lines: THREE.BufferGeometry[] = [];
  const stretch: P2[] = [[-139.6, -109.6], [-86.8, -67], [-87.4, -57], [-105.4, -34.6], [-110, -35.4], [-168.2, -80.4], [-167, -87.4], [-149.2, -109.4]];
  stretch.forEach((a, i) => {
    const b = stretch[(i + 1) % stretch.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4.5)), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (let k = 0; k < n; k++) {
      const p = (t: number): P2 => [a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n], c = p(k + 0.5), s0 = p(k), s1 = p(k + 1);
      solid.push(cyl(0.05, 0.05, 3.8, s0[0], 1.9, s0[1], net));
      // way in from the school
      if (i === 1 && k === 1) { solid.push(box(L / n, 0.05, 0.05, 0, 3.75, 0, net).rotateY(yaw).translate(c[0], 0, c[1])); continue; }
      for (const y of [0.1, 3.75]) solid.push(box(L / n, 0.045, 0.045, 0, y, 0, net).rotateY(yaw).translate(c[0], 0, c[1]));
      for (let y = 0.55; y < 3.6; y += 0.45) solid.push(box(L / n, 0.014, 0.014, 0, y, 0, net).rotateY(yaw).translate(c[0], 0, c[1]));
      for (let q = 1; q < 9; q++) { const m = p(k + q / 9); solid.push(box(0.014, 3.65, 0.014, m[0], 1.92, m[1], net)); }
      col.segment(s0[0], s0[1], s1[0], s1[1], 3.7);
    }
  });
  {
    const [a, b, , d] = PITCH, L = Math.hypot(b[0] - a[0], b[1] - a[1]), D = Math.hypot(d[0] - a[0], d[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const cx = (PITCH[0][0] + PITCH[2][0]) / 2, cz = (PITCH[0][1] + PITCH[2][1]) / 2;
    const bar = (u: number, v: number, w: number, h: number) => lines.push(box(w, 0.012, h, u, 0.045, v, 0xe8ebe6).rotateY(yaw).translate(cx, 0, cz));
    const X = L / 2 - 1.6, Z = D / 2 - 1.2;
    for (const s of [-1, 1]) { bar(0, s * Z, 2 * X, 0.12); bar(s * X, 0, 0.12, 2 * Z); bar(s * (X - 6), 0, 0.12, 12); for (const q of [-6, 6]) bar(s * (X - 3), q, 6, 0.12); }
    bar(0, 0, 0.12, 2 * Z);
    lines.push(paint(new THREE.RingGeometry(3.94, 4.06, 48).rotateX(-Math.PI / 2).translate(cx, 0.051, cz), 0xe8ebe6));
  }

  // ---- gates where the paths go through the fence, and a hedge of small thujas inside it
  const ring = FENCE_RING, GOLD = 0xd09a1e, thujas: THREE.Matrix4[] = [], gates: P2[] = SCHOOL_GATES.map((q) => q.at);
  for (const { at: [x, z], dx, dz, side } of SCHOOL_GATES) {
    const yaw = Math.atan2(-dz, dx), W = GATE / 2, leaf = W - 0.09, parts = [box(GATE + 0.12, 0.1, 0.1, 0, 2.35, 0, GOLD)];
    for (const q of [-1, 1]) {
      parts.push(box(0.12, 2.4, 0.12, q * W, 1.2, 0, GOLD));
      // two leaves folded back into the grounds, on either side of the path
      const wing = [0.2, 1.8].map((y) => box(leaf, 0.05, 0.05, leaf / 2, y, 0, GOLD)); for (let j = 0; j <= 8; j++) wing.push(box(j % 8 ? 0.025 : 0.05, 1.7, j % 8 ? 0.025 : 0.05, (leaf * j) / 8, 1, 0, GOLD));
      wing.push(box(0.03, 0.14, 0.12, leaf - 0.05, 1.05, 0, 0x2f3336));
      const turn = -Math.PI / 2 + q * 0.16; for (const g of wing) parts.push(g.rotateY(turn).translate(q * (W - 0.02), 0, 0.08));
      const X = q * W, Z = leaf, wx = (u: number, v: number): P2 => [x + dx * u - dz * v, z + dz * u + dx * v], a = wx(X, 0.1), b = wx(X + q * 0.18, Z);
      col.disc(...wx(X, 0), 0.08); col.segment(a[0], a[1], b[0], b[1], 1.8);
    }
    // a plate behind the sign, or its letters would show through from the grounds
    if (side === ring.length - 2) parts.push(box(2.2, 0.5, 0.02, -2.9, 1.35, -0.07, 0xb9bdbc));
    for (const g of parts) solid.push(g.rotateY(yaw).translate(x, 0, z));
    // the name of the school on the fence beside the gate facing house 2 к2
    if (side === ring.length - 2) { const s = sign('Школа № 1573 · здание № 2', 2.2, 0.5, '#f1f1ec', '#26384a', true); s.position.set(x - dx * 2.9 + dz * 0.09, 1.35, z - dz * 2.9 - dx * 0.09); s.rotation.y = yaw + Math.PI; scene.add(s); }
  }
  {
    const n = ring.length, a = ring[n - 2], b = ring[n - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    // inwards from the fence is towards the building
    const inX = -dz * Math.sign(-dz * (-67 - a[0]) + dx * (-122 - a[1])), inZ = dx * Math.sign(-dz * (-67 - a[0]) + dx * (-122 - a[1]));
    for (let s = 6; s < L - 14; s += 2.2) { const x = a[0] + dx * s + inX * 1.1, z = a[1] + dz * s + inZ * 1.1; if (gates.some((g) => Math.hypot(g[0] - x, g[1] - z) < 4)) continue; const k = 0.8 + ((s * 7.3) % 1) * 0.35; thujas.push(place(x, 0, z, s, k, k * 1.1, k)); }
  }
  // a dense column of upright sprays, darker inside
  const thuja = (() => {
    const pos: number[] = [], cols: number[] = [], dark = new THREE.Color(0x22381c), light = new THREE.Color(0x4a7434), c = new THREE.Color();
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 420; i++) {
      const y = 0.05 + r() * 1.6, R = 0.4 * Math.sqrt(Math.max(0, 1 - ((y - 0.45) / 1.35) ** 2)) * (0.62 + r() * 0.42), a = r() * Math.PI * 2, t = a + (r() - 0.5) * 1.6;
      const x = Math.cos(a) * R, z = Math.sin(a) * R, h = 0.2 + r() * 0.14, w = 0.055 + r() * 0.03, lean = 0.05;
      pos.push(x - Math.sin(t) * w, y, z + Math.cos(t) * w, x + Math.sin(t) * w, y, z - Math.cos(t) * w, x + Math.cos(a) * lean, y + h, z + Math.sin(a) * lean);
      const k = c.lerpColors(dark, light, Math.min(1, R / 0.4) * (0.35 + r() * 0.65)); for (let q = 0; q < 3; q++) cols.push(k.r, k.g, k.b);
    }
    const g = new THREE.BufferGeometry(), n: number[] = [];
    // normals point away from the stem, so the column is shaded as one soft shape
    for (let i = 0; i < pos.length; i += 3) { const l = Math.hypot(pos[i], pos[i + 2]) || 1; n.push((pos[i] / l) * 0.9, 0.43, (pos[i + 2] / l) * 0.9); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return merge([g, cyl(0.2, 0.26, 1.2, 0, 0.65, 0, 0x22381c)]);
  })(), leafMat = painted(); leafMat.side = THREE.DoubleSide;

  // ---- meshes
  const mat = masonry(), glassMat = painted(0.06, 0.55);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  add(merge(solid), mat, true); add(merge(glass), glassMat, false);
  plantFlowers(scene, flowers); add(merge(lines), mat, false);
  const tileMat = (hex: number) => tiled(hex, 0.2, 1.35, 0.03, 0.09, 0.45);
  add(mergeGeometries(tiles), tileMat(0x6fa3ae), false); add(mergeGeometries(tilesPale), tileMat(0xa3c6c8), false);
  scene.add(instanced(panelGeo(FH, ...WIN), mat, panels, true, tints), instanced(panelGeo(TOP, ...SMALL), mat, tops, true, topTints), instanced(thuja, leafMat, thujas));
  const FR = 0xf2f2ef, [ww, wh] = WIN;
  const frame = merge([box(ww, 0.08, 0.08, 0, wh / 2 - 0.04, 0.08, FR), box(ww, 0.08, 0.08, 0, -wh / 2 + 0.04, 0.08, FR), box(0.07, wh, 0.08, -ww / 2 + 0.035, 0, 0.08, FR), box(0.07, wh, 0.08, ww / 2 - 0.035, 0, 0.08, FR), box(ww, 0.06, 0.08, 0, wh * 0.2, 0.08, FR), box(0.06, wh, 0.08, -ww / 6, 0, 0.08, FR), box(0.06, wh, 0.08, ww / 6, 0, 0.08, FR), box(ww + 0.05, 0.03, 0.2, 0, -wh / 2, 0.14, 0x9da1a3)]);
  const { hash, instanceIndex, mix, step, vec3, float, positionGeometry, abs } = T, pane = new THREE.MeshStandardNodeMaterial({ roughness: 0.06 });
  // classroom windows: plain, white blinds or the turquoise curtains seen from the street
  const h1 = hash(instanceIndex), drawn = step(0.5, h1).mul(step(0.14, abs(positionGeometry.x).mul(0.4).add(hash(instanceIndex.add(77)).mul(0.3))));
  pane.colorNode = mix(vec3(0.17, 0.21, 0.25), mix(vec3(0.6, 0.6, 0.56), vec3(0.16, 0.45, 0.46), step(0.8, h1)), drawn.mul(0.8));
  pane.metalnessNode = mix(float(0.6), float(0.1), drawn);
  const frames = instanced(frame, mat, windows, false), panes = instanced(new THREE.PlaneGeometry(ww, wh).translate(0, 0, 0.06), pane, windows, false);
  // stair glazing: three tall lights and a transom per storey, set back between the panels
  const G = 0x9aa3a6, w = BAY;
  const lights = merge([...[-0.5, -1 / 6, 1 / 6, 0.5].map((k) => box(0.09, FH, 0.12, k * (w - 0.09), FH / 2, 0.08, G)), ...[0.05, 0.95, FH - 0.05].map((y) => box(w, 0.1, 0.1, 0, y, 0.08, G))]);
  const bays = instanced(lights, mat, stairs, false), bayGlass = instanced(paint(new THREE.PlaneGeometry(w, FH).translate(0, FH / 2, 0.05), 0x4b5f66), painted(0.05, 0.6), stairs, false);
  for (const m of [frames, panes]) m.layers.set(LAYER.detail);
  scene.add(frames, panes, bays, bayGlass);
}
