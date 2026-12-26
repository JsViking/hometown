// The open-air gym in the green between the school and Зональная, after a photo taken from its southern end: bars and ladders on dark posts,
// parallel bars, a round slatted seat, two tables for table tennis. The photo is of winter, so the surface under the snow is a guess.
import * as THREE from 'three/webgpu';
import { town, type P2 } from './map';
import { box, cyl, merge, paint, painted } from './util';
import { plate, Sheet } from './busstop';
import { children, crossing } from './endwall';
import { patchy } from './textures';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
/** Own axes: u to the east, v to the north as in the photo; the middle of the place. */
const C: P2 = [-2.2, -161], at = (u: number, v: number): P2 => [C[0] + u, C[1] - v];
/** Trees that stand where the photo has none. */
export const openHere = (x: number, z: number) => Math.hypot(x - C[0], z - C[1]) < 12.5 || Math.hypot(x + 9.4, z + 74.4) < 1.5 || Math.hypot(x + 17.6, z + 68.3) < 1.5;

const NAVY = 0x222b36, STEEL = 0xa9aeb1, WOOD = 0xb08a5e, H = 2.55;
const tube = (a: number[], b: number[], r: number, c: number, seg = 14) => { const p = new THREE.Vector3(...(a as [number, number, number])), q = new THREE.Vector3(...(b as [number, number, number])), d = q.clone().sub(p), l = d.length(); return paint(new THREE.CylinderGeometry(r, r, l, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), c); };
const bent = (pts: number[][], r: number, c: number) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number]))), false, 'catmullrom', 0.25), 48, r, 14), c);

