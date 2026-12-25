// The corner by the turn to house 2 к1, set out by hand from street photos: 2А with the green pavilion, the bakery and the grocery, the ice cream kiosk, and the yellow house 2Б.
import * as THREE from 'three/webgpu';
import { town, type P2 } from './map';
import { masonry } from './textures';
import { T, box, cyl, merge, paint, painted, sign } from './util';
import { BAKERY, Face, LODGE, LODGE_END, LODGE_WEST } from './places';
import { shopGlass } from './rooms';
import { Halls, type Hall } from './halls';
import { Stains } from './stains';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
const SCRIPT = 'italic 700 "Monotype Corsiva", "Lobster", Georgia, serif';

export function buildCorner(scene: THREE.Scene, col: Collision) {
  const solid: G[] = [], fine: G[] = [], glass: G[] = [], tinted: G[] = [], wine: G[] = [], halls = new Halls();
  const put = (f: Face, g: G, s: number, o = 0, list = solid) => { const [x, z] = f.at(s, o); list.push(g.rotateY(f.yaw).translate(x, 0, z)); };
  const slab = (f: Face, w: number, h: number, d: number, s: number, y: number, o: number, c: number, list = solid) => put(f, box(w, h, d, 0, y, 0, c), s, o, list);
  /** By its edges: from s0 to s1, from y0 to y1; `o` is its middle. */
  const panel = (f: Face, s0: number, s1: number, y0: number, y1: number, o: number, d: number, c: number, list = solid) => slab(f, s1 - s0, y1 - y0, d, (s0 + s1) / 2, (y0 + y1) / 2, o, c, list);
  const wall = (f: Face, s0: number, s1: number, o0: number, o1: number, h: number) => { const [x, z] = f.at((s0 + s1) / 2, (o0 + o1) / 2); col.box(x, z, (s1 - s0) / 2, (o1 - o0) / 2, f.yaw, h); };
  const text = (f: Face, t: string, w: number, h: number, bg: string, fg: string, s: number, y: number, o: number, font?: string) => {
    const m = sign(t, w, h, bg, fg), [x, z] = f.at(s, o);
    m.userData.board.matt = true; if (font) m.userData.board.font = font;
    m.position.set(x, y, z); m.rotation.y = f.yaw; scene.add(m);
  };
  const disc = (f: Face, r: number, d: number, c: number, s: number, y: number, o: number) => put(f, cyl(r, r, d, 0, 0, 0, c, 28).rotateX(Math.PI / 2).translate(0, y, 0), s, o, fine);
  /** Panes between upright bars. */
  const panes = (f: Face, s0: number, s1: number, y0: number, y1: number, n: number, o: number, frame: number, pane: number, bar = 0.07, list: G[] | Hall = glass) => {
    if (Array.isArray(list)) panel(f, s0, s1, y0, y1, o, 0.03, pane, list); else halls.pane(f, s0, s1, y0, y1, o + 0.015, list);
    for (const y of [y0, y1]) panel(f, s0 - bar / 2, s1 + bar / 2, y - bar / 2, y + bar / 2, o + 0.03, 0.07, frame, fine);
    for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; panel(f, s - bar / 2, s + bar / 2, y0, y1, o + 0.03, 0.07, frame, fine); }
  };
  const handle = (f: Face, s: number, y: number, o: number) => slab(f, 0.04, 0.42, 0.05, s, y, o, 0xc4c8ca, fine);
  /** A flat panel through points given as [s, y, o], seen from outside and from above. */
  const sheet = (f: Face, pts: [number, number, number][], c: number) => {
    const g = new THREE.BufferGeometry(), p = pts.map(([s, y, o]) => { const q = f.at(s, o); return [q[0], y, q[1]]; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(p.length * 2).fill(0), 2));
    const turn = (k: 0 | 1) => { g.setIndex(p.slice(2).flatMap((_, i) => (k ? [0, i + 2, i + 1] : [0, i + 1, i + 2]))); g.computeVertexNormals(); };
    turn(0); const n = g.attributes.normal; if (n.getY(0) * 2 + n.getX(0) * f.n[0] + n.getZ(0) * f.n[1] < 0) turn(1);
    solid.push(paint(g, c));
  };
  /** A bar between two points given as [s, y, o]. */
  const bar = (f: Face, a: [number, number, number], b: [number, number, number], t: number, c: number, list = fine) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Matrix4().lookAt(B, A, Math.abs(B.y - A.y) > 0.98 * A.distanceTo(B) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition(A.clone().add(B).multiplyScalar(0.5));
    put(f, box(t, t, A.distanceTo(B), 0, 0, 0, c).applyMatrix4(m), 0, 0, list);
  };
  const find = (num: string) => town.buildings.find((b) => b.num === num && b.addr.startsWith('Псковская'))!;

  // ------------------------------------------------ 2А
  const ring = find('2А').outer, edge = (i: number) => new Face(ring[i], ring[(i + 1) % ring.length]), K = BAKERY;
  const GREEN = 0x12694a, LEAF = 0x1c5a45, FASCIA = 0x4d6b68, PANE = 0x4b433c, BROWN = 0x43302c, BROWNS = '#43302c', CREAM = 0xe3dcbd, SEAM = 0xa79f80;
  /** Corrugated steel. */
  const ribbed = (f: Face, s0: number, s1: number, y0: number, y1: number, o: number, c: number) => {
    panel(f, s0, s1, y0, y1, o, 0.04, c);
    const dark = new THREE.Color(c).multiplyScalar(0.72).getHex();
    for (let s = s0 + 0.1; s < s1 - 0.03; s += 0.17) panel(f, s - 0.035, s + 0.035, y0 + 0.02, y1 - 0.02, o + 0.025, 0.02, dark, fine);
  };
  /** A stretch of the green pavilion: corrugated steel, dark panes in green frames, a wide grey-green ledge. */
  const green = (f: Face, s0: number, s1: number, bays: number, door = -1) => {
    const w = (s1 - s0) / bays;
    panel(f, s0, s1, 0, 3.05, 0.03, 0.06, 0x17372c);
    for (let i = 0; i < bays; i++) {
      const a = s0 + w * i + 0.07, b = a + w - 0.14;
      if (i === door) {
        // glazed upper half, the door leaf below a window over it
        const m = (a + b) / 2; panes(f, a, b, 2.25, 2.85, 2, 0.1, LEAF, PANE, 0.07, tinted);
        for (const q of [a, m]) { panel(f, q + 0.04, q + (b - a) / 2 - 0.04, 0.1, 1.1, 0.1, 0.05, 0x1a7150); panes(f, q + 0.06, q + (b - a) / 2 - 0.06, 1.15, 2.15, 1, 0.1, LEAF, PANE, 0.07, tinted); }
        handle(f, m - 0.12, 1.2, 0.17); handle(f, m + 0.12, 1.2, 0.17);
      } else { ribbed(f, a, b, 0.08, 1.02, 0.09, GREEN); panes(f, a + 0.03, b - 0.03, 1.12, 2.85, 2, 0.1, LEAF, PANE, 0.07, tinted); }
    }
    for (let i = 0; i <= bays; i++) slab(f, 0.14, 2.95, 0.12, s0 + w * i, 1.47, 0.1, LEAF);
    panel(f, s0, s1, 2.9, 3.06, 0.14, 0.24, 0x14221e);
    ledge(f, s0, s1, 3.05, 4.05, 0.5, FASCIA, 2.3);
  };
  /** The ledge under the roof: sheets with seams, a cap on top, a dark soffit. */
  const ledge = (f: Face, s0: number, s1: number, y0: number, y1: number, d: number, c: number, step: number) => {
    const t = new THREE.Color(c), light = t.clone().multiplyScalar(1.3).getHex(), dark = t.clone().multiplyScalar(0.62).getHex();
    panel(f, s0, s1, y0, y1, d / 2, d, c); panel(f, s0 - 0.02, s1 + 0.02, y1, y1 + 0.05, d / 2, d + 0.06, light); panel(f, s0, s1, y0 - 0.03, y0, d / 2, d - 0.02, dark);
    for (let s = s0 + step; s < s1 - 0.4; s += step) panel(f, s - 0.008, s + 0.008, y0, y1, d + 0.003, 0.012, dark, fine);
  };
  // corners where two ledges meet are closed by their overlap
  const west = [edge(0), edge(1), edge(2)];
  green(west[0], -0.45, west[0].L, 3); green(west[1], 0, west[1].L, 1); green(west[2], 0, west[2].L + 0.45, 3, 0);
  green(K, -0.45, 7.6, 4);
  // shutters at the end of the green part
  panel(K, 7.6, 11, 0, 3.05, 0.03, 0.06, 0x17372c); ribbed(K, 7.7, 9.25, 0.08, 2.88, 0.1, GREEN); ribbed(K, 9.35, 10.9, 0.08, 2.88, 0.1, GREEN);
  for (const s of [7.6, 9.3, 10.95]) slab(K, 0.1, 2.95, 0.12, s, 1.47, 0.12, LEAF);
  panel(K, 7.6, 11, 2.9, 3.06, 0.14, 0.24, 0x14221e); ledge(K, 7.55, 11, 3.05, 4.05, 0.5, FASCIA, 2.3); slab(K, 0.18, 0.12, 0.1, 9.12, 1.15, 0.17, 0x2b2e2f, fine);

  /** Cream sheets with thin seams over a brown foot. */
  const cream = (f: Face, s0: number, s1: number, o = 0.06) => {
    panel(f, s0, s1, 0.5, 3.1, o, 0.06, CREAM); panel(f, s0, s1, 0, 0.5, o + 0.01, 0.1, BROWN);
    const n = Math.max(1, Math.round((s1 - s0) / 0.72));
    for (let i = 1; i < n; i++) { const s = s0 + ((s1 - s0) * i) / n; panel(f, s - 0.007, s + 0.007, 0.5, 3.1, o + 0.032, 0.008, SEAM, fine); }
    for (const y of [1.15, 1.8, 2.45]) panel(f, s0, s1, y - 0.007, y + 0.007, o + 0.032, 0.008, SEAM, fine);
  };
  const L = K.L, FRAME = 0x3a2925, DARK = 0x2b3138;
  cream(K, 11, 11.8); cream(K, 21.1, 24.6); cream(K, 26.1, L - 0.6); panel(K, L - 0.6, L + 0.09, 0, 3.1, 0.06, 0.1, BROWN);
  // the shop window of the bakery: low foot, large panes, the door on the right
  panel(K, 11.8, 21.1, 0, 3.1, 0.03, 0.05, FRAME); panel(K, 11.8, 19.7, 0, 0.55, 0.09, 0.1, BROWN);
  const SHOES: Hall = { kind: 'shoes', s0: 11.1, s1: 13, deep: 2.6, middle: 1.1 }, BREAD: Hall = { kind: 'bakery', s0: 13.05, s1: 21.4 }, FOOD: Hall = { kind: 'grocery', s0: 21.6, s1: 30.4, deep: 5.5, middle: 2.6, close: 1 };
  panes(K, 11.95, 13.02, 0.62, 2.95, 1, 0.09, FRAME, DARK, 0.09, SHOES); panes(K, 13.02, 15.15, 0.62, 2.95, 2, 0.09, FRAME, DARK, 0.09, BREAD); panes(K, 15.95, 19.6, 0.62, 2.95, 3, 0.09, FRAME, DARK, 0.09, BREAD);
  panel(K, 15.28, 15.82, 0.62, 2.95, 0.1, 0.06, 0xa8231d); text(K, 'ШАУРМА', 0.5, 0.13, '#a8231d', '#ffe9b0', 15.55, 2.2, 0.14); text(K, 'ГРИЛЬ', 0.5, 0.16, '#a8231d', '#ffe9b0', 15.55, 1.9, 0.14);
  text(K, 'ВЫПЕЧКА · ЗАКАЗ ШАУРМЫ', 3.1, 0.3, '#15211c', '#7be08a', 17.8, 2.72, 0.17);
  for (const [t, s, y, w, bg, fg] of [['КЛЮЧИ', 12.5, 0.82, 0.62, '#f2efe6', '#a8231d'], ['ГОРЯЧИЙ ХЛЕБ', 14.6, 0.8, 0.9, '#f3d9a0', '#5a2a12'], ['ПИРОЖКИ', 16.55, 0.8, 0.85, '#a8231d', '#ffe9b0'], ['КОФЕ С СОБОЙ', 19, 0.8, 0.95, '#2f2320', '#f0e2c4']] as const) text(K, t, w, 0.2, bg, fg, s, y, 0.115);
  disc(K, 0.13, 0.02, 0xc4242a, 12.35, 2.35, 0.13); disc(K, 0.085, 0.02, 0xf2f2ee, 12.35, 2.35, 0.14);
  /** A glazed door in a dark frame with a low step before it. */
  const entrance = (s0: number, s1: number, room: Hall) => {
    const m = (s0 + s1) / 2; panel(K, s0, s1, 0, 3.1, 0.05, 0.08, FRAME); panes(K, s0 + 0.14, s1 - 0.14, 2.35, 2.95, 1, 0.12, FRAME, DARK, 0.07, room);
    panes(K, s0 + 0.14, s1 - 0.14, 0.75, 2.22, 2, 0.12, FRAME, DARK, 0.07, room); panel(K, s0 + 0.14, s1 - 0.14, 0.16, 0.7, 0.12, 0.05, 0x4c3831);
    handle(K, m + 0.12, 1.25, 0.2); slab(K, s1 - s0 + 0.5, 0.13, 1.1, m, 0.065, 0.55, 0x9d9a93); text(K, 'ОТКРЫТО', 0.42, 0.12, '#1b7f3f', '#ffffff', m - 0.3, 1.85, 0.15);
  };
  entrance(19.7, 21.1, BREAD); entrance(24.6, 26.1, FOOD);
  slab(K, 0.42, 0.6, 0.02, 23.95, 1.6, 0.1, 0x3b8fc4, fine); slab(K, 0.3, 0.3, 0.025, 23.95, 1.7, 0.1, 0xf0f2f2, fine);
  // the brown ledge with the names of the shops; the grocery's stands a little higher
  const LEDGE = 0.62;
  ledge(K, 11, 21.9, 3.06, 4.12, LEDGE, BROWN, 1.56); ledge(K, 21.9, L + 0.62, 3.06, 4.22, LEDGE + 0.06, BROWN, 1.56);
  text(K, 'РЕМОНТ', 1.75, 0.36, BROWNS, '#efece4', 12.35, 3.8, LEDGE + 0.02); text(K, 'ОБУВИ', 1.5, 0.36, BROWNS, '#efece4', 12.35, 3.42, LEDGE + 0.02);
  text(K, 'Мини Пекарня', 4.4, 0.5, BROWNS, '#f6f2e6', 18, 3.83, LEDGE + 0.02, SCRIPT); text(K, 'Выпечка', 2.7, 0.46, BROWNS, '#f6f2e6', 18, 3.36, LEDGE + 0.02, SCRIPT);
  text(K, 'Гастроном', 5.4, 0.95, BROWNS, '#f6f2e6', 26, 3.64, LEDGE + 0.08, SCRIPT);
  for (const [s, o] of [[14.5, LEDGE], [21.2, LEDGE], [30.2, LEDGE + 0.06]]) {
    // round boards with loaves on them
    disc(K, 0.4, 0.06, 0x6b4a1e, s, 3.62, o + 0.02); disc(K, 0.37, 0.06, 0xe2b34a, s, 3.62, o + 0.03); disc(K, 0.27, 0.06, 0x7c3f1c, s, 3.62, o + 0.04);
    for (const [x, y] of [[-0.1, 0.06], [0.09, 0.08], [0, -0.09]]) put(K, paint(new THREE.SphereGeometry(1, 10, 6).scale(0.12, 0.07, 0.03).translate(x, 3.62 + y, 0), 0xd99a4a), s, o + 0.075, fine);
  }
  // spotlights over the names, a socket of cables and air conditioners on the roof
  for (const s of [12.4, 16.6, 19.4, 24.2, 27.8]) { bar(K, [s, 4.15, 0.4], [s, 4.35, 1.05], 0.03, 0x2b2522); slab(K, 0.18, 0.08, 0.14, s, 4.33, 1.08, 0x2b2522, fine); }
  for (const [s, o, w] of [[6, -4, 1.3], [16, -6, 1.6], [17.9, -6, 0.9], [27, -5, 1.2]]) { slab(K, w, 0.9, 0.8, s, 4.05, o, 0xb9bdbd); disc(K, 0.3, 0.02, 0x4d5254, s, 4.08, o + 0.41); }
  bar(K, [3.5, 3.6, -2], [3.5, 6.2, -2], 0.05, 0x7d8386); for (const y of [5.4, 5.8, 6.1]) bar(K, [3.1, y, -2], [3.9, y, -2], 0.025, 0x7d8386);
  // the end towards the drive: cream sheets between brown corners, then a stepped back part with the service door
  const e12 = edge(12), e13 = edge(13), e14 = edge(14), near = [edge(14), edge(13), edge(12)];
  for (const f of near) { cream(f, 0.02, f.L - 0.02); for (const s of [0.16, f.L - 0.16]) panel(f, s - 0.16, s + 0.16, 0, 3.1, 0.08, 0.1, BROWN); ledge(f, -0.4, f.L + 0.4, 3.06, 4.12, 0.42, BROWN, 1.56); }
  { const f = e13.L > e12.L ? e13 : e12, s = f.L * 0.3; panel(f, s - 1, s + 1, 0, 3.1, 0.1, 0.12, BROWN); panel(f, s - 0.5, s + 0.5, 0.12, 2.2, 0.18, 0.05, 0x5a443d); handle(f, s + 0.36, 1.1, 0.23); slab(f, 0.3, 0.16, 0.12, s, 2.5, 0.22, 0xe8e4d4, fine); slab(f, 1.5, 0.12, 0.9, s, 0.06, 0.6, 0x9d9a93); void e14; }
  // the walls to the yard: a few windows behind bars
  for (let i = 3; i < 12; i++) { const f = edge(i), n = Math.floor(f.L / 3.4); if (f.L > 5) for (let j = 0; j < n; j++) { const s = (f.L * (j + 0.5)) / n; panes(f, s - 0.75, s + 0.75, 1.15, 2.4, 2, 0.05, 0xdfe1de, 0x56646c); for (let q = -0.6; q < 0.7; q += 0.2) panel(f, s + q - 0.01, s + q + 0.01, 1.1, 2.45, 0.15, 0.02, 0x8b9092, fine); } }
  { const f = edge(14); text(f, 'Псковская ул., 2А', 1.5, 0.3, '#14408c', '#ffffff', 1.3, 3.7, 0.46); }

  // ------------------------------------------------ marigolds behind painted walls, litter bins
  const flowers: G[] = [], WALL = 0xa4acaf;
  for (const [s0, s1] of [[0.5, 14.5], [16.8, 28.6]]) {
    // the end towards the drive is cut off at an angle
    const o0 = 6.5, o1 = 9, cut = s1 > 20 ? 1.3 : 0, m = (s0 + s1) / 2, pts: P2[] = [[s0, o0], [s1 - cut, o0], [s1, o0 + cut], [s1, o1], [s0, o1]];
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1) return;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      for (const [w, h, y, c] of [[0.2, 0.54, 0.27, WALL], [0.27, 0.06, 0.55, 0xb7bdbf]]) put(K, box(l + w, h, w, 0, 0, 0, c).rotateY(a).translate(0, y, 0), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); });
    slab(K, s1 - s0 - cut - 0.2, 0.44, o1 - o0 - 0.1, (s0 + s1 - cut) / 2, 0.22, (o0 + o1) / 2, 0x3d5a22); if (cut) slab(K, cut, 0.44, o1 - o0 - cut, s1 - cut / 2 - 0.05, 0.22, (o0 + o1 + cut) / 2, 0x3d5a22);
    for (let s = s0 + 0.22; s < s1 - 0.12; s += 0.165) for (let o = o0 + 0.2; o < o1 - 0.12; o += 0.165) {
      if (s1 - cut + (o - o0) < s + 0.15 && cut) continue;
      const j = Math.sin(s * 91.7 + o * 47.3) * 43758.5, t = j - Math.floor(j), k = Math.sin(s * 37.1 + o * 71.9) * 12543.3, u = k - Math.floor(k), mid = Math.abs(o - (o0 + o1) / 2) < 0.45, leaf = t > 0.88, q = 0.058 + u * 0.024, g = leaf ? new THREE.IcosahedronGeometry(0.1).scale(1, 0.6, 1) : new THREE.SphereGeometry(q, 7, 3, 0, 6.2832, 0, 1.75).scale(1, 0.72, 1);
      g.rotateY(u * 6).rotateX((t - 0.5) * 0.7).translate((u - 0.5) * 0.12, 0.47 + (leaf ? 0 : t * 0.09), (t - 0.5) * 0.1);
      put(K, paint(g, leaf ? 0x4d7528 : (mid ? u < 0.72 : u < 0.1) ? 0xeab11a : t < 0.6 ? 0xe5690f : 0xd24f0a), s, o, flowers);
    }
    wall(K, s0 - 0.1, s1 + 0.1, o0 - 0.1, o1 + 0.1, 0.55); void m;
  }
  for (const s of [13.6, 28]) { put(K, cyl(0.21, 0.27, 0.62, 0, 0.36, 0, 0x5b6063, 16), s, 5.7); put(K, cyl(0.29, 0.29, 0.05, 0, 0.68, 0, 0x73797c, 16), s, 5.7); put(K, cyl(0.2, 0.2, 0.05, 0, 0.03, 0, 0x3b3f41, 12), s, 5.7);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; put(K, box(0.03, 0.6, 0.02, 0, 0, 0.245, 0x8a9093).rotateY(a).translate(0, 0.36, 0), s, 5.7, fine); } col.disc(...K.at(s, 5.7), 0.28); }

  // ------------------------------------------------ signs by the street
  /** A grey lamp standard with a wide ringed foot. */
  const standard = (f: Face, s: number, o: number) => {
    const C = 0x82898d, D2 = 0x737a7e, up = (r0: number, r1: number, y0: number, y1: number, c = C) => put(f, cyl(r0, r1, y1 - y0, 0, (y0 + y1) / 2, 0, c, 16), s, o);
    up(0.25, 0.27, 0, 0.12, D2); up(0.17, 0.24, 0.12, 0.95); up(0.2, 0.2, 0.95, 1.01, D2); up(0.155, 0.185, 1.01, 1.1); up(0.15, 0.15, 1.1, 1.28); up(0.17, 0.17, 1.28, 1.33, D2); up(0.125, 0.15, 1.33, 1.42); up(0.055, 0.105, 1.42, 8.4);
    bar(f, [s, 8.3, o], [s, 8.75, o + 1.5], 0.07, C, solid); slab(f, 0.26, 0.1, 0.62, s, 8.76, o + 1.75, 0x6d7478); slab(f, 0.2, 0.02, 0.5, s, 8.7, o + 1.75, 0xf1efe2, fine);
    col.disc(...f.at(s, o), 0.27);
  };
  {
    const BLUE = 0x1c5fc0, WHITE = 0xf2f4f5, POST = 0x9aa0a3;
    put(K, cyl(0.035, 0.035, 3.1, 0, 1.55, 0, POST), 25.5, 12.6); slab(K, 0.7, 0.7, 0.03, 25.5, 2.75, 12.65, WHITE); slab(K, 0.66, 0.66, 0.03, 25.5, 2.75, 12.655, BLUE);
    for (const [x, y, w, h] of [[-0.1, 0, 0.09, 0.44], [0.02, 0.175, 0.2, 0.09], [0.02, -0.015, 0.2, 0.09], [0.13, 0.08, 0.09, 0.2]]) slab(K, w, h, 0.02, 25.5 + x, 2.75 + y, 12.68, WHITE, fine);
    col.disc(...K.at(25.5, 12.6), 0.06);
    // "living zone": a house, a car, a grown-up and a child with a ball
    const s = -8, o = 14.6, y = 2.3, dab = (x: number, v: number, w: number, h: number, c = WHITE, tilt = 0) => put(K, box(w, h, 0.012, 0, 0, 0, c).rotateZ(tilt).translate(x, y + v, 0), s, o + 0.085, fine), spot = (x: number, v: number, r: number, c = WHITE) => disc(K, r, 0.012, c, s + x, y + v, o + 0.085);
    slab(K, 0.78, 1.22, 0.03, s, y, o + 0.05, WHITE); slab(K, 0.74, 1.18, 0.03, s, y, o + 0.06, BLUE); standard(K, s, o - 0.09);
    dab(0.24, 0.34, 0.2, 0.4); for (const x of [0.19, 0.29]) for (const v of [0.45, 0.33, 0.21]) dab(x, v, 0.05, 0.06, BLUE);
    dab(-0.14, 0.34, 0.3, 0.09); dab(-0.14, 0.42, 0.18, 0.09); dab(-0.14, 0.42, 0.13, 0.045, BLUE); for (const x of [-0.24, -0.04]) spot(x, 0.29, 0.035);
    spot(-0.16, 0.12, 0.05); dab(-0.16, -0.05, 0.09, 0.24); dab(-0.22, -0.27, 0.05, 0.27, WHITE, -0.3); dab(-0.1, -0.27, 0.05, 0.27, WHITE, 0.3); dab(-0.07, -0.02, 0.035, 0.2, WHITE, 0.8); dab(-0.25, -0.03, 0.035, 0.2, WHITE, -0.6);
    spot(0.14, -0.13, 0.04); dab(0.14, -0.25, 0.07, 0.15, WHITE, -0.25); dab(0.1, -0.38, 0.04, 0.16, WHITE, -0.4); dab(0.23, -0.35, 0.04, 0.17, WHITE, 1); dab(0.22, -0.2, 0.03, 0.14, WHITE, 0.9); spot(0.02, -0.46, 0.04);
    standard(LODGE, 9, 14);
  }

  // ------------------------------------------------ the ice cream kiosk
  const booth = town.buildings.find((b) => b.style === 'kiosk');
  if (booth) {
    const faces = booth.outer.map((p, i) => new Face(p, booth.outer[(i + 1) % booth.outer.length])), F = faces.find((f) => f.n[1] > 0.4 && f.n[0] < 0)!, W = F.L, INK = 0x2a3037, INKS = '#2a3037', WOOD = 0xb0753a, WOOD2 = 0x8a5626, m = W / 2;
    for (const f of faces) {
      panel(f, 0, f.L, 0, 2.86, 0.02, 0.06, INK); panel(f, -0.12, f.L + 0.12, 0, 0.16, 0.07, 0.14, 0x20252a); panel(f, -0.14, f.L + 0.14, 0.17, 0.2, 0.08, 0.14, 0xffe9bd, fine);
      // slats around the corners
      const lath = (s0: number, n: number) => { panel(f, s0, s0 + n * 0.11, 0.22, 2.82, 0.07, 0.06, 0x4a2f17); for (let i = 0; i < n; i++) panel(f, s0 + i * 0.11 + 0.012, s0 + i * 0.11 + 0.098, 0.22, 2.82, 0.12, 0.06, i % 3 === 1 ? WOOD2 : WOOD, fine); };
      lath(-0.1, 5); lath(f.L - 0.45, 5);
      if (f !== F) { lath(f.L * 0.5 - 0.6, 11); }
    }
    const a = 0.52, b = W - 0.52, w = (b - a) / 3;
    panel(F, a - 0.02, b + 0.02, 2.68, 2.76, 0.1, 0.08, WOOD, fine); panel(F, a, b, 2.22, 2.66, 0.1, 0.06, 0x23282e); text(F, 'МОРОЖЕНОЕ', 2.1, 0.36, '#23282e', '#ffffff', m, 2.44, 0.14);
    for (const y of [2.18, 1.16]) panel(F, a, b, y - 0.02, y + 0.02, 0.09, 0.04, 0x151a1f, fine); for (const s of [a + w, b - w]) panel(F, s - 0.02, s + 0.02, 0.25, 2.18, 0.09, 0.04, 0x151a1f, fine);
    // pictures of every ice cream on sale, on both sides of the hatch
    const TASTE = [0xf4efe2, 0xd9503f, 0x6b3f22, 0xf2b8c6, 0x8fc15a, 0xf0c24a, 0x5a78c8, 0xe58a3a];
    for (const s0 of [a + 0.06, b - w + 0.06]) {
      panel(F, s0, s0 + w - 0.12, 1.24, 2.1, 0.08, 0.04, 0xa9cdea); const nx = 9, ny = 5, dx = (w - 0.12) / nx;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const s = s0 + dx * (i + 0.5), y = 1.35 + j * 0.165, t = (i * 5 + j * 11 + (i * j) % 3) % 8; slab(F, dx * 0.46, 0.085, 0.01, s, y + 0.02, 0.105, TASTE[t], fine); slab(F, dx * 0.3, 0.05, 0.01, s, y - 0.045, 0.105, 0xc99a5c, fine); slab(F, dx * 0.7, 0.012, 0.01, s, y - 0.078, 0.105, 0x3f6fb4, fine); }
    }
    panes(F, m - 0.36, m + 0.36, 1.26, 1.86, 1, 0.09, 0x111519, 0x1b2127, 0.05); slab(F, 0.8, 0.04, 0.3, m, 1.2, 0.22, 0x3a4149); slab(F, 0.2, 0.13, 0.01, m - 0.05, 1.36, 0.125, 0xe8ccd2, fine); for (const y of [2.06, 2, 1.95]) slab(F, y > 2.05 ? 0.42 : 0.3, 0.018, 0.01, m - 0.08, y, 0.08, 0xaab2b8, fine);
    // the skyline of Moscow in one white line
    const line = (s0: number, pts: P2[]) => { for (let i = 0; i + 1 < pts.length; i++) bar(F, [s0 + pts[i][0], 0.36 + pts[i][1], 0.085], [s0 + pts[i + 1][0], 0.36 + pts[i + 1][1], 0.085], 0.011, 0xdfe4e8); };
    line(a + 0.03, [[0, 0.04], [0.05, 0.04], [0.09, 0.5], [0.13, 0.12], [0.2, 0.12], [0.26, 0.62], [0.31, 0.1], [0.4, 0.1], [0.4, 0.42], [0.52, 0.48], [0.52, 0.06], [0.6, 0.06], [0.6, 0.58], [0.68, 0.62], [0.76, 0.58], [0.76, 0.06], [0.84, 0.06], [0.84, 0.46], [0.97, 0.5], [0.97, 0.06], [1.02, 0.06], [1.02, 0.4], [1.13, 0.4], [1.13, 0.04], [1.24, 0.04]]);
    line(a + w + 0.03, [[0, 0.06], [0.1, 0.06], [0.1, 0.26], [0.16, 0.26], [0.16, 0.32], [0.5, 0.32], [0.5, 0.26], [0.56, 0.26], [0.56, 0.06], [0.7, 0.06], [0.7, 0.16], [0.86, 0.16], [0.86, 0.26], [0.92, 0.42], [0.98, 0.26], [0.98, 0.14], [1.1, 0.14], [1.1, 0.06], [1.24, 0.06]]);
    line(b - w + 0.03, [[0, 0.06], [0.06, 0.06], [0.12, 0.3], [0.18, 0.06], [0.3, 0.06], [0.3, 0.16], [0.42, 0.16], [0.42, 0.3], [0.5, 0.3], [0.5, 0.46], [0.56, 0.46], [0.6, 0.7], [0.64, 0.46], [0.7, 0.46], [0.7, 0.3], [0.78, 0.3], [0.78, 0.16], [0.9, 0.16], [0.9, 0.06], [1.02, 0.06], [1.08, 0.24], [1.14, 0.06], [1.24, 0.06]]);
    // a flat roof reaching far out, wood underneath, lamps in it
    const deep = faces.find((f) => f !== F && Math.abs(f.n[0] * F.n[0] + f.n[1] * F.n[1]) < 0.3)!.L;
    slab(F, W + 1.5, 0.2, deep + 1.7, m + 0.1, 3.02, -deep / 2 + 0.25, 0x333a42); slab(F, W + 1.56, 0.03, deep + 1.76, m + 0.1, 3.13, -deep / 2 + 0.25, 0x4a525b); slab(F, W + 1.42, 0.03, deep + 1.62, m + 0.1, 2.91, -deep / 2 + 0.25, 0x6d4722);
    for (const s of [a, m - 0.6, m + 0.6, b]) disc(F, 0.001, 0.001, INK, s, 2.9, 0.3), put(F, cyl(0.06, 0.06, 0.02, 0, 2.89, 0, 0xfff3d0, 14), s, 0.62, fine);
    // the side door stands open
    const D = faces.find((f) => f !== F && Math.hypot(f.at(f.L)[0] - F.at(0)[0], f.at(f.L)[1] - F.at(0)[1]) < 0.4)!;
    if (D) {
      panel(D, D.L - 1.75, D.L - 0.62, 0.2, 2.45, 0.13, 0.08, 0xdfe2e2); panel(D, D.L - 1.68, D.L - 0.69, 0.24, 2.38, 0.17, 0.02, 0x8d9496); slab(D, 0.03, 2.1, 0.02, D.L - 1.2, 1.3, 0.185, 0xc9cdce, fine);
      const o = 0.17, s = D.L - 0.64, leaf = (y0: number, y1: number, a0: number, a1: number, c: number, list = solid) => { const [x, z] = D.at(s, o + (a0 + a1) / 2); list.push(box(0.05, y1 - y0, a1 - a0, 0, (y0 + y1) / 2, 0, c).rotateY(D.yaw).translate(x, 0, z)); };
      leaf(0.22, 0.3, 0, 1, 0xd5dadb); leaf(2.36, 2.44, 0, 1, 0xd5dadb); leaf(0.3, 2.36, 0, 0.07, 0xd5dadb); leaf(0.3, 2.36, 0.93, 1, 0xd5dadb); leaf(0.3, 1.2, 0.07, 0.93, 0x343b43); leaf(1.2, 2.36, 0.07, 0.93, 0x5b6a74, glass);
      wall(D, s - 0.05, s + 0.05, 0, 1.2, 2.4);
    }
  }

  // ------------------------------------------------ 2Б: the yellow house under a steep brown roof
  const H = LODGE, ROOF = 0x4e332c, RIB = 0x3c2621, YELLOW = 0xdcc23c, YELLOWS = '#dcc23c', SHADE = 0xb79f2c, TRIM = 0x3a2521, STONE = 0x4d4946, D = 12, eave = 3.1, ridge = 9.6, k = (ridge - eave) / (D / 2 + 0.7), e = H.L / 2;
  const slope = (o: number) => eave + (0.7 - o) * k; // height of the front half of the roof
  sheet(H, [[-0.6, eave, 0.7], [H.L + 0.6, eave, 0.7], [H.L + 0.6, ridge, -D / 2], [-0.6, ridge, -D / 2]], ROOF);
  sheet(H, [[-0.6, eave, -D - 0.7], [H.L + 0.6, eave, -D - 0.7], [H.L + 0.6, ridge, -D / 2], [-0.6, ridge, -D / 2]], ROOF);
  const g0 = 2.25, gy = 6.9, back = 0.7 - (gy - eave) / k;
  for (let s = -0.45; s < H.L + 0.5; s += 0.3) {
    // the ribs of the sheets; in the middle they start where the gable of the porch ends
    const q = Math.abs(s - e), y0 = q < g0 ? gy - ((gy - eave) * q) / g0 : eave, o0 = 0.7 - (y0 - eave) / k;
    bar(H, [s, y0 + 0.012, o0], [s, ridge + 0.012, -D / 2], 0.035, RIB); bar(H, [s, eave + 0.012, -D - 0.7], [s, ridge + 0.012, -D / 2], 0.035, RIB);
  }
  panel(H, -0.62, H.L + 0.62, ridge - 0.06, ridge + 0.07, -D / 2, 0.42, TRIM);
  const top = ridge - 0.12, low = slope(0) - 0.12;
  for (const f of [LODGE_WEST, LODGE_END]) sheet(f, [[0, 3.05, 0.01], [f.L, 3.05, 0.01], [f.L, low, 0.01], [f.L / 2, top, 0.01], [0, low, 0.01]], YELLOW);
  for (const s of [-0.6, H.L + 0.6]) for (const o of [0.7, -D - 0.7]) bar(H, [s, eave - 0.05, o], [s, ridge - 0.02, -D / 2], 0.17, TRIM, solid);
  // boards on the end gables and a brown line below them
  for (const f of [LODGE_WEST, LODGE_END]) { panel(f, 0, f.L, 3.12, 3.24, 0.04, 0.06, TRIM); for (let y = 3.45; y < top - 0.3; y += 0.24) { const w = Math.min(D, (D * (top - y)) / (top - low)); panel(f, f.L / 2 - w / 2 + 0.06, f.L / 2 + w / 2 - 0.06, y - 0.012, y + 0.012, 0.02, 0.03, SHADE, fine); } }
  // gutters and drain pipes
  for (const [s0, s1] of [[-0.6, e - g0 + 0.05], [e + g0 - 0.05, H.L + 0.6]]) put(H, cyl(0.075, 0.075, s1 - s0, 0, 0, 0, TRIM, 8).rotateZ(Math.PI / 2).translate(0, eave - 0.03, 0), (s0 + s1) / 2, 0.78);
  for (const [s, o] of [[0.18, 0.1], [e - 2.05, 0.1], [e + 2.05, 0.1], [H.L - 0.18, 0.1]]) { put(H, cyl(0.05, 0.05, 2.5, 0, 1.5, 0, TRIM, 8), s, o); bar(H, [s, 2.74, o], [s, eave - 0.05, 0.76], 0.09, TRIM); bar(H, [s, 0.27, o], [s, 0.16, o + 0.22], 0.09, TRIM); }
  // the porch: a gable over an open arch, the door deep inside
  const LAND = 0.55, R = 0.86, half = 1.8, OUT = 1.35, spring = LAND + 1.55;
  {
    const face = new THREE.Shape([[-half, 0], [half, 0], [half, 3.35], [-half, 3.35]].map(([x, y]) => new THREE.Vector2(x, y))), arch = new THREE.Path();
    arch.moveTo(-R, LAND); arch.lineTo(-R, spring); arch.absarc(0, spring, R, Math.PI, 0, true); arch.lineTo(R, LAND); arch.lineTo(-R, LAND); face.holes.push(arch);
    put(H, paint(new THREE.ExtrudeGeometry(face, { depth: 0.3, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -0.3), YELLOW), e, OUT);
    for (const q of [-1, 1]) slab(H, 0.22, 3.35, OUT - 0.28, e + q * (half - 0.11), 1.68, (OUT - 0.28) / 2, YELLOW);
    slab(H, half * 2 - 0.3, 0.1, OUT - 0.2, e, 3.2, (OUT - 0.2) / 2, 0x9b8628); slab(H, half * 2 - 0.4, 3.1, 0.04, e, 1.6, 0.04, 0xc7ae34);
    slab(H, half * 2 - 0.3, LAND, OUT, e, LAND / 2, OUT / 2 - 0.02, 0x8d8a84); slab(H, 1.5, 2.2, 0.06, e, LAND + 1.12, 0.08, 0x3a2a24); panes(H, e - 0.62, e + 0.62, LAND + 0.25, LAND + 2.05, 2, 0.12, 0x4a3029, 0x39434a, 0.09, wine); handle(H, e + 0.12, LAND + 1.1, 0.2);
    sheet(H, [[e - half, 3.35, OUT], [e + half, 3.35, OUT], [e, 3.35 + (half * (gy - 0.3 - 3.35)) / 2.05, OUT]], YELLOW);
    const peak = 3.35 + (half * (gy - 0.3 - 3.35)) / 2.05;
    for (let y = 3.62; y < peak - 0.15; y += 0.2) { const w = (half * (peak - y)) / (peak - 3.35); panel(H, e - w + 0.03, e + w - 0.03, y - 0.01, y + 0.01, OUT + 0.005, 0.02, SHADE, fine); }
    panel(H, e - half - 0.03, e + half + 0.03, 3.5, 3.56, OUT + 0.02, 0.05, SHADE);
    const lip = OUT + 0.45, foot = eave - 0.05;
    for (const q of [-1, 1]) {
      sheet(H, [[e + q * g0, foot, lip], [e, gy, lip], [e, gy, back], [e + q * g0, foot, 0.7]], ROOF);
      bar(H, [e + q * g0, foot - 0.06, lip], [e, gy - 0.04, lip], 0.17, TRIM, solid);
      for (let t = 0.12; t < 1; t += 0.13) { const s = e + q * g0 * (1 - t), y = foot + (gy - foot) * t; bar(H, [s, y + 0.012, lip], [s, y + 0.012, 0.7 - (y - eave) / k], 0.03, RIB); }
      slab(H, half - R - 0.02, 0.5, 0.05, e + q * (half + R) / 2, 0.25, OUT + 0.02, STONE);
    }
    bar(H, [e, gy + 0.03, lip + 0.05], [e, gy + 0.03, back], 0.14, TRIM, solid);
    // stone steps between red rails
    const n = 3, run = 0.33, w = 2.9, end = OUT + 0.55 + n * run, RED = 0xc4242a;
    slab(H, w, LAND, 0.55, e, LAND / 2, OUT + 0.275, 0x9c9890);
    for (let i = 1; i <= n; i++) { const h = LAND * (1 - i / (n + 1)); slab(H, w, h, run, e, h / 2, OUT + 0.55 + run * (i - 0.5), i % 2 ? 0x8f8b84 : 0x9c9890); panel(H, e - w / 2, e + w / 2, h - 0.02, h + 0.006, OUT + 0.55 + run * i - 0.02, 0.05, 0xb9b5ac, fine); }
    for (const q of [-1, 1]) {
      const s = e + q * (w / 2 + 0.05), a = OUT + 0.12, m = OUT + 0.55;
      for (const h of [0.35, 0.65, 0.95]) { bar(H, [s, LAND + h, a], [s, LAND + h, m], 0.045, RED); bar(H, [s, LAND + h, m], [s, h, end + 0.05], 0.045, RED); }
      for (const [o, y] of [[a, LAND], [m, LAND], [end + 0.05, 0]]) bar(H, [s, y, o], [s, y + 0.97, o], 0.05, RED);
      const [ax, az] = H.at(s, 0), [bx, bz] = H.at(s, end); col.segment(ax, az, bx, bz, 1.6);
      const [cx, cz] = H.at(e + q * R, OUT), [dx, dz] = H.at(e + q * half, OUT); col.segment(cx, cz, dx, dz, 3);
    }
    col.floor(H.at(e, 0), H.at(e, OUT + 0.55), w / 2, LAND); col.floor(H.at(e, end), H.at(e, OUT + 0.55), w / 2, 0, LAND);
    { const [ax, az] = H.at(e - w / 2, end), [bx, bz] = H.at(e + w / 2, end); col.segment(ax, az, bx, bz, 0.1); }
  }
  text(H, 'Красное&', 1.7, 0.42, YELLOWS, '#c4161c', e - 0.6, 3.27, OUT + 0.03, SCRIPT); text(H, 'Белое', 1.15, 0.42, YELLOWS, '#ffffff', e + 0.84, 3.27, OUT + 0.03, SCRIPT);
  disc(H, 0.19, 0.02, 0xc4242a, e - 1.35, 1.95, OUT + 0.02); disc(H, 0.145, 0.02, 0xf4f4f0, e - 1.35, 1.95, OUT + 0.03); text(H, '18+', 0.2, 0.11, '#f4f4f0', '#22262a', e - 1.35, 1.95, OUT + 0.045);
  text(H, 'Псковская ул., 2Б', 1.5, 0.3, '#14408c', '#ffffff', 1.15, 2.72, 0.09);
  // windows in brown frames with pale blinds behind them, a dark stone foot
  const pane = (f: Face, s: number, y: number, w: number, h: number) => { panel(f, s - w / 2 - 0.08, s + w / 2 + 0.08, y - h / 2 - 0.08, y + h / 2 + 0.08, 0.04, 0.05, 0x4a3029); panes(f, s - w / 2, s + w / 2, y - h / 2, y + h / 2, w > 2 ? 3 : 2, 0.07, 0x4a3029, 0x9fb0b8, 0.08); slab(f, w + 0.3, 0.05, 0.16, s, y - h / 2 - 0.1, 0.11, 0x6b4a40); };
  pane(H, 3.1, 1.85, 2.1, 1.35); pane(H, H.L - 3.1, 1.85, 2.1, 1.35); pane(LODGE_WEST, 6, 5.3, 1.3, 1.2); pane(LODGE_WEST, 3.4, 1.85, 1.6, 1.3); pane(LODGE_WEST, 8.6, 1.85, 1.6, 1.3);
  const FOOT: [Face, number, number][] = [[H, 0, e - half], [H, e + half, H.L], [LODGE_WEST, 0, LODGE_WEST.L], [LODGE_END, 0, LODGE_END.L]];
  for (const [f, s0, s1] of FOOT) { panel(f, s0 - 0.03, s1 + 0.03, 0, 0.55, 0.06, 0.12, STONE); panel(f, s0 - 0.04, s1 + 0.04, 0.55, 0.6, 0.08, 0.17, 0x6a6561); for (let s = s0 + 0.6; s < s1 - 0.2; s += 0.6) panel(f, s - 0.008, s + 0.008, 0.02, 0.54, 0.122, 0.006, 0x33302e, fine); }
  slab(LODGE_WEST, 0.85, 0.58, 0.34, 10.6, 2.6, 0.24, 0xe4e5e2); disc(LODGE_WEST, 0.21, 0.02, 0x55595b, 10.5, 2.6, 0.42); slab(H, 0.3, 0.2, 0.25, H.L - 5.2, 2.75, 0.2, 0xd8dad8, fine);

  const add = (g: G[], m: THREE.Material, cast: boolean) => { for (const q of g) if (q.attributes.uv) q.deleteAttribute('uv'); const mesh = new THREE.Mesh(merge(g), m); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  const mat = masonry(2, THREE.DoubleSide);
  add(solid, mat, true); add([...fine, ...flowers], painted(0.7, 0, THREE.DoubleSide), false); add(glass, shopGlass('office'), false); add(wine, shopGlass('wine', 0.6), false);
  // the green pavilion has tinted panes: only a dim reflection, nothing of the inside
  const film = painted(0.05, 0.85); film.colorNode = T.vertexColor().rgb.mul(0.5); add(tinted, film, false);
  // water below the sills, at the drain pipes and the air conditioner; rust under the bolts of the ledge
  const marks = new Stains();
  for (const [f, s, y, w] of [[H, 3.1, 1.07, 2.4], [H, H.L - 3.1, 1.07, 2.4], [LODGE_WEST, 3.4, 1.1, 1.9], [LODGE_WEST, 8.6, 1.1, 1.9]] as const) marks.add(f, s, y, w, 0.5, 0.012, true);
  marks.add(LODGE_WEST, 6, 4.57, 1.6, 1.3, 0.012, true); marks.add(LODGE_WEST, 10.6, 2.3, 0.8, 1.6, 0.012, false, 0.5);
  for (const s of [0.34, e - 1.94, e + 1.94, H.L - 0.34]) marks.add(H, s, 3, 0.5, 2.4, 0.012, false, 0.15);
  for (const f of [LODGE_WEST, LODGE_END]) for (const s of [0.25, f.L - 0.25, f.L * 0.37]) marks.add(f, s, 3.1, 0.7, 2.3, 0.012);
  for (const s of [11.4, 21.6, 24.2, 27.2, 29.6]) marks.add(K, s, 3.05, 0.55, 1.9, 0.096, false, 0.25);
  for (const f of near) for (const s of [0.7, f.L * 0.6]) if (f.L > 1.4) marks.add(f, s, 3.05, 0.6, 1.8, 0.096, false, 0.2);
  marks.build(scene); halls.build(scene);
}
