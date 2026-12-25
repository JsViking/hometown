// Small things by the shops and along the street: boards on the pavement, crates of fruit, boxes, notices, wires from post to post.
import * as THREE from 'three/webgpu';
import { town, isCarRoad, rng, type P2 } from './map';
import { BAKERY, LODGE, type Face } from './places';
import { STREET } from './magnit';
import { heightOf } from './buildings';
import { box, cyl, merge, paint, painted, sign } from './util';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
export interface Post { x: number; z: number; h: number; r: number; yaw: number }

const cross = (a: P2, b: P2, c: P2, d: P2) => { const s = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };

/** `rows` are the lamp posts of each street in their order. */
export function buildStreet(scene: THREE.Scene, col: Collision, rows: Post[][], others: Post[]) {
  const g: G[] = [], wires: G[] = [], r = rng(818);
  const wire = (p: P2, q: P2, y0: number, y1: number, sag: number, w = 0.045) => {
    const n = 9, at = (t: number) => new THREE.Vector3(p[0] + (q[0] - p[0]) * t, y0 + (y1 - y0) * t - 4 * sag * t * (1 - t), p[1] + (q[1] - p[1]) * t);
    for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n), m = new THREE.Matrix4().lookAt(b, a, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5)); wires.push(box(w, w, a.distanceTo(b), 0, 0, 0, 0x17191b).applyMatrix4(m)); }
  };
  // from each post to its neighbours before and behind, and here and there across the street to a house
  const all = rows.flat(), tied = new Set<string>(), tie = (p: Post, q: Post) => { const a = all.indexOf(p), b = all.indexOf(q), key = `${Math.min(a, b)} ${Math.max(a, b)}`; if (tied.has(key)) return false; tied.add(key); return true; };
  all.forEach((p, i) => {
    const near = all.filter((q) => q !== p).map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).filter(({ d }) => d < 58).sort((a, b) => a.d - b.d), first = near[0];
    const second = first && near.find(({ q, d }) => ((q.x - p.x) * (first.q.x - p.x) + (q.z - p.z) * (first.q.z - p.z)) / (d * first.d) < -0.75);
    for (const e of [first, second]) if (e && tie(p, e.q)) { const { q, d } = e; wire([p.x, p.z], [q.x, q.z], p.h - 0.35, q.h - 0.35, d * 0.012); wire([p.x, p.z], [q.x, q.z], p.h - 0.6, q.h - 0.6, d * 0.017, 0.055); }
    if (i % 2) return;
    let best = 46, end: P2 | undefined, high = 0;
    for (const b of town.buildings) for (let j = 0; j < b.outer.length; j++) {
      const a = b.outer[j], c = b.outer[(j + 1) % b.outer.length], m: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], l = Math.hypot(m[0] - p.x, m[1] - p.z), H = heightOf(b);
      if (l > best || H < 4 || !town.roads.some((w) => isCarRoad(w) && !w.tunnel && w.pts.some((v, k) => k > 0 && cross([p.x, p.z], m, w.pts[k - 1], v)))) continue;
      best = l; end = m; high = Math.min(H - 0.3, 9.5);
    }
    if (end && high > 5.5) wire([p.x, p.z], end, p.h - 0.5, high, best * 0.018, 0.05);
  });
  const flat = (t: string, w: number, h: number, bg: string, fg: string, x: number, y: number, z: number, yaw: number, tilt = 0) => { const m = sign(t, w, h, bg, fg); m.userData.board.matt = true; m.position.set(x, y, z); m.rotation.set(tilt, yaw, 0, 'YXZ'); scene.add(m); };
  // notices on the posts, without telephone numbers
  const NOTES: [string, string, string][] = [['СДАМ КОМНАТУ', '#f4f1e6', '#22262a'], ['КУПЛЮ КВАРТИРУ', '#f3d94a', '#1b1b1b'], ['УРОКИ МАТЕМАТИКИ', '#f4f4f2', '#1d3f86'], ['ПРОПАЛ КОТ', '#f6f5f0', '#a01818'], ['РЕМОНТ ОКОН', '#dfeaf4', '#1d3f86'], ['ГРУЗЧИКИ', '#f08a2c', '#1b1b1b']];
  for (const p of [...rows.flat(), ...others]) for (let k = 0; k < 2; k++) {
    if (r() > 0.42) { r(); r(); r(); continue; }
    const [t, bg, fg] = NOTES[(r() * NOTES.length) | 0], yaw = p.yaw + (r() - 0.5) * 2.4 + k * Math.PI, y = 1.45 + r() * 0.4, o = p.r + 0.012, X = p.x + Math.sin(yaw) * o, Z = p.z + Math.cos(yaw) * o;
    g.push(box(0.19, 0.26, 0.004, 0, 0, 0, bg).rotateY(yaw).translate(X, y, Z)); flat(t, 0.185, 0.045, bg, fg, X + Math.sin(yaw) * 0.004, y + 0.08, Z + Math.cos(yaw) * 0.004, yaw);
    for (let i = 0; i < 4; i++) g.push(box(0.14 - (i % 2) * 0.04, 0.009, 0.002, 0, 0.02 - i * 0.03, 0.003, 0x6d6d6b).rotateY(yaw).translate(X, y, Z));
  }
  const put = (f: Face, q: G, s: number, o: number) => { const [x, z] = f.at(s, o); g.push(q.rotateY(f.yaw).translate(x, 0, z)); };
  /** A folding board on the pavement. */
  const board = (f: Face, s: number, o: number, turn: number, lines: [string, string, string][]) => {
    const [x, z] = f.at(s, o), yaw = f.yaw + turn;
    for (const k of [0, Math.PI]) {
      const a = yaw + k; g.push(box(0.62, 1.02, 0.025, 0, 0, 0, 0x4a2f1d).rotateX(-0.2).translate(0, 0.52, 0.12).rotateY(a).translate(x, 0, z));
      lines.forEach(([t, bg, fg], i) => { const h = 0.86 / lines.length, y = 0.52 + (0.43 - h * (i + 0.5)) * 0.98, d = 0.12 + 0.016 - (y - 0.52) * 0.203; flat(t, 0.54, h, bg, fg, x + Math.sin(a) * d, y, z + Math.cos(a) * d, a, -0.2); });
    }
    col.disc(x, z, 0.3);
  };
  board(BAKERY, 17.4, 2.7, 0.5, [['СВЕЖИЙ', '#20302a', '#f3e6bd'], ['ХЛЕБ', '#20302a', '#f3c25a'], ['с 8:00', '#20302a', '#f3f1ea']]);
  board(BAKERY, 26.9, 2.5, -0.4, [['ОВОЩИ', '#f2efe4', '#1c6a35'], ['ФРУКТЫ', '#f2efe4', '#b8261d']]);
  board(LODGE, 13.2, 2.1, 0.35, [['СКИДКИ', '#c4161c', '#ffffff'], ['НЕДЕЛИ', '#c4161c', '#ffe14a']]);
  // cardboard boxes, some with a strip of tape
  const carton = (f: Face, s: number, o: number, y: number, w: number, h: number, d: number, turn: number, c = 0xa57a4a) => put(f, merge([box(w, h, d, 0, h / 2, 0, c), box(0.06, 0.004, d + 0.004, 0, h, 0, 0xcdb78c), box(0.06, h * 0.3, d + 0.006, 0, h * 0.85, 0, 0xcdb78c), box(w * 0.4, h * 0.2, d + 0.004, w * 0.2, h * 0.35, 0, 0x7d5a34)]).rotateY(turn).translate(0, y, 0), s, o);
  const pallet = (f: Face, s: number, o: number) => { for (let i = 0; i < 5; i++) put(f, box(0.14, 0.022, 0.8, -0.5 + i * 0.25, 0.13, 0, 0x9a7a52), s, o); for (const z of [-0.33, 0, 0.33]) put(f, box(1.14, 0.1, 0.09, 0, 0.06, z, 0x84663f), s, o); };
  carton(BAKERY, 22, 0.5, 0, 0.5, 0.36, 0.4, 0.08); carton(BAKERY, 22.05, 0.48, 0.36, 0.42, 0.3, 0.36, -0.12, 0xb58a56); carton(BAKERY, 22.62, 0.52, 0, 0.4, 0.28, 0.42, 0.3); col.disc(...BAKERY.at(22.25, 0.5), 0.4);
  pallet(STREET, 8.7, 1.1); for (const [x, z, y, t] of [[-0.3, -0.15, 0, 0.05], [0.25, -0.12, 0, -0.06], [-0.05, 0.2, 0, 0.02], [-0.22, -0.1, 0.34, 0.1], [0.2, 0.02, 0.34, -0.1]]) carton(STREET, 8.7 + x, 1.1 + z, 0.142 + y, 0.48, 0.34, 0.34, t, y ? 0xb58a56 : 0xa57a4a); col.disc(...STREET.at(8.7, 1.1), 0.6);
  // crates of fruit and vegetables on a sloping stand by the grocery
  const FRUIT = [0xc9281f, 0xe9891c, 0x7fa52c, 0xd9b62a, 0x7a2a4a, 0xb5532a];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const s = 27.7 + i * 0.52, o = 0.42 + j * 0.42, y = 0.78 - j * 0.24, c = FRUIT[(i * 2 + j * 3) % 6], w = 0x9c7d50;
    put(BAKERY, merge([box(0.48, 0.02, 0.38, 0, y, 0, w), box(0.48, 0.13, 0.015, 0, y + 0.06, 0.19, w), box(0.48, 0.13, 0.015, 0, y + 0.06, -0.19, w), box(0.015, 0.13, 0.38, 0.24, y + 0.06, 0, w), box(0.015, 0.13, 0.38, -0.24, y + 0.06, 0, w), box(0.05, y, 0.05, -0.2, y / 2, 0, 0x55595b), box(0.05, y, 0.05, 0.2, y / 2, 0, 0x55595b)]), s, o);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) put(BAKERY, paint(new THREE.SphereGeometry(0.045, 7, 5).translate(-0.18 + a * 0.09 + (r() - 0.5) * 0.02, y + 0.09 + r() * 0.03, -0.14 + b * 0.09), new THREE.Color(c).multiplyScalar(0.8 + r() * 0.35)), s, o);
  }
  { const [x, z] = BAKERY.at(28.5, 0.65); col.box(x, z, 1.05, 0.45, BAKERY.yaw, 1); }
  // sheets of paper on the cream wall between the shops
  const [hx, hz] = BAKERY.at(23.05, 0.105); flat('ОБЪЯВЛЕНИЯ', 0.62, 0.1, '#14408c', '#ffffff', hx, 2.02, hz, BAKERY.yaw);
  [[22.8, 1.8, 0], [23.05, 1.77, 2], [23.3, 1.81, 3], [22.9, 1.45, 1], [23.2, 1.47, 5]].forEach(([s, y, n]) => { const [x, z] = BAKERY.at(s, 0.1), [t, bg, fg] = NOTES[n]; put(BAKERY, box(0.19, 0.26, 0.004, 0, y, 0, bg), s, 0.099); flat(t, 0.18, 0.045, bg, fg, x + BAKERY.n[0] * 0.004, y + 0.08, z + BAKERY.n[1] * 0.004, BAKERY.yaw); });
  const mat = painted(0.85), add = (list: G[], cast: boolean) => { if (!list.length) return; const m = new THREE.Mesh(merge(list), mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); };
  add(g.map((q) => { if (q.attributes.uv) q.deleteAttribute('uv'); return q; }), true); add(wires, false);
}
