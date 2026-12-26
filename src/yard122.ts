// The yard of 12 к2: four entrances of its own, front gardens behind little fences, benches, the bin shed, the transformer house and the playground; after street panoramas (used as reference only).
import * as THREE from 'three/webgpu';
import type { Collision } from './collision';
import type { P2 } from './map';
import { EVENING } from './hour';
import { moving } from './life';
import { notices } from './entrance';
import { plantFlowers, type Plant } from './flowers';
import { masonry, patchy } from './textures';
import { equipment, sandbox, seesaw, slideTower, springer, yardBench } from './play';
import { Face } from './places';
import { TWELVE, DOORS_12, kerb12, PLAY_122 } from './yard';
import { box, cyl, instanced, merge, paint, painted, place, sign, T } from './util';

type G = THREE.BufferGeometry;
type V3 = [number, number, number];
const PEACH = 0xd9b18e, GREY = 0x7f8788, YELLOW = 0xd6a21c, DARK = 0x24272a, STEEL = 0x5f686a;
/** Height of the landing by entrance, from the southern one (№4) northwards: the ground rises towards №1. */
const RISE = [0.45, 0.3, 0.15, 0.15];
const TOP = 2.72, DEEP = 1.5, EDGE = 2.6;

function bar(a: V3, b: V3, r: number, c: number, seg = 8) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  return cyl(r, r, l, 0, l / 2, 0, c, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
}
const curve = (pts: V3[], r: number, c: number, n = 24, seg = 7) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, seg), c);
const LAMP = new THREE.Vector3(0.75, TOP - 0.05, 0.95);

