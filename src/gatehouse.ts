// The way into the cottages from Зональная, after three photos: a guard's lodge of brown stone between улица Молокова and улица Кренкеля,
// a raised barrier, dark railings with spikes, an information stand, a mirror, signs and a concrete pole with a strut.
import * as THREE from 'three/webgpu';
import { town, type P2 } from './map';
import { T, box, cyl, merge, paint, painted, noiseTexture } from './util';
import { plate, Sheet, fit, pill, type Cell, type Pen } from './busstop';
import { AMOUNT, layer, onBox } from './textures';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
/** Молокова from the junction: its direction M, and R to the right of it, where the lodge stands. */
const O: P2 = [93.51, 41.12], M: P2 = [0.5402, -0.8415], R: P2 = [0.8415, 0.5402];
const along = (t: number, o: number): P2 => [O[0] + M[0] * t + R[0] * o, O[1] + M[1] * t + R[1] * o];
/** The lodge: x towards Кренкеля, z towards Молокова, half sizes of its roofed plan, the depth of the open porch. */
const C = along(3.05, 6.55), YAW = Math.atan2(-R[0], -R[1]), HX = 1.95, HZ = 2.5, PORCH = 1.35, EAVE = 2.55, RISE = 1.12;
const world = (x: number, z: number): P2 => [C[0] - M[0] * x - R[0] * z, C[1] - M[1] * x - R[1] * z];
/** The footway along Зональная south of the junction: its direction and its right side. */
const FA: P2 = [64.32, 100.46], FD: P2 = [0.5139, -0.8579], FN: P2 = [0.8579, 0.5139], foot = (s: number, o: number): P2 => [FA[0] + FD[0] * s + FN[0] * o, FA[1] + FD[1] * s + FN[1] * o];

{
  // the map has the lodge on the carriageway
  const b = town.buildings.find((b) => b.outer[0][0] === 99.24 && b.outer[0][1] === 43.8)!;
  b.style = 'gatehouse'; b.outer = [world(HX, HZ), world(-HX, HZ), world(-HX, -HZ), world(HX, -HZ)];
  // map.ts has moved some of these fences a little, so they are found by the place of one corner
  const corner = (x: number, z: number, least: number) => { for (const b of town.barriers) if (b.style === 'bars' && b.pts.length >= least) { const i = b.pts.findIndex((p) => Math.hypot(p[0] - x, p[1] - z) < 6); if (i >= 0) return { b, i }; } throw new Error('no fence by the gatehouse'); };
  const north = corner(81.29, 34.88, 20), side = corner(68.29, 102.14, 4), south = corner(294.55, 193.15, 10);
  north.b.pts = [...north.b.pts.slice(0, north.i), [81.29, 34.88]]; side.b.pts = [...side.b.pts.slice(0, side.i + 1), [82, 83], [101, 61.3]];
  south.b.style = 'spears'; south.b.pts[0] = [95, 56.88];
  town.barriers.push({ style: 'spears', pts: [[81.29, 34.88], [83.11, 38.69], [84.9, 41], [86.9, 41.6], [88.9, 40], along(2.6, -4.5)] }, { style: 'spears', pts: [along(8, -4.6), along(24, -4.6)] }, { style: 'spears', pts: [world(HX + 0.1, -HZ - 0.2), [104.6, 51.6], [146.3, 82.4]] });
}
export const GATE_GROUND = {
  walks: [[foot(9, -1.2), foot(47.5, -1.2), foot(50.5, -2.4), foot(51.5, 0.4), foot(48, 1.2), foot(9, 1.2)]] as P2[][],
  lawns: [[[65.3, 88.6], [86.2, 57], foot(47.5, -1.1), foot(9, -1.1)]] as P2[][],
  noTrees: [[world(HX + 3.5, HZ + 1), world(-HX - 1, HZ + 1), world(-HX - 1, -HZ - 1), world(HX + 3.5, -HZ - 1)], [foot(24, 1), foot(55, 1), foot(52, 9), foot(24, 7)], [along(-6, -8), along(9, -8), along(9, -3), along(-6, -3)]] as P2[][],
};

