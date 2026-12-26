// The shop at the foot of 9 к1, after street panoramas (used as reference only): a porch behind arches in its corner, a stair between two lions, a terrace of ledge stone with metal palms, a chemist's at the other end.
import * as THREE from 'three/webgpu';
import type { Collision } from './collision';
import { Halls, type Hall } from './halls';
import { letters } from './letters';
import { SHOP_NW, SHOP_SE, SHOP_SW, type Face } from './places';
import { masonry } from './textures';
import { box, cyl, instanced, merge, paint, painted, place, sign } from './util';

type G = THREE.BufferGeometry;
type V3 = [number, number, number];
const SAND = 0xc9a880, JOINT = 0x8d7350, RUST = 0x8a5a34, YELLOW = 0xb8962c, WHITE = 0xe8e9e6, STONES = [0xa57a56, 0x94705a, 0xb3936e, 0x86654f, 0xb89c79, 0x9c7f62, 0x7d6757];
const H = 4.6, FLOOR = 1.2, PORTAL = 5.75, SPRING = 3.72, CUT = 14.4, IN = 3.2, L = SHOP_SW.L;
const flat = (g: G) => (g.index ? g.toNonIndexed() : g);
const v = (p: V3) => new THREE.Vector3(...p);
function bar(a: V3, b: V3, r: number, c: number, seg = 7) {
  const d = v(b).sub(v(a)), l = d.length();
  return cyl(r, r, l, 0, l / 2, 0, c, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
}
/** A square beam between two points in a plane of constant z. */
const beam = (a: V3, b: V3, t: number, c: number) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dz), l = Math.hypot(h, dy); return box(l, t, t, 0, 0, 0, c).rotateZ(Math.atan2(dy, h)).rotateY(Math.atan2(-dz, dx)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const ball = (x: number, y: number, z: number, a: number, b: number, d: number, c: number, seg = 14) => paint(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)).scale(a, b, d).translate(x, y, z), c);