/** Own axes: x to the right as one faces the house, z out of it, y from the landing. */
function porchWalls() {
  const g: G[] = [], h = TOP + 0.5, y = (TOP - 0.5) / 2;
  g.push(box(2.9, h, 0.08, 0.75, y, 0.04, PEACH), box(0.2, h, DEEP, -0.75, y, DEEP / 2, PEACH), box(0.2, h, DEEP, 2.25, y, DEEP / 2, PEACH), box(1.6, h, 0.05, -1.6, y, 0.025, 0xc9a586));
  // the foot of the walls is painted over in grey
  for (const x of [-0.75, 2.25]) g.push(box(0.21, 0.16, DEEP + 0.01, x, 0.08, DEEP / 2, 0x8d8a83));
  g.push(box(6.05, 0.05, 2.85, 0.05, TOP + 0.025, 1.425, 0xd8d3c8));
  return merge(g);
}
function canopy() {
  const g: G[] = [box(6.1, 0.3, 2.9, 0.05, TOP + 0.2, 1.45, 0x737b7e), box(6.2, 0.03, 2.98, 0.05, TOP + 0.365, 1.47, 0x5b6265)];
  // three overlapping strips of sheet along the edges, with their seams
  for (let i = 0; i < 3; i++) {
    const y = TOP + 0.1 + i * 0.1, o = i * 0.018, c = [0x7f888b, 0x868f92, 0x8d9699][i];
    g.push(box(6.14 + o * 2, 0.095, 0.02, 0.05, y, 2.91 + o, c)); for (const s of [-1, 1]) g.push(box(0.02, 0.095, 2.91 + o, 0.05 + s * (3.07 + o), y, 1.455, c));
    for (const x of [-1.95, 0.05, 2.05]) g.push(box(0.012, 0.095, 0.006, x, y, 2.923 + o, 0x666d70));
  }
  return merge(g);
}
/** Steel doors in one coat of grey: two leaves under a blind panel, and the service door behind the lattice. */
function porchDoors() {
  const g: G[] = [], h = 2.06, top = TOP - 0.06;
  const leaf = (x0: number, x1: number, y0: number, y1: number, z = 0.12) => { const w = x1 - x0, H = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2; g.push(box(w, H, 0.05, x, y, z, GREY), box(w - 0.05, H - 0.05, 0.008, x, y, z + 0.028, 0x858d8e)); };
  for (const x of [-0.42, 1.94]) g.push(box(0.09, top, 0.12, x, top / 2, 0.12, 0x747c7d));
  g.push(box(2.4, 0.08, 0.12, 0.76, top - 0.04, 0.12, 0x747c7d), box(2.3, 0.07, 0.11, 0.76, h + 0.05, 0.12, 0x747c7d), box(2.4, 0.03, 0.16, 0.76, 0.012, 0.13, 0x6a5145), box(2.36, top, 0.04, 0.76, top / 2, 0.085, 0x1b1d1e));
  leaf(-0.37, 0.0, 0.03, h); leaf(0.02, 1.2, 0.03, h, 0.13); leaf(1.22, 1.89, 0.03, h); leaf(-0.37, 1.89, h + 0.09, top - 0.08);
  // cover of the lock, pull, closer, hinges, a kick plate
  g.push(box(0.1, 0.34, 0.012, 0.09, 1.08, 0.168, 0x8f9797), bar([0.16, 0.95, 0.215], [0.16, 1.25, 0.215], 0.012, 0xb4babb), bar([0.16, 0.96, 0.16], [0.16, 0.96, 0.215], 0.009, 0xb4babb), bar([0.16, 1.24, 0.16], [0.16, 1.24, 0.215], 0.009, 0xb4babb));
  g.push(box(0.26, 0.06, 0.05, 1.0, h - 0.09, 0.185, 0x9aa1a2), bar([0.9, h - 0.05, 0.2], [0.55, h + 0.03, 0.2], 0.009, 0x9aa1a2), box(1.1, 0.16, 0.006, 0.61, 0.13, 0.163, 0x6c7374));
  for (const y of [0.3, 1.05, 1.8]) g.push(cyl(0.013, 0.013, 0.12, 1.21, y, 0.165, 0x6d7576, 10));
  // intercom with its buttons
  g.push(box(0.13, 0.24, 0.025, -0.19, 1.33, 0.165, 0x33373a), box(0.085, 0.028, 0.006, -0.19, 1.405, 0.18, 0x0d1620)); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.push(box(0.018, 0.018, 0.008, -0.217 + c * 0.027, 1.35 - r * 0.027, 0.18, 0xc3c9cb));
  // service door
  g.push(box(1.02, 2.1, 0.05, -1.58, 1.05, 0.06, 0x4e5654), box(0.92, 2.0, 0.05, -1.58, 1.02, 0.075, 0x5c6562), box(0.05, 0.18, 0.02, -1.94, 1.02, 0.11, 0xa9afb0));
  return merge(g);
}
/** Welded lattice between the cross wall and the edge of the canopy; a wire and the plate of the lamp. */
function porchLattice() {
  const g: G[] = [], z = DEEP - 0.06, C = 0x59625f, xs = [-2.45, -2.05, -1.65, -1.25, -0.87];
  for (const x of xs) g.push(box(0.04, TOP, 0.04, x, TOP / 2, z, C));
  [[0.15, 0.75, 1.5, 2.3], [0.4, 1.1, 1.8, 2.55], [0.15, 0.9, 1.6, 2.3], [0.55, 1.25, 2.0, 2.55]].forEach((ys, i) => ys.forEach((y) => g.push(box(0.4, 0.04, 0.03, (xs[i] + xs[i + 1]) / 2, y, z, C))));
  for (const y of [0.15, 1.5, 2.55]) g.push(box(0.04, 0.04, z, -2.45, y, z / 2, C));
  g.push(box(0.34, 0.03, 0.14, LAMP.x, TOP - 0.015, LAMP.z, 0xd6d6cf), curve([[LAMP.x - 0.15, TOP - 0.012, LAMP.z], [-0.2, TOP - 0.012, 0.9], [-0.6, TOP - 0.012, 0.5], [-0.62, TOP - 0.012, 0.1]], 0.009, 0xd9d8d0));
  return merge(g);
}
/** Landing with its steps, their edges painted yellow; y from the asphalt. №4 has a concrete ramp between two rails in the middle of the steps. */
function landing(F: number) {
  const stone: G[] = [], steel: G[] = [], n = Math.round(F / 0.15), C = 0xa39d92, x0 = -2.55, x1 = 2.65, w = x1 - x0, X = (x0 + x1) / 2;
  const slab = (a: number, b: number, y1: number, z0: number, z1: number) => {
    stone.push(box(b - a, y1, z1 - z0, (a + b) / 2, y1 / 2, (z0 + z1) / 2, C), box(b - a, 0.135, 0.012, (a + b) / 2, y1 - 0.0675, z1 + 0.005, YELLOW), box(b - a, 0.006, 0.09, (a + b) / 2, y1 + 0.002, z1 - 0.045, YELLOW));
  };
  slab(x0, x1, F, 0, EDGE);
  for (const x of [x0, x1]) stone.push(box(0.012, Math.min(F, 0.16), EDGE, x, F - Math.min(F, 0.16) / 2, EDGE / 2, YELLOW));
  for (let i = 1; i < n; i++) slab(x0 + 0.3, x1, F - i * 0.15, EDGE + (i - 1) * 0.34, EDGE + i * 0.34);
  if (n === 3) {
    const a = RAMP.x0, b = RAMP.x1, z1 = RAMP.foot, long = z1 - EDGE, s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(long, 0), new THREE.Vector2(0, F)]);
    const wedge = (w: number, x: number, up: number, c: number) => paint(new THREE.ExtrudeGeometry(up ? new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(long + 0.05, 0), new THREE.Vector2(long + 0.05, up), new THREE.Vector2(0, F + up)]) : s, { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x + w, 0, EDGE), c);
    stone.push(wedge(b - a, a, 0, 0x948e84), wedge(0.14, a - 0.14, 0.09, YELLOW), wedge(0.14, b, 0.09, YELLOW));
    for (const x of [a - 0.07, b + 0.07]) { for (const h of [0.5, 0.9]) steel.push(curve([[x, F + h, EDGE - 0.5], [x, F + h, EDGE], [x, h + 0.04, z1], [x, h - 0.04, z1 + 0.12]], 0.02, 0x9aa2a5)); for (const [z, y] of [[EDGE - 0.45, F], [EDGE + long / 2, F / 2 + 0.08], [z1 - 0.05, 0.08]]) steel.push(bar([x, y, z], [x, y + 0.9, z], 0.018, 0x9aa2a5)); }
  }
  if (n > 1) {
    // two channels for a pram, laid over the steps
    const z1 = EDGE + 0.34 * (n - 1) + 0.35, l = Math.hypot(z1 - EDGE + 0.15, F), t = Math.atan2(F, z1 - EDGE + 0.15);
    for (const x of [-1.95, -1.5]) for (const o of [-0.07, 0, 0.07]) steel.push(box(o ? 0.012 : 0.14, o ? 0.05 : 0.012, l, 0, 0, 0, 0x7b8385).rotateX(t).translate(x + o, F / 2 + 0.03 + (o ? 0.02 : 0), (z1 + EDGE - 0.15) / 2));
    if (n === 2) { for (const h of [0.5, 0.9]) steel.push(curve([[-1.1, F + h, 1.7], [-1.1, F + h, EDGE], [-1.1, h, EDGE + 0.6]], 0.02, STEEL)); for (const [z, y] of [[1.75, F], [EDGE + 0.55, 0]]) steel.push(bar([-1.1, y, z], [-1.1, y + 0.9, z], 0.018, STEEL)); }
  }
  return { stone: merge(stone.map((q) => (q.index ? q.toNonIndexed() : q))), steel: steel.length ? merge(steel) : undefined, w, X };
}
const RAMP = { x0: -0.35, x1: 0.6, foot: 5 };