/** Thin courses of split stone in browns, each stone with its own tone and tilt. */
function stoneWork() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), { positionGeometry: p, normalGeometry: n, texture, vec2, vec3, float, mix, step, smoothstep, abs, floor, fract, min, sin } = T, s = mix(p.x, p.z.add(7.3), step(0.5, abs(n.x)));
  const hash = (a: any, k: number) => fract(sin(a.mul(k)).mul(4375.85)), H = 0.082, wav = texture(noiseTexture(), vec2(s, p.y).mul(0.21)), y = p.y.add(wav.r.sub(0.5).mul(0.025)).div(H), row = floor(y), w = hash(row, 12.99).mul(0.16).add(0.2), u = s.div(w).add(hash(row, 78.2).mul(5)), id = floor(u).add(row.mul(17.3));
  const e = min(min(fract(u), fract(u).oneMinus()).mul(w), min(fract(y), fract(y).oneMinus()).mul(H)), g = texture(noiseTexture(), vec2(s, p.y).mul(1.7)), tone = hash(id, 3.17), hue = hash(id, 9.41);
  const c = mix(mix(vec3(0.17, 0.105, 0.062), vec3(0.35, 0.235, 0.14), tone), vec3(0.24, 0.19, 0.15), step(0.72, hue)).mul(g.r.mul(0.7).add(0.62));
  m.colorNode = c.mul(smoothstep(0.0, 0.011, e).mul(0.72).add(0.28)).mul(smoothstep(0, 0.35, p.y).mul(0.3).add(0.7)); m.roughnessNode = float(0.93); m.normalNode = onBox(layer('concrete'), 0.9).normal(AMOUNT.mul(1.2));
  return m;
}

