// Balconies of 2 к1 on the side of the street, from photos: the outer ones of every four stand forward as boxes with cut corners, the middle ones are shallow; every flat has glazed its own in its own way.
import * as THREE from 'three/webgpu';
import { AMOUNT, layer, nearby, onBox } from './textures';
import { T, box, cyl, instanced, merge, noiseTexture, paint, painted, place } from './util';

type G = THREE.BufferGeometry;
type V = [number, number];
/** Width of a bay the shapes are drawn for; others are stretched. */
const BAY = 3.4, SILL = 1.05, CUT = 0.32;
const DEPTH = { out: 1.4, mid: 0.8 };
export type Shape = keyof typeof DEPTH;

/** Concrete with upright grooves, soot running down from the rail and a paint of its own for every flat. */
function parapetMaterial() {
  const { attribute, positionGeometry: p, positionWorld: w, texture, vec2, vec3, mix, smoothstep, fract, abs, fwidth, hash, instanceIndex, step, float } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  const along = p.x.add(p.z), pitch = along.div(0.115), near = smoothstep(0.5, 0.15, fwidth(pitch)), front = step(0.17, p.y).mul(step(p.y, SILL - 0.03));
  const groove = mix(float(0.86), mix(float(0.7), float(1), smoothstep(0.1, 0.26, abs(fract(pitch).sub(0.5)))), near);
  const h = hash(instanceIndex), clean = step(0.86, h), tone = mix(vec3(0.94, 0.93, 0.89), vec3(0.8, 0.86, 0.88), step(0.55, hash(instanceIndex.add(37)))).mul(hash(instanceIndex.add(71)).mul(0.2).add(0.64));
  const run = texture(noiseTexture(), vec2(w.x.add(w.z).mul(0.55), w.y.mul(0.03))).g, patch = texture(noiseTexture(), vec2(w.x.add(w.z), w.y).mul(0.09)).b;
  const soot = smoothstep(0.42, 0.78, run.mul(0.75).add(patch.mul(0.35)).add(p.y.mul(0.08))).mul(clean.oneMinus()).mul(front);
  const wall = mix(tone.mul(groove), vec3(0.88), clean), skin = onBox(float(layer('concrete')), 2);
  m.colorNode = attribute('color', 'vec3').mul(mix(vec3(1), wall, front)).mul(mix(vec3(1), vec3(0.46, 0.43, 0.38), soot)).mul(mix(vec3(1), skin.ratio, AMOUNT.mul(nearby(30, 0.3)).mul(0.6)));
  m.normalNode = skin.normal(AMOUNT.mul(0.5));
  return m;
}

/** Panes with curtains, blinds or nothing behind them. */
function paneMaterial() {
  const { positionGeometry: p, positionWorld: w, texture, vec2, vec3, mix, step, hash, instanceIndex, float, floor } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.07, metalness: 0.5, side: THREE.DoubleSide });
  const part = floor(p.x.div(0.85).add(8)), h = hash(instanceIndex.mul(17).add(part.mul(5))), h2 = hash(instanceIndex.mul(13).add(part.mul(3)).add(501));
  const cloth = step(0.62, h), folds = texture(noiseTexture(), vec2(w.x.add(w.z).mul(1.9), 0.3)).r.mul(0.4).add(0.68);
  m.colorNode = mix(vec3(0.22, 0.28, 0.33).mul(h2.mul(0.7).add(0.5)), mix(vec3(0.72, 0.7, 0.64), vec3(0.46, 0.52, 0.56), h2).mul(folds), cloth.mul(0.85));
  m.metalnessNode = mix(float(0.62), float(0.1), cloth);
  return m;
}

/** The line of the front seen from above, from the left to the right. */
const line = (s: Shape): V[] => { const a = BAY / 2 - 0.04, d = DEPTH[s]; return s === 'out' ? [[-a, 0], [-a, d - CUT], [-a + CUT, d], [a - CUT, d], [a, d - CUT], [a, 0]] : [[-a, d], [a, d]]; };

