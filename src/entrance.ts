// Entrances of 2 к2 after close photos: a wide steel door set with a teal transom, an intercom and stickers, a notice board on the white cross wall,
// ochre plaster, a lamp on its conduit under the canopy, paved landing and steps, and a ramp of expanded metal.
import * as THREE from 'three/webgpu';
import { DOORWAY } from './stairwell';
import { T, box, cyl, merge, paint, painted, instanced, noiseTexture } from './util';
import { AMOUNT, layer, nearby, onBox, toView } from './textures';
import { plate, Sheet, fit, pill, type Cell, type Pen } from './busstop';
import { damp } from './weather';
import { EVENING } from './hour';

type G = THREE.BufferGeometry;
/** Own axes: x to the right as one faces the wall, z out of it, y from the asphalt. F is the height of the landing. */
export const F = 0.48, TOP = 3.06;
const L = -2.35, R = 2.65, WALL: [number, number] = [-0.84, -0.62], DEEP = 1.36, DOOR = -0.42, RAMP: [number, number] = [1.9, 3.0], RUN = 1.5, EDGE = 2.5;
const OCHRE = 0xdfb173, WHITE = 0xe6e6e3, STEEL = 0xa9adae, LAMP = new THREE.Vector3(0.86, TOP - 0.06, 1.24);
/** Places on the door set, from pixels of the photo that faces it squarely. */
const X = (px: number) => DOOR + (px - 28) * 0.00228, Y = (py: number) => F + (1127 - py) * 0.0023;

const tube = (pts: [number, number, number][], r: number, c: number, seg = 40, round = 0.02) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', round), seg, r, 12), c);

function walls() {
  const g: G[] = [], roof = (w: number, h: number, y: number) => { const s = new THREE.Shape(([[-2.5, 0], [2.8, 0], [w + 0.3, 2.3], [w + 0.3, 3], [-w, 3], [-w, 2.3]] as const).map(([x, z]) => new THREE.Vector2(x, z))); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + h, 0); };
  g.push(paint(roof(3.02, 0.06, TOP), WHITE), box(WALL[1] - WALL[0], TOP - F + 0.02, DEEP, (WALL[0] + WALL[1]) / 2, (TOP + F) / 2, DEEP / 2, WHITE));
  g.push(box(X(940) - X(28) + 0.04, 0.05, 0.03, (X(28) + X(940)) / 2, TOP - 0.022, 0.09, WHITE)); // the white strip over the door
  const fascia = [paint(roof(3.1, 0.36, TOP + 0.06), 0x7d848a), paint(roof(3.14, 0.035, TOP + 0.42), 0x62686d), paint(roof(3.115, 0.02, TOP + 0.07), 0x666d72)];
  for (const x of [-1.6, -0.1, 1.4, 2.9]) fascia.push(box(0.012, 0.34, 0.01, x, TOP + 0.24, 3.0, 0x5d6469));
  // the sheet of plaster round the doors: whole, or open behind the leaf of entrance 4
  const sheet = (x0: number, x1: number, y0: number, y1: number) => box(x1 - x0, y1 - y0, 0.1, (x0 + x1) / 2, (y0 + y1) / 2, 0.03, OCHRE), D = DOORWAY;
  return { plaster: merge(g), fascia: merge(fascia), whole: sheet(L, R, 0, TOP), open: merge([sheet(L, D.x0, 0, TOP), sheet(D.x1, R, 0, TOP), sheet(D.x0, D.x1, 0, F), sheet(D.x0, D.x1, D.top, TOP)]) };
}

