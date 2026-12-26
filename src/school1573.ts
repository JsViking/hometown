// School 1573 (Псковская, 11), after street panoramas (used as reference only): blue-green frames, the forecourt with its stair and flags, the clock, the hall with its slits, the truss on the gym, an open corner with round windows.
import { mirrors } from './around';
import * as THREE from 'three/webgpu';
import { classrooms } from './buildings';
import type { Collision } from './collision';
import { letters } from './letters';
import { SCHOOL_11, SCHOOL_GYM, type P2 } from './map';
import { Face } from './places';
import { shopGlass } from './rooms';
import { masonry } from './textures';
import { box, cyl, instanced, merge, paint, painted, place, sign } from './util';

type G = THREE.BufferGeometry;
type V3 = [number, number, number];
const WALL = 0xd9d2c2, TEAL = 0x5c949c, PALE = 0xe2dccd, BELT = 0xc97a55, GREY = 0x85827c, STEEL = 0xb4c8d4, H = 13.1, HALL = 14.5, GYM = 10.3, PANE = 0x6f8b98;
const flat = (g: G) => (g.index ? g.toNonIndexed() : g);
function rod(a: V3, b: V3, r: number, c: number, seg = 7) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  return cyl(r, r, l, 0, l / 2, 0, c, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
}