/** A lion of artificial stone that lies looking along +z. */
function lion() {
  const C = 0xc99a62, D = 0xb58750, g: G[] = [box(0.62, 0.08, 1.5, 0, 0.04, 0, D)];
  g.push(ball(0, 0.36, -0.12, 0.25, 0.25, 0.6, C), ball(0, 0.42, 0.3, 0.26, 0.31, 0.28, C));
  for (const s of [-1, 1]) {
    g.push(ball(s * 0.2, 0.3, -0.47, 0.15, 0.23, 0.28, C), ball(s * 0.24, 0.13, -0.28, 0.08, 0.07, 0.24, C), ball(s * 0.19, 0.28, 0.32, 0.1, 0.2, 0.14, C));
    g.push(bar([s * 0.18, 0.15, 0.3], [s * 0.17, 0.13, 0.66], 0.066, C, 10), ball(s * 0.17, 0.125, 0.68, 0.08, 0.06, 0.1, C, 10));
    for (const t of [-0.035, 0, 0.035]) g.push(ball(s * 0.17 + t, 0.11, 0.765, 0.018, 0.035, 0.02, D, 6));
    g.push(ball(s * 0.12, 0.91, 0.36, 0.045, 0.055, 0.03, C, 8), ball(s * 0.063, 0.79, 0.565, 0.024, 0.018, 0.02, 0x5c3f22, 8), ball(s * 0.045, 0.69, 0.62, 0.05, 0.04, 0.05, C, 8));
  }
  g.push(ball(0, 0.75, 0.42, 0.145, 0.165, 0.17, C), ball(0, 0.73, 0.57, 0.05, 0.09, 0.085, C), ball(0, 0.735, 0.655, 0.036, 0.024, 0.02, 0x7a5230, 8), ball(0, 0.63, 0.57, 0.055, 0.035, 0.07, C, 8));
  // locks of the mane, ring behind ring
  for (let k = 0; k < 5; k++) { const n = 15 - k, r = 0.19 + k * 0.03, z = 0.45 - k * 0.075, y = 0.75 - k * 0.055; for (let i = 0; i < n; i++) { const a = ((i + (k % 2) / 2) / n) * Math.PI * 2; g.push(ball(Math.cos(a) * r, y + Math.sin(a) * r * 1.1, z, 0.05, 0.075, 0.06, (i + k) % 3 ? C : D, 6)); } }
  g.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v([0.05, 0.3, -0.7]), v([0.28, 0.13, -0.7]), v([0.33, 0.12, -0.35]), v([0.31, 0.13, -0.05])]), 14, 0.025, 6), C), ball(0.31, 0.14, 0, 0.045, 0.045, 0.08, D, 8));
  return merge(g.map(flat));
}
/** A palm of metal: a ringed trunk, feathered leaves and a few nuts. */
function palm() {
  const g: G[] = [], TRUNK = 0x3a4038, LEAF = 0x1d5a45, TOP = 3.7;
  for (let i = 0; i < 24; i++) g.push(cyl(0.085 - i * 0.0012, 0.105 - i * 0.0012, TOP / 24, 0, (TOP * (i + 0.5)) / 24, 0, i % 2 ? TRUNK : 0x454c42, 10));
  g.push(box(0.42, 0.03, 0.42, 0, 0.015, 0, 0x55595a));
  const pos: number[] = [];
  for (let k = 0; k < 13; k++) {
    const turn = (k / 13) * Math.PI * 2 + (k % 2) * 0.12, rise = 0.55 + (k % 3) * 0.28, long = 1.75 + (k % 2) * 0.2, at = (t: number) => { const r = long * t; return new THREE.Vector3(Math.cos(turn) * r, TOP + rise * Math.sin(t * 2.3) - t * t * 0.55, Math.sin(turn) * r); };
    g.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(at)), 12, 0.013, 5), LEAF));
    const across = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
    for (let i = 2; i < 24; i++) for (const s of [-1, 1]) { const t = i / 24, a = at(t), b = at(Math.min(1, t + 0.035)), l = 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)), tip = a.clone().addScaledVector(across, s * l).add(at(Math.min(1, t + 0.1)).sub(a)); tip.y -= l * 0.35; pos.push(...a.toArray(), ...b.toArray(), ...tip.toArray()); }
  }
  const leaves = new THREE.BufferGeometry(); leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); leaves.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); leaves.computeVertexNormals();
  for (let i = 0; i < 5; i++) g.push(ball(Math.cos(i * 1.26) * 0.15, TOP - 0.1 - (i % 2) * 0.07, Math.sin(i * 1.26) * 0.15, 0.085, 0.1, 0.085, 0x2f8a3e, 10));
  return merge([...g.map(flat), paint(leaves, LEAF)]);
}
/** A wall in its own plane with arches cut through it. */
function arcade(w: number, h: number, y0: number, holes: [number, number, number, number][], thick: number) {
  const s = new THREE.Shape([[0, y0], [w, y0], [w, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [a, b, spring, top] of holes) { const m = (a + b) / 2, p = new THREE.Path(); p.moveTo(a, y0); p.lineTo(b, y0); p.lineTo(b, spring); p.bezierCurveTo(b, spring + (top - spring) * 0.62, m + (b - a) * 0.24, top - 0.12, m, top); p.bezierCurveTo(m - (b - a) * 0.24, top - 0.12, a, spring + (top - spring) * 0.62, a, spring); p.lineTo(a, y0); s.holes.push(p); }
  return paint(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -thick), SAND);
}

export function buildVkusVill(scene: THREE.Scene, col: Collision) {
  const solid: G[] = [], fine: G[] = [], halls = new Halls(), S = SHOP_SW, E = SHOP_SE, N = SHOP_NW;
  const M = (f: Face, s = 0, y = 0, o = 0) => { const [x, z] = f.at(s, o); return place(x, y, z, f.yaw); };
  const put = (f: Face, g: G, list = solid) => { list.push(flat(g).applyMatrix4(M(f))); };
  const block = (f: Face, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, c: number, list = solid) => put(f, box(s1 - s0, y1 - y0, o1 - o0, (s0 + s1) / 2, (y0 + y1) / 2, (o0 + o1) / 2, c), list);
  const line = (f: Face, a: [number, number], b: [number, number], h: number) => { const p = f.at(...a), q = f.at(...b); col.segment(p[0], p[1], q[0], q[1], h); };
  const floor = (f: Face, s0: number, s1: number, o0: number, o1: number, ya: number, yb = ya) => col.floor(f.at(s0, (o0 + o1) / 2), f.at(s1, (o0 + o1) / 2), (o1 - o0) / 2, ya, yb);
  const glazed = (f: Face, s0: number, s1: number, y0: number, y1: number, n: number, o: number, frame: number, hall: Hall, transom = 0) => {
    halls.pane(f, s0, s1, y0, y1, o + 0.015, hall);
    for (const y of transom ? [y0, y1, y0 + (y1 - y0) * transom] : [y0, y1]) block(f, s0 - 0.04, s1 + 0.04, y - 0.035, y + 0.035, o, o + 0.075, frame, fine);
    for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; block(f, s - 0.035, s + 0.035, y0, y1, o, o + 0.075, frame, fine); }
  };
  const shop: Hall = { kind: 'grocery', s0: 7.6, s1: 14.4, floor: FLOOR, high: 2.9, deep: 4.6 }, front: Hall = { kind: 'greens', s0: 3.6, s1: 21.4, floor: FLOOR, high: 2.9, deep: 4.6 }, drugs: Hall = { kind: 'pharmacy', s0: 0, s1: 7.4, floor: 0.75, high: 2.9 };

  // ------------------------------------------------ the corner with arches: a taller block on piers
  const arches: [number, number, number, number][] = [[0.9, 2.5, 2.75, 3.4], [3.6, 7.6, 2.5, 3.5]];
  put(S, arcade(L - CUT, SPRING, 0, arches, 0.35).translate(CUT, 0, 0)); put(E, arcade(IN, SPRING, 0, [[0.62, 2.5, 2.6, 3.4]], 0.35));
  block(S, CUT, L, SPRING, PORTAL, -IN, 0, SAND); block(S, CUT + 0.36, L - 0.36, SPRING - 0.06, SPRING, -IN, -0.36, 0xd8cbb2); // and the ceiling of the porch
  block(S, CUT - 0.06, L + 0.06, PORTAL, PORTAL + 0.07, -IN - 0.06, 0.06, 0x8c7a5c, fine); block(S, CUT - 0.03, L + 0.03, SPRING + 0.13, SPRING + 0.21, 0, 0.035, 0xd9bd8d, fine); block(E, -0.03, IN, SPRING + 0.13, SPRING + 0.21, 0, 0.035, 0xd9bd8d, fine);
  for (let y = SPRING + 0.52; y < PORTAL; y += 0.52) { block(S, CUT, L, y, y + 0.012, 0, 0.004, JOINT, fine); block(E, 0, IN, y, y + 0.012, 0, 0.004, JOINT, fine); }
  for (let s = CUT + 0.9; s < L; s += 0.9) block(S, s, s + 0.012, SPRING + 0.21, PORTAL, 0, 0.004, JOINT, fine); for (let s = 0.8; s < IN; s += 0.8) block(E, s, s + 0.012, SPRING + 0.21, PORTAL, 0, 0.004, JOINT, fine);
  for (const [a, b] of [[CUT, CUT + 0.9], [CUT + 2.5, CUT + 3.6], [CUT + 7.6, L]]) { line(S, [a, 0], [b, 0], 4); line(S, [a, -0.35], [b, -0.35], 4); line(S, [a, 0], [a, -0.35], 4); line(S, [b, 0], [b, -0.35], 4); }
  for (const [a, b] of [[0, 0.62], [2.5, IN]]) { line(E, [a, 0], [b, 0], 4); line(E, [a, -0.35], [b, -0.35], 4); }
  // floodlights on arms above the name
  for (const s of [CUT + 1.6, CUT + 4.5, CUT + 7.4]) { put(S, bar([s, PORTAL, -0.1], [s, PORTAL + 0.45, 0.5], 0.018, 0x2d3032), fine); put(S, box(0.24, 0.16, 0.12, 0, 0, 0, 0x2a2c2e).rotateX(0.7).translate(s, PORTAL + 0.42, 0.55), fine); }
  letters(scene, 'ВкусВилл', 0.72, 0x2f9a35, M(S, CUT + 4.7, 4.86, 0.02), { thick: 0.16, glow: 1.6, side: 0x1c5f22 });
  letters(scene, 'ВКУСВИЛЛ', 0.42, 0x2f9a35, M(E, 6.6, 4.32, 0.02), { thick: 0.1, glow: 1.6 }); letters(scene, 'Кафе', 0.38, 0x2f9a35, M(E, 11.1, 4.32, 0.02), { thick: 0.1, glow: 1.6 }); put(E, box(0.09, 0.09, 0.08, 9.4, 4.32, 0.05, 0x2f9a35), fine);

  // the porch: tiles, the door with its frame, a side door behind the small arch, a mat, a bin and trolleys
  block(S, CUT, L, 0, FLOOR, -IN, 0, 0x9a8266); const back = -IN;
  glazed(S, CUT + 4.4, CUT + 6.8, FLOOR + 0.04, FLOOR + 2.3, 2, back, 0x5e2620, { kind: 'grocery', s0: CUT + 2.6, s1: CUT + 8.6, floor: FLOOR, high: 2.6 }, 0.88);
  for (const s of [CUT + 5.45, CUT + 5.75]) put(S, bar([s, FLOOR + 0.85, back + 0.12], [s, FLOOR + 1.35, back + 0.12], 0.014, 0xc9cdcd), fine);
  block(S, CUT + 1.05, CUT + 2.35, FLOOR, FLOOR + 2.2, back, back + 0.08, 0x3c2a20, fine); for (const [a, b] of [[0.15, 1], [1.15, 2.05]]) for (const x of [1.15, 1.75]) block(S, CUT + x, CUT + x + 0.5, FLOOR + a, FLOOR + b, back + 0.08, back + 0.1, 0x4c372a, fine);
  block(S, CUT + 4.5, CUT + 6.7, FLOOR, FLOOR + 0.02, back + 0.3, back + 1.5, 0x35332f, fine); put(S, cyl(0.17, 0.14, 0.6, CUT + 3.9, FLOOR + 0.3, back + 0.35, 0x3a3d3e, 14), fine);
  { const b = sign('Мы открыты · 8:00–22:00', 0.9, 0.24, '#2f9a35', '#ffffff'); b.applyMatrix4(M(S, CUT + 7.6, FLOOR + 1.55, back + 0.02)); scene.add(b); }

  // ------------------------------------------------ windows: a long band in brass frames on both sides
  block(S, 7.7, CUT, 0, 0.72, 0, 0.05, 0xb48d5e); glazed(S, 8.3, 13.8, 2.15, 3.95, 5, 0.02, YELLOW, shop, 0.74); glazed(E, 4.2, 14.2, 2.1, 3.9, 9, 0.02, 0x6d5c3c, front, 0.76); glazed(E, 15.4, 21, 2.1, 3.9, 5, 0.02, 0x6d5c3c, front, 0.76);
  for (const [f, a, b] of [[S, 8.1, 14], [E, 4, 14.4], [E, 15.2, 21.2]] as const) block(f, a, b, 1.98, 2.05, 0, 0.12, 0xd9bd8d, fine);
  block(E, IN, E.L, 0, 1.1, 0, 0.05, 0xa86a48); block(E, IN, E.L, 1.1, 1.18, 0, 0.09, 0xcaa06f, fine);
  for (const [f, a, b] of [[S, 0, CUT], [E, IN, E.L], [N, 0, N.L]] as const) { block(f, a, b, H - 0.02, H + 0.1, -0.2, 0.09, 0x7d6b4c, fine); }
  { const b = sign('Псковская ул., 9 к1', 1.5, 0.3, '#1c3f94', '#ffffff'); b.applyMatrix4(M(E, 1.6, 4.65, 0.03)); scene.add(b); }
  // ivy at the end of the band of windows
  { const g: G[] = []; for (let i = 0; i < 420; i++) { const q = (k: number) => { const r = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return r - Math.floor(r); }, y = q(1) * 3.9, a = 0.12 + q(5) * 0.13; g.push(flat(paint(new THREE.CircleGeometry(a, 5).rotateX(-0.5 + q(4)).rotateY(q(3) * 1.4 - 0.7).translate(3.65 + (q(2) - 0.5) * (0.95 - y * 0.12), y, 0.08 + q(6) * 0.16), [0x35662c, 0x457a34, 0x2b5426][i % 3]))); } put(E, merge(g), fine); }

  // ------------------------------------------------ stair, terrace and ramp of ledge stone
  const s0 = CUT + 3.6, s1 = CUT + 7.6, LAND = 1.2, RUN = 0.29, foot = LAND + RUN * 7, T1 = 29.6, O0 = -4.6, O1 = foot, wood = 0x7a4a2c;
  block(S, CUT, L, 0, FLOOR, 0, LAND, 0xb7a588); for (let i = 1; i < 8; i++) { block(S, s0, s1, 0, FLOOR - i * 0.15, LAND + (i - 1) * RUN, LAND + i * RUN, i % 2 ? 0xcabda3 : 0xc2b49a); block(S, s0 + 0.5, s1 - 0.5, FLOOR - i * 0.15, FLOOR - i * 0.15 + 0.012, LAND + (i - 1) * RUN + 0.06, LAND + i * RUN - 0.03, 0x3c3a37, fine); }
  floor(S, CUT, L, -IN, LAND, FLOOR); col.floor(S.at((s0 + s1) / 2, foot + 0.1), S.at((s0 + s1) / 2, LAND), (s1 - s0) / 2, 0, FLOOR);
  block(S, L, T1, 0, FLOOR, O0, O1, 0x7b6248); block(S, s1, L, 0, FLOOR, LAND, O1, 0x7b6248); block(S, s0 - 0.65, s0, 0, FLOOR, LAND, foot, 0x7b6248);
  floor(S, L - 0.05, T1, O0, O1, FLOOR); floor(S, s1, L, LAND - 0.1, O1, FLOOR);
  for (let s = L + 0.45; s < T1; s += 0.45) block(S, s, s + 0.012, FLOOR, FLOOR + 0.003, O0, O1, 0x5e4a36, fine); for (let o = O0 + 0.45; o < O1; o += 0.45) block(S, L, T1, FLOOR, FLOOR + 0.003, o, o + 0.012, 0x5e4a36, fine);
  /** Thin stones laid in courses on a face from a to b (along it) with the ground at its foot. */
  const ledge = (a: [number, number], b: [number, number], top: (t: number) => number) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (let y = 0, r = 0; y < 1.2; y += 0.1, r++) for (let x = r % 2 ? -0.12 : 0, i = 0; x < len; i++) {
      const w = 0.24 + (((i * 7 + r * 13) % 10) / 10) * 0.32, x0 = Math.max(0, x), x1 = Math.min(len, x + w); x += w;
      const t = (x0 + x1) / 2 / len; if (y + 0.1 > top(t) + 0.02 || x1 - x0 < 0.03) continue;
      const d = 0.05 + ((i * 5 + r * 3) % 7) * 0.011, k = box(x1 - x0 - 0.012, 0.088, d, 0, y + 0.05, 0, STONES[(i * 3 + r * 5 + ((i * r) % 4)) % STONES.length]).rotateY(yaw);
      put(S, k.translate(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t));
    }
  };
  const full = () => FLOOR;
  ledge([s1, O1], [T1, O1], full); ledge([T1, O1], [T1, O0], full); ledge([T1, O0], [L, O0], full); ledge([s0 - 0.65, foot], [s0, foot], full); ledge([s0 - 0.65, LAND], [s0 - 0.65, foot], full);
  const cap = (a: number, b: number, c: number, d: number) => block(S, a, b, FLOOR, FLOOR + 0.07, c, d, 0xb99b70);
  cap(s0 - 0.72, s0 + 0.02, LAND - 0.1, foot + 0.08); cap(s1 - 0.02, s1 + 0.72, LAND + 0.2, foot + 0.08);
  const rails = (pts: V3[], posts = true) => { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / 1.55)); for (const h of [0.22, 0.98]) put(S, beam([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.075, wood), fine); if (posts) for (let k = 0; k <= n; k++) { const t = k / n; put(S, box(0.09, 1.02, 0.09, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.51, a[2] + (b[2] - a[2]) * t, wood), fine); } line(S, [a[0], a[2]], [b[0], b[2]], 2.1); } };
  rails([[s1 + 0.8, FLOOR, O1 - 0.1], [T1 - 0.1, FLOOR, O1 - 0.1], [T1 - 0.1, FLOOR, O0 + 0.1], [L + 0.1, FLOOR, O0 + 0.1]]);
  for (const s of [s0 + 0.08, s1 - 0.08]) { rails([[s, FLOOR, LAND], [s, 0.12, foot - 0.05]]); line(S, [s, LAND], [s, foot], 2.1); }
  line(S, [s0 - 0.65, foot], [s0, foot], 2); line(S, [s0 - 0.65, LAND], [s0 - 0.65, foot], 2);
  line(S, [s1, foot], [T1, foot], FLOOR - 0.02); line(S, [T1, O1], [T1, O0], FLOOR - 0.02); line(S, [T1, O0], [L, O0], FLOOR - 0.02);
  // ramp along the wall
  const r0 = 7.7, r1 = CUT, RW = 1.35; put(S, paint(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(r0, 0), new THREE.Vector2(r1, 0), new THREE.Vector2(r1, FLOOR)]), { depth: RW - 0.05, bevelEnabled: false }).translate(0, 0, 0.05), 0x9c8c76)); block(S, r1, CUT + 3, 0, FLOOR, LAND, RW, 0x9c8c76);
  ledge([r0, RW], [r1, RW], (t) => FLOOR * t); ledge([r1, RW], [s0 - 0.65, RW], full); rails([[r0, 0, RW - 0.08], [r1, FLOOR, RW - 0.08], [s0 - 0.7, FLOOR, RW - 0.08]]); floor(S, r0, r1, 0, RW, 0, FLOOR);
  const lions = [M(S, s0 - 0.33, FLOOR + 0.07, foot - 0.75), M(S, s1 + 0.35, FLOOR + 0.07, foot - 0.75)]; scene.add(instanced(lion(), painted(0.85), lions)); line(S, [s1 + 0.35, foot - 1.4], [s1 + 0.35, foot], 2.2);
  const palms = [[T1 - 1, O1 - 1.1, 0], [T1 - 1.1, O0 + 1, 1.3]]; scene.add(instanced(palm(), painted(0.5, 0.2, THREE.DoubleSide), palms.map(([s, o, t]) => { const [x, z] = S.at(s, o); return place(x, FLOOR, z, t); }))); for (const [s, o] of palms) { const [x, z] = S.at(s, o); col.disc(x, z, 0.14); }
  // tables of the café
  for (const [s, o] of [[25.6, 1.2], [26.3, -2.2]]) { const g: G[] = [cyl(0.36, 0.36, 0.035, 0, 0.73, 0, 0xd9d4c8, 20), cyl(0.03, 0.03, 0.7, 0, 0.36, 0, 0x3a3d3e), cyl(0.2, 0.22, 0.03, 0, 0.015, 0, 0x3a3d3e, 16)]; for (const q of [0.4, 0.4 + Math.PI]) { const c = merge([box(0.4, 0.035, 0.4, 0, 0.44, 0, 0x4f7a3f), box(0.4, 0.36, 0.03, 0, 0.7, 0.2, 0x4f7a3f), ...[-0.17, 0.17].flatMap((x) => [-0.17, 0.17].map((z) => box(0.028, 0.44, 0.028, x, 0.22, z, 0x3a3d3e)))]); g.push(c.translate(0, 0, 0.62).rotateY(q)); } put(S, merge(g).rotateY(s).translate(s, FLOOR, o), fine); const [x, z] = S.at(s, o); col.disc(x, z, 0.6); }

  // ------------------------------------------------ the end by the car park: a medical centre and a chemist's
  const PAINT = 0xb39d84, RISE = 0.75;
  block(S, -0.05, 7.5, 0.6, H - 0.03, 0, 0.05, PAINT); block(S, -0.07, 7.52, 0, 0.6, 0, 0.09, 0x6b5a4c); block(N, N.L - 5.4, N.L + 0.05, 0.6, H - 0.03, 0, 0.05, PAINT); block(N, N.L - 5.42, N.L + 0.07, 0, 0.6, 0, 0.09, 0x6b5a4c);
  block(N, 0, N.L - 5.4, 0, H - 0.65, 0, 0.05, 0x7c4334); block(N, 0, N.L - 5.4, H - 0.65, H - 0.03, 0, 0.05, 0xb59a6c); for (const s of [2.4, 5.6, 9.2, 12.2]) { glazed(N, s - 0.45, s + 0.45, 1.6, 3.2, 1, 0.05, WHITE, { ...drugs, s0: 0, s1: 14 }); }
  block(S, 7.5, 7.62, 0, H - 0.1, 0, 0.16, 0x44474a, fine);
  const entry = (f: Face, a: number, b: number) => {
    glazed(f, a, b, RISE + 0.04, RISE + 2.95, 3, 0.05, WHITE, { ...drugs, s0: a - 1, s1: b + 1 }, 0.72); const w = (b - a) / 3;
    for (let i = 0; i < 3; i++) block(f, a + i * w + 0.04, a + (i + 1) * w - 0.04, RISE + 0.08, RISE + 0.85, 0.07, 0.115, WHITE, fine); put(f, bar([a + w * 1.85, RISE + 0.95, 0.17], [a + w * 1.85, RISE + 1.3, 0.17], 0.014, 0xb9bdbd), fine);
    block(f, a - 0.35, b + 0.35, 0, RISE, 0.05, 1.25, 0xa08a70); for (let i = 1; i < 5; i++) block(f, a - 0.35, b + 0.35, 0, RISE - i * 0.15, 1.25 + (i - 1) * 0.3, 1.25 + i * 0.3, i % 2 ? 0x96816a : 0x9f8a72);
    floor(f, a - 0.35, b + 0.35, 0, 1.25, RISE); col.floor(f.at((a + b) / 2, 2.55), f.at((a + b) / 2, 1.25), (b - a) / 2 + 0.35, 0, RISE);
    for (const s of [a - 0.3, b + 0.3]) { for (const h of [0.5, 0.95]) { put(f, beam([s, RISE + h, 0.1], [s, RISE + h, 1.25], 0.04, RUST), fine); put(f, beam([s, RISE + h, 1.25], [s, h, 2.45], 0.04, RUST), fine); } for (const [o, y] of [[1.25, RISE], [2.45, 0]]) put(f, box(0.045, 0.97, 0.045, s, y + 0.48, o, RUST), fine); line(f, [s, 0], [s, 2.45], 1.9); }
  };
  entry(S, 0.7, 3.2); entry(N, N.L - 4.2, N.L - 1.2); glazed(S, 4.1, 7, 1.7, 3.6, 4, 0.05, WHITE, drugs, 0.75);
  { const b = sign('КЛИНИКА  ·  УЗИ  ·  АНАЛИЗЫ', 2.8, 0.34, '#e9ecec', '#27506e'); b.applyMatrix4(M(S, 5.55, 3.4, 0.14)); scene.add(b); }
  letters(scene, 'Медицинский центр', 0.25, 0x2b3fb0, M(S, 2.1, 4.15, 0.05), { thick: 0.07, glow: 1.2 }); letters(scene, 'АПТЕКА', 0.34, 0x1f8f6a, M(S, 5.7, 4.15, 0.05), { thick: 0.08, glow: 1.4 });
  block(N, N.L - 4.7, N.L - 0.9, 3.85, 4.5, 0.05, 0.13, 0xe6e8e2, fine); letters(scene, 'АПТЕКА', 0.42, 0x1f8f4a, M(N, N.L - 2.9, 4.18, 0.13), { thick: 0.05, glow: 1.4 });
  // a green cross on the corner
  { const [x, z] = S.at(0.1, 0.5), g = merge([box(1.05, 0.36, 0.2, 0, 0, 0, 0x1f8f4a), box(0.36, 1.05, 0.2, 0, 0, 0, 0x1f8f4a), box(0.93, 0.24, 0.215, 0, 0, 0, 0x37b566), box(0.24, 0.93, 0.215, 0, 0, 0, 0x37b566)]); fine.push(flat(g.applyMatrix4(place(x, 4.7, z, S.yaw + Math.PI / 2)))); block(S, 0.06, 0.14, 4.66, 4.74, 0, 0.5, 0x33373a, fine); }
  // coolers on the wall, short posts along the drive
  for (const s of [7, 10.8]) { block(N, s - 0.42, s + 0.42, 2.4, 2.95, 0.05, 0.36, 0xd3d5d2, fine); put(N, cyl(0.2, 0.2, 0.02, 0, 0, 0, 0x5d6264, 18).rotateX(Math.PI / 2).translate(s - 0.1, 2.68, 0.365), fine); }
  for (let s = 0.5; s < 7; s += 1.6) { const o = 3.25 + (s / 23.4) * 1.3; for (let i = 0; i < 5; i++) put(S, cyl(0.045, 0.045, 0.16, s, 0.08 + i * 0.16, o, i % 2 ? 0xc9382c : 0xe9e9e4, 10), fine); const [x, z] = S.at(s, o); col.disc(x, z, 0.06); }
  // roof: fans and boxes
  for (const [s, o, w] of [[6, -7, 2.4], [11, -9, 3], [15, -11, 2]]) { block(S, s, s + w, H - 0.4, H + 0.85, o, o + 1.2, 0xa9adad); block(S, s + 0.1, s + w - 0.1, H + 0.85, H + 0.93, o + 0.1, o + 1.1, 0x5f6466); }

  const add = (g: G[], m: THREE.Material) => { const mesh = new THREE.Mesh(merge(g), m); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); };
  add(solid, masonry(2)); add(fine, painted(0.6, 0.05, THREE.DoubleSide)); halls.build(scene);
}