/** Everything of painted steel on the wall; what is not grey paint goes to `rest`. */
function doors() {
  const g: G[] = [], leaf: G[] = [], locks: G[] = [], rest: G[] = [], glass: G[] = [], PAINT = 0xffffff;
  const flat = (x0: number, x1: number, y0: number, y1: number, z: number, d: number, bevel = 0.003, to = g) => to.push(paint(plate(x1 - x0, y1 - y0, d, 0.003, bevel).translate((x0 + x1) / 2, (y0 + y1) / 2, z - d / 2), PAINT));
  const dark = (x0: number, x1: number, y0: number, y1: number) => box(x1 - x0, y1 - y0, 0.03, (x0 + x1) / 2, (y0 + y1) / 2, 0.085, 0x101112), D = DOORWAY;
  const whole = dark(X(30), X(938), F, Y(30)), open = merge([dark(X(30), D.x0, F, Y(30)), dark(D.x1, X(938), F, Y(30)), dark(D.x0, D.x1, D.top, Y(30))]);
  // frame, the band between the leaves and the transom, the transom's bars
  flat(X(28), X(56), F, Y(28), 0.165, 0.09); flat(X(908), X(940), F, Y(28), 0.165, 0.09); flat(X(56), X(908), Y(97), Y(28), 0.165, 0.09); flat(X(56), X(908), Y(249), Y(243), 0.165, 0.09, 0.002);
  flat(X(57), X(77), Y(242), Y(97), 0.16, 0.06); flat(X(471), X(509), Y(242), Y(97), 0.16, 0.06); flat(X(894), X(907), Y(242), Y(97), 0.16, 0.06);
  for (const [a, b] of [[78, 470], [510, 893]]) {
    glass.push(paint(new THREE.PlaneGeometry(X(b) - X(a), Y(98) - Y(241)).translate((X(a) + X(b)) / 2, (Y(98) + Y(241)) / 2, 0.118), 0xffffff));
    flat(X(a), X(b), Y(105), Y(97), 0.142, 0.03, 0.002); flat(X(a), X(b), Y(242), Y(234), 0.142, 0.03, 0.002); flat(X(a), X(a + 7), Y(234), Y(105), 0.142, 0.03, 0.002); flat(X(b - 7), X(b), Y(234), Y(105), 0.142, 0.03, 0.002);
  }
  // the left panel, the leaf, the right panel; a rusty sill
  flat(X(57.5), X(271.5), F + 0.012, Y(251), 0.153, 0.05); flat(X(275), X(696), F + 0.028, Y(253), 0.158, 0.05, 0.003, leaf); flat(X(699.5), X(906.5), F + 0.012, Y(251), 0.153, 0.05);
  rest.push(box(X(938) - X(30), 0.022, 0.12, (X(28) + X(940)) / 2, F + 0.008, 0.12, 0x6b4a38));
  // the cover of the lock and the pull bent from a strip; a keyhole
  flat(X(243), X(300), Y(783), Y(652), 0.17, 0.012, 0.002, leaf); flat(X(222), X(243), Y(790), Y(651), 0.232, 0.008, 0.002, leaf);
  for (const x of [X(222), X(243)]) leaf.push(paint(plate(0.075, Y(651) - Y(790), 0.005, 0.02, 0.001).rotateY(Math.PI / 2).translate(x, (Y(651) + Y(790)) / 2, 0.195), PAINT));
  locks.push(paint(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 14).rotateX(Math.PI / 2).translate(X(257), Y(709), 0.172), 0x0b0b0c), paint(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10).rotateX(Math.PI / 2).translate(X(257), Y(738), 0.172), 0x0b0b0c));
  for (const [a, b] of [[345, 405], [515, 573], [980, 1037]]) { const m = (Y(a) + Y(b)) / 2, h = (Y(a) - Y(b)) / 2 - 0.002; g.push(cyl(0.0115, 0.0115, h, X(698), m + h / 2 + 0.001, 0.168, PAINT, 16), cyl(0.0115, 0.0115, h, X(698), m - h / 2 - 0.001, 0.168, PAINT, 16)); rest.push(cyl(0.0075, 0.0075, 2 * h + 0.008, X(698), m, 0.168, 0x33363a, 12)); }
  // the side door behind the lattice
  flat(-2.12, -2.05, F, F + 2.1, 0.13, 0.05); flat(-1.13, -1.06, F, F + 2.1, 0.13, 0.05); flat(-2.05, -1.13, F + 2.03, F + 2.1, 0.13, 0.05); flat(-2.045, -1.135, F + 0.015, F + 2.025, 0.118, 0.035); rest.push(box(1.0, 2.05, 0.02, -1.59, F + 1.04, 0.083, 0x101112));
  rest.push(box(0.045, 0.2, 0.012, -1.94, F + 1.02, 0.124, 0xb9bcbc), tube([[-1.94, F + 1.06, 0.125], [-1.94, F + 1.06, 0.165], [-1.84, F + 1.06, 0.167]], 0.009, 0xc5c8c8, 16)); for (const y of [0.35, 1.7]) g.push(cyl(0.011, 0.011, 0.13, -1.13, F + y, 0.135, PAINT, 14));
  // intercom: a dark case with a steel face, twelve bright buttons; the camera above it
  rest.push(paint(plate(X(198) - X(146), Y(527) - Y(620), 0.026, 0.004, 0.003).translate(X(172), Y(573.5), 0.164), 0x4c4a48), paint(plate(0.084, 0.026, 0.004, 0.002).translate(X(172), Y(551), 0.178), 0x0a0f18));
  for (let i = 0; i < 4; i++) rest.push(box(0.05, 0.0022, 0.002, X(172), Y(534.5 + i * 2.4), 0.178, 0x141414));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) rest.push(paint(new THREE.CylinderGeometry(0.0072, 0.0078, 0.007, 16).rotateX(Math.PI / 2).translate(X(160 + c * 11.5), Y(572 + r * 8.2), 0.18), (r + c) % 4 === 2 ? 0xc6cbd6 : 0x5a78c4));
  rest.push(paint(new THREE.CylinderGeometry(0.0075, 0.0075, 0.005, 18).rotateX(Math.PI / 2).translate(X(172), Y(605), 0.179), 0xb0b2b3)); for (const [a, b] of [[150, 531], [194, 531], [150, 616], [194, 616]]) rest.push(paint(new THREE.CylinderGeometry(0.003, 0.003, 0.004, 10).rotateX(Math.PI / 2).translate(X(a), Y(b), 0.178), 0xd0d2d2));
  rest.push(paint(plate(X(122) - X(87), Y(443) - Y(514), 0.03, 0.008, 0.003).translate(X(104.5), Y(478.5), 0.168), 0x0d0e10), paint(plate(0.05, 0.1, 0.006, 0.006, 0.002).translate(X(104.5), Y(474), 0.186), 0x1c1e21), paint(new THREE.SphereGeometry(0.0095, 18, 10).scale(1, 1, 0.4).translate(X(104.5), Y(466), 0.189), 0x05070c), paint(new THREE.CylinderGeometry(0.008, 0.008, 0.004, 18).rotateX(Math.PI / 2).translate(X(104.5), Y(483), 0.189), 0xf1f3f2));
  return { steel: merge(g), leaf: merge(leaf), locks: merge(locks), whole, open, rest, glass: merge(glass) };
}

