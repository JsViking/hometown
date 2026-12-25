// Small shops on the ground floor of 2 к1, on the two sides without entrances to the flats: each has its own door, stair and sign.
import * as THREE from 'three/webgpu';
import { masonry } from './textures';
import { box, cyl, merge, paint, sign } from './util';
import { Face } from './places';
import { Halls, type Hall, type Kind } from './halls';
import type { P2 } from './map';
import type { Collision } from './collision';

/** Towards the car park behind the house, and along Зональная; the walls are divided into this many bays, counted from the right. */
const BACK = new Face([-38.77, 168.23], [-141.6, 78.84]), STREET = new Face([33.63, 104.59], [-20.18, 166.49]);
const BAYS = new Map([[BACK, 40], [STREET, 24]]);
const FLOOR = 1.05, HEAD = 3.06, BAND = 3.1, TOP = 3.84, LANDING = 1.5, RUN = 0.32, STEPS = 6, FOOT = LANDING + RUN * (STEPS - 1), COURT = 4.7;

interface Shop {
  f: Face; from: number; to: number; name: string; note: string; kind: Kind;
  /** The wall round the windows, the frames, the sign and its letters. */
  wall: number; frame: number; bg: string; fg: string;
  /** Where the door is along the front, 0..1; what shelters it; where the path from it ends. */
  door: number; roof: 'arc' | 'flat' | 'none'; path: number;
}
const SHOPS: Shop[] = [
  { f: BACK, from: 28, to: 30, name: 'ПРОДУКТЫ', note: '8:00 – 23:00', kind: 'grocery', wall: 0xd9d3c4, frame: 0x3a3f42, bg: '#1f7a3a', fg: '#ffffff', door: 0.5, roof: 'flat', path: 8.3 },
  { f: BACK, from: 25, to: 26, name: 'ОВОЩИ ФРУКТЫ', note: '9:00 – 21:00', kind: 'greens', wall: 0xc9cfc0, frame: 0xe6e8e6, bg: '#e8e4d2', fg: '#2c7a2b', door: 0.76, roof: 'none', path: 8.3 },
  { f: BACK, from: 21, to: 23, name: 'АПТЕКА', note: '9:00 – 22:00', kind: 'pharmacy', wall: 0xe3e6e5, frame: 0xe9ebea, bg: '#f1f4f2', fg: '#12834a', door: 0.5, roof: 'arc', path: 8.3 },
  { f: BACK, from: 14, to: 16, name: 'САЛОН КРАСОТЫ', note: '10:00 – 21:00', kind: 'salon', wall: 0x8f8a86, frame: 0x2b2a2c, bg: '#2f2a30', fg: '#ecd9c4', door: 0.5, roof: 'flat', path: 8.3 },
  { f: BACK, from: 11, to: 12, name: 'РЕМОНТ ОБУВИ', note: '10:00 – 20:00', kind: 'shoes', wall: 0xc2b6a2, frame: 0x4a342a, bg: '#6b2a20', fg: '#f6ead2', door: 0.24, roof: 'none', path: 8.3 },
  { f: STREET, from: 7, to: 9, name: 'ПЕКАРНЯ', note: '8:00 – 21:00', kind: 'bakery', wall: 0xd8c3a0, frame: 0x4a3226, bg: '#4a2d1f', fg: '#f7e3b8', door: 0.5, roof: 'arc', path: 12.6 },
  { f: STREET, from: 14, to: 16, name: 'ФЕРМЕРСКИЕ ПРОДУКТЫ', note: '9:00 – 21:00', kind: 'farm', wall: 0xcfd2c6, frame: 0x34463a, bg: '#2f5b3c', fg: '#fbf6e2', door: 0.5, roof: 'flat', path: 15.6 },
];
/** Where a shop begins and ends along its wall, and where its door is. */
const span = (p: Shop) => { const w = p.f.L / BAYS.get(p.f)!, s0 = p.f.L - (p.to + 1) * w, s1 = p.f.L - p.from * w; return { s0, s1, m: s0 + (s1 - s0) * p.door }; };
const within = (p: Shop, x: number, z: number, side: number, out: number) => {
  const { s0, s1 } = span(p), dx = x - p.f.b[0], dz = z - p.f.b[1], s = dx * p.f.u[0] + dz * p.f.u[1], o = dx * p.f.n[0] + dz * p.f.n[1];
  return s > s0 - side && s < s1 + side && o > -0.5 && o < out;
};
/** A bay whose middle is here has a shop instead of its window on the ground floor. */
export const shopAt = (x: number, z: number) => SHOPS.some((p) => within(p, x, z, 0, 0.5));
export const SHOP_GROUND = {
  /** A paved court before each shop and a path from it over the lawn. */
  walks: SHOPS.flatMap((p) => { const { s0, s1, m } = span(p); return [p.f.quad(s0 + 0.2, s1 - 0.2, 0.3, COURT), p.f.quad(m - 1.2, m + 1.2, COURT - 0.2, p.path)]; }) as P2[][],
  noTrees: SHOPS.filter((p) => p.f === STREET).map((p) => { const { s0, s1 } = span(p); return p.f.quad(s0 - 1, s1 + 1, 0, 8); }) as P2[][],
  clear: (x: number, z: number) => SHOPS.some((p) => within(p, x, z, 0.7, COURT + 0.8) || (within(p, x, z, 0, p.path) && Math.abs((x - p.f.b[0]) * p.f.u[0] + (z - p.f.b[1]) * p.f.u[1] - span(p).m) < 2)),
};