function lodge() {
  const stone: G[] = [], plain: G[] = [], metal: G[] = [], glass: G[] = [], BEIGE = 0xd0b98d, WOOD = 0x54331f, POST = 0x252c36, WHITE = 0xe6e3db;
  const back = -HZ, front = HZ - PORCH, x0 = -HX + 0.1, x1 = HX, top = EAVE + 0.05;
  // walls with openings, hollow inside: [from, to, sill, head]
  const wall = (len: number, holes: [number, number, number, number][], put: (g: G) => G) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, top); s.lineTo(0, top); s.lineTo(0, 0); for (const [a, b, c, d] of holes) { const h = new THREE.Path(); h.moveTo(a, c); h.lineTo(b, c); h.lineTo(b, d); h.lineTo(a, d); h.lineTo(a, c); s.holes.push(h); } stone.push(put(paint(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.22), 0xffffff))); };
  const F = (g: G) => g.translate(x0, 0, front), S = (g: G) => g.rotateY(Math.PI / 2).translate(x1, 0, front), N = (g: G) => g.rotateY(-Math.PI / 2).translate(x0, 0, back), B = (g: G) => g.rotateY(Math.PI).translate(x1, 0, back), W = x1 - x0, D = front - back;
  const fw: [number, number, number, number] = [1.0, 2.55, 0.98, 2.2], sw: [number, number, number, number] = [0.62, 1.5, 0.92, 2.25];
  wall(W, [fw], F); wall(D, [sw], S); wall(D, [[1.2, 2.1, 0.12, 2.15]], N); wall(W, [], B);
  // white frames with a flat surround, dark panes, a blind behind the side window
  for (const [[a, b, c, d], put, parts] of [[fw, F, 2], [sw, S, 1]] as const) {
    const bar = (p: number, q: number, u: number, v: number, z: number, t: number, c = WHITE) => plain.push(put(box(q - p, v - u, t, (p + q) / 2, (u + v) / 2, z, c)));
    bar(a - 0.12, a, c - 0.12, d + 0.12, 0.02, 0.08); bar(b, b + 0.12, c - 0.12, d + 0.12, 0.02, 0.08); bar(a, b, d, d + 0.12, 0.02, 0.08); bar(a - 0.16, b + 0.16, c - 0.13, c, 0.05, 0.14);
    for (const [p, q, u, v] of [[a, a + 0.06, c, d], [b - 0.06, b, c, d], [a, b, c, c + 0.06], [a, b, d - 0.06, d]]) bar(p, q, u, v, -0.08, 0.06, 0xf0efec); if (parts > 1) bar((a + b) / 2 - 0.045, (a + b) / 2 + 0.045, c, d, -0.08, 0.06, 0xf0efec);
    glass.push(put(new THREE.PlaneGeometry(b - a, d - c).translate((a + b) / 2, (c + d) / 2, -0.085)));
  }
  plain.push(N(box(0.9, 2.03, 0.05, 1.65, 1.135, -0.06, 0x3b2a20)), N(box(0.03, 0.14, 0.06, 1.98, 1.1, -0.01, 0xb8b8b4)));
  // beige blocks at the corners, long and short by turns
  for (const [put, len] of [[F, W], [S, D], [N, D], [B, W]] as const) for (const end of [0, 1]) for (let i = 0; i < 9; i++) { const long = (i + (put === F || put === B ? 0 : 1)) % 2 ? 0.36 : 0.2, h = 0.262; plain.push(put(paint(plate(long, h - 0.02, 0.05, 0.012, 0.01).translate(end ? len - long / 2 + 0.024 : long / 2 - 0.024, 0.13 + h * (i + 0.5), 0.0), i % 3 ? BEIGE : 0xc6ac7f))); }
  // the floor of the porch: a slab with a rim of stone; posts and beams
  plain.push(box(W + 0.5, 0.12, PORCH + 0.25, (x0 + x1) / 2, 0.06, front + PORCH / 2 + 0.06, 0x8b8782)); stone.push(box(W + 0.56, 0.1, 0.1, (x0 + x1) / 2, 0.05, front + PORCH + 0.2, 0xffffff));
  for (const x of [x0 + 0.05, x1 - 0.05]) plain.push(box(0.21, EAVE - 0.1, 0.21, x, 0.12 + (EAVE - 0.12) / 2, HZ - 0.14, POST), box(0.27, 0.08, 0.27, x, 0.16, HZ - 0.14, POST), box(0.16, 0.2, PORCH + 0.2, x, EAVE - 0.05, front + PORCH / 2, 0x3a251a));
  plain.push(box(W + 0.7, 0.22, 0.17, (x0 + x1) / 2, EAVE - 0.03, HZ - 0.14, 0x3a251a), box(W, 0.03, PORCH, (x0 + x1) / 2, EAVE + 0.02, front + PORCH / 2, 0x6a452c));
  // gables of upright boards
  const half = HX + 0.42, mid = (x0 + x1) / 2, pitch = Math.atan2(RISE, half), slope = Math.hypot(RISE, half);
  for (const z of [HZ - 0.09, back + 0.02]) for (let i = 0; i < 22; i++) { const w = (2 * half - 0.3) / 22, x = -half + 0.15 + w * (i + 0.5), h = RISE * (1 - Math.abs(x) / half) - 0.02; if (h > 0.03) plain.push(box(w - 0.008, h, 0.04, mid + x, EAVE + 0.05 + h / 2, z, [WOOD, 0x4a2c1b, 0x5e3b25][i % 3])); }
  // roof of pressed metal tiles: waves across, a step at every row
  const pos: number[] = [], z0 = -HZ - 0.32, z1 = HZ + 0.34, NZ = 110, ROWS = 7;
  for (const s of [1, -1]) for (let r = 0; r < ROWS; r++) for (let i = 0; i < NZ; i++) {
    const at = (t: number, k: number, up: number) => { const z = z0 + ((z1 - z0) * k) / NZ, q = 1 - t; return [mid + s * half * q * 1.04, EAVE + 0.09 + RISE * (t - 0.04 * q) + 0.022 * Math.abs(Math.sin((z * Math.PI) / 0.19)) + up, z]; };
    const a = r / ROWS, b = (r + 1) / ROWS, p = at(a, i, 0.035), q = at(a, i + 1, 0.035), v = at(b, i + 1, 0.008), w = at(b, i, 0.008), p2 = at(a, i, 0), q2 = at(a, i + 1, 0);
    const add = (...f: number[][]) => { for (const k of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...f[k]); }; add(p, q, v, w); add(p2, q2, q, p);
  }
  const tiles = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); tiles.computeVertexNormals(); metal.push(paint(tiles, 0x4b3a34));
  metal.push(paint(new THREE.CylinderGeometry(0.09, 0.09, z1 - z0, 14, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(mid, EAVE + RISE + 0.12, (z0 + z1) / 2), 0x43342f));
  for (const s of [1, -1]) { plain.push(paint(new THREE.BoxGeometry(slope + 0.1, 0.035, z1 - z0 - 0.04).rotateZ(-s * pitch).translate(mid + (s * half) / 2, EAVE + 0.05 + RISE / 2, (z0 + z1) / 2), 0x5b3c28)); for (const z of [z0 + 0.02, z1 - 0.02]) plain.push(paint(new THREE.BoxGeometry(slope + 0.12, 0.16, 0.035).rotateZ(-s * pitch).translate(mid + (s * half) / 2, EAVE + 0.06 + RISE / 2, z), 0x2f2520)); }
  // the carved emblem over the name, a floodlight, a gutter
  metal.push(paint(new THREE.TorusGeometry(0.07, 0.013, 10, 24).translate(mid, EAVE + 0.72, HZ + 0.0), 0xb39a72)); for (const s of [1, -1]) metal.push(paint(new THREE.TorusGeometry(0.075, 0.009, 8, 16, 1.7).rotateZ(s > 0 ? -0.3 : 1.75).translate(mid + s * 0.075, EAVE + 0.8, HZ + 0.0), 0xb39a72));
  metal.push(box(0.16, 0.12, 0.07, x1 + 0.12, EAVE - 0.12, back + 0.3, 0x2a2d30));
  // inside: floor, a desk, a dim back wall
  plain.push(box(W - 0.4, 0.04, D - 0.4, mid, 0.12, (front + back) / 2, 0x6b5b4a), box(W - 0.45, 0.02, D - 0.45, mid, EAVE - 0.02, (front + back) / 2, 0xb9b3a6), box(W - 0.5, 0.05, 0.55, mid, 0.82, front - 0.55, 0x8b6a47), box(0.42, 0.3, 0.04, mid + 0.3, 1.05, front - 0.6, 0x111417), box(0.5, 0.9, 0.5, mid - 0.4, 0.55, front - 1.3, 0x2b3038));
  return { stone: merge(stone), plain: merge(plain), metal: merge(metal), glass: merge(glass) };
}