export function buildSportsGround(scene: THREE.Scene, col: Collision) {
  const area = town.areas.find((a) => a.sport === 'skateboard' && Math.abs(a.pts[0][0] + 9.7) < 1 && Math.abs(a.pts[0][1] + 169.6) < 1); if (!area) return;
  const add = (g: G, m: THREE.Material, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; scene.add(o); };
  // grey rubber with a kerb around it; the outline of the map is rounded off
  const line = new THREE.CatmullRomCurve3(area.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal').getPoints(110).slice(0, -1), ring = (k: number) => line.map((p) => { const d = Math.hypot(p.x - C[0], p.z - C[1]); return new THREE.Vector2(C[0] + (p.x - C[0]) * (1 + k / d), -(C[1] + (p.z - C[1]) * (1 + k / d))); });
  add(new THREE.ShapeGeometry(new THREE.Shape(ring(0.2))).rotateX(-Math.PI / 2).translate(0, 0.035, 0), patchy(new THREE.Color(0x6d6f70), new THREE.Color(0x5b5e60), 'plaster'), false);
  const kerb = new THREE.Shape(ring(0.32)); kerb.holes.push(new THREE.Path(ring(0.2))); add(paint(new THREE.ExtrudeGeometry(kerb, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2), 0xa5a49e), painted(0.9), false);

  const dark: G[] = [], bright: G[] = [], wood: G[] = [], colour: G[] = [];
  const set = (u: number, v: number, turn: number) => { const m = new THREE.Matrix4().makeRotationY(turn).setPosition(...([at(u, v)[0], 0, at(u, v)[1]] as [number, number, number])); return { to: (list: G[], ...g: G[]) => list.push(...g.map((q) => (q.index ? q.toNonIndexed() : q).applyMatrix4(m))), w: (x: number, z: number): P2 => { const p = new THREE.Vector3(x, 0, z).applyMatrix4(m); return [p.x, p.z]; } }; };
  type Kit = ReturnType<typeof set>;
  const post = (k: Kit, x: number, z: number, h = H) => { k.to(dark, cyl(0.055, 0.055, h, x, h / 2, z, NAVY, 22), cyl(0.06, 0.06, 0.03, x, h + 0.015, z, 0x11161c, 22), cyl(0.1, 0.1, 0.025, x, 0.05, z, 0x3a424c, 22)); for (const y of [H - 0.12, 1.3]) if (y < h) k.to(bright, cyl(0.064, 0.064, 0.05, x, y, z, 0x8e9497, 22)); const p = k.w(x, z); col.disc(p[0], p[1], 0.08); };
  const bar = (k: Kit, x0: number, z0: number, x1: number, z1: number, y: number, r = 0.017) => k.to(bright, tube([x0, y, z0], [x1, y, z1], r, STEEL));

  // left: wall bars, a bridge of rungs, a high bar with rings and a sloping board
  const a = set(-6.0, 0.4, 0.42);
  for (const [x, z] of [[-1.5, 1.1], [-0.4, 1.1], [-1.5, -1.3], [-0.4, -1.3], [0.9, -1.3], [1.0, 1.1], [2.3, 1.1]]) post(a, x, z);
  for (let i = 0; i < 7; i++) bar(a, -1.5, 1.1, -0.4, 1.1, 0.4 + i * 0.32); for (const x of [-1.5, -0.4]) bar(a, x, 1.1, x, -1.3, 2.38, 0.024); for (let i = 1; i < 8; i++) bar(a, -1.5, 1.1 - i * 0.3, -0.4, 1.1 - i * 0.3, 2.38);
  bar(a, -0.4, -1.3, 0.9, -1.3, 2.2); bar(a, -0.4, 1.1, 1.0, 1.1, 1.45); bar(a, 1.0, 1.1, 2.3, 1.1, 2.38);
  for (const x of [1.42, 1.88]) a.to(colour, tube([x, 2.36, 1.1], [x, 1.72, 1.1], 0.009, 0x2f7d4a, 8), paint(new THREE.TorusGeometry(0.09, 0.013, 10, 30).translate(x, 1.62, 1.1), 0x2f7d4a));
  a.to(dark, paint(plate(0.34, 1.75, 0.045, 0.03, 0.01).rotateX(-Math.PI / 2 + 0.42).translate(1.65, 0.44, 0.3), 0x1c2229)); a.to(bright, tube([1.35, 0.8, 1.1], [1.95, 0.8, 1.1], 0.02, STEEL));

  // right: a high bar and a tower of rungs on four posts
  const b = set(6.0, 3.1, -0.2);
  for (const [x, z] of [[-2.4, 0.4], [-1.1, 0.4], [0.3, 0.7], [1.5, 0.7], [0.3, -0.7], [1.5, -0.7]]) post(b, x, z);
  bar(b, -2.4, 0.4, -1.1, 0.4, 2.36); bar(b, -2.4, 0.4, -1.1, 0.4, 1.05); bar(b, -1.1, 0.4, 0.3, 0.7, 2.2); for (let i = 0; i < 6; i++) bar(b, 0.3, 0.7, 0.3, -0.7, 0.45 + i * 0.38); bar(b, 0.3, 0.7, 1.5, 0.7, 2.38); bar(b, 0.3, -0.7, 1.5, -0.7, 1.9); bar(b, 1.5, 0.7, 1.5, -0.7, 2.38); for (let i = 0; i < 3; i++) bar(b, 0.3, 0.7, 1.5, 0.7, 0.6 + i * 0.4);

  // parallel bars: two hoops on thick grey posts
  const p = set(0.9, -5.4, 0.1);
  for (const z of [-0.28, 0.28]) { p.to(bright, bent([[-1.2, 0.8, z], [-1.2, 1.16, z], [-1.05, 1.28, z], [0, 1.28, z], [1.05, 1.28, z], [1.2, 1.16, z], [1.2, 0.8, z]], 0.021, 0xc3c7c9)); for (const x of [-1.2, 1.2]) { p.to(bright, cyl(0.055, 0.055, 0.92, x, 0.46, z, 0x8b9194, 22), cyl(0.045, 0.055, 0.03, x, 0.935, z, 0x777d80, 22)); const w = p.w(x, z); col.disc(w[0], w[1], 0.08); } }
  // a low arch for push-ups
  const l = set(-3.0, 4.0, 0.3); l.to(dark, bent([[-0.95, 0.03, 0], [-0.8, 0.3, 0], [-0.2, 0.62, 0], [0.5, 0.66, 0]], 0.028, NAVY), cyl(0.05, 0.05, 0.95, 0.5, 0.475, 0, NAVY, 20), cyl(0.05, 0.05, 0.95, 1.1, 0.475, 0, NAVY, 20)); bar(l, 0.5, 0, 1.1, 0, 0.8, 0.022); { const q = l.w(0.1, 0); col.box(q[0], q[1], 1.0, 0.06, 0.3, 0.6); }

  // the round seat: slats that run out from the middle, a dark skirt set back below them
  const r = set(-1.3, 0.2, 0), R = 1.7, RI = 1.02, N = 132;
  for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, tone = [WOOD, 0xa67f54, 0xb99468, 0xad875b][(i * 7) % 4]; r.to(wood, box(R - RI, 0.045, 0.058, (R + RI) / 2, 0.45, 0, tone).rotateY(t), box(0.045, 0.13, 0.058, R - 0.0, 0.385, 0, tone).rotateY(t)); }
  for (let i = 0; i < 13; i++) { const z = -0.93 + (i * 1.86) / 12, half = Math.sqrt(Math.max(0, 0.985 ** 2 - (Math.abs(z) + 0.065) ** 2)); if (half > 0.1) r.to(wood, box(2 * half, 0.045, 0.142, 0, 0.45, z, i % 2 ? 0xa9845a : 0xb18d62)); }
  r.to(dark, cyl(1.45, 1.45, 0.3, 0, 0.2, 0, 0x1a1f25, 64), paint(new THREE.TorusGeometry(1.0, 0.014, 8, 80).rotateX(Math.PI / 2).translate(0, 0.468, 0), 0x2a3038)); { const n = 14; for (let i = 0; i < n; i++) { const s = (i / n) * Math.PI * 2; r.to(dark, box(0.08, 0.42, 0.05, 1.56, 0.21, 0, 0x1a1f25).rotateY(s)); } const w = r.w(0, 0); col.disc(w[0], w[1], R); }

  // tennis tables: a pale top with rounded corners, splayed legs of flat bar, a net of punched sheet
  for (const [u, v, turn] of [[6.4, -3.6, -0.12], [-2.4, 6.4, 0.16]] as const) {
    const t = set(u, v, turn);
    t.to(colour, paint(plate(2.74, 1.525, 0.05, 0.12, 0.008).rotateX(-Math.PI / 2).translate(0, 0.735, 0), 0xc9c2b2)); t.to(dark, paint(plate(2.6, 1.4, 0.03, 0.1, 0.004).rotateX(-Math.PI / 2).translate(0, 0.69, 0), 0x1c2127));
    t.to(bright, box(2.7, 0.002, 0.012, 0, 0.7615, 0, 0xf2f2ee), box(2.6, 0.002, 0.02, 0, 0.7615, 0.735, 0xf2f2ee), box(2.6, 0.002, 0.02, 0, 0.7615, -0.735, 0xf2f2ee), box(0.02, 0.002, 1.4, 1.345, 0.7615, 0, 0xf2f2ee), box(0.02, 0.002, 1.4, -1.345, 0.7615, 0, 0xf2f2ee));
    for (const x of [-1, 1]) for (const z of [-0.45, 0.45]) t.to(dark, box(0.11, 0.76, 0.09, 0, 0, 0, NAVY).rotateZ(x * 0.38).translate(x * 0.92, 0.37, z)); for (const z of [-0.45, 0.45]) t.to(dark, box(0.1, 0.72, 0.09, 0, 0, 0, NAVY).rotateZ(z > 0 ? 0.3 : -0.3).translate(0, 0.36, z)); for (const x of [-1.07, 1.07]) t.to(dark, box(0.12, 0.03, 1.15, x, 0.055, 0, NAVY));
    for (const y of [0.785, 0.9]) t.to(dark, box(0.02, 0.022, 1.6, 0, y, 0, 0x15191e)); for (let i = 0; i <= 32; i++) t.to(dark, box(0.014, 0.115, i % 16 ? 0.012 : 0.04, 0, 0.842, -0.79 + i * 0.0494, 0x15191e)); t.to(dark, box(0.01, 0.012, 1.58, 0, 0.842, 0, 0x15191e));
    const w = t.w(0, 0); col.box(w[0], w[1], 1.37, 0.76, turn, 0.9);
  }

  // a bench at the back and signs of the crossings on both sides of the green
  const s = set(-6.4, 5.4, 2.2); for (let i = 0; i < 5; i++) s.to(wood, box(1.9, 0.035, 0.085, 0, 0.45, -0.2 + i * 0.1, WOOD)); for (let i = 0; i < 3; i++) s.to(wood, box(1.9, 0.09, 0.032, 0, 0.6 + i * 0.12, -0.27 - i * 0.03, WOOD)); for (const x of [-0.75, 0.75]) s.to(dark, box(0.06, 0.45, 0.42, x, 0.225, 0, NAVY), box(0.05, 0.5, 0.04, x, 0.68, -0.3, NAVY)); { const w = s.w(0, 0); col.box(w[0], w[1], 0.95, 0.28, 2.2, 0.8); }
  const sheet = new Sheet(640, 320), prints: G[] = [], pics = [sheet.add(300, 300, (g) => children(g, 300)), sheet.add(300, 300, (g) => crossing(g, 300))];
  const sign = ([x, z]: P2, turn: number, both: boolean) => { bright.push(cyl(0.03, 0.03, 3.1, x, 1.55, z, 0x9aa0a2, 18).toNonIndexed()); col.disc(x, z, 0.06); pics.slice(both ? 0 : 1).forEach((c, i) => { const y = 2.7 - i * 0.78, g = new THREE.PlaneGeometry(0.75, 0.75), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (c.x + uv.getX(k) * c.w) / sheet.W, 1 - (c.y + (1 - uv.getY(k)) * c.h) / sheet.H); prints.push(g.translate(0, y, 0.052).rotateY(turn).translate(x, 0, z).toNonIndexed()); bright.push(box(0.75, 0.75, 0.012, 0, y, 0.042, 0x8f9598).toNonIndexed().rotateY(turn).translate(x, 0, z)); }); };
  sign([8.1, -172.6], 0.3, false); sign([-22.4, -170], 0.3, true);

  add(merge(dark), painted(0.42, 0.2)); add(merge(bright), painted(0.35, 0.6)); add(merge(wood), painted(0.7)); add(merge(colour), painted(0.5));
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; add(merge(prints), new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.4 }), false);
}