export function buildSchool1573(scene: THREE.Scene, col: Collision) {
  const solid: G[] = [], fine: G[] = [], glass: G[] = [], lobby: G[] = [], o = SCHOOL_11, f = (i: number) => new Face(o[i], o[(i + 1) % o.length]);
  const M = (q: Face, s = 0, y = 0, d = 0) => { const [x, z] = q.at(s, d); return place(x, y, z, q.yaw); };
  const put = (q: Face, g: G, list = solid) => { list.push(flat(g).applyMatrix4(M(q))); };
  const block = (q: Face, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, c: number, list = solid) => put(q, box(s1 - s0, y1 - y0, d1 - d0, (s0 + s1) / 2, (y0 + y1) / 2, (d0 + d1) / 2, c), list);
  const line = (q: Face, a: P2, b: P2, h: number) => { const p = q.at(...a), r = q.at(...b); col.segment(p[0], p[1], r[0], r[1], h); };
  /** A window or a wall of glass in blue-green bars: n panes across, rows at the heights given as shares. */
  const glazed = (q: Face, s0: number, s1: number, y0: number, y1: number, n: number, rows: number[] = [], d = 0.02, list = glass) => {
    block(q, s0, s1, y0, y1, d, d + 0.03, PANE, list);
    for (const r of [0, 1, ...rows]) { const y = y0 + (y1 - y0) * r; block(q, s0 - 0.05, s1 + 0.05, y - 0.04, y + 0.04, d, d + 0.1, TEAL, fine); }
    for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; block(q, s - 0.04, s + 0.04, y0, y1, d, d + 0.1, TEAL, fine); }
  };

  // ------------------------------------------------ frames and sills of the ordinary windows
  const kinds = new Map<string, THREE.Matrix4[]>();
  for (const { m, w } of classrooms) (kinds.get(w.toFixed(1)) ?? kinds.set(w.toFixed(1), []).get(w.toFixed(1))!).push(m);
  for (const [k, ms] of kinds) {
    const w = +k, h = 1.95, n = Math.max(1, Math.round(w / 0.9)), g: G[] = [box(w + 0.2, 0.05, 0.2, 0, -h / 2 - 0.06, 0.1, 0xc9cdcb)];
    for (const y of [-h / 2, h / 2, h * 0.2]) g.push(box(w + 0.1, 0.085, 0.09, 0, y, 0.075, TEAL)); for (let i = 0; i <= n; i++) g.push(box(0.085, h, 0.09, -w / 2 + (w * i) / n, 0, 0.075, TEAL));
    scene.add(instanced(merge(g), painted(0.45), ms));
  }

  // ------------------------------------------------ belts, the edge of the roof
  const hall = [5, 6, 7, 8, 9, 10], edges: [Face, number][] = o.map((_, i) => [f(i), hall.includes(i) ? HALL : H] as [Face, number]).filter((_, i) => i !== 2 && i !== 3 && i !== 4);
  for (const [q, h] of edges) { if (q.L < 0.3) continue; block(q, -0.1, q.L + 0.1, h - 0.04, h + 0.12, -0.25, 0.1, 0x6d6f6c); block(q, 0, q.L, 4.1, 4.24, 0, 0.035, BELT, fine); }
  const gym = SCHOOL_GYM.map((p, i) => new Face(p, SCHOOL_GYM[(i + 1) % 4]));
  for (const q of gym) block(q, -0.1, q.L + 0.1, GYM - 0.04, GYM + 0.12, -0.25, 0.1, 0x6d6f6c);

  // ------------------------------------------------ the gym: a truss of pipes along the edge, small windows under it
  for (const [i, q] of [[0, gym[0]], [1, gym[1]]] as const) {
    const n = Math.round(q.L / 3), w = q.L / n, D = 0.75, a = GYM - 0.9, b = GYM + 0.25;
    for (let k = 0; k <= n; k++) { const s = w * k; put(q, rod([s, a - 0.5, D], [s, b + 0.75, D], 0.045, STEEL), fine); for (const y of [a, b]) put(q, rod([s, y, 0], [s, y, D], 0.03, STEEL), fine); if (k < n) { put(q, rod([s, a, D], [s + w / 2, b, D], 0.028, STEEL), fine); put(q, rod([s + w / 2, b, D], [s + w, a, D], 0.028, STEEL), fine); } }
    for (const y of [a, (a + b) / 2, b]) put(q, rod([0, y, D], [q.L, y, D], 0.035, STEEL), fine);
    block(q, 0, q.L, 4.1, 4.24, 0, 0.035, BELT, fine);
    if (!i) { glazed(q, q.L - 1.7, q.L - 0.6, 1.4, 7.4, 1, [0.25, 0.5, 0.75]); continue; }
    for (let k = 1; k < 9; k++) glazed(q, (q.L * k) / 9 - 0.42, (q.L * k) / 9 + 0.42, 6.9, 7.75, 1); for (const s of [1, q.L - 2.1]) glazed(q, s, s + 1.1, 1.4, 7.4, 1, [0.25, 0.5, 0.75]);
    block(q, 13.6, 15.4, 0.15, 2.45, 0, 0.09, 0x6b7f86, fine); block(q, 14.49, 14.51, 0.15, 2.45, 0.09, 0.1, 0x3f4c51, fine); block(q, 13.2, 15.8, 0, 0.15, 0, 1.3, 0x9b9c99); block(q, 13.1, 15.9, 2.75, 2.87, 0, 1.3, GREY);
  }

  // ------------------------------------------------ the hall: a band of windows at its foot, slits with red tiles above, the number
  const slant = f(10), end = f(9);
  glazed(slant, 1.2, slant.L - 0.3, 1.0, 3.55, Math.round(slant.L / 1.25), [0.68], 0.02, lobby); glazed(end, 0.3, end.L - 2, 1.0, 3.55, Math.round(end.L / 1.25), [0.68], 0.02, lobby);
  letters(scene, '1573', 1.35, 0x2f8d95, M(slant, slant.L * 0.3, 9.1, 0.02), { thick: 0.14, font: '900', family: '"Arial Black", Arial, sans-serif' });
  for (const [q, from, n] of [[slant, slant.L * 0.62, 4], [end, end.L * 0.42, 4]] as const) for (let k = 0; k < n; k++) { const s = from + k * 1.55; block(q, s - 0.11, s + 0.11, 5.4, 10.8, 0, 0.04, 0x6fa9b4, fine); block(q, s - 0.16, s + 0.16, 11.7, 12.02, 0, 0.05, 0xb0603f, fine); }
  glazed(end, end.L - 1.5, end.L - 0.5, 4.6, 12, 1, [0.2, 0.4, 0.6, 0.8]);

  // ------------------------------------------------ the forecourt: the entrance in its depth
  {
    const q = f(11), L = q.L, FLOOR = 0.9, DEEP = 4.6, RUN = 0.36, foot = DEEP + RUN * 5, a = 1.5, b = L - 1.8;
    glazed(q, 0.7, L - 0.5, FLOOR + 0.03, 3.9, 9, [0.74], 0.03, lobby);
    for (const s of [4.15, 6.85]) { block(q, s, s + 1.8, FLOOR, FLOOR + 2.15, 0.1, 0.16, 0xe4e6e4, fine); block(q, s + 0.1, s + 0.84, FLOOR + 0.2, FLOOR + 2.05, 0.16, 0.175, 0x50636c, fine); block(q, s + 0.96, s + 1.7, FLOOR + 0.2, FLOOR + 2.05, 0.16, 0.175, 0x50636c, fine); for (const e of [0.79, 0.99]) put(q, rod([s + e, FLOOR + 0.85, 0.22], [s + e, FLOOR + 1.3, 0.22], 0.014, 0x2b2f31), fine); }
    // a rounded balcony over the doors
    const N = 18, arc = (r: number) => Array.from({ length: N + 1 }, (_, i): [number, number] => { const t = (i / N) * Math.PI; return [7.3 - Math.cos(t) * 4, Math.sin(t) * r]; });
    const slab = new THREE.Shape(arc(2.3).map(([s, d]) => new THREE.Vector2(s, -d))); put(q, paint(new THREE.ExtrudeGeometry(slab, { depth: 0.42, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 4.05, 0), PALE));
    const edge = arc(2.2); for (let i = 0; i < N; i++) { const [s, d] = edge[i], [t, e] = edge[i + 1]; for (const y of [4.75, 5, 5.3]) put(q, rod([s, y, d], [t, y, e], 0.02, STEEL), fine); put(q, rod([s, 4.45, d], [s, 5.3, d], 0.018, STEEL), fine); }
    glazed(q, 1.2, L - 0.8, 5.0, 7.1, 8, [0.72]); block(q, 0, L, 7.75, 8.1, 0, 0.45, PALE);
    // a lean-to of glass between the storeys
    { const s0 = 0.4, s1 = L - 0.4, l = Math.hypot(1.5, 1.1), t = Math.atan2(1.1, 1.5); glass.push(flat(box(s1 - s0, l, 0.04, 0, 0, 0, PANE).rotateX(-t).translate((s0 + s1) / 2, 8.9, 0.6)).applyMatrix4(M(q))); for (let i = 0; i <= 11; i++) put(q, box(0.06, l, 0.1, 0, 0, 0, TEAL).rotateX(-t).translate(s0 + ((s1 - s0) * i) / 11, 8.9, 0.62), fine); for (const [y, d] of [[8.16, 1.14], [8.9, 0.62], [9.64, 0.08]]) block(q, s0, s1, y - 0.04, y + 0.04, d, d + 0.08, TEAL, fine); }
    { const m = sign('ШКОЛА № 1573', 1.7, 0.42, '#1f3f86', '#ffffff'); m.applyMatrix4(M(q, 7.3, 4.27, 2.34)); scene.add(m); }
    // landing, six steps, three rails, grey walls with flower beds on both sides
    block(q, 0, L, 0, FLOOR, 0, DEEP, 0xa29f98); for (let i = 1; i < 6; i++) block(q, a, b, 0, FLOOR - i * 0.15, DEEP + (i - 1) * RUN, DEEP + i * RUN, i % 2 ? 0xaeaaa2 : 0xa5a199);
    col.floor(q.at(0, DEEP / 2), q.at(L, DEEP / 2), DEEP / 2, FLOOR); col.floor(q.at((a + b) / 2, foot + 0.12), q.at((a + b) / 2, DEEP), (b - a) / 2, 0, FLOOR);
    for (const s of [a + 0.1, (a + b) / 2, b - 0.1]) { for (const h of [0.55, 0.95]) { put(q, rod([s, FLOOR + h, DEEP - 0.6], [s, FLOOR + h, DEEP], 0.024, 0xd3d8d9), fine); put(q, rod([s, FLOOR + h, DEEP], [s, h, foot], 0.024, 0xd3d8d9), fine); } for (const [d, y] of [[DEEP - 0.55, FLOOR], [DEEP, FLOOR], [foot, 0]]) put(q, rod([s, y, d], [s, y + 0.95, d], 0.022, 0xd3d8d9), fine); line(q, [s, DEEP - 0.6], [s, foot], 1.8); }
    for (const [s0, s1, d1] of [[0.05, a, foot + 2.6], [b, L + 0.9, foot + 0.6]]) { block(q, s0, s1, 0, 1.15, DEEP, d1, GREY); block(q, s0 - 0.04, s1 + 0.05, 1.15, 1.24, DEEP - 0.02, d1 + 0.05, 0xa9a69f); block(q, s0 + 0.2, s1 - 0.2, 1.24, 1.26, DEEP + 0.2, d1 - 0.2, 0x4b3b2a); line(q, [s0, DEEP], [s1, DEEP], 2.1); line(q, [s0, d1], [s1, d1], 2.1); line(q, [s0, DEEP], [s0, d1], 2.1); line(q, [s1, DEEP], [s1, d1], 2.1);
      for (let i = 0; i < 70; i++) { const r = (k: number) => { const t = Math.sin(i * 12.9898 + k * 78.233 + s0) * 43758.5453; return t - Math.floor(t); }, x = s0 + 0.3 + r(1) * (s1 - s0 - 0.6), z = DEEP + 0.3 + r(2) * (d1 - DEEP - 0.6), h = 0.18 + r(3) * 0.2; put(q, paint(new THREE.SphereGeometry(1, 6, 4).scale(0.13, h * 0.5, 0.13).translate(x, 1.25 + h * 0.4, z), 0x3f6b31), fine); put(q, paint(new THREE.SphereGeometry(0.05, 6, 4).translate(x + 0.04, 1.27 + h * 0.85, z), [0xd94a3a, 0xe8b820, 0xf0ece6, 0xc9508e][i % 4]), fine); } }
    // three flagpoles
    [[0xe8e8e6, 0x2f55a4, 0xc2362e], [0xe8e8e6, 0x2f55a4, 0xc2362e], [0xb3262b, 0xb3262b, 0xb3262b]].forEach((c, i) => { const d = foot + 3.4 + i * 1.5, s = 1.1; put(q, cyl(0.035, 0.055, 7.6, s, 3.8, d, 0xeceeed, 10), fine); put(q, paint(new THREE.SphereGeometry(0.07, 10, 7).translate(s, 7.65, d), 0xd9b23a), fine); for (let k = 0; k < 3; k++) for (let j = 0; j < 8; j++) put(q, box(0.17, 0.3, 0.015, 0, 0, 0, c[k]).rotateY(-Math.cos(j * 0.9 + i) * 0.38).translate(s + 0.12 + j * 0.155, 7.3 - k * 0.3 - j * 0.02, d + Math.sin(j * 0.9 + i) * 0.07), fine); const [x, z] = q.at(s, d); col.disc(x, z, 0.07); });
    // tubs of flowers along the fence, none on the ways in from the gates
    for (let i = 0; i < 6; i++) { const s = 0.5 + i * 2.5, d = 24.4 + s * 0.02; if (i === 1 || i === 2 || i === 5) continue; put(q, box(1, 0.5, 0.55, s, 0.27, d, 0xd39a1e)); put(q, box(0.9, 0.02, 0.45, s, 0.53, d, 0x4b3b2a)); for (let k = 0; k < 9; k++) put(q, paint(new THREE.SphereGeometry(0.11, 6, 5).translate(s - 0.38 + k * 0.095, 0.6 + (k % 3) * 0.05, d + ((k * 5) % 3) * 0.12 - 0.12), k % 2 ? 0x3f6b31 : [0xd94a3a, 0xf0ece6, 0xc9508e][k % 3]), fine); const [x, z] = q.at(s, d); col.box(x, z, 0.5, 0.28, q.yaw, 0.6); }
  }
  // the wall beside it: square windows set in shallow frames, a strip of glass by the corner
  {
    const q = f(12); for (let i = 0; i < 3; i++) { const s = 5.2 + i * 4.3; for (const k of [-0.95, 0.95]) { block(q, s + k - 0.03, s + k + 0.03, 6.2, 8.1, 0, 0.03, 0xb9b2a2, fine); block(q, s - 0.95, s + 0.95, 7.15 + k - 0.03, 7.15 + k + 0.03, 0, 0.03, 0xb9b2a2, fine); } glazed(q, s - 0.4, s + 0.4, 6.75, 7.55, 1); }
    for (const y of [5.6, 8.6]) glazed(q, q.L - 1.6, q.L - 0.7, y, y + 0.8, 1); glazed(q, q.L - 0.45, q.L - 0.02, 4.4, 9.6, 1, [0.25, 0.5, 0.75]);
  }
  // ------------------------------------------------ the clock on the blank wall by the gate
  {
    const q = f(13), s = q.L * 0.62, y = 7.9, disc = (r: number, d: number, c: number) => put(q, cyl(r, r, 0.05, 0, 0, 0, c, 40).rotateX(Math.PI / 2).translate(s, y, d), fine), ray = (a: number, r0: number, r1: number, w: number, d: number, c: number) => put(q, box(w, r1 - r0, 0.03, 0, (r0 + r1) / 2, 0, c).rotateZ(-a).translate(s, y, d), fine);
    for (let i = 0; i < 4; i++) { const t = new THREE.Shape(), a0 = i * (Math.PI / 2) + 0.13, a1 = (i + 1) * (Math.PI / 2) - 0.13; t.absarc(0, 0, 1.62, a0, a1, false); t.absarc(0, 0, 1.2, a1, a0, true); put(q, paint(new THREE.ExtrudeGeometry(t, { depth: 0.1, bevelEnabled: false, curveSegments: 14 }).translate(s, y, 0.02), 0xeae7dc), fine); }
    for (const r of [1.66, 1.16]) put(q, paint(new THREE.TorusGeometry(r, 0.035, 6, 56).translate(s, y, 0.08), 0x4a7f86), fine);
    for (let i = 0; i < 16; i++) ray((i * Math.PI) / 8 + 0.196, 1.66, 1.8, 0.05, 0.05, 0x6b4a3c); for (let i = 0; i < 4; i++) ray((i * Math.PI) / 2, 1.1, 1.95, 0.05, 0.1, 0x6b4a3c);
    disc(0.98, 0.05, 0x2f7f95); disc(0.9, 0.06, 0x3a8fa6); for (let i = 0; i < 12; i++) ray((i * Math.PI) / 6, 0.7, 0.86, i % 3 ? 0.035 : 0.07, 0.09, 0xf0efe8);
    ray(1.72, -0.12, 0.74, 0.045, 0.12, 0xf4f3ee); ray(2.35, -0.1, 0.5, 0.065, 0.11, 0xf4f3ee); disc(0.06, 0.12, 0xc9553a);
    for (let k = 0; k < 4; k++) { const m = q.L * 0.3 + k * 4; glazed(q, m, m + 2.6, 1.5, 3.6, 3, [0.7]); }
  }

  // ------------------------------------------------ the tall frame with the glass of the stairs
  {
    const P = f(15), s = P.L / 2, d = 2.6, T = H + 1.4;
    block(P, -0.3, P.L + 0.3, H - 1.4, T, 0, d, WALL); block(P, -0.4, P.L + 0.4, T, T + 0.12, -0.3, d + 0.1, 0x6d6f6c);
    for (const x of [0.25, P.L - 0.25]) { block(P, x - 0.35, x + 0.35, 0, H - 1.4, d - 0.7, d, WALL); const [X, Z] = P.at(x, d - 0.35); col.box(X, Z, 0.35, 0.35, P.yaw, 3); }
    glazed(P, s - 2.2, s + 2.2, 2.7, 11.4, 4, [0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87], 0.05); block(P, s - 1.15, s + 1.15, 0.3, 2.62, 0.03, 0.1, TEAL, fine); block(P, s - 1, s - 0.04, 0.45, 2.5, 0.1, 0.12, 0x4d626b, fine); block(P, s + 0.04, s + 1, 0.45, 2.5, 0.1, 0.12, 0x4d626b, fine);
    block(P, s - 3, s + 3, 0, 0.3, 0, d, 0x9b9c99); block(P, s - 3, s + 3, 0, 0.15, d, d + 0.35, 0x9b9c99); col.floor(P.at(s, 0), P.at(s, d), 3, 0.3); col.floor(P.at(s, d), P.at(s, d + 0.35), 3, 0.15);
  }

  // ------------------------------------------------ the southern end: small windows on the round part, a slit, an open corner on one pier
  {
    const q = f(18), r = f(20); for (const y of [2.5, 6.4, 10.1]) for (let i = 0; i < 3; i++) glazed(r, r.L * (0.24 + i * 0.27) - 0.4, r.L * (0.24 + i * 0.27) + 0.4, y, y + 0.85, 1); glazed(q, 1, 1.85, 3.9, 10.6, 1, [0.33, 0.66]);
    const [cx, cz] = q.at(q.L - 2, -2), [px, pz] = q.at(q.L - 0.25, -0.25), h = H - 1.7;
    solid.push(flat(cyl(1.7, 1.7, h, cx, h / 2, cz, WALL, 40)));
    for (let k = 0; k < 3; k++) { const y = 0.7 + k * 3.7 + 2.03; glass.push(flat(cyl(1.73, 1.73, 1.95, cx, y, cz, PANE, 40))); for (const e of [-0.98, 0.35, 0.98]) fine.push(flat(cyl(1.78, 1.78, 0.09, cx, y + e, cz, TEAL, 40))); for (let i = 0; i < 24; i++) { const t = (i / 24) * Math.PI * 2; fine.push(flat(box(0.07, 1.95, 0.07, cx + Math.cos(t) * 1.75, y, cz + Math.sin(t) * 1.75, TEAL))); } }
    solid.push(flat(box(0.5, H, 0.5, 0, H / 2, 0, WALL).applyMatrix4(place(px, 0, pz, q.yaw)))); block(q, q.L - 2.02, q.L, h, H, -2.02, 0, WALL); block(q, q.L - 2, q.L, 0, 0.7, -2, 0, GREY); col.box(px, pz, 0.25, 0.25, q.yaw, 3);
  }
  // the roof: a glass pyramid over the wing, lanterns along the northern arm, vents
  {
    const p = new THREE.ConeGeometry(2.1, 1.7, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), at = place(-138, H + 0.95, -461, 0.25); glass.push(paint(p, PANE).applyMatrix4(at));
    for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2 + Math.PI / 4; fine.push(flat(rod([Math.cos(t) * 2.1, -0.85, Math.sin(t) * 2.1], [0, 0.87, 0], 0.05, 0xdfe5e6).applyMatrix4(at))); } solid.push(flat(box(3.3, 0.35, 3.3, 0, -0.95, 0, GREY).applyMatrix4(at)));
    for (let i = 0; i < 12; i++) { const m = place(-196 + i * 3.1, H, -484.6 - i * 0.8, 0.254); solid.push(flat(box(1.5, 0.5, 1.5, 0, 0.2, 0, 0xc9cbc8).applyMatrix4(m))); glass.push(flat(box(1.3, 0.12, 1.3, 0, 0.5, 0, PANE).applyMatrix4(m))); }
    for (const [x, z, h] of [[-191, -452, 1.2], [-187, -438, 0.9], [-164, -443, 1.3], [-157, -462, 1], [-136, -446, 1.1]]) solid.push(flat(box(1.1, h, 0.8, x, H + h / 2 - 0.1, z, 0xb7b2a6)), flat(box(1.3, 0.08, 1, x, H + h - 0.06, z, 0x6d6f6c)));
  }
  // strips of glass over the stairs on the south side
  { const q = f(26); for (const s of [q.L * 0.27, q.L * 0.73]) glazed(q, s - 1.15, s + 1.15, 1.1, 11.4, 3, [1, 2, 3, 4, 5, 6, 7].map((i) => i / 8), 0.16); }

  // ------------------------------------------------ the gate: an open red wicket, boards for notices, a lantern
  {
    const G0 = new Face([-112.49, -441.34], [-143.53, -548.92]), at = (z: number) => (z + 548.92) / (G0.u[1]), s = at(-490.6), RED = 0xb8342c; // s runs along the fence
    for (const e of [-1.35, 1.35]) { put(G0, box(0.12, 2.25, 0.12, s + e, 1.12, 0, 0x1f5f52), fine); const [x, z] = G0.at(s + e, 0); col.disc(x, z, 0.08); }
    const leaf: G[] = [...[0.12, 0.75, 1.2, 2.0].map((y) => box(1.2, 0.05, 0.04, 0.6, y, 0, RED)), ...[0.02, 1.2].map((x) => box(0.05, 1.95, 0.05, x, 1.05, 0, RED)), ...Array.from({ length: 8 }, (_, i) => box(0.02, 1.85, 0.02, 0.14 + i * 0.135, 1.05, 0, RED))]; put(G0, merge(leaf).rotateY(Math.PI / 2 + 0.25).translate(s - 1.3, 0, 0), fine);
    put(G0, box(2.8, 0.09, 0.09, s, 2.28, 0, 0x1f5f52), fine);
    for (const [k, e] of [[0, -2.5], [1, -3.75]]) { put(G0, box(1.18, 0.95, 0.06, s + e, 1.45, 0.09, 0x27407c), fine); put(G0, box(1.06, 0.83, 0.02, s + e, 1.45, 0.125, 0xe3e4de), fine); for (let i = 0; i < 6; i++) put(G0, box(0.26, 0.33, 0.004, s + e - 0.34 + (i % 3) * 0.34, 1.65 - ((i / 3) | 0) * 0.39, 0.138, [0xf4f3ec, 0x8fc0d2, 0xe9c65a, 0xf4f3ec, 0xf4f3ec, 0xb9d7a6][(i + k * 2) % 6]), fine); }
    const m = sign('Школа № 1573 · корпус № 1', 1.5, 0.3, '#f1f1ec', '#26384a'); m.applyMatrix4(M(G0, s + 2.6, 1.6, 0.09)); scene.add(m);
  }

  const add = (g: G[], m: THREE.Material, cast = true) => { const mesh = new THREE.Mesh(merge(g), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  add(solid, masonry(2, THREE.DoubleSide)); add(fine, painted(0.5, 0.05, THREE.DoubleSide)); add(glass, mirrors(new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.65 }), 2.2), false); add(lobby, shopGlass('office', 0.9), false);
}