// ---- pictures
const street = (name: string) => (g: Pen, w: number, h: number) => { pill(g, 0, 0, w, h, 8, '#e9ecef'); pill(g, 3, 3, w - 6, h - 6, 6, '#1d3f94'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, name, w / 2, h * 0.4, 58, w * 0.86, 700); fit(g, 'улица', w / 2, h * 0.77, 28, w * 0.6); };
function man(g: Pen, x: number, y: number, k: number, ball = false) { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(0, -40, 8, 0, 7); g.fill(); g.lineWidth = 11; const line = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }; line(0, -24, 0, 2); g.lineWidth = 7; line(0, 2, -12, 20, -20, 36); line(0, 2, 12, 16, 14, 36); line(0, -22, -14, -10, -20, 2); line(0, -22, 14, -12, 22, -6); if (ball) { g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fill(); } g.restore(); }
function homeZone(g: Pen, w: number, h: number) {
  pill(g, 0, 0, w, h, 16, '#f2f4f5'); pill(g, 5, 5, w - 10, h - 10, 12, '#1561ad'); g.fillStyle = '#fff'; g.fillRect(w * 0.66, 26, w * 0.24, h * 0.4); g.fillStyle = '#1561ad'; for (let i = 0; i < 8; i++) g.fillRect(w * 0.69 + (i % 2) * w * 0.1, 38 + (i >> 1) * h * 0.09, w * 0.07, h * 0.05);
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(w * 0.16, h * 0.25, w * 0.4, h * 0.12, 8); g.fill(); g.beginPath(); g.moveTo(w * 0.22, h * 0.26); g.lineTo(w * 0.27, h * 0.16); g.lineTo(w * 0.45, h * 0.16); g.lineTo(w * 0.5, h * 0.26); g.fill(); for (const x of [0.24, 0.48]) { g.beginPath(); g.arc(w * x, h * 0.38, 11, 0, 7); g.fill(); }
  man(g, w * 0.34, h * 0.68, 1.25); man(g, w * 0.7, h * 0.76, 0.85, true);
}
function twenty(g: Pen, w: number, h: number) { g.fillStyle = '#c92a2b'; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill(); g.fillStyle = '#f4f4f2'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.385, 0, 7); g.fill(); g.fillStyle = '#141414'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, '20', w / 2, h * 0.53, 120, w * 0.58, 700); }
function noEntry(g: Pen, w: number, h: number) { g.fillStyle = '#f1f1ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4282b'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.485, 0, 7); g.fill(); g.fillStyle = '#f4f4f2'; g.fillRect(w * 0.16, h * 0.41, w * 0.68, h * 0.18); }
function giveWay(g: Pen, w: number, h: number) { g.fillStyle = '#c4282b'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f2'; g.beginPath(); g.moveTo(w * 0.17, h * 0.11); g.lineTo(w * 0.83, h * 0.11); g.lineTo(w / 2, h * 0.76); g.fill(); }
function info(g: Pen, w: number, h: number) {
  g.fillStyle = '#243447'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8ebee'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ИНФОРМАЦИЯ', w / 2, 34, 44, w * 0.86, 700); g.fillStyle = '#b9bfc2'; g.fillRect(24, 68, w - 48, h * 0.62);
  [[40, 86, 150, 200], [204, 86, 170, 120], [388, 90, 90, 130], [204, 222, 130, 180], [348, 236, 130, 170], [40, 302, 150, 110]].forEach(([x, y, a, b], i) => { g.fillStyle = ['#f4f3ee', '#dfe9f4', '#f6efcf', '#f7f7f5', '#e9f1e2', '#f3e2dd'][i]; g.fillRect(x, y, a, b); g.fillStyle = ['#8a2f2f', '#2c558f', '#7b6420', '#3d4248', '#3c6a3a', '#8a3a30'][i]; g.fillRect(x + 12, y + 12, a - 40, 9); g.fillStyle = '#8b9095'; for (let k = 0; y + 34 + k * 11 < y + b - 12; k++) g.fillRect(x + 12, y + 34 + k * 11, a - 24 - ((k * 37) % 50), 4); });
}