export function buildFrontShops(scene: THREE.Scene, col: Collision) {
  const solid: THREE.BufferGeometry[] = [], fine: THREE.BufferGeometry[] = [], halls = new Halls();
  const STEEL = 0x9ba1a5, STONE = 0xa3a19b, FOOT_TILE = 0x5d5a57, tone = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
  SHOPS.forEach((p, i) => {
    const { f, frame } = p, { s0, s1, m } = span(p), a = s0 + 0.16, b = s1 - 0.16;
    const put = (g: THREE.BufferGeometry, s: number, o = 0, list = solid) => { const [x, z] = f.at(s, o); list.push(g.rotateY(f.yaw).translate(x, 0, z)); };
    const slab = (w: number, h: number, d: number, s: number, y: number, o: number, c: number, list = solid) => put(box(w, h, d, 0, y, 0, c), s, o, list);
    /** By its edges: from s0 to s1, from y0 to y1; `o` is its middle. */
    const panel = (x0: number, x1: number, y0: number, y1: number, o: number, d: number, c: number, list = solid) => slab(x1 - x0, y1 - y0, d, (x0 + x1) / 2, (y0 + y1) / 2, o, c, list);
    const text = (t: string, w: number, h: number, bg: string, fg: string, s: number, y: number, o: number) => {
      const board = sign(t, w, h, bg, fg), [x, z] = f.at(s, o);
      board.userData.board.matt = true; board.position.set(x, y, z); board.rotation.y = f.yaw; scene.add(board);
    };
    const room: Hall = { kind: p.kind, s0: a, s1: b, floor: FLOOR, high: 2.6, deep: 4.6, middle: 2.1 };
    /** Panes with upright bars, showing the room. */
    const glazed = (x0: number, x1: number, y0: number, y1: number, parts: number, o: number, bar = 0.07) => {
      halls.pane(f, x0, x1, y0, y1, o + 0.015, room);
      for (const y of [y0, y1]) panel(x0 - bar / 2, x1 + bar / 2, y - bar / 2, y + bar / 2, o + 0.03, 0.08, frame, fine);
      for (let k = 0; k <= parts; k++) { const s = x0 + ((x1 - x0) * k) / parts; panel(s - bar / 2, s + bar / 2, y0, y1, o + 0.03, 0.08, frame, fine); }
    };

    // ---- the front: tiles at the foot, sheets with seams round the glass
    panel(a, b, 0, FLOOR, 0.06, 0.12, FOOT_TILE); panel(a, b, FLOOR, TOP, 0.045, 0.09, p.wall); panel(a, b, FLOOR - 0.03, FLOOR + 0.03, 0.08, 0.16, tone(p.wall, 0.7));
    for (let s = a + 0.6; s < b - 0.2; s += 0.6) panel(s - 0.006, s + 0.006, 0, FLOOR - 0.03, 0.122, 0.006, 0x3f3d3b, fine);
    for (const y of [0.35, 0.7]) panel(a, b, y - 0.006, y + 0.006, 0.122, 0.006, 0x3f3d3b, fine);
    for (const s of [a, b]) panel(s - 0.06, s + 0.06, 0, TOP, 0.07, 0.14, tone(p.wall, 0.75));
    for (const [x0, x1] of [[a + 0.35, m - 1.05], [m + 1.05, b - 0.35]]) {
      if (x1 - x0 < 0.6) continue;
      glazed(x0, x1, FLOOR + 0.28, HEAD - 0.06, Math.max(1, Math.round((x1 - x0) / 1.25)), 0.1);
      panel(x0 - 0.08, x1 + 0.08, FLOOR + 0.2, FLOOR + 0.25, 0.17, 0.2, 0xc9ccca, fine); // the sill
    }
    // a glazed door with a narrow pane beside it and one over both
    panel(m - 0.86, m + 0.86, FLOOR, HEAD, 0.08, 0.1, frame);
    glazed(m - 0.78, m - 0.32, FLOOR + 0.12, 2.98, 1, 0.13, 0.06); glazed(m - 0.24, m + 0.78, FLOOR + 0.2, 2.98, 1, 0.13, 0.09);
    panel(m - 0.24, m + 0.78, FLOOR + 0.98, FLOOR + 1.03, 0.19, 0.04, STEEL, fine); slab(0.04, 0.5, 0.05, m - 0.12, FLOOR + 1.15, 0.22, 0xc9ccce, fine);
    text(p.note, 0.4, 0.14, '#f2f3f0', '#24282a', m + 0.32, FLOOR + 1.5, 0.165); text('ОТКРЫТО', 0.4, 0.12, '#1b7f3f', '#ffffff', m + 0.32, FLOOR + 1.35, 0.165);

    // ---- the sign, lamps over it
    const half = (b - a) / 2 - 0.12, c = (a + b) / 2;
    panel(a + 0.1, b - 0.1, BAND, TOP, 0.17, 0.2, new THREE.Color(p.bg).getHex()); panel(a + 0.06, b - 0.06, TOP, TOP + 0.05, 0.19, 0.28, tone(p.wall, 0.6));
    text(p.name, Math.min(half * 2 - 0.3, p.name.length * 0.44 + 0.5), 0.62, p.bg, p.fg, c, (BAND + TOP) / 2, 0.275);
    if (p.kind === 'pharmacy') {
      // a green cross square to the wall
      const s = a + 0.12; slab(0.05, 0.05, 0.6, s, 2.75, 0.4, STEEL, fine);
      for (const [h, d] of [[0.66, 0.22], [0.22, 0.66]]) { slab(0.12, h, d, s, 2.75, 0.78, 0x159a52, fine); slab(0.13, h * 0.8, d * 0.8, s, 2.75, 0.78, 0x7fe0a4, fine); }
    }

    // ---- the stair: a landing, steps down from it, rails, two tracks for prams
    const W = 1.15, ease = Math.atan2(FLOOR, FOOT - LANDING), l = Math.hypot(FLOOR, FOOT - LANDING);
    slab(W * 2, FLOOR, LANDING, m, FLOOR / 2, LANDING / 2, STONE); slab(W * 2 + 0.06, 0.05, LANDING + 0.03, m, FLOOR - 0.02, LANDING / 2 + 0.01, 0x8b8883);
    slab(1.1, 0.02, 0.6, m + 0.27, FLOOR + 0.015, 0.55, 0x2c2e30, fine);
    for (let k = 1; k < STEPS; k++) { const h = FLOOR - (k * FLOOR) / STEPS, o = LANDING + RUN * (k - 0.5); slab(W * 2, h, RUN, m, h / 2, o, STONE); if (k === 1 || k === STEPS - 1) slab(W * 2, 0.012, 0.07, m, h + 0.004, o + RUN / 2 - 0.04, 0xd2a92c, fine); }
    for (const x of [-W + 0.05, W - 0.05]) {
      for (const h of [0.5, 0.95]) { slab(0.045, 0.045, LANDING, m + x, FLOOR + h, LANDING / 2, STEEL, fine); put(box(0.045, 0.045, l, 0, 0, 0, STEEL).rotateX(ease).translate(0, FLOOR / 2 + h, 0), m + x, (LANDING + FOOT) / 2, fine); }
      for (const [o, y] of [[0.16, FLOOR], [LANDING, FLOOR], [FOOT, 0]]) slab(0.045, 0.97, 0.045, m + x, y + 0.485, o, STEEL, fine);
    }
    for (const x of [0.45, 0.85]) put(box(0.12, 0.03, l + 0.15, 0, 0, 0, 0x6f7578).rotateX(ease).translate(0, FLOOR / 2 + 0.1, 0), m + x, (LANDING + FOOT) / 2 + 0.03, fine);
    const at = (s: number, o: number) => f.at(m + s, o);
    col.floor(at(0, 0), at(0, LANDING), W, FLOOR); col.floor(at(0, FOOT), at(0, LANDING), W, 0, FLOOR);
    for (const x of [-W, W]) col.segment(...at(x, 0), ...at(x, FOOT), 2);
    col.segment(...at(-W, FOOT), ...at(W, FOOT), 0.15);

    // ---- a roof over the landing; the balconies shelter the others
    if (p.roof === 'flat') {
      slab(W * 2 + 0.7, 0.12, 1.75, m, 4.02, 0.95, tone(new THREE.Color(p.bg).getHex(), 0.9)); slab(W * 2 + 0.6, 0.02, 1.65, m, 3.95, 0.95, 0xdfe1df, fine);
      for (const x of [-W - 0.15, W + 0.15]) put(box(0.035, 0.035, 1.75, 0, 0, 0, STEEL).rotateX(0.42).translate(0, 4.42, 0), m + x, 0.88, fine);
    } else if (p.roof === 'arc') {
      const R = 1.9, turn = 0.8, n = 9;
      for (let k = 0; k < n; k++) { const q = -turn + (2 * turn * (k + 0.5)) / n; put(box((2 * turn * R) / n + 0.02, 0.03, 1.7, 0, R, 0, 0x6f8fa0).rotateZ(-q).translate(0, 4.45 - R, 0), m, 0.95); }
      for (const o of [0.2, 1.72]) for (let k = 0; k < n; k++) { const q = -turn + (2 * turn * (k + 0.5)) / n; put(box((2 * turn * R) / n + 0.03, 0.05, 0.05, 0, R - 0.04, 0, 0x3c4246).rotateZ(-q).translate(0, 4.45 - R, 0), m, o, fine); }
      const e = Math.sin(turn) * R, y = 4.45 - R + Math.cos(turn) * R - 0.04; slab(e * 2, 0.05, 0.05, m, y, 1.72, 0x3c4246, fine);
      for (const x of [-e, e]) { slab(0.05, 0.05, 1.65, m + x, y, 0.95, 0x3c4246, fine); slab(0.07, y, 0.07, m + x, y / 2, 1.72, 0x3c4246); col.disc(...at(x, 1.72), 0.05); }
    }
    // a litter bin by the steps, a pot with a trimmed box tree on the other side
    const q = p.door < 0.4 ? 1 : -1;
    put(cyl(0.15, 0.19, 0.55, 0, 0.28, 0, 0x2f3336), m + q * 1.55, 3.2); col.disc(...at(q * 1.55, 3.2), 0.2);
    if (i % 2 === 0 || p.roof === 'arc') for (const x of [-1.75, 1.75]) { slab(0.46, 0.45, 0.46, m + x, 0.225, 2.35, 0x77706a); slab(0.38, 0.02, 0.38, m + x, 0.455, 2.35, 0x2a2119, fine); const g = new THREE.IcosahedronGeometry(0.33, 2), v = g.attributes.position; for (let k = 0; k < v.count; k++) { const j = 0.92 + 0.12 * Math.sin(v.getX(k) * 31 + v.getY(k) * 47 + v.getZ(k) * 23); v.setXYZ(k, v.getX(k) * j, v.getY(k) * j, v.getZ(k) * j); } g.computeVertexNormals(); put(paint(g, 0x3f6a2c).translate(0, 0.76, 0), m + x, 2.35); col.disc(...at(x, 2.35), 0.28); }
  });
  const mat = masonry(), add = (g: THREE.BufferGeometry[], cast: boolean) => { const mesh = new THREE.Mesh(merge(g), mat); mesh.castShadow = cast; mesh.receiveShadow = true; scene.add(mesh); };
  add(solid, true); add(fine, false); halls.build(scene);
}