function body(s: Shape) {
  const g: G[] = [], pts = line(s), d = DEPTH[s], a = BAY / 2 - 0.04;
  const plan = new THREE.Shape((s === 'out' ? pts : [[-a, 0], ...pts, [a, 0]] as V[]).map(([x, z]) => new THREE.Vector2(x, z)));
  g.push(paint(new THREE.ExtrudeGeometry(plan, { depth: 0.16, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.16, 0), 0xa9a89f));
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p, q] = [pts[i], pts[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.atan2(p[1] - q[1], q[0] - p[0]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
    g.push(box(l + 0.05, SILL - 0.1, 0.08, 0, 0, 0, 0xdcdbd4).rotateY(turn).translate(x, (SILL + 0.1) / 2, z), box(l + 0.08, 0.05, 0.13, 0, 0, 0, 0xb9b9b3).rotateY(turn).translate(x, SILL, z));
  }
  // the shallow ones are parted by thin walls
  if (s === 'mid') for (const x of [-a, a]) g.push(box(0.08, 2.8, d, x, 1.4, d / 2, 0xc4c5bf));
  return merge(g);
}

interface Look { frame: number; bars: number; wide: number; solid?: number; transom?: boolean }
const LOOKS: Look[] = [
  { frame: 0xf1f2f0, bars: 4, wide: 0.07, transom: true },
  { frame: 0xf1f2f0, bars: 3, wide: 0.08, solid: 0xe9ebea },
  { frame: 0x3f3029, bars: 6, wide: 0.05, transom: true },
  { frame: 0x9ba3a6, bars: 3, wide: 0.05 },
];
/** A glazed front over the parapet. */
function glazed(s: Shape, { frame, bars, wide, solid, transom }: Look) {
  const g: G[] = [], glass: G[] = [], pts = line(s), y0 = SILL + 0.03, y1 = 2.72;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p, q] = [pts[i], pts[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.atan2(p[1] - q[1], q[0] - p[0]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, main = l > 2, n = main ? bars : 1;
    const add = (o: G, list = g) => list.push(o.rotateY(turn).translate(x, 0, z));
    for (const y of [y0 + 0.03, y1 - 0.03]) add(box(l + 0.02, wide, 0.07, 0, y, 0, frame));
    for (let k = 0; k <= n; k++) add(box(wide, y1 - y0, 0.07, -l / 2 + (l * k) / n, (y0 + y1) / 2, 0, frame));
    if (transom && main) for (let k = 0; k < n; k += 2) add(box(l / n, wide * 0.7, 0.06, -l / 2 + (l * (k + 0.5)) / n, y1 - 0.48, 0, frame));
    const from = solid && main ? -l / 2 + l / n : -l / 2;
    if (solid && main) add(box(l / n, y1 - y0, 0.05, -l / 2 + l / n / 2, (y0 + y1) / 2, 0, solid));
    if (solid && !main && i < 2) add(box(l, y1 - y0, 0.05, 0, (y0 + y1) / 2, 0, solid)); else add(new THREE.PlaneGeometry(l / 2 - from, y1 - y0).translate((l / 2 + from) / 2, (y0 + y1) / 2, 0), glass);
  }
  g.push(box(BAY - 0.1, 0.1, 0.1, 0, 2.76, DEPTH[s] - 0.02, frame));
  return { solid: merge(g), glass: merge(glass) };
}
/** Left open: a blue wall with a window and a door behind the parapet, and a screen to the neighbours. */
function open(s: Shape) {
  const F = 0xeceeec, d = DEPTH[s], g: G[] = [box(BAY - 0.1, 2.6, 0.03, 0, 1.45, 0.02, 0x37728c)], glass: G[] = [];
  for (const [x0, x1, y0, y1] of [[-1.1, 0.25, 0.95, 2.35], [0.32, 1.02, 0.2, 2.35]]) {
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
    for (const e of [x0, x1]) g.push(box(0.08, h, 0.07, e, y, 0.06, F)); for (const e of [y0, y1]) g.push(box(w + 0.08, 0.08, 0.07, x, e, 0.06, F));
    if (w > 1) g.push(box(0.07, h, 0.07, x + 0.12, y, 0.06, F)); else g.push(box(w, 0.7, 0.05, x, 0.55, 0.06, F));
    glass.push(new THREE.PlaneGeometry(w, h).translate(x, y, 0.045));
  }
  g.push(box(0.05, 1.7, d - 0.15, BAY / 2 - 0.12, SILL + 0.8, d / 2, 0x6b4c3a), box(BAY - 0.3, 0.03, 0.03, 0, SILL + 0.16, d - 0.02, 0x70777a), box(BAY - 0.7, 0.012, 0.012, 0, 2.35, d - 0.3, 0xb9bcbc));
  return { solid: merge(g), glass: merge(glass) };
}
/** An outdoor unit on brackets. */
const unit = () => merge([box(0.8, 0.55, 0.3, 0, 0, 0.24, 0xe3e4e1), cyl(0.2, 0.2, 0.02, 0, 0, 0, 0x4c5254, 16).rotateX(Math.PI / 2).translate(-0.12, 0, 0.395), cyl(0.06, 0.06, 0.02, 0, 0, 0, 0xc9cbc9, 10).rotateX(Math.PI / 2).translate(-0.12, 0, 0.402), box(0.04, 0.04, 0.36, -0.28, -0.29, 0.18, 0x85898a), box(0.04, 0.04, 0.36, 0.28, -0.29, 0.18, 0x85898a), box(0.035, 0.85, 0.03, 0.46, 0.3, 0.03, 0xcfd1ce)]);
const dish = () => merge([paint(new THREE.SphereGeometry(0.42, 14, 5, 0, 6.2832, 0, 0.75).rotateX(Math.PI / 2 - 0.35).translate(0, 0, 0.12), 0xd9dad6), paint(new THREE.SphereGeometry(0.42, 14, 5, 0, 6.2832, 0, 0.75).scale(0.98, -0.6, 0.98).rotateX(Math.PI / 2 - 0.35).translate(0, 0.1, 0.42), 0xc6c8c4), box(0.04, 0.04, 0.5, 0, -0.05, 0.25, 0x777c7e)]);

export class Balconies {
  private spots: Record<Shape, THREE.Matrix4[][]> = { out: [[], [], [], [], []], mid: [[], [], [], [], []] };
  private units: THREE.Matrix4[] = []; private dishes: THREE.Matrix4[] = [];
  constructor(private rand: () => number) {}
  /** `w` is the width of the bay, x and z the middle of its wall. */
  add(shape: Shape, x: number, y: number, z: number, yaw: number, w: number) {
    const r = this.rand(), look = r < 0.36 ? 0 : r < 0.54 ? 1 : r < 0.7 ? 2 : r < 0.82 ? 3 : 4;
    this.spots[shape][look].push(place(x, y, z, yaw, w / BAY, 1, 1));
    const k = this.rand(), d = DEPTH[shape] + 0.02, at = (s: number, h: number) => place(x + Math.cos(yaw) * s + Math.sin(yaw) * d, y + h, z - Math.sin(yaw) * s + Math.cos(yaw) * d, yaw);
    if (k < 0.09) this.units.push(at(0.5, 0.62)); else if (k < 0.13) this.dishes.push(at(-0.7, 1.1));
  }
  /** Under some windows; s is measured from the middle of the window. */
  cooler(x: number, y: number, z: number, yaw: number) {
    const k = this.rand();
    if (k < 0.24) { const s = this.rand() < 0.5 ? -0.25 : 0.35; this.units.push(place(x + Math.cos(yaw) * s, y + 0.42, z - Math.sin(yaw) * s, yaw)); }
  }
  build(scene: THREE.Scene) {
    const wall = parapetMaterial(), frames = painted(0.6), panes = paneMaterial();
    for (const s of ['out', 'mid'] as const) {
      scene.add(instanced(body(s), wall, this.spots[s].flat()));
      this.spots[s].forEach((ms, i) => { if (!ms.length) return; const g = i < 4 ? glazed(s, LOOKS[i]) : open(s); scene.add(instanced(g.solid, frames, ms, i < 4), instanced(g.glass, panes, ms, false)); });
    }
    scene.add(instanced(unit(), frames, this.units), instanced(dish(), painted(0.5, 0, THREE.DoubleSide), this.dishes, false));
  }
}