/** Lamp, wires, lattice, handrail, frame of the notice board and of the ramp. */
function fittings() {
  const g: G[] = [], metal: G[] = [], LATTICE = 0x4b534f;
  g.push(paint(plate(0.32, 0.1, 0.03, 0.012, 0.004).rotateX(Math.PI / 2).translate(LAMP.x, TOP - 0.012, LAMP.z), 0xd9d9d2));
  const wire = 0xe4e3dc, y = TOP - 0.012;
  g.push(tube([[LAMP.x - 0.16, y, LAMP.z], [0.2, y, 1.02], [-0.34, y, 0.8], [-0.42, y, 0.5], [-0.5, y, 0.12], [-0.52, y - 0.03, 0.095], [-0.52, TOP - 0.16, 0.095]], 0.011, wire, 90), tube([[-0.36, y, 0.75], [-0.45, y, 0.45], [-0.545, y, 0.12], [-0.55, y - 0.03, 0.095], [-0.55, TOP - 0.16, 0.095]], 0.007, 0xd7bd93, 60));
  g.push(paint(plate(0.13, 0.12, 0.05, 0.01, 0.004).translate(-0.53, TOP - 0.24, 0.105), 0xd8b98a), paint(plate(0.06, 0.1, 0.04, 0.006, 0.003).translate(-0.57, TOP - 0.35, 0.1), 0xd3b383)); for (const [x, z] of [[0.35, 1.075], [-0.1, 0.9]]) g.push(box(0.012, 0.012, 0.05, x, y, z, 0xb9b8b1));
  // notice board on the cross wall
  const x = WALL[1], z0 = 0.3, z1 = 0.94, y0 = F + 1.0, y1 = F + 2.08, BROWN = 0x74352c;
  g.push(box(0.02, y1 - y0, z1 - z0, x + 0.01, (y0 + y1) / 2, (z0 + z1) / 2, 0x8d7f74)); for (const [a, b, c, d] of [[z0, z1, y0, y0 + 0.05], [z0, z1, y1 - 0.05, y1]]) g.push(paint(plate(b - a, d - c, 0.042, 0.004, 0.006).rotateY(Math.PI / 2).translate(x + 0.021, (c + d) / 2, (a + b) / 2), BROWN));
  for (const z of [z0 + 0.025, z1 - 0.025]) g.push(paint(plate(0.05, y1 - y0 - 0.1, 0.042, 0.004, 0.006).rotateY(Math.PI / 2).translate(x + 0.021, (y0 + y1) / 2, z), BROWN));
  // lattice between the cross wall and the edge of the canopy
  const xs = [-2.14, -1.83, -1.53, -1.23, -0.92], lz = DEEP - 0.06; for (const x of xs) g.push(box(0.05, TOP - F, 0.05, x, (TOP + F) / 2, lz, LATTICE), box(0.1, 0.008, 0.1, x, F + 0.004, lz, LATTICE));
  [[0.3, 1.05, 1.75, 2.45], [0.55, 0.8, 1.5, 2.15], [0.2, 1.2, 1.9, 2.45], [0.7, 1.0, 1.65, 2.2]].forEach((ys, i) => ys.forEach((y) => g.push(box(xs[i + 1] - xs[i], 0.05, 0.04, (xs[i] + xs[i + 1]) / 2, F + y, lz, LATTICE))));
  // handrail: steel posts and three thin rods under a dark rail that goes level over the landing and down the steps
  const rx = -0.6, a = 1.95, b = 2.36, c = 3.24, fall = F, line = (h: number): [number, number, number][] => [[rx, F + h, a - 0.1], [rx, F + h, b], [rx, F + h - fall, c + 0.12 + 0.02]];
  metal.push(tube(line(0.88), 0.023, 0x3a3d40, 80)); for (const h of [0.66, 0.44, 0.22]) metal.push(tube(line(h), 0.0085, STEEL, 80));
  const slope = fall / (c + 0.14 - b); for (const [z, y] of [[a, F], [b - 0.02, F], [c, 0]]) { const top = F + 0.87 - Math.max(0, z - b) * slope; metal.push(cyl(0.02, 0.02, top - y, rx, (top + y) / 2, z, STEEL, 18), cyl(0.045, 0.045, 0.008, rx, y + 0.004, z, STEEL, 24)); }
  // frame of the ramp: angles along its sides, bars across under the mesh
  const tilt = Math.atan2(F - 0.02, RUN), long = Math.hypot(F - 0.02, RUN), mid = (F + 0.02) / 2 + 0.012, put = (g: G) => g.rotateX(tilt).translate((RAMP[0] + RAMP[1]) / 2, mid, EDGE - 0.08 + RUN / 2), w = RAMP[1] - RAMP[0], RUST = 0x6d5a4d;
  for (const s of [-1, 1]) metal.push(put(box(0.006, 0.05, long, (s * w) / 2, -0.008, 0, RUST)), put(box(0.04, 0.006, long, s * (w / 2 - 0.02), -0.032, 0, RUST)));
  for (let i = 0; i < 5; i++) metal.push(put(box(w, 0.006, 0.05, 0, -0.026, -long / 2 + 0.03 + (i * (long - 0.06)) / 4, RUST)));
  const mesh = [0, -0.007].map((dy) => new THREE.PlaneGeometry(w - 0.01, long, 1, 1).rotateX(-Math.PI / 2).translate(0, dy, 0)).map(put);
  return { plain: g, metal: merge(metal), mesh: merge(mesh) };
}