export function buildGatehouse(scene: THREE.Scene, col: Collision) {
  const { stone, plain, metal, glass } = lodge(), show = (g: G, m: THREE.Material, own = true, cast = true) => { const o = new THREE.Mesh(g, m); if (own) { o.position.set(C[0], 0, C[1]); o.rotation.y = YAW; } o.castShadow = cast; o.receiveShadow = true; scene.add(o); };
  show(stone, stoneWork()); show(plain, painted(0.72)); show(metal, painted(0.45, 0.25, THREE.DoubleSide));
  show(glass, new THREE.MeshPhysicalNodeMaterial({ color: 0x0f1518, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }), true, false);
  col.box(...world((-HX + 0.1 + HX) / 2, -PORCH / 2), HX, HZ - PORCH / 2, YAW, 4); for (const x of [-HX + 0.15, HX - 0.05]) col.box(...world(x, HZ - 0.14), 0.12, 0.12, YAW, 3); col.floor(world(0, HZ + 0.18), world(0, HZ - PORCH), HX + 0.2, 0.12);

  const sheet = new Sheet(1024, 900), prints: G[] = [], paintwork: G[] = [], steel: G[] = [];
  const picture = (c: Cell, g: G) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (c.x + uv.getX(k) * c.w) / sheet.W, 1 - (c.y + (1 - uv.getY(k)) * c.h) / sheet.H); prints.push(g.index ? g.toNonIndexed() : g); };
  const turned = (g: G, [x, z]: P2, yaw: number) => g.rotateY(yaw).translate(x, 0, z), toSW = Math.atan2(-M[0], -M[1]), toNE = toSW + Math.PI;
  const names = [sheet.add(480, 124, (g) => street('МОЛОКОВА')(g, 480, 124)), sheet.add(480, 124, (g) => street('КРЕНКЕЛЯ')(g, 480, 124))];
  const [cz, ct, cn, cg, ci] = [sheet.add(210, 280, (g) => homeZone(g, 210, 280)), sheet.add(200, 200, (g) => twenty(g, 200, 200)), sheet.add(200, 200, (g) => noEntry(g, 200, 200)), sheet.add(200, 176, (g) => giveWay(g, 200, 176)), sheet.add(520, 640, (g) => info(g, 520, 640))];
  picture(names[0], turned(new THREE.PlaneGeometry(1.15, 0.3).translate(0.05, EAVE + 0.38, HZ + 0.012), C, YAW)); picture(names[1], turned(new THREE.PlaneGeometry(1.15, 0.3).rotateY(Math.PI / 2).translate(HX + 0.075, EAVE - 0.17, -0.45), C, YAW));
  paintwork.push(turned(box(1.17, 0.32, 0.03, 0.05, EAVE + 0.38, HZ - 0.008, 0x1d3f94), C, YAW), turned(box(0.03, 0.32, 1.17, HX + 0.057, EAVE - 0.17, -0.45, 0x1d3f94), C, YAW));
  const pole = (p: P2, h: number, r = 0.03) => { steel.push(cyl(r, r, h, p[0], h / 2, p[1], 0x9a9ea0, 16)); col.disc(p[0], p[1], 0.06); };
  const board = (c: Cell, face: () => G, p: P2, y: number, yaw: number) => { picture(c, turned(face().translate(0, y, 0.045), p, yaw)); const back = face(); back.deleteAttribute('uv'); steel.push(turned(paint(back.rotateY(Math.PI).translate(0, y, 0.034), 0x8f9598), p, yaw)); };
  const rect = (w: number, h: number) => () => new THREE.PlaneGeometry(w, h), disc = (r: number) => () => new THREE.CircleGeometry(r, 40), wedge = () => { const s = new THREE.Shape(); s.moveTo(-0.39, 0.34); s.lineTo(0, -0.34); s.lineTo(0.39, 0.34); const g = new THREE.ShapeGeometry(s), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.78 + 0.5, p.getY(i) / 0.68 + 0.5); return g; };
  // "living zone" before the lodge and at the corner of Кренкеля; on the other side the limit, with "give way" for those who leave
  const zone = world(HX + 1.15, 0.35); pole(zone, 3.15); board(cz, rect(0.68, 0.9), zone, 2.68, toSW);
  const zone2: P2 = [92.9, 59]; pole(zone2, 3.3); board(cz, rect(0.68, 0.9), zone2, 2.8, Math.atan2(-FN[0], -FN[1]));
  const limit = along(1.3, -4.05); pole(limit, 3.75); board(ct, disc(0.34), limit, 1.95, toSW); board(cg, wedge, limit, 3.35, toNE); steel.push(turned(box(0.62, 0.62, 0.02, 0, 2.66, 0.045, 0xa4a9ac), limit, toNE));
  const no: P2 = [103.9, 50.6]; pole(no, 2.3); board(cn, disc(0.33), no, 1.95, toSW);

  // ---- the barrier: an orange cabinet, its striped arm up; a rest for the arm by the lodge
  const gate = along(4.4, -4.1), ORANGE = 0xd9531e;
  paintwork.push(turned(paint(plate(0.36, 1.0, 0.3, 0.03, 0.012).translate(0, 0.55, 0), ORANGE), gate, YAW), turned(box(0.42, 0.06, 0.38, 0, 0.03, 0, 0x6d6a66), gate, YAW), turned(paint(plate(0.38, 0.06, 0.32, 0.02, 0.01).translate(0, 1.07, 0), 0x2b2d2f), gate, YAW), turned(cyl(0.07, 0.07, 0.12, 0, 0, 0, 0x2b2d2f, 20).rotateX(Math.PI / 2).translate(0, 0.9, 0.2), gate, YAW));
  for (let i = 0; i < 12; i++) paintwork.push(turned(box(0.085, 0.36, 0.05, 0, 0.95 + i * 0.36, 0.27, i % 3 === 1 ? 0xc5282a : 0xeeeeec), gate, YAW));
  const rest = along(0.55, 3.95); paintwork.push(turned(box(0.09, 0.85, 0.09, 0, 0.425, 0, 0xc5282a), rest, YAW), turned(box(0.095, 0.2, 0.095, 0, 0.5, 0, 0xeeeeec), rest, YAW), turned(box(0.16, 0.12, 0.05, 0, 0.9, 0, 0x2b2d2f), rest, YAW));
  col.box(...gate, 0.2, 0.2, YAW, 5); col.disc(...rest, 0.07);
  // the leaf of the gate, folded back along the railings: its top runs in a wave
  const INK = 0x232930, leaf: G[] = [], wave = (x: number) => 1.72 + 0.16 * Math.cos((x / 3.2) * Math.PI * 2);
  leaf.push(box(0.07, 2.1, 0.07, 0, 1.05, 0, INK), box(3.2, 0.05, 0.04, 1.6, 0.22, 0, INK), box(3.2, 0.05, 0.04, 1.6, 1.25, 0, INK), box(0.05, 1.7, 0.05, 3.2, 1.04, 0, INK), paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => new THREE.Vector3(i * 0.2, wave(i * 0.2), 0))), 48, 0.024, 8), INK));
  for (let i = 1; i < 26; i++) { const x = (i * 3.2) / 26, h = wave(x) + 0.14; leaf.push(box(0.018, h - 0.14, 0.018, x, 0.14 + (h - 0.14) / 2, 0, INK), paint(new THREE.ConeGeometry(0.017, 0.07, 6).translate(x, h + 0.035, 0), INK)); }
  const hinge = along(4.9, -4.55); steel.push(turned(merge(leaf), hinge, Math.atan2(-M[1], M[0]))); { const e = along(8.1, -4.55); col.segment(hinge[0], hinge[1], e[0], e[1], 2); }

  // ---- stand with notices: a navy frame on two legs, facing the footway
  const stand: P2 = [91.3, 61.6], side = Math.atan2(-FN[0], -FN[1]), NAVY = 0x243447;
  for (const s of [1, -1]) paintwork.push(turned(paint(plate(0.09, 2.02, 0.3, 0.008, 0.006).translate(s * 0.52, 1.01, 0), NAVY), stand, side));
  paintwork.push(turned(paint(plate(1.13, 0.1, 0.3, 0.008, 0.006).translate(0, 1.99, 0), NAVY), stand, side), turned(paint(plate(0.96, 1.36, 0.16, 0.006, 0.004).translate(0, 1.27, 0), NAVY), stand, side)); picture(ci, turned(new THREE.PlaneGeometry(0.94, 1.3).translate(0, 1.28, 0.083), stand, side)); picture(ci, turned(new THREE.PlaneGeometry(0.94, 1.3).rotateY(Math.PI).translate(0, 1.28, -0.083), stand, side)); col.box(...stand, 0.57, 0.16, side, 2);
  // ---- round mirror with an orange back, a pole in a dark sleeve
  const mirror: P2 = [93.3, 63.9], look = toNE + 0.45; pole(mirror, 3.3, 0.038); paintwork.push(cyl(0.065, 0.065, 0.9, mirror[0], 0.45, mirror[1], NAVY, 20));
  const dish = (r: number, d: number, c: number, s: number) => paint(new THREE.SphereGeometry(1, 36, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(s * Math.PI / 2).scale(r, r, d), c);
  paintwork.push(turned(dish(0.45, 0.14, 0xe0501f, -1).rotateX(0.12).translate(0, 2.25, 0.16), mirror, look), turned(paint(new THREE.TorusGeometry(0.44, 0.022, 10, 44).rotateX(0.12).translate(0, 2.25, 0.165), 0xe0501f), mirror, look)); show(turned(dish(0.43, 0.07, 0xffffff, 1).rotateX(0.12).translate(0, 2.25, 0.17), mirror, look), painted(0.03, 1), false);

  // ---- concrete pole with a strut, a coil of cable and a lamp
  const post = world(HX + 1.25, -1.35), GREY = 0xa39f96; const leg = new THREE.CylinderGeometry(0.1, 0.15, 9, 16).translate(0, 4.5, 0); paintwork.push(turned(paint(leg, GREY), post, YAW));
  const strut = new THREE.Vector3(0, 7.3, -0.1), base = new THREE.Vector3(0.25, 0, -2.2), len = strut.distanceTo(base); paintwork.push(turned(paint(new THREE.CylinderGeometry(0.085, 0.12, len, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), strut.clone().sub(base).normalize())).translate((strut.x + base.x) / 2, (strut.y + base.y) / 2, (strut.z + base.z) / 2), GREY), post, YAW));
  for (let i = 0; i < 5; i++) paintwork.push(turned(paint(new THREE.TorusGeometry(0.27 + (i % 3) * 0.02, 0.012, 8, 32).rotateY(0.1 * i).translate(0.02 * i, 5.2 + 0.015 * i, 0.17 + 0.012 * i), 0x16181a), post, YAW)); paintwork.push(turned(box(0.2, 0.16, 0.16, 0, 5.75, 0.17, 0x2a2d30), post, YAW), turned(box(0.3, 0.05, 0.3, 0, 7.6, 0, 0x55595b), post, YAW), turned(box(0.3, 0.05, 0.3, 0, 6.9, 0, 0x55595b), post, YAW));
  steel.push(turned(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, 8.7, 0], [0.08, 9.25, 0.1], [0.12, 9.6, 0.7], [0.14, 9.75, 1.5]].map((v) => new THREE.Vector3(...(v as [number, number, number])))), 24, 0.03, 10), 0x8f9497), post, YAW), turned(paint(plate(0.22, 0.6, 0.09, 0.06, 0.02).rotateX(Math.PI / 2 - 0.12).translate(0.14, 9.76, 1.75), 0x4a4f53), post, YAW));
  col.box(...post, 0.15, 0.15, YAW, 8); { const b = world(HX + 1.5, -3.55); col.disc(b[0], b[1], 0.14); }

  show(merge(paintwork), painted(0.55), false); show(merge(steel), painted(0.4, 0.55, THREE.DoubleSide), false);
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; show(merge(prints), new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.42 }), false, false);
}