/** Upright boards of a garden fence, every one in the next colour. */
const PICKETS = [0xe2bd1f, 0x3f9b3c, 0x2d6fb4, 0xd9d64a, 0x3aa38c, 0xd7742a];

/** Tower for climbing from the playground by the drive: brown posts, a lime roof. */
const LIME = 0x9dbb2e, POST = 0xb0602c;

export function buildYard122(scene: THREE.Scene, col: Collision) {
  const mat = painted(0.6), wall = masonry(), walls: G[] = [], fine: G[] = [], play: G[] = [], YAW = Math.atan2(TWELVE.n[0], TWELVE.n[1]);
  const M = (s: number, o = 0, y = 0, turn = 0) => { const [x, z] = TWELVE.at(s, o); return place(x, y, z, YAW + turn); };
  const line = (a: P2, b: P2, h: number) => col.segment(a[0], a[1], b[0], b[1], h);

  // ---------------------------------------------------------------- entrances
  const glow = (c: any) => { const d = T.positionGeometry.sub(T.vec3(LAMP.x, LAMP.y - 0.2, LAMP.z)); return c.mul(T.vec3(1, 0.82, 0.56)).mul(EVENING ? 0.4 : 0).div(d.dot(d).add(0.35)); };
  const lit = (m: THREE.MeshStandardNodeMaterial) => { m.emissiveNode = glow(m.colorNode ? (m.colorNode as any).mul(T.attribute('color', 'vec3')) : T.attribute('color', 'vec3')); return m; };
  const up = DOORS_12.map((s, i) => M(s, 0, RISE[i])), sheet = document.createElement('canvas'); sheet.width = 560; sheet.height = 1000;
  scene.add(instanced(porchWalls(), lit(masonry()), up), instanced(canopy(), painted(0.5, 0.15), up), instanced(porchDoors(), lit(painted(0.45, 0.15)), up), instanced(porchLattice(), mat, up));
  notices(sheet.getContext('2d')! as any, 560, 1000);
  const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const paper = new THREE.MeshStandardNodeMaterial({ map, roughness: 0.4 }); paper.emissiveNode = glow(T.texture(map).rgb);
  scene.add(instanced(new THREE.PlaneGeometry(0.62, 0.98).rotateY(Math.PI / 2).translate(-0.62, 1.5, 0.82), paper, up, false), instanced(merge([box(0.025, 1.08, 0.72, -0.64, 1.5, 0.82, 0x9c2c25)]), mat, up, false));
  const bulb = new THREE.MeshStandardNodeMaterial({ color: 0xc9c9bb, roughness: 0.3 }); bulb.emissiveNode = EVENING ? T.vec3(4.2, 3.4, 2.2) : T.vec3(0.06);
  scene.add(instanced(box(0.28, 0.05, 0.09, LAMP.x, LAMP.y, LAMP.z, 0xffffff), bulb, up, false));
  const seats: THREE.Matrix4[] = [];
  DOORS_12.forEach((s, i) => {
    const F = RISE[i], n = Math.round(F / 0.15), at = (x: number, z: number): P2 => TWELVE.at(s - x, z), { stone, steel } = landing(F), foot = EDGE + 0.34 * (n - 1), no = 4 - i;
    walls.push(stone.applyMatrix4(M(s))); if (steel) fine.push(steel.applyMatrix4(M(s)));
    col.floor(at(0.05, 0), at(0.05, EDGE), 2.6, F);
    if (n > 1) { col.floor(at(0.2, foot + 0.1), at(0.2, EDGE), 2.45, 0, F); line(at(-2.55, 0), at(-2.55, EDGE), F - 0.01); line(at(2.65, 0), at(2.65, foot), F - 0.01); line(at(-2.55, EDGE), at(-2.25, EDGE), F - 0.01); }
    if (n === 2) line(at(-1.1, 1.7), at(-1.1, foot + 0.2), 1.4);
    if (n === 3) { col.floor(at((RAMP.x0 + RAMP.x1) / 2, RAMP.foot), at((RAMP.x0 + RAMP.x1) / 2, EDGE), 0.5, 0, F); for (const x of [RAMP.x0 - 0.07, RAMP.x1 + 0.07]) line(at(x, EDGE - 0.5), at(x, RAMP.foot), 1.4); }
    for (const x of [-0.75, 2.25]) { const p = at(x, DEEP / 2); col.box(p[0], p[1], 0.1, DEEP / 2, YAW, 3); }
    line(at(-2.47, DEEP - 0.06), at(-0.8, DEEP - 0.06), 3); line(at(-2.47, 0), at(-2.47, DEEP), 3);
    // plate over the leaves: twelve floors of four flats at every entrance
    for (const [t, w, h, y] of [[`ПОДЪЕЗД ${no}`, 0.62, 0.15, 2.42], [`кв. ${(no - 1) * 48 + 1}–${no * 48}`, 0.62, 0.13, 2.28]] as const) { const b = sign(t, w, h, '#1c57a6', '#f2f4f5'); b.applyMatrix4(M(s - 0.76, 0.155, F + y)); scene.add(b); }
    const p = at(-3.75, 5.1); seats.push(place(p[0], 0, p[1], YAW + Math.PI / 2 - 0.06)); col.box(p[0], p[1], 1.05, 0.35, YAW + Math.PI / 2, 0.9);
  });
  scene.add(instanced(yardBench(), equipment(), seats));
  { const b = sign('Псковская ул., 12 к2', 2.3, 0.42, '#1c3f94', '#ffffff'); b.applyMatrix4(M(91.6, 0.05, 4.05)); scene.add(b); }

  // light wells of the cellar at both ends of the front
  for (const [s, w] of [[4, 3.3], [88.6, 2.7]]) { for (const [x, o, W, D] of [[0, 1.05, w, 0.14], [-w / 2 + 0.07, 0.55, 0.14, 1.1], [w / 2 - 0.07, 0.55, 0.14, 1.1]]) walls.push(box(W, 0.62, D, x, 0.31, o, 0x33363a).applyMatrix4(M(s))); walls.push(box(w - 0.2, 0.02, 1, 0, 0.12, 0.5, 0x101214).applyMatrix4(M(s))); for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.13) fine.push(box(0.016, 0.02, 1.05, x, 0.56, 0.52, 0x4b5154).applyMatrix4(M(s))); const p = TWELVE.at(s, 0.55); col.box(p[0], p[1], w / 2, 0.58, YAW, 0.62); }

  // ---------------------------------------------------------------- front gardens
  const picket = (a: P2, b: P2, h = 0.46) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.13), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, c = PICKETS[((i / 3) | 0) % PICKETS.length], H = h + (i % 2) * 0.05; fine.push(box(0.075, H, 0.018, 0, H / 2 + 0.03, 0.02, c).rotateY(yaw).translate(x, 0, z)); }
    const m = Math.ceil(L / 2); for (let i = 0; i < m; i++) { const x = a[0] + ((b[0] - a[0]) * (i + 0.5)) / m, z = a[1] + ((b[1] - a[1]) * (i + 0.5)) / m; for (const y of [0.15, 0.36]) fine.push(box(L / m, 0.04, 0.02, 0, y, 0, 0x4f8f45).rotateY(yaw).translate(x, 0, z)); }
    line(a, b, 0.45);
  };
  const front = (s0: number, s1: number, o: number) => { picket(TWELVE.at(s0, o), TWELVE.at(s1, o)); picket(TWELVE.at(s0, o), TWELVE.at(s0, 1.2)); picket(TWELVE.at(s1, 1.2), TWELVE.at(s1, o)); };
  front(62.3, 73.5, 5.6); front(38.8, 47.5, 4.9);
  // hoops of coloured wire along the pavement
  const hoop = curve([[-0.32, 0, 0], [-0.3, 0.2, 0], [-0.16, 0.36, 0], [0, 0.4, 0], [0.16, 0.36, 0], [0.3, 0.2, 0], [0.32, 0, 0]], 0.007, 0xffffff, 16, 5), hoops: THREE.Matrix4[] = [], tint: THREE.Color[] = [];
  for (const [s0, s1] of [[15.6, 25.5], [38.4, 48.3], [62, 73.8], [84.8, 91]]) for (let s = s0; s < s1; s += 0.46) { hoops.push(M(s, kerb12(s) - 2.12)); tint.push(new THREE.Color([0xd8c21f, 0x3f9b4a, 0xdadfdf, 0x3a7fc0][Math.floor(s * 1.7) % 4])); }
  scene.add(instanced(hoop, mat, hoops, false, tint));
  // beds: green tape round dug earth, and what grows there
  const soil = patchy(new THREE.Color(0.1, 0.07, 0.045), new THREE.Color(0.16, 0.115, 0.075), 'soil', 1), flowers: Plant[] = [], tones = [0xf0ece6, 0xd94a86, 0xe8b820, 0xd9512d, 0x8b55b8, 0xe58ab0];
  for (const [s, o, a, b] of [[17.2, 5.2, 1.5, 0.7], [23.6, 5, 1.3, 0.75], [40.8, 3.6, 1.4, 0.7], [45.6, 3.5, 1.3, 0.65], [64.4, 4.2, 1.5, 0.8], [68, 4.4, 1.2, 0.6], [71.6, 4, 1.4, 0.75], [87, 5.4, 1.5, 0.8]]) {
    const rim: V3[] = []; const N = 18, r = (i: number) => 1 + 0.08 * Math.sin(i * 1.9 + s);
    for (let i = 0; i <= N; i++) { const t = ((i % N) / N) * Math.PI * 2; rim.push([Math.cos(t) * a * r(i % N), 0, Math.sin(t) * b * r(i % N)]); }
    const bed = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(rim.map(([x, , z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).applyMatrix4(M(s, o, 0.03)), soil); bed.receiveShadow = true; scene.add(bed);
    for (let i = 0; i < N; i++) { const p = rim[i], q = rim[i + 1], l = Math.hypot(q[0] - p[0], q[2] - p[2]); fine.push(box(l + 0.02, 0.13, 0.012, 0, 0.065, 0, i % 5 ? 0x3c8a55 : 0x347a4b).rotateY(Math.atan2(-(q[2] - p[2]), q[0] - p[0])).translate((p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2).applyMatrix4(M(s, o))); }
    for (let i = 0; i < 26; i++) { const v = (k: number) => { const q = Math.sin(i * 12.9898 + s * 78.233 + k * 37.719) * 43758.5453; return q - Math.floor(q); }, t = v(1) * 6.283, k = Math.sqrt(v(2)) * 0.85, [x, z] = TWELVE.at(s - Math.cos(t) * a * k, o + Math.sin(t) * b * k); flowers.push({ x, y: 0.03, z, color: tones[(v(3) * 6) | 0] }); }
  }
  plantFlowers(scene, flowers);

  // ---------------------------------------------------------------- bin shed: brick piers, steel gates, a frame above
  {
    const s = 78.4, o = kerb12(78.4) + 7.1, W = 8.6, D = 2.7, at = M(s, o, 0, Math.PI), BRICK = 0x7a4a38, put = (g: G, list = walls) => list.push(g.applyMatrix4(at)); // own +z goes away from the house here
    for (let i = 0; i < 4; i++) for (const z of [0, -D]) { const x = -W / 2 + (i * W) / 3; for (let k = 0; k < 11; k++) put(box(0.4, 0.13, 0.4, x, 0.075 + k * 0.145, z, k % 3 ? BRICK : 0x86543f)); put(box(0.37, 1.6, 0.37, x, 0.8, z, 0x9a8f84)); put(box(0.46, 0.05, 0.46, x, 1.63, z, 0x8d8a85)); }
    for (const [z, w, x, t] of [[-D, W, 0, 0], [-D / 2, D, -W / 2, 1], [-D / 2, D, W / 2, 1]]) put(box(t ? 0.05 : w, 1.45, t ? w : 0.05, x, 0.78, z, 0x5d6058));
    [0x1f5fa8, 0x5b5b4b, 0x5b5b4b].forEach((c, i) => { const x = -W / 2 + ((i + 0.5) * W) / 3, w = W / 6 - 0.24; for (const q of [-1, 1]) { put(box(w, 1.35, 0.04, x + (q * (w + 0.02)) / 2, 0.78, 0.02, c), fine); put(box(w - 0.1, 0.03, 0.01, x + (q * (w + 0.02)) / 2, 0.78, 0.045, 0x3a3d3a), fine); put(cyl(0.02, 0.02, 0.2, x + q * 0.09, 0.95, 0.06, 0x22262a), fine); } });
    // the roof lies on posts above the piers; tape in black and yellow along its edge
    for (let i = 0; i < 4; i++) for (const z of [0, -D]) put(box(0.06, 0.75, 0.06, -W / 2 + (i * W) / 3, 2, z, 0x4c5250), fine);
    put(box(W + 0.5, 0.05, D + 0.6, 0, 2.42, -D / 2, 0x6b716d), fine); for (let x = -W / 2 - 0.2, i = 0; x < W / 2 + 0.2; x += 0.2, i++) put(box(0.2, 0.09, 0.015, x + 0.1, 2.42, 0.31, i % 2 ? 0x17181a : 0xe3bd1c), fine);
    const p = TWELVE.at(s, o + D / 2); col.box(p[0], p[1], W / 2 + 0.2, D / 2 + 0.2, YAW, 2.4);
    for (const [i, t] of [[0, 'ВТОРСЫРЬЁ'], [1, 'СМЕШАННЫЕ'], [2, 'СМЕШАННЫЕ']] as const) { const b = sign(t, 1.3, 0.24, i ? '#5b5b4b' : '#1f5fa8', '#f1f1ec'); b.applyMatrix4(at.clone().multiply(place(-W / 2 + ((i + 0.5) * W) / 3, 1.2, 0.055))); scene.add(b); }
  }

  // ---------------------------------------------------------------- transformer house: blue gates on both sides of a grey pier
  {
    const f = new Face([-104.92, -291.38], [-102.63, -284.19]), put = (g: G, s: number, list = fine) => { const [x, z] = f.at(s); list.push(g.rotateY(f.yaw).translate(x, 0, z)); }, B = 0x1f5da6;
    for (const [s, w] of [[2.35, 3.1], [6.0, 2.1]]) {
      put(box(w + 0.16, 2.5, 0.06, 0, 1.4, 0.03, 0x174a86), s);
      for (const q of [-1, 1]) { put(box(w / 2 - 0.02, 2.4, 0.06, (q * w) / 4, 1.4, 0.07, B), s); put(box(w / 2 - 0.1, 0.025, 0.02, (q * w) / 4, 1.95, 0.105, 0x1a5092), s); for (let i = 0; i < 6; i++) put(box(w / 2 - 0.5, 0.035, 0.03, (q * w) / 4, 0.42 + i * 0.07, 0.11, 0x184a84).rotateX(0), s); for (const y of [0.5, 1.4, 2.3]) put(cyl(0.02, 0.02, 0.16, (q * w) / 2, y, 0.1, 0x143c6c), s); }
      put(box(0.28, 0.03, 0.03, 0.12, 1.3, 0.13, 0xc3c8ca), s);
      // the warning sign: a yellow triangle with a dark edge
      for (const [r, z, c] of [[0.17, 0.106, 0x17181a], [0.135, 0.109, 0xe6bd1e]] as const) put(paint(new THREE.CircleGeometry(r, 3, Math.PI / 2).translate(-w / 4, 1.72, z), c), s);
      put(box(0.022, 0.1, 0.004, -w / 4, 1.72, 0.112, 0x17181a).rotateZ(0), s);
    }
    put(box(0.95, 2.95, 0.04, 0, 1.6, 0.02, 0xa5a49f), 4.42, walls); put(box(6.6, 0.4, 0.05, 0, 2.95, 0.025, 0xa5a49f), 3.75, walls);
  }

  // ---------------------------------------------------------------- playground: three colours of rubber behind a low green fence
  {
    const S = PLAY_122, at = (s: number, o: number): P2 => S.at(s, o), YP = Math.atan2(S.n[0], S.n[1]), here = (s: number, o: number, turn = 0) => { const [x, z] = at(s, o); return place(x, 0.02, z, YP + turn); };
    const rubber = (c: [number, number, number], pts: P2[], y: number) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0), patchy(new THREE.Color(...c), new THREE.Color(...c).multiplyScalar(0.82), 'concrete', 0.95)); m.receiveShadow = true; scene.add(m); };
    rubber([0.33, 0.075, 0.085], S.quad(0, 17, 0, 9), 0.015); rubber([0.5, 0.2, 0.035], [at(2.4, 1), at(8.6, 0), at(10.2, 0), at(8.6, 7.4), at(4.6, 8)], 0.025); rubber([0.035, 0.16, 0.2], [at(11, 0), at(17, 0), at(17, 9), at(9.4, 9)], 0.025);
    // two towers with a bridge between them; the slides look away from the drive
    const add = (g: G, s: number, o: number, turn = 0) => play.push((g.index ? g.toNonIndexed() : g).applyMatrix4(here(s, o, turn)));
    const post = 1.25, span = 2.9;
    for (const s of [3.4, 7.5]) add(slideTower(POST, post, LIME, LIME, 0xb9bfc2), s, 3.4);
    for (let i = 0; i < 18; i++) { const t = (i + 0.5) / 18, y = post + Math.sin(t * Math.PI) * 0.26; add(box(span / 18 - 0.02, 0.04, 0.8, 0, y, 0, i % 2 ? 0xb07a48 : 0xa56f40).rotateX(0), 5.45 + (t - 0.5) * span, 3.4); }
    for (const z of [-0.42, 0.42]) for (const [dy, r, c] of [[-0.05, 0.032, 0x3c4245], [0.42, 0.012, LIME], [0.8, 0.022, 0x3c4245]] as const) add(curve([0, 0.25, 0.5, 0.75, 1].map((t): V3 => [(t - 0.5) * (span + 0.1), post + Math.sin(t * Math.PI) * 0.26 + dy, z]), r, c), 5.45, 3.4);
    // a spiral to slide down and a bent ladder of rungs
    add(merge([bar([0, 0, 0], [0, 2.4, 0], 0.03, 0x3c4245), curve(Array.from({ length: 26 }, (_, i): V3 => [Math.cos(i * 0.72) * 0.36, 0.12 + i * 0.085, Math.sin(i * 0.72) * 0.36]), 0.02, 0x4a5154, 120), bar([0, 2.36, 0], [0.9, 2.36, 0], 0.024, 0x3c4245)]), 2, 3.4);
    { const g: G[] = []; for (const z of [-0.36, 0.36]) g.push(curve([[0, post + 0.1, z], [0.6, post + 0.05, z], [1.15, 0.75, z], [1.35, 0, z]], 0.024, 0x4a5154)); for (const [x, y] of [[0.35, post + 0.1], [0.72, post - 0.05], [0.98, 0.94], [1.2, 0.6], [1.31, 0.28]]) g.push(bar([x, y, -0.36], [x, y, 0.36], 0.018, 0x4a5154)); add(merge(g).rotateY(Math.PI), 8.05, 3.4); }
    // a leaning wall of yellow board with holds
    { const g: G[] = []; for (const q of [-1, 1]) { g.push(box(1.7, 2.1, 0.05, 0, 1.02, 0, YELLOW).rotateX(q * -0.28).translate(0, 0, q * 0.32)); for (let i = 0; i < 12; i++) g.push(box(0.11, 0.08, 0.07, -0.65 + ((i * 5) % 6) * 0.26, 0.25 + (i % 6) * 0.31, q * 0.05, [0xc93a2c, 0x2f6fb0, LIME][i % 3]).rotateX(q * -0.28).translate(0, 0, q * 0.32)); } add(merge(g), 11.2, 7, 0.5); }
    add(sandbox(), 14.4, 4.6, 0.1); add(springer(0x2f6fb0), 10.6, 1.8, 0.7); add(yardBench([0x9a5f38, 0x8c5430, 0xa56a40], 0x2f3437), 0.8, 7.6, Math.PI / 2); add(yardBench([0x9a5f38, 0x8c5430, 0xa56a40], 0x2f3437), 13.6, 8.3, Math.PI);
    { const m = here(14.6, 1.5, 0.25); add(seesaw(), 14.6, 1.5, 0.25); moving('seesaw', m, 0xe5702a); const [x, z] = at(14.6, 1.5); col.box(x, z, 1.4, 0.3, YP + 0.25, 1); }
    for (const [s, o, a, b] of [[3.4, 3.4, 0.75, 0.75], [7.5, 3.4, 0.75, 0.75], [2, 3.4, 0.35, 0.35], [11.2, 7, 0.9, 0.6], [14.4, 4.6, 1.5, 1.5], [0.8, 7.6, 0.35, 1.05], [13.6, 8.3, 1.05, 0.35]]) { const [x, z] = at(s, o); col.box(x, z, a, b, YP, 1.6); }
    // fence: panels of two rails and upright bars, a way in between them
    const G0 = 0x1d6a3c, L = 2.1, rail = merge([box(0.05, 0.95, 0.05, -L / 2, 0.475, 0, G0), box(L, 0.035, 0.03, 0, 0.88, 0, G0), box(L, 0.035, 0.03, 0, 0.18, 0, G0), ...Array.from({ length: 9 }, (_, i) => box(0.016, 0.7, 0.016, -L / 2 + ((i + 1) * L) / 10, 0.53, 0, G0))]), panels: THREE.Matrix4[] = [];
    for (let i = 0; i < 8; i++) if (i !== 4) { const s = i * L + L / 2 + 0.1; panels.push(here(s, -0.5)); line(at(s - L / 2, -0.5), at(s + L / 2, -0.5), 0.9); }
    scene.add(instanced(rail, mat, panels));
  }

  // a crossing in red and white on the drive behind the wing of 12 к1
  for (let i = 0; i < 12; i++) { const v = -2.95 + i * 0.536; fine.push(box(3, 0.012, 0.5, 14, 0.012, v, i % 2 ? 0xd9d6cd : 0xa93a2f).applyMatrix4(place(-88.13, 0, -305.53, Math.atan2(2.82, 20.39)))); }

  const add = (g: G[], m: THREE.Material) => { const mesh = new THREE.Mesh(merge(g.map((q) => (q.index ? q.toNonIndexed() : q))), m); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); };
  add(walls, wall); add(fine, mat); add(play, equipment());
}