/** Landing and steps. They run on under the ramp. */
const stairs = () => merge([box(6.1, F, EDGE, 0.1, F / 2, EDGE / 2, 0xffffff), box(4.05, 0.32, 0.32, 1.075, 0.16, EDGE + 0.16, 0xffffff), box(4.05, 0.16, 0.32, 1.075, 0.08, EDGE + 0.48, 0xffffff)]);

// ---- pictures
const FLYERS: [string, string, string[], (g: Pen, w: number, h: number) => void][] = [
  ['#e8b41c', '#2b2413', ['ДЛЯ ВСЕХ ДОМОВ', '575 ₽/мес'], (g, w, h) => { g.fillStyle = '#2b2413'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(w / 2, h * (0.1 + i * 0.06)); g.lineTo(w * (0.36 - i * 0.05), h * (0.24 + i * 0.07)); g.lineTo(w * (0.64 + i * 0.05), h * (0.24 + i * 0.07)); g.lineTo(w / 2, h * (0.17 + i * 0.06)); g.fill(); g.fillStyle = i % 2 ? '#2b2413' : '#e8b41c'; } }],
  ['#2c2360', '#ffffff', ['Интернет летает', 'как в сказке'], (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#3b2c86'); q.addColorStop(0.6, '#6b3fa6'); q.addColorStop(1, '#1b1744'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#e8892f'; g.beginPath(); g.moveTo(w * 0.2, h * 0.56); g.lineTo(w * 0.85, h * 0.3); g.lineTo(w * 0.55, h * 0.62); g.fill(); g.fillStyle = '#fff'; fit(g, 'Wi-Fi 7', w / 2, h * 0.17, 54, w * 0.8, 700); }],
  ['#eceff2', '#c5243a', ['ЛУЧШИЙ ДОМАШНИЙ', 'ИНТЕРНЕТ', '400 ₽/мес'], (g, w, h) => { g.strokeStyle = '#d32b40'; g.lineWidth = 9; for (const r of [14, 32, 50]) { g.beginPath(); g.arc(w / 2, h * 0.42, r, -2.4, -0.75); g.stroke(); } }],
  ['#f5f6f3', '#1f4f9b', ['Познавательный', 'клуб · 2 этаж'], (g, w, h) => { g.fillStyle = '#35a5d8'; g.fillRect(w * 0.62, h * 0.12, w * 0.38, h * 0.5); g.fillStyle = '#e9593a'; g.beginPath(); g.arc(w * 0.34, h * 0.36, 34, 0, 7); g.fill(); g.fillStyle = '#f4c63a'; g.fillRect(w * 0.18, h * 0.46, w * 0.36, 16); }],
  ['#e9e7ea', '#b8283c', ['ИММУНИТЕТУ', 'НУЖНО ВРЕМЯ'], (g, w, h) => { g.fillStyle = '#c9ccd4'; g.beginPath(); g.arc(w / 2, h * 0.36, 52, 0, 7); g.fill(); g.strokeStyle = '#7c5a9a'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h * 0.16); g.lineTo(w / 2, h * 0.36); g.lineTo(w * 0.7, h * 0.46); g.stroke(); }],
  ['#e79a1f', '#3a1712', ['ТАНЦЫ', 'НАБОР В ГРУППЫ'], (g, w, h) => { const q = g.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h * 0.3, w); q.addColorStop(0, '#f7c34a'); q.addColorStop(1, '#d9691c'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#7a1f1a'; for (let i = 0; i < 9; i++) { g.save(); g.translate(w / 2, h * 0.33); g.rotate(i * 0.7); g.fillRect(-4, 18, 8, 38); g.restore(); } }],
];
export function notices(g: Pen, w: number, h: number) {
  g.fillStyle = '#d9d4cb'; g.fillRect(0, 0, w, h); g.fillStyle = '#5d5148'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ОБЪЯВЛЕНИЯ', w * 0.28, 17, 22, w * 0.45, 700);
  const cw = w / 2 - 5, ch = (h - 38) / 3 - 4;
  FLYERS.forEach(([bg, ink, text, draw], i) => {
    g.save(); g.translate(3 + (i % 2) * (cw + 4) + (i % 3) * 0.8, 34 + (i >> 1) * (ch + 4)); g.rotate((i % 3 - 1) * 0.006); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, cw, ch); draw(g, cw, ch);
    g.fillStyle = ink; text.forEach((t, k) => fit(g, t, cw / 2, ch * 0.68 + k * 25, 25, cw * 0.88, 700)); g.globalAlpha = 0.45; for (let k = 0; k < 2; k++) g.fillRect(cw * 0.16, ch * 0.94 + k * 6, cw * (0.68 - k * 0.2), 2.5); g.restore();
  });
}
function numberPlate(g: Pen, w: number, h: number, no: number, flats: string) {
  g.fillStyle = '#c9ced2'; g.fillRect(0, 0, w, h); pill(g, 4, 4, w - 8, h - 8, 5, '#1c62b4'); g.strokeStyle = '#e9eef2'; g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = '#f4f6f7'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, `ПОДЪЕЗД №${no}`, w / 2, h * 0.25, 42, w * 0.7, 700); g.font = '700 48px Georgia, serif'; g.fillText(`кв. ${flats}`, w / 2, h * 0.56, w * 0.8); fit(g, 'ул. Псковская дом 2 корпус 2', w / 2, h * 0.83, 23, w * 0.78);
  for (const x of [22, w - 22]) { g.fillStyle = '#8a6a3c'; g.beginPath(); g.arc(x, h / 2, 9, 0, 7); g.fill(); g.fillStyle = '#d8dcdf'; g.beginPath(); g.arc(x, h / 2, 5.5, 0, 7); g.fill(); }
}
export function watched(g: Pen, w: number, h: number) {
  g.fillStyle = '#23284a'; g.fillRect(0, 0, w, h); g.fillStyle = '#eef0f2'; g.fillRect(7, 7, w - 14, h - 14); g.fillStyle = '#23284a'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ВЕДЕТСЯ', w / 2, 32, 40, w - 34, 700); fit(g, 'ВИДЕОНАБЛЮДЕНИЕ', w / 2, 58, 20, w - 34, 700);
  g.save(); g.translate(w * 0.56, h * 0.48); g.rotate(0.32); pill(g, -44, -20, 84, 40, 9, '#23284a'); g.fillStyle = '#eef0f2'; g.beginPath(); g.arc(34, 0, 13, 0, 7); g.fill(); g.fillStyle = '#23284a'; g.beginPath(); g.arc(34, 0, 7, 0, 7); g.fill(); g.restore(); g.fillStyle = '#23284a'; g.fillRect(18, h * 0.52, 10, 42); g.fillRect(22, h * 0.6, 46, 9); g.fillRect(60, h * 0.52, 9, 22);
  for (let i = 0; i < 36; i++) if ((i * 7 + (i >> 2)) % 3) g.fillRect(16 + (i % 6) * 6, h - 52 + ((i / 6) | 0) * 6, 5, 5); g.fillStyle = '#8b90a6'; for (let i = 0; i < 4; i++) g.fillRect(64, h - 50 + i * 9, 56 - i * 8, 4);
}
function service(g: Pen, w: number, h: number) { g.fillStyle = '#eceded'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2c30'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ДОМОФОН', w / 2, 18, 27, w - 16, 700); fit(g, 'обслуживание', w / 2, 40, 17, w - 16); fit(g, 'КРУГЛОСУТОЧНО', w / 2, 60, 20, w - 16, 700); g.fillRect(24, 78, w - 48, 4); }

