// Benches, litter bins and playground equipment: round tubes, planks with eased edges, moulded slides, chains.
import * as THREE from 'three/webgpu';
import { box, cyl, merge, paint, noiseTexture, T } from './util';

type G = THREE.BufferGeometry;
type P3 = [number, number, number];
const v3 = (p: P3) => new THREE.Vector3(...p);
const WOOD = [0xb39b7a, 0xa88f6f, 0xbda585], STEEL = 0xa9b0b4, DARK = 0x2f3438, RED = 0xc8352b, YEL = 0xe7b71c, BLUE = 0x2f6fb0, GREEN = 0x3f9a36, SAND = 0xc9b183;

/** Paint that is dusty near the ground and uneven: one shader for everything here. */
let shared: THREE.MeshStandardNodeMaterial | undefined;
export function equipment() {
  if (shared) return shared;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 }), { mix, smoothstep, vec2, vec3, texture } = T, p = T.positionGeometry;
  const n = texture(noiseTexture(), vec2(p.x.add(p.z.mul(0.73)).mul(0.9), p.y.add(p.z.mul(0.41)).mul(0.9)));
  const dust = smoothstep(0.38, 0, p.y.add(n.r.mul(0.25))).mul(0.45), c = T.attribute('color', 'vec3');
  m.colorNode = mix(c.mul(n.g.mul(0.34).add(0.83)), vec3(0.2, 0.17, 0.13), dust);
  m.roughnessNode = n.b.mul(0.35).add(0.38).add(dust.mul(0.5));
  return (shared = m);
}