// ---- materials
/** Light of the lamp under the canopy, evenings only. */
const lampLight = (c: any) => { const d = T.positionGeometry.sub(T.vec3(LAMP.x, LAMP.y - 0.25, LAMP.z)), k = d.dot(d).add(0.35); return c.mul(T.vec3(1, 0.82, 0.56)).mul(EVENING ? 0.42 : 0).div(k); };
const colourOf = () => T.attribute('color', 'vec3');

/** Plaster under paint: grime and flaking near the landing, faint stains above. */
function plaster() {
  const m = painted(0.86), { positionGeometry: p, normalGeometry: n, texture, vec2, vec3, mix, smoothstep, abs, step } = T, skin = onBox(layer('plaster'), 1.5), k = AMOUNT.mul(nearby(30, 0.25));
  const s = p.x.add(p.z.mul(0.83)), up = step(abs(n.y), 0.5), h = p.y.sub(F), a = texture(noiseTexture(), vec2(s.mul(0.31), p.y.mul(0.27))), b = texture(noiseTexture(), vec2(s.mul(1.3), p.y.mul(1.2)));
  const grime = smoothstep(0.5, 0.0, h.add(b.g.sub(0.5).mul(0.7))).mul(up), off = smoothstep(0.55, 0.57, b.r.add(smoothstep(0.24, 0.02, h.add(a.g.sub(0.5).mul(0.3))).mul(0.24)).sub(0.08)).mul(up).mul(smoothstep(0.34, 0.2, h));
  let c = mix(vec3(1), skin.ratio, k.mul(0.55)).mul(a.b.mul(0.2).add(0.9));
  c = mix(c, c.mul(vec3(0.62, 0.57, 0.5)), grime.mul(0.75)); c = mix(c, vec3(0.72, 0.62, 0.48).mul(b.b.mul(0.5).add(0.75)), off);
  m.colorNode = c; m.normalNode = skin.normal(AMOUNT.mul(0.75)); m.emissiveNode = lampLight(c.mul(colourOf())); return m;
}
/** Steel under enamel. `two`: hammered graphite above, greenish grey brushed over it below. */
function enamel(two: boolean) {
  const m = painted(0.42, 0.12), { positionGeometry: p, normalGeometry: ng, normalWorldGeometry: n, texture, vec2, vec3, mix, smoothstep, float, abs } = T, near = nearby(14, 0);
  const q = vec2(p.x.add(p.z), p.y), a = texture(noiseTexture(), q.mul(0.45)), b = texture(noiseTexture(), q.mul(vec2(2.1, 0.8))), top = two ? smoothstep(0, 0.004, p.y.sub(F + 1.43).add(b.g.sub(0.5).mul(0.012))) : float(1);
  // orange peel of the hammered enamel
  const fine = (d: any) => texture(noiseTexture(64), q.add(d).mul(two ? 1.15 : 1.7)).r, e = 0.0016, f0 = fine(vec2(0, 0)), slope = vec2(f0.sub(fine(vec2(e, 0))), f0.sub(fine(vec2(0, e)))).mul(two ? mix(float(0.35), float(1.6), top) : 0.75).mul(near);
  const upper = vec3(0.118, 0.116, 0.118).mul(two ? 0.82 : 1), lower = vec3(0.158, 0.165, 0.142);
  let c = (two ? mix(lower, upper, top) : upper).mul(a.r.mul(0.35).add(0.82)).mul(mix(float(1), f0.mul(0.7).add(0.65), top.mul(near).mul(two ? 1 : 0.45)));
  // palms round the lock and the intercom, scratches, chips down to the primer, rust that starts from the sill
  const hand = smoothstep(0.42, 0.05, vec2(p.x.sub(X(245)).mul(1.2), p.y.sub(F + 1.1).mul(0.62)).length().add(a.g.sub(0.5).mul(0.35))); c = c.mul(hand.mul(0.3).oneMinus());
  const thin = texture(noiseTexture(), vec2(q.x.mul(7.3).add(q.y.mul(1.7)), q.y.mul(0.55))).b; c = mix(c, c.mul(1.5).add(0.015), smoothstep(0.78, 0.82, thin).mul(smoothstep(0.5, 0.62, a.b)).mul(0.6).mul(near));
  const chip = texture(noiseTexture(64), q.mul(0.61)); c = mix(c, vec3(0.035, 0.032, 0.03), smoothstep(0.955, 0.97, chip.g).mul(smoothstep(0.58, 0.64, b.a)).mul(near));
  const rust = smoothstep(0.62, 0.68, b.b.add(smoothstep(0.16, 0, p.y.sub(F)).mul(0.2))).mul(smoothstep(0.35, 0.05, p.y.sub(F))); c = mix(c, vec3(0.17, 0.075, 0.032).mul(chip.r.add(0.5)), rust.mul(0.85));
  const dust = smoothstep(0.3, 0, p.y.sub(F)).mul(0.35); c = mix(c, vec3(0.16, 0.145, 0.125), dust.mul(b.r));
  m.colorNode = c; m.roughnessNode = float(0.4).add(a.b.mul(0.2)).add(rust.mul(0.35)).add(hand.mul(-0.05)).add(top.mul(two ? -0.06 : 0)); const right = vec3(n.z, 0, n.x.negate()), front = smoothstep(0.7, 0.9, abs(ng.z)); m.normalNode = toView(n.add(right.mul(slope.x).add(vec3(0, 1, 0).mul(slope.y)).mul(front))); m.emissiveNode = lampLight(c); return m;
}
/** Paving with a woven relief on what is walked on, chipped painted concrete on the faces of the steps. */
function paving() {
  const m = painted(0.85), { positionGeometry: p, normalGeometry: n, texture, vec2, vec3, float, mix, smoothstep, step, fract, floor, min, abs, mod, sin } = T, k = AMOUNT.mul(nearby(30, 0.25)), near = nearby(16, 0.15), skin = onBox(layer('concrete'), 1.3), top = step(0.6, n.y);
  const S = 0.4, g = p.xz.add(vec2(4, 0.1)).div(S), id = floor(g), f = fract(g), edge = min(min(f.x, f.x.oneMinus()), min(f.y, f.y.oneMinus())).mul(S);
  const h = f.mul(2), cell = floor(h), i = fract(h), odd = mod(cell.x.add(cell.y).add(id.x.add(id.y)), 2), along = mix(i.x, i.y, odd), lip = min(min(i.x, i.x.oneMinus()), min(i.y, i.y.oneMinus())).min(abs(along.sub(0.5))).mul(S / 2);
  const a = texture(noiseTexture(), p.xz.mul(0.23)), b = texture(noiseTexture(), p.xz.mul(0.9)), tone = fract(sin(id.x.mul(12.9).add(id.y.mul(78.2))).mul(437.5));
  let c = vec3(0.255, 0.222, 0.182).mul(tone.mul(0.22).add(0.86)).mul(mix(vec3(1), skin.ratio, k.mul(0.9)));
  // damp dirt trodden in front of the door
  c = c.mul(mix(float(1), float(0.5), smoothstep(0.44, 0.6, a.r.mul(0.55).add(b.g.mul(0.4)).add(smoothstep(1.9, 0, vec2(p.x.sub(0.4), p.z.sub(0.7)).length()).mul(0.13)))));
  const light = smoothstep(0.55, 0.75, b.r).mul(0.2); c = c.add(vec3(0.2, 0.19, 0.17).mul(light));
  const groove = smoothstep(0.001, 0.0045, lip).oneMinus().mul(0.36), joint = smoothstep(0.003, 0.0075, edge).oneMinus().mul(0.6); c = c.mul(groove.max(joint).mul(near).oneMinus());
  // the faces: blue-grey paint, gone along the upper edge and in cracks
  const q = vec2(p.x.add(p.z), p.y), u = texture(noiseTexture(), q.mul(vec2(0.55, 0.9))), v = texture(noiseTexture(), q.mul(vec2(2.2, 2.6))), rise = fract(p.y.div(0.16).sub(0.001));
  const bare = smoothstep(0.52, 0.55, v.r.mul(0.5).add(u.g.mul(0.3)).add(smoothstep(0.62, 1, rise).mul(0.23)).sub(0.03)), crack = smoothstep(0.012, 0.003, abs(u.b.sub(0.5))).mul(smoothstep(0.45, 0.6, v.g));
  let r = vec3(0.225, 0.25, 0.262).mul(v.b.mul(0.3).add(0.85)); r = mix(r, vec3(0.3, 0.275, 0.235).mul(v.a.mul(0.7).add(0.55)), bare); r = r.mul(crack.mul(0.75).oneMinus()).mul(mix(vec3(1), skin.ratio, k.mul(0.7))).mul(smoothstep(0, 0.3, rise).mul(0.25).add(0.75));
  const out = mix(r, c, top).mul(damp(0.66)); m.colorNode = out; m.normalNode = skin.normal(k.mul(0.8)); m.roughnessNode = float(0.88).mul(damp(0.55)); m.emissiveNode = lampLight(out); return m;
}
/** Expanded metal: rows of scales with holes between them. From afar the holes run together into a darker sheet. */
export function meshSheet(width: number, long: number) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0.35, alphaTest: 0.5 }), { uv, float, vec2, vec3, mix, smoothstep, fract, floor, min, abs, mod, texture, positionWorld, cameraPosition } = T;
  const w = uv().mul(vec2(width, long)), v = w.y.div(0.05), row = floor(v), arc = (k: number) => { const r = row.add(k), x = fract(w.x.div(0.115).add(mod(r, 2).mul(0.5))).sub(0.5); return abs(v.sub(r).sub(x.mul(x).mul(4)).sub(0.1)); };
  const d = min(arc(0), arc(-1)), far = smoothstep(9, 18, positionWorld.distance(cameraPosition)), n = texture(noiseTexture(), w.mul(0.7)), t = texture(noiseTexture(), w.mul(vec2(0.35, 1.1)));
  m.opacityNode = mix(smoothstep(0.24, 0.2, d), float(1), smoothstep(0.35, 0.45, far));
  const c = mix(vec3(0.3, 0.29, 0.275), vec3(0.21, 0.105, 0.055), smoothstep(0.42, 0.6, n.r.mul(0.6).add(t.g.mul(0.4)))).mul(smoothstep(0.24, 0.05, d).mul(0.5).add(0.6)); m.colorNode = c.mul(mix(float(1), float(0.62), far)).mul(damp(0.7)); return m;
}

export function buildEntrances(scene: THREE.Scene, at: THREE.Matrix4[], numbers: ({ ref: number; flats: string } | undefined)[]) {
  const { plaster: skin, fascia, whole: wall, open: gap } = walls(), { steel, leaf, locks, whole, open, rest, glass } = doors(), { plain, metal, mesh } = fittings(), add = (o: THREE.Object3D) => scene.add(o);
  // entrance 4 is painted in two colours, 1 in one; the others are not in the photos and take turns
  const two = at.filter((_, i) => numbers[i] && [3, 4, 6].includes(numbers[i]!.ref)), one = at.filter((m) => !two.includes(m)), dull = painted(0.5, 0.1);
  dull.emissiveNode = lampLight(colourOf());
  const render = plaster(), four = at.filter((_, i) => numbers[i]?.ref === 4), others = at.filter((m) => !four.includes(m)), leaves: THREE.Object3D[] = [];
  add(instanced(skin, render, at)); add(instanced(wall, render, others)); add(instanced(gap, render, four)); add(instanced(merge([whole, locks]), dull, others)); add(instanced(open, dull, four)); add(instanced(fascia, painted(0.5, 0.15), at)); add(instanced(stairs(), paving(), at));
  for (const [list, m] of [[one, false], [two, true]] as const) if (list.length) {
    const skin = enamel(m), shut = list.filter((x) => others.includes(x)); add(instanced(steel, skin, list)); if (shut.length) add(instanced(leaf, skin, shut));
    // the leaf of entrance 4 turns
    if (shut.length < list.length) for (const o of [new THREE.Mesh(leaf, skin), new THREE.Mesh(locks, dull)]) { o.castShadow = o.receiveShadow = true; add(o); leaves.push(o); }
  }
  add(instanced(merge([...rest, ...plain]), dull, at)); add(instanced(metal, painted(0.34, 0.7), at)); add(instanced(mesh, meshSheet(RAMP[1] - RAMP[0], Math.hypot(F, RUN)), at));
  // the transom: greenish walls of the lobby behind dusty glass
  const pane = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.09, color: 0x1c2c2a }), { positionGeometry: p, mix, vec3, smoothstep, texture } = T, up = smoothstep(Y(241), Y(98), p.y), n = texture(noiseTexture(), p.xy.mul(T.vec2(0.35, 0.8)));
  pane.emissiveNode = mix(vec3(0.05, 0.066, 0.064), vec3(0.035, 0.135, 0.115), smoothstep(0.42, 0.62, up.add(n.r.sub(0.5).mul(0.25)))).mul(EVENING ? vec3(3.4, 2.7, 1.7) : vec3(1.1)).mul(n.g.mul(0.3).add(0.85));
  add(instanced(glass, pane, at, false));
  const bulb = new THREE.MeshStandardNodeMaterial({ color: 0xb9baa0, roughness: 0.3 }); bulb.emissiveNode = EVENING ? vec3(4.2, 3.4, 2.2) : vec3(0.06, 0.06, 0.04);
  add(instanced(paint(plate(0.28, 0.075, 0.045, 0.014, 0.012).rotateX(Math.PI / 2).translate(LAMP.x, LAMP.y + 0.012, LAMP.z), 0xffffff), bulb, at, false));

  const sheet = new Sheet(1024, 1540), paper: G[] = [];
  const show = (c: Cell, w: number, h: number, x: number, y: number, z: number, side = false) => { const g = new THREE.PlaneGeometry(w, h); if (side) g.rotateY(Math.PI / 2); g.translate(x, y, z); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (c.x + uv.getX(k) * c.w) / sheet.W, 1 - (c.y + (1 - uv.getY(k)) * c.h) / sheet.H); return g; };
  paper.push(show(sheet.add(560, 1000, (g) => notices(g, 560, 1000)), 0.54, 0.98, WALL[1] + 0.0225, F + 1.54, 0.62, true));
  paper.push(show(sheet.add(150, 220, (g) => watched(g, 150, 220)), X(172) - X(132), Y(446) - Y(507), X(152), Y(476.5), 0.1545), show(sheet.add(170, 94, (g) => service(g, 170, 94)), X(196) - X(154), Y(620) - Y(645), X(175), Y(633), 0.1545));
  const names = at.map((_, i) => (numbers[i] ? show(sheet.add(410, 156, (g) => numberPlate(g, 410, 156, numbers[i]!.ref, numbers[i]!.flats)), X(854) - X(749), Y(275) - Y(315), X(801.5), Y(295), 0.1555) : undefined));
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  const print = new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.32 }); print.emissiveNode = lampLight(T.texture(t).rgb);
  add(instanced(merge(paper), print, at, false)); names.forEach((g, i) => { if (g) add(instanced(g, print, [at[i]], false)); });
  return leaves;
}