/** A straight round bar from a to b. */
function rod(a: P3, b: P3, r: number, c: number, seg = 8) {
  const p = v3(a), d = v3(b).sub(p), l = d.length();
  return paint(new THREE.CylinderGeometry(r, r, l, seg).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a), c);
}
/** A bent tube through the points. */
const tube = (pts: P3[], r: number, c: number, steps = pts.length * 4, seg = 7, closed = false) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v3), closed, 'centripetal'), steps, r, seg, closed), c);
const ball = (r: number, x: number, y: number, z: number, c: number, sy = 1) => paint(new THREE.SphereGeometry(r, 10, 7).scale(1, sy, 1).translate(x, y, z), c);
/** A plank along x with eased edges, centred. */
function plank(l: number, h: number, d: number, c: number) {
  const e = Math.min(h, d) * 0.28, a = d / 2, b = h / 2, s = new THREE.Shape(([[-a + e, -b], [a - e, -b], [a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e]] as [number, number][]).map(([x, y]) => new THREE.Vector2(x, y)));
  return paint(new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }).translate(0, 0, -l / 2).rotateY(Math.PI / 2), c);
}
/** A flat board in the xy plane with holes cut through. */
function board(pts: [number, number][], t: number, c: number, holes: [number, number, number][] = []) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y, r] of holes) s.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true) as THREE.Path);
  return paint(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -t / 2), c);
}
const rect = (w: number, y0: number, y1: number, cut = 0.07): [number, number][] => [[-w / 2 + cut, y0], [w / 2 - cut, y0], [w / 2, y0 + cut], [w / 2, y1 - cut], [w / 2 - cut, y1], [-w / 2 + cut, y1], [-w / 2, y1 - cut], [-w / 2, y0 + cut]];
/** Two boards of one outline seen from both sides of the axis: silhouettes of springers. */
const smooth = (pts: [number, number][], n = 26): [number, number][] => new THREE.SplineCurve([...pts, pts[0]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).slice(0, -1).map((p) => [p.x, p.y]);

/** A moulded chute going towards +z from height `y`, ending level just above the ground. */
function chute(y: number, run: number, w: number, c: number, wave = 0) {
  const a = w / 2, prof: [number, number][] = [[-a - 0.035, 0.19], [-a - 0.035, -0.03], [a + 0.035, -0.03], [a + 0.035, 0.19], [a, 0.2], [a - 0.02, 0.05], [a - 0.09, 0.005], [-a + 0.09, 0.005], [-a + 0.02, 0.05], [-a, 0.2]];
  const path: [number, number][] = [], N = 18, end = 0.24;
  for (let i = 0; i <= N; i++) { const t = i / N, s = Math.min(1, Math.max(0, (t - 0.07) / 0.79)), e = s * s * (3 - 2 * s) * 0.45 + s * 0.55; path.push([t * run, y + (end - y) * e + Math.sin(s * Math.PI * 2) * wave]); }
  const pos: number[] = [], nor: number[] = [], tan = path.map((_, i) => { const p = path[Math.max(0, i - 1)], q = path[Math.min(N, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
  prof.forEach(([x0, y0], j) => {
    const [x1, y1] = prof[(j + 1) % prof.length], l = Math.hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / l, ny = -(x1 - x0) / l;
    const put = (i: number, x: number, h: number) => { const [tz, ty] = tan[i]; pos.push(x, path[i][1] + h * tz, path[i][0] - h * ty); nor.push(nx, ny * tz, -ny * ty); };
    for (let i = 0; i < N; i++) { put(i, x0, y0); put(i, x1, y1); put(i + 1, x1, y1); put(i, x0, y0); put(i + 1, x1, y1); put(i + 1, x0, y0); }
  });
  // close both ends
  const outline = prof.map(([x, h]) => new THREE.Vector2(x, h));
  for (const i of [0, N]) for (const f of THREE.ShapeUtils.triangulateShape(outline, [])) {
    const [tz, ty] = tan[i], k = i ? 1 : -1, [a0, b0, c0] = f.map((j) => outline[j]), ccw = (b0.x - a0.x) * (c0.y - a0.y) - (b0.y - a0.y) * (c0.x - a0.x) > 0;
    for (const q of ccw === !!i ? [a0, b0, c0] : [a0, c0, b0]) { pos.push(q.x, path[i][1] + q.y * tz, path[i][0] - q.y * ty); nor.push(0, ty * k, tz * k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const legs = [-a, a].map((x) => rod([x, 0, run * 0.9], [x, end, run * 0.9], 0.025, STEEL, 6));
  return [paint(g, c), ...legs, rod([-a, path[9][1] - 0.03, path[9][0]], [-a * 0.7, 0, path[9][0]], 0.025, STEEL, 6), rod([a, path[9][1] - 0.03, path[9][0]], [a * 0.7, 0, path[9][0]], 0.025, STEEL, 6)];
}
/** A chain: a thin core with links showing on it. */
function chain(a: P3, b: P3) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.11)), g: G[] = [rod(a, b, 0.006, 0x8b9094, 4)];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.push(box(i % 2 ? 0.026 : 0.01, 0.06, i % 2 ? 0.01 : 0.026, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 0x9ba1a5)); }
  return g;
}
const lathe = (pts: [number, number][], c: number, x = 0, y = 0, z = 0, seg = 16) => paint(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).translate(x, y, z), c);
/** An open bin with a rolled rim and a dark inside. */
const bin = (r0: number, r1: number, h: number, c: number, x: number, y: number, z: number) => [lathe([[0, 0], [r0, 0], [r1, h], [r1 + 0.014, h + 0.012], [r1, h + 0.024], [r1 - 0.014, h + 0.012]], c, x, y, z), lathe([[r1 - 0.014, h + 0.012], [r0 - 0.01, 0.1], [0, 0.1]], 0x1d2122, x, y, z), ...[0.3, 0.72].map((t) => paint(new THREE.TorusGeometry(r0 + (r1 - r0) * t + 0.003, 0.008, 5, 16).rotateX(Math.PI / 2).translate(x, y + h * t, z), c))];

/** Bench with white slats on a green frame; the seat looks along local +z, the litter bin stands to its +x. */
export function yardBench(slat = [0xe6e3d6, 0xdedbcd, 0xeae7dc], frame = 0x2c7a45, litter = true) {
  const g: G[] = [];
  [-0.18, -0.06, 0.06, 0.18].forEach((z, i) => g.push(plank(2, 0.038, 0.1, slat[i % 3]).rotateX(z > 0.1 ? 0.12 : 0).translate(0, 0.462 - (z > 0.1 ? 0.006 : 0), z)));
  [0.62, 0.76, 0.9].forEach((y, i) => g.push(plank(2, 0.11, 0.032, slat[(i + 1) % 3]).rotateX(-0.2).translate(0, y, -0.262 - (y - 0.62) * 0.2)));
  for (const x of [-0.82, 0.82]) {
    g.push(tube([[x, 0, 0.27], [x, 0.3, 0.23], [x, 0.43, 0.17], [x, 0.435, -0.1], [x, 0.44, -0.22], [x, 0.6, -0.285], [x, 0.97, -0.36]], 0.024, frame, 22), tube([[x, 0.43, -0.12], [x, 0.25, -0.25], [x, 0, -0.36]], 0.024, frame, 8), rod([x, 0.16, 0.25], [x, 0.16, -0.29], 0.016, frame, 6));
    for (const z of [0.27, -0.36]) g.push(cyl(0.05, 0.05, 0.015, x, 0.008, z, frame, 10));
    for (const z of [-0.18, -0.06, 0.06, 0.18]) g.push(cyl(0.012, 0.012, 0.01, x, 0.484, z, STEEL, 6));
    for (const y of [0.62, 0.76, 0.9]) g.push(rod([x, y, -0.24 - (y - 0.62) * 0.2], [x, y + 0.002, -0.232 - (y - 0.62) * 0.2], 0.012, STEEL, 6));
  }
  g.push(rod([-0.82, 0.16, -0.05], [0.82, 0.16, -0.05], 0.014, frame, 6));
  if (!litter) return merge(g);
  g.push(...bin(0.15, 0.2, 0.5, 0x1f7a45, 1.65, 0.14, 0));
  for (const z of [-0.235, 0.235]) g.push(rod([1.65, 0, z], [1.65, 0.6, z], 0.016, 0x185c35, 6), cyl(0.045, 0.045, 0.015, 1.65, 0.008, z, 0x185c35, 8));
  g.push(rod([1.65, 0.52, -0.235], [1.65, 0.52, 0.235], 0.012, 0x185c35, 6));
  return merge(g);
}

/** Bench of 2 к2, from a photo: wooden slats on bent green tubes; the seat looks along local +z, the bin on its stand is at -x. */
export function slatBench() {
  const g: G[] = [], TUBE = 0x2c7f69, dark = 0x2c3a4a, rows: [number, number, number][] = [];
  for (let i = 0; i < 5; i++) rows.push([0.45 - i * 0.012, 0.26 - i * 0.115, -0.1]);
  for (let i = 0; i < 5; i++) rows.push([0.52 + i * 0.105, -0.3 - i * 0.045, 1.17]);
  rows.forEach(([y, z, tilt], i) => {
    g.push(plank(2.3, 0.035, 0.098, WOOD[(i * 2 + (i > 4 ? 1 : 0)) % 3]).rotateX(tilt).translate(0, y, z));
    for (const x of [-1.02, 1.02]) g.push(cyl(0.011, 0.011, 0.008, 0, 0.021, 0, STEEL, 6).rotateX(tilt).translate(x, y, z));
  });
  // each side is one tube: up from the front foot, over as an arm rest, down to the back
  for (const x of [-1.02, 1.02]) {
    g.push(tube([[x, 0, 0.42], [x, 0.42, 0.36], [x, 0.6, 0.28], [x, 0.69, 0.12], [x, 0.66, -0.1], [x, 0.5, -0.27], [x, 0.2, -0.4], [x, 0, -0.46]], 0.026, TUBE, 32, 8), rod([x, 0.44, 0.35], [x, 0.385, -0.33], 0.022, TUBE), rod([x, 0.42, -0.28], [x, 0.98, -0.52], 0.022, TUBE), ball(0.024, x, 0.98, -0.52, TUBE));
    for (const z of [0.42, -0.46]) g.push(cyl(0.055, 0.055, 0.014, x, 0.007, z, TUBE, 10));
  }
  g.push(rod([-1.02, 0.3, -0.36], [1.02, 0.3, -0.36], 0.018, TUBE, 6), ...bin(0.16, 0.2, 0.5, 0x76848c, -1.6, 0.27, 0));
  for (const z of [-0.24, 0.24]) g.push(rod([-1.6, 0, z], [-1.6, 0.88, z], 0.02, dark), rod([-1.76, 0.02, z], [-1.44, 0.02, z], 0.02, dark));
  g.push(tube([[-1.6, 0.86, -0.24], [-1.6, 0.93, -0.2], [-1.6, 0.96, 0], [-1.6, 0.93, 0.2], [-1.6, 0.86, 0.24]], 0.018, dark, 12, 6), rod([-1.6, 0.25, -0.24], [-1.6, 0.25, 0.24], 0.016, dark, 6));
  return merge(g);
}

/** A set of posts with caps, a deck and its joists. */
function tower(x: number, a: number, deck: number, h: number, c: number, post = 0.05) {
  const g: G[] = [];
  for (const i of [-a, a]) for (const j of [-a, a]) g.push(cyl(post, post, h, x + i, h / 2, j, c, 10), ball(post * 1.08, x + i, h, j, DARK, 0.6), cyl(post + 0.025, post + 0.02, 0.05, x + i, 0.025, j, DARK, 10));
  for (let i = 0; i < 9; i++) g.push(plank(a * 2 + 0.06, 0.035, (a * 2) / 9 - 0.012, WOOD[i % 3]).translate(x, deck, -a + ((i + 0.5) * a * 2) / 9));
  for (const j of [-a, a]) g.push(box(a * 2, 0.09, 0.04, x, deck - 0.06, j, DARK));
  return g;
}
/** Two roofed towers joined by a bridge, with two slides and climbing walls. */
export function playTowers() {
  const wood = 0xc79a5a, a = 0.65, D = 1.3, g: G[] = [];
  for (const x of [-2.6, 2.6]) {
    g.push(...tower(x, a, D, 2.95, wood, 0.055));
    // a pitched roof of boards between two gables
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.push(plank(1.66, 0.03, 0.205, i % 2 ? 0xe0ae15 : YEL).rotateY(Math.PI / 2).rotateZ(-s * 0.72).translate(x + s * (0.1 + i * 0.158), 3.62 - i * 0.1385, 0));
    for (const z of [-a, a]) g.push(board([[-0.76, 0], [0.76, 0], [0, 0.66]], 0.035, x < 0 ? RED : GREEN, [[0, 0.24, 0.11]]).translate(x, 2.93, z));
    g.push(board(rect(1.2, 0.12, 0.82), 0.035, x < 0 ? RED : YEL, [[-0.27, 0.48, 0.15], [0.27, 0.48, 0.15]]).translate(x, D, x < 0 ? -a : -a - 0.02));
    // rails beside the head of the slide
    for (const s of [-1, 1]) g.push(tube([[x + s * 0.36, D + 0.05, a + 0.1], [x + s * 0.36, D + 0.6, a + 0.04], [x + s * 0.5, D + 0.72, a], [x + s * a, D + 0.72, a]], 0.018, STEEL, 12, 6));
    g.push(rod([x - a, D + 0.98, a], [x + a, D + 0.98, a], 0.02, STEEL));
  }
  // an arched bridge on two bent beams, with pickets and round hand rails
  const at = (t: number): [number, number] => [-1.95 + 3.9 * t, D + Math.sin(t * Math.PI) * 0.3], N = 16;
  for (const z of [-0.47, 0.47]) {
    for (const [dy, r, c] of [[-0.05, 0.03, DARK], [0.78, 0.024, GREEN], [0.12, 0.016, GREEN]] as const) g.push(tube(Array.from({ length: 9 }, (_, i): P3 => { const [x, y] = at(i / 8); return [x, y + dy, z]; }), r, c, 20));
    for (let i = 0; i <= N; i++) { const [x, y] = at(i / N); g.push(rod([x, y + 0.1, z], [x, y + 0.78, z], 0.011, GREEN, 5)); }
  }
  for (let i = 0; i < 24; i++) { const [x, y] = at((i + 0.5) / 24), t = Math.cos(((i + 0.5) / 24) * Math.PI) * 0.24; g.push(plank(0.92, 0.032, 0.148, WOOD[(i * 2) % 3]).rotateY(Math.PI / 2).rotateZ(t).translate(x, y, 0)); }
  for (const [x, c] of [[-2.6, RED], [2.6, 0xb9bfc4]] as const) for (const q of chute(D + 0.02, 2.75, 0.56, c, x < 0 ? 0.07 : 0)) g.push(q.translate(x, 0, a));
  // climbing wall with holds, a green panel with windows, a ladder with hand rails
  g.push(board(rect(1.45, 0.06, 2.1), 0.05, YEL).rotateY(Math.PI / 2).translate(-3.38, 0, 0));
  for (let i = 0; i < 13; i++) g.push(paint(new THREE.SphereGeometry(0.06 + (i % 3) * 0.012, 7, 5).scale(0.75, 0.8, 1.2), [RED, GREEN, BLUE][i % 3]).translate(-3.42, 0.25 + (i % 6) * 0.32, -0.52 + ((i * 7) % 5) * 0.26));
  g.push(board(rect(1.45, 0.06, 2.1), 0.04, GREEN, [[-0.36, 1.55, 0.2], [0.36, 1.55, 0.2], [0, 0.72, 0.3]]).rotateY(Math.PI / 2).translate(3.36, 0, 0));
  for (const s of [-1, 1]) g.push(rod([2.6 + s * 0.36, 0, -1.42], [2.6 + s * 0.36, D + 0.02, -a], 0.024, RED), tube([[2.6 + s * 0.4, 0.55, -1.32], [2.6 + s * 0.4, 0.95, -1.22], [2.6 + s * 0.4, D + 0.65, -0.78], [2.6 + s * 0.4, D + 0.62, -a]], 0.018, RED, 14, 6), rod([2.6 + s * 0.4, 0.55, -1.32], [2.6 + s * 0.36, 0.42, -1.18], 0.018, RED, 6));
  for (let i = 0; i < 5; i++) { const t = (i + 0.7) / 5.4; g.push(plank(0.74, 0.035, 0.14, WOOD[i % 3]).translate(2.6, D * t, -1.42 + 0.77 * t)); }
  return merge(g);
}
export const SWING_HIGH = 2.3;
/** The frame of the swings; the seats hang on it in life.ts. */
export function swings(frame = DARK, beam = frame) {
  const H = SWING_HIGH, g: G[] = [rod([-1.85, H, 0], [1.85, H, 0], 0.045, beam, 10)];
  for (const x of [-1.7, 1.7]) { for (const s of [-1, 1]) g.push(rod([x, 0, s * 0.72], [x, H, 0], 0.036, frame), cyl(0.1, 0.1, 0.03, x, 0.015, s * 0.72, 0x8d8b86, 10)); g.push(rod([x, 0.7, -0.5], [x, 0.7, 0.5], 0.022, frame, 6), ball(0.055, x, H, 0, beam)); }
  return merge(g);
}
/** A seat on its chains: a plain one on the left, a cradle for small children on the right. */
export function swingSeat(cradle: boolean, seat = RED) {
  const H = SWING_HIGH, g: G[] = [];
  for (const x of [cradle ? 0.8 : -0.8]) {
    for (const o of [-0.23, 0.23]) { g.push(...chain([x + o, H - 0.04, 0], [x + o, x > 0 ? 0.78 : 0.54, 0]), paint(new THREE.TorusGeometry(0.058, 0.014, 5, 10).rotateY(Math.PI / 2).translate(x + o, H - 0.005, 0), STEEL)); }
    g.push(plank(0.5, 0.045, 0.2, seat).translate(x, 0.52, 0));
    if (x > 0) {
      g.push(tube([[x - 0.23, 0.78, 0.14], [x - 0.23, 0.78, -0.12], [x, 0.8, -0.17], [x + 0.23, 0.78, -0.12], [x + 0.23, 0.78, 0.14], [x, 0.78, 0.17]], 0.018, seat, 26, 6, true));
      for (const [i, j] of [[-0.23, 0.08], [0.23, 0.08], [-0.23, -0.08], [0.23, -0.08], [0, 0.16], [0, -0.16]]) g.push(rod([x + i, 0.78, j], [x + i * 0.95, 0.53, j * 0.6], 0.01, STEEL, 5));
    }
  }
  return merge(g);
}
export function monkeyBars() {
  const g: G[] = [];
  for (const x of [-1.5, 1.5]) for (const z of [-0.5, 0.5]) g.push(cyl(0.045, 0.045, 2.25, x, 1.12, z, 0xc79a5a, 10), ball(0.05, x, 2.25, z, DARK, 0.6), cyl(0.07, 0.065, 0.05, x, 0.025, z, DARK, 10));
  for (const z of [-0.5, 0.5]) g.push(tube([[-1.5, 2.1, z], [-0.75, 2.22, z], [0, 2.27, z], [0.75, 2.22, z], [1.5, 2.1, z]], 0.024, RED, 18));
  for (let i = -5; i <= 5; i++) { const x = i * 0.27; g.push(rod([x, 2.27 - x * x * 0.075, -0.5], [x, 2.27 - x * x * 0.075, 0.5], 0.017, RED, 7)); }
  for (const x of [-1.5, 1.5]) for (let i = 0; i < 6; i++) g.push(rod([x, 0.3 + i * 0.32, -0.5], [x, 0.3 + i * 0.32, 0.5], 0.016, STEEL, 7));
  return merge(g);
}
/** A rocker on a spring, cut out of two boards: a horse or a car. */
export function springer(c: number, car = false) {
  const g: G[] = [cyl(0.2, 0.2, 0.04, 0, 0.02, 0, 0x8d8b86, 12), box(0.2, 0.04, 0.3, 0, 0.42, 0, DARK)];
  g.push(tube(Array.from({ length: 45 }, (_, i): P3 => [Math.cos(i * 0.785) * 0.085, 0.05 + i * 0.0082, Math.sin(i * 0.785) * 0.085]), 0.015, DARK, 88, 5));
  const horse = smooth([[-0.42, 0.42], [-0.2, 0.36], [0.2, 0.36], [0.36, 0.5], [0.4, 0.78], [0.56, 0.8], [0.6, 0.92], [0.4, 1.12], [0.28, 1.1], [0.16, 0.8], [0, 0.66], [-0.28, 0.68], [-0.46, 0.78], [-0.52, 0.6]], 34);
  const auto = smooth([[-0.5, 0.42], [0, 0.36], [0.5, 0.42], [0.55, 0.62], [0.3, 0.72], [0.18, 0.8], [0, 0.68], [-0.25, 0.7], [-0.42, 0.92], [-0.54, 0.86]], 30);
  for (const x of [-0.11, 0.11]) {
    g.push(board(car ? auto : horse, 0.022, c).rotateY(-Math.PI / 2).translate(x, 0, 0));
    if (car) for (const z of [-0.3, 0.32]) g.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12).rotateZ(Math.PI / 2).translate(x * 1.25, 0.46, z), DARK), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10).rotateZ(Math.PI / 2).translate(x * 1.27, 0.46, z), 0xe6e6e0));
    else g.push(paint(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8).rotateZ(Math.PI / 2).translate(x, 0.98, 0.42), 0x1b1d1f));
  }
  g.push(plank(0.26, 0.04, 0.24, DARK).translate(0, 0.69, -0.12), rod([-0.24, 0.84, 0.2], [0.24, 0.84, 0.2], 0.016, STEEL), rod([-0.25, 0.44, 0.16], [0.25, 0.44, 0.16], 0.018, STEEL), box(0.24, 0.2, 0.025, 0, 0.8, -0.3, c));
  for (const x of [-0.2, 0.2]) g.push(cyl(0.024, 0.024, 0.1, 0, 0, 0, DARK, 8).rotateZ(Math.PI / 2).translate(x, 0.84, 0.2));
  return merge(g);
}
/** Raked sand with small heaps. */
function sandfill(r: number, sides: number, y = 0.1) {
  const s = new THREE.CircleGeometry(r, sides * 4, Math.PI / sides).rotateX(-Math.PI / 2), heaps: G[] = [paint(s.translate(0, y, 0), SAND)];
  for (const [x, z, k] of [[0.35, 0.3, 0.42], [-0.45, 0.2, 0.3], [-0.05, -0.5, 0.36]]) heaps.push(paint(new THREE.SphereGeometry(k * r * 0.7, 12, 5, 0, 6.2832, 0, Math.PI / 2).scale(1.25, 0.17, 1).translate(x * r, y - 0.012, z * r), 0xc4ac7d));
  return heaps;
}
/** A square sandbox with seats on its corners. */
export function sandbox() {
  const g: G[] = [box(2.8, 0.1, 2.8, 0, 0.05, 0, SAND), ...sandfill(1.35, 8)], c = [RED, YEL, BLUE, GREEN];
  for (let i = 0; i < 4; i++) {
    const turn = (i * Math.PI) / 2;
    for (const y of [0.09, 0.235]) g.push(plank(2.94, 0.135, 0.045, c[i]).translate(0, y, 1.47).rotateY(turn));
    g.push(board([[-0.3, 0], [0.62, 0], [-0.3, 0.92]], 0.035, WOOD[i % 3]).rotateX(-Math.PI / 2).translate(-1.2, 0.325, 1.2).rotateY(turn));
  }
  return merge(g);
}
/** The kindergarten's one: eight coloured sides round a mushroom. */
export function mushroomSand() {
  const g: G[] = sandfill(1.42, 8, 0.14);
  for (let i = 0; i < 8; i++) { const c = i % 2 ? BLUE : 0xe08a1e, t = (i * Math.PI) / 4 + Math.PI / 8; g.push(plank(1.24, 0.28, 0.045, c).translate(0, 0.15, 1.45).rotateY(t), plank(1.27, 0.03, 0.2, WOOD[i % 3]).translate(0, 0.305, 1.45).rotateY(t)); }
  g.push(lathe([[0.14, 0], [0.09, 0.3], [0.075, 1.2], [0.1, 1.85]], 0xe9e9e4), lathe([[0, 1.82], [1.0, 1.72], [1.16, 1.76], [1.14, 1.86], [0.95, 2.08], [0.6, 2.28], [0.25, 2.38], [0, 2.4]], RED, 0, 0, 0, 24));
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.3 + ((i * 5) % 7) * 0.105, y = 2.42 - r * r * 0.4; g.push(paint(new THREE.SphereGeometry(0.1, 9, 5).scale(1, 0.35, 1).rotateX(r * 0.75).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r, y - 0.035, Math.sin(a) * r), 0xf0eee6)); }
  return merge(g);
}
/** One tower with a hipped roof, a slide on +z and steps on -z. */
export function slideTower(post = GREEN, deck = 1.2, wall = YEL, roof = RED, chuteColor = YEL) {
  const a = 0.52, H = deck + 1.35, g: G[] = [...tower(0, a, deck, H, post, 0.042)];
  g.push(paint(new THREE.ConeGeometry(1.06, 0.6, 4, 1).rotateY(Math.PI / 4).toNonIndexed().translate(0, H + 0.28, 0), roof), box(1.46, 0.05, 1.46, 0, H - 0.03, 0, roof), ball(0.06, 0, H + 0.6, 0, YEL));
  for (const x of [-a, a]) g.push(board(rect(0.98, 0.1, 0.8), 0.03, wall, [[0, 0.45, 0.2]]).rotateY(Math.PI / 2).translate(x, deck, 0));
  for (const q of chute(deck + 0.02, 2.4, 0.5, chuteColor)) g.push(q.translate(0, 0, a));
  for (const s of [-1, 1]) {
    g.push(tube([[s * 0.32, deck + 0.04, a + 0.1], [s * 0.32, deck + 0.55, a + 0.03], [s * a, deck + 0.66, a]], 0.017, STEEL, 10, 6));
    g.push(rod([s * 0.33, 0, -a - 0.7], [s * 0.33, deck, -a], 0.022, roof), tube([[s * 0.37, 0.5, -a - 0.62], [s * 0.37, 0.95, -a - 0.46], [s * 0.37, deck + 0.66, -a - 0.08], [s * a, deck + 0.66, -a]], 0.017, roof, 14, 6), rod([s * 0.37, 0.5, -a - 0.62], [s * 0.33, 0.4, -a - 0.48], 0.017, roof, 6));
  }
  for (let i = 0; i < 4; i++) { const t = (i + 0.7) / 4.4; g.push(plank(0.68, 0.034, 0.14, WOOD[i % 3]).translate(0, deck * t, -a - 0.7 + 0.7 * t)); }
  return merge(g);
}
export function playhouse() {
  const g: G[] = [box(1.7, 0.06, 1.4, 0, 0.05, 0, WOOD[1])];
  const boards = (w: number, n: number, c: number, skip: (i: number) => [number, number] | null) => Array.from({ length: n }, (_, i) => { const cut = skip(i), W = w / n - 0.008, x = -w / 2 + ((i + 0.5) * w) / n; return (cut ? [[0.08, cut[0]], [cut[1], 1.25]] : [[0.08, 1.25]]).filter(([a, b]) => b - a > 0.03).map(([a, b]) => box(W, b - a, 0.035, x, (a + b) / 2, 0, c)); }).flat();
  for (const p of boards(1.7, 12, BLUE, () => null)) g.push(p.translate(0, 0, -0.68));
  for (const p of boards(1.7, 12, BLUE, (i) => (i > 3 && i < 8 ? [0.08, 1.25] : null))) g.push(p.translate(0, 0, 0.68));
  for (const x of [-0.84, 0.84]) for (const p of boards(1.36, 10, RED, (i) => (i > 2 && i < 7 ? [0.55, 1.0] : null))) g.push(p.rotateY(Math.PI / 2).translate(x, 0, 0));
  for (const x of [-0.84, 0.84]) { g.push(board([[-0.7, 0], [0.7, 0], [0, 0.5]], 0.035, YEL, [[0, 0.17, 0.09]]).rotateY(Math.PI / 2).translate(x, 1.25, 0), box(0.05, 0.04, 0.62, x, 0.54, 0, 0xe9e9e4), box(0.05, 0.04, 0.62, x, 1.01, 0, 0xe9e9e4)); for (const z of [-0.69, 0.69]) g.push(box(0.08, 1.27, 0.08, x, 0.64, z, 0xe9e9e4)); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.push(plank(1.98, 0.024, 0.17, (s > 0 ? [RED, 0xb82f26] : [BLUE, 0x2a639e])[i % 2]).rotateX(s * 0.62).translate(0, 1.775 - i * 0.092, s * (0.05 + i * 0.129)));
  g.push(rod([-0.99, 1.8, 0], [0.99, 1.8, 0], 0.028, 0xe9e9e4), plank(1.4, 0.035, 0.26, WOOD[0]).translate(0, 0.33, -0.5));
  return merge(g);
}
export function playboat() {
  const OR = 0xe08a1e, g: G[] = [], side = smooth([[-1.3, 0.05], [-1.42, 0.72], [-0.7, 0.55], [0.3, 0.52], [1.05, 0.66], [1.55, 0.98], [1.2, 0.05]], 40);
  for (const s of [-1, 1]) g.push(board(side, 0.035, OR, [[-0.55, 0.32, 0.1], [0.05, 0.32, 0.1], [0.65, 0.34, 0.1]]).translate(0, 0, s * 0.52));
  g.push(plank(2.4, 0.03, 1, WOOD[1]).translate(-0.05, 0.12, 0), box(0.04, 0.62, 1.02, -1.3, 0.36, 0, BLUE), box(0.04, 0.6, 1.02, 1.18, 0.42, 0, BLUE));
  for (const x of [-0.85, 0.05]) g.push(plank(1.02, 0.035, 0.26, WOOD[0]).rotateY(Math.PI / 2).translate(x, 0.42, 0));
  g.push(cyl(0.035, 0.028, 2, 0.5, 1, 0, WOOD[2], 10), ball(0.04, 0.5, 2.02, 0, RED), board([[0, 0], [-0.95, 0.06], [0, 0.95]], 0.012, RED).translate(0.47, 0.95, 0), rod([0.5, 0.95, 0], [-0.5, 1.0, 0], 0.016, WOOD[2], 6));
  // the wheel
  g.push(paint(new THREE.TorusGeometry(0.19, 0.018, 6, 16).rotateY(Math.PI / 2).translate(0.92, 0.88, 0), DARK), rod([0.95, 0.88, 0], [1.16, 0.7, 0], 0.02, STEEL, 6));
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; g.push(rod([0.92, 0.88 - Math.sin(a) * 0.23, -Math.cos(a) * 0.23], [0.92, 0.88 + Math.sin(a) * 0.23, Math.cos(a) * 0.23], 0.01, DARK, 5)); }
  return merge(g);
}
/** A roundabout: a deck in two colours, seats, a hand rail and a wheel in the middle. */
export function carousel() {
  const g: G[] = [cyl(0.12, 0.12, 0.24, 0, 0.12, 0, DARK, 10), cyl(0.9, 0.9, 0.02, 0, 0.2, 0, DARK, 24)], R = 0.92, y = 0.24;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3, c = [YEL, BLUE][i % 2], q = a + Math.PI / 6;
    g.push(paint(new THREE.CylinderGeometry(R, R, 0.04, 5, 1, false, a, Math.PI / 3).translate(0, y, 0), c));
    if (i % 2) continue;
    const X = Math.sin(q), Z = Math.cos(q);
    g.push(plank(0.5, 0.035, 0.24, RED).translate(0, 0.52, 0.66).rotateY(q), plank(0.5, 0.2, 0.03, RED).rotateX(0.12).translate(0, 0.74, 0.83).rotateY(q));
    for (const s of [-0.24, 0.24]) { const u = X * 0.84 + Z * s, w = Z * 0.84 - X * s; g.push(tube([[X * 0.5 + Z * s, y, Z * 0.5 - X * s], [X * 0.52 + Z * s, 0.5, Z * 0.52 - X * s], [u, 0.52, w], [u, 0.86, w]], 0.016, STEEL, 14, 6)); }
  }
  g.push(paint(new THREE.TorusGeometry(0.87, 0.02, 6, 32).rotateX(Math.PI / 2).translate(0, 0.87, 0), STEEL), cyl(0.03, 0.03, 0.62, 0, 0.55, 0, STEEL, 8), paint(new THREE.TorusGeometry(0.2, 0.018, 6, 18).rotateX(Math.PI / 2).translate(0, 0.86, 0), RED), rod([-0.2, 0.86, 0], [0.2, 0.86, 0], 0.012, STEEL, 5), rod([0, 0.86, -0.2], [0, 0.86, 0.2], 0.012, STEEL, 5));
  return merge(g);
}
/** The stand of a seesaw along x and its two tyres. */
export function seesaw() {
  const g: G[] = [];
  for (const s of [-1, 1]) g.push(rod([s * 0.25, 0, 0.2], [0, 0.56, 0.12], 0.028, BLUE), rod([s * 0.25, 0, -0.2], [0, 0.56, -0.12], 0.028, BLUE));
  g.push(rod([0, 0.56, -0.17], [0, 0.56, 0.17], 0.032, DARK, 10));
  for (const s of [-1, 1]) g.push(paint(new THREE.TorusGeometry(0.2, 0.075, 7, 16, Math.PI).translate(s * 1.2, 0, 0), 0x232527));
  return merge(g);
}
/** Its level beam with seats and handles. */
export function seesawBeam() {
  const g: G[] = [], beam: G[] = [plank(2.7, 0.07, 0.13, YEL)];
  for (const s of [-1, 1]) beam.push(plank(0.34, 0.035, 0.26, RED).translate(s * 1.16, 0.055, 0), tube([[s * 0.86, 0.03, -0.05], [s * 0.86, 0.24, -0.06], [s * 0.86, 0.29, -0.17], [s * 0.86, 0.29, 0.17], [s * 0.86, 0.24, 0.06], [s * 0.86, 0.03, 0.05]], 0.014, STEEL, 24, 6));
  for (const b of beam) g.push(b.translate(0, 0.61, 0));
  return merge(g);
}
/** Pull-up bars of three heights, a wall ladder and parallel bars. */
export function workout() {
  const g: G[] = [], xs = [-2.4, -1.1, 0.2, 1.5], hs = [1.7, 2.1, 2.5];
  xs.forEach((x, i) => { const h = Math.max(hs[i - 1] ?? 0, hs[i] ?? 0) + 0.12; g.push(cyl(0.05, 0.05, h, x, h / 2, 0, DARK, 10), ball(0.055, x, h, 0, YEL, 0.6), cyl(0.09, 0.09, 0.03, x, 0.015, 0, 0x8d8b86, 10)); if (hs[i]) g.push(rod([x, hs[i], 0], [xs[i + 1], hs[i], 0], 0.018, YEL)); });
  g.push(cyl(0.05, 0.05, 2.62, 1.5, 1.31, 0.9, DARK, 10), ball(0.055, 1.5, 2.62, 0.9, YEL, 0.6));
  for (let i = 0; i < 8; i++) g.push(rod([1.5, 0.35 + i * 0.3, 0], [1.5, 0.35 + i * 0.3, 0.9], 0.017, YEL, 7));
  for (const z of [1.5, 2.05]) { for (const x of [-1.9, -0.3]) g.push(cyl(0.035, 0.035, 1.25, x, 0.62, z, DARK, 8)); g.push(tube([[-2.15, 1.2, z], [-1.9, 1.26, z], [-0.3, 1.26, z], [-0.05, 1.2, z]], 0.024, YEL, 14)); }
  return merge(g);
}
export function hoop() {
  const g: G[] = [tube([[0, 0, 0], [0, 1.6, 0], [0, 2.9, 0], [0, 3.35, 0.12], [0, 3.45, 0.4]], 0.06, 0xb8322a, 22, 9), box(1.8, 1.1, 0.035, 0, 3.4, 0.42, 0xe8e8e8), cyl(0.13, 0.13, 0.03, 0, 0.015, 0, 0x8d8b86, 12)];
  const line = (w: number, h: number, x: number, y: number, c: number) => g.push(box(w, h, 0.008, x, y, 0.441, c));
  for (const s of [-1, 1]) { line(1.8, 0.05, 0, 3.4 + s * 0.525, RED); line(0.05, 1.1, s * 0.875, 3.4, RED); line(0.04, 0.45, s * 0.28, 3.3, DARK); line(0.6, 0.04, 0, 3.3 + s * 0.225, DARK); g.push(rod([s * 0.5, 3.0, 0.4], [0, 2.75, 0], 0.022, 0xb8322a, 6)); }
  g.push(paint(new THREE.TorusGeometry(0.225, 0.011, 6, 20).rotateX(Math.PI / 2).translate(0, 3.05, 0.72), 0xd8541c), box(0.2, 0.09, 0.07, 0, 3.05, 0.47, 0xd8541c));
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const a = (i * Math.PI) / 6, b = a + s * 0.52, e = a + s * 1.04, q = (t: number, r: number, y: number): P3 => [Math.cos(t) * r, y, 0.72 + Math.sin(t) * r]; g.push(rod(q(a, 0.222, 3.04), q(b, 0.17, 2.84), 0.0035, 0xe8e8e4, 3), rod(q(b, 0.17, 2.84), q(e, 0.13, 2.64), 0.0035, 0xe8e8e4, 3)); }
  return merge(g);
}
export function goal() {
  const g: G[] = [], W = 0xf0f0ee, net = 0xd9d9d4;
  for (const x of [-1.5, 1.5]) g.push(rod([x, 0, 0], [x, 2, 0], 0.045, W, 10), ball(0.046, x, 2, 0, W), tube([[x, 2, 0], [x, 1.95, -0.45], [x, 1.3, -0.75], [x, 0.03, -1]], 0.02, W, 14, 6), rod([x, 0.03, 0], [x, 0.03, -1], 0.02, W, 6));
  g.push(rod([-1.5, 2, 0], [1.5, 2, 0], 0.045, W, 10), rod([-1.5, 0.03, -1], [1.5, 0.03, -1], 0.02, W, 6));
  const back = (t: number): [number, number] => (t < 0.25 ? [2 - t * 0.2, -t * 1.8] : t < 0.5 ? [1.95 - (t - 0.25) * 2.6, -0.45 - (t - 0.25) * 1.2] : [1.3 - (t - 0.5) * 2.54, -0.75 - (t - 0.5) * 0.5]);
  for (let i = 0; i <= 14; i++) for (let k = 0; k < 4; k++) { const x = -1.5 + (i * 3) / 14, p = back(k / 4), q = back((k + 1) / 4); g.push(rod([x, p[0], p[1]], [x, q[0], q[1]], 0.004, net, 3)); }
  for (let k = 1; k < 12; k++) { const p = back(k / 12); g.push(rod([-1.5, p[0], p[1]], [1.5, p[0], p[1]], 0.004, net, 3)); for (const x of [-1.5, 1.5]) g.push(rod([x, p[0], p[1]], [x, p[0], 0], 0.004, net, 3)); }
  return merge(g);
}
export const HORSE = BLUE, CAR = YEL;
