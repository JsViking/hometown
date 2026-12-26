// Bus stops as they stand along the streets now, after photos of «Посёлок Севводстрой»: a glass shelter under a bronze-edged roof,
// a light box with a poster, a post with the coming buses, the blue sign, bins, and beige slabs from the kerb to the lawn.
import * as THREE from 'three/webgpu';
import { town, inPlay, isStreet, segDist, type P2 } from './map';
import { T, box, cyl, merge, paint, painted, instanced, place, noiseTexture } from './util';
import { EVENING } from './hour';
import { soaked } from './weather';
import { groundNormal } from './textures';
import type { Collision } from './collision';

/** Names by the place of the stop on the map. */
const NAMES: [number, number, string, string][] = [
  [-32.83, 218.81, 'Псковская улица, 2', 'Pskovskaya ulitsa, 2'], [-72.92, 226.35, 'Псковская улица', 'Pskovskaya ulitsa'], [59.71, 4.88, 'Посёлок Севводстрой', 'Posyolok Sevvodstroy'],
  [-144.25, -375.33, 'Псковская улица, 12', 'Pskovskaya ulitsa, 12'], [-304.41, -199.72, 'Псковская улица, 6', 'Pskovskaya ulitsa, 6']];
interface Stop { x: number; z: number; yaw: number; name: string; latin: string }

/** Distance of a shelter from the middle of the street. */
const OUT = 7.4;
function find(): Stop[] {
  const list: Stop[] = [];
  for (const [x, z] of town.stops) {
    if (!inPlay(x, z, 30)) continue;
    let best = Infinity, dir: P2 = [1, 0], q: P2 = [x, z];
    for (const r of town.roads) if (isStreet(r)) for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], d = segDist(x, z, a, b);
      if (d < best) { best = d; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const t = (x - a[0]) * dir[0] + (z - a[1]) * dir[1]; q = [a[0] + dir[0] * t, a[1] + dir[1] * t]; }
    }
    if (best > 25) continue;
    let nx = -dir[1], nz = dir[0];
    if ((x - q[0]) * nx + (z - q[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const X = q[0] + nx * OUT, Z = q[1] + nz * OUT;
    if (list.some((s) => Math.hypot(s.x - X, s.z - Z) < 8)) continue;
    const near = NAMES.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a));
    list.push({ x: X, z: Z, yaw: Math.atan2(-nx, -nz), name: near[2], latin: near[3] });
  }
  return list;
}

let known: Stop[] | undefined;
const stopsHere = () => (known ??= find());
/** Paved ground of a stop, in its own axes: from the kerb to behind the shelter. */
const PAD = { x0: -5.2, x1: 7.6, z0: -1.6, z1: 2.77 };
/** The same on the plan, for the mask of the ground: no grass grows there. */
export const stopPads = (): P2[][] => stopsHere().map((s) => { const c = Math.cos(s.yaw), q = Math.sin(s.yaw); return [[PAD.x0, PAD.z0], [PAD.x1, PAD.z0], [PAD.x1, PAD.z1], [PAD.x0, PAD.z1]].map(([x, z]): P2 => [s.x + x * c + z * q, s.z - x * q + z * c]); });

/*
 * The shelter's own axes, metres: x along the kerb, z towards the road (the kerb is at 2.9). The buses come from +x;
 * the poster closes the end at -x, the post and the sign stand past the other one.
 */
const END = 2.15, BACK = -0.8, BRONZE = 0xb3a493, STEEL = 0x9b9a97, BLACK = 0x17191d, NAVY = 0x14181f, WHITE = 0xe9ebec;

/** A plate with round corners, standing, facing ±z, its middle at the origin. */
export function plate(w: number, h: number, d: number, r: number, bevel = 0) {
  const a = w / 2 - bevel, b = h / 2 - bevel, s = new THREE.Shape();
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
  s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
  return new THREE.ExtrudeGeometry(s, { depth: d - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 10 }).translate(0, 0, -d / 2 + bevel);
}

/** Parts of brushed metal and parts of paint and plastic. */
function shelter() {
  const metal: THREE.BufferGeometry[] = [], plain: THREE.BufferGeometry[] = [];
  // roof: a rounded bronze edge all round, white panels below
  metal.push(paint(plate(5.9, 2.5, 0.17, 0.2, 0.08).rotateX(-Math.PI / 2).translate(0, 2.6, 0.08), BRONZE));
  plain.push(paint(plate(5.72, 2.32, 0.012, 0.13).rotateX(Math.PI / 2).translate(0, 2.512, 0.08), WHITE), paint(plate(5.72, 2.32, 0.012, 0.13).rotateX(Math.PI / 2).translate(0, 2.684, 0.08), 0xb9babb));
  for (const x of [-1.43, 0, 1.43]) plain.push(box(0.008, 0.004, 2.3, x, 2.505, 0.08, 0x8f9294)); plain.push(box(5.7, 0.004, 0.008, 0, 2.505, 0.3, 0x8f9294));
  // the eye of a camera
  plain.push(cyl(0.075, 0.075, 0.035, 1.6, 2.49, 0.55, 0xd8dadb, 24), paint(new THREE.SphereGeometry(0.055, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(1.6, 2.475, 0.55), 0x0c0d0f));
  for (const s of [1, -1]) {
    // a column: steel, white outside with the name of the stop, on a dark foot
    metal.push(box(0.17, 2.06, 0.44, s * END, 1.48, BACK, STEEL)); plain.push(box(0.19, 0.46, 0.46, s * END, 0.23, BACK, BLACK), box(0.012, 2.05, 0.43, s * (END + 0.088), 1.485, BACK, WHITE));
    // the rail under the side glass and its leg
    metal.push(box(0.055, 0.13, 1.42, s * END, 0.3, 0.13, STEEL), cyl(0.024, 0.024, 0.25, s * END, 0.125, 0.76, STEEL, 16), cyl(0.05, 0.05, 0.012, s * END, 0.006, 0.76, STEEL, 20));
    metal.push(box(0.035, 0.03, 1.42, s * END, 2.49, 0.13, STEEL));
  }
  // the rail of the back glass and its clamps
  metal.push(box(2 * END - 0.17, 0.05, 0.045, 0, 0.36, BACK - 0.1, STEEL), box(2 * END - 0.17, 0.03, 0.035, 0, 2.49, BACK - 0.1, STEEL));
  for (const x of [-0.7, 0.7]) for (const y of [0.42, 2.44]) metal.push(box(0.07, 0.05, 0.04, x, y, BACK - 0.1, STEEL));
  // bench: black slats with bright loops for the hands
  for (let i = 0; i < 6; i++) plain.push(box(3.5, 0.036, 0.058, 0.3, 0.475, -0.66 + i * 0.07, 0x1d1c1c));
  plain.push(box(3.44, 0.05, 0.05, 0.3, 0.432, -0.6, BLACK), box(3.44, 0.05, 0.05, 0.3, 0.432, -0.37, BLACK));
  for (const x of [-1.15, 0.3, 1.75]) metal.push(box(0.05, 0.04, 0.36, x, 0.41, -0.485, STEEL), cyl(0.026, 0.026, 0.4, x, 0.2, -0.485, STEEL, 16), cyl(0.055, 0.055, 0.012, x, 0.006, -0.485, STEEL, 20));
  for (const x of [-0.9, -0.1, 0.7, 1.5]) metal.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.49, -0.66], [0.6, -0.655], [0.625, -0.62], [0.625, -0.36], [0.6, -0.325], [0.49, -0.32]].map(([y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.15), 28, 0.0105, 8), 0xb4b5b4));
  // light box: a bronze body with a white face on either side
  metal.push(paint(plate(1.28, 1.92, 0.24, 0.09, 0.02).rotateY(Math.PI / 2).translate(-END, 1.42, 0.14), 0x4f453d));
  for (const s of [1, -1]) plain.push(paint(plate(1.24, 1.88, 0.03, 0.08, 0.008).rotateY(Math.PI / 2).translate(-END + s * 0.125, 1.42, 0.14), 0xe4e8e6));
  // map of the routes on the back glass
  metal.push(paint(plate(0.74, 1.5, 0.05, 0.06, 0.012).translate(-1.45, 1.5, BACK - 0.05), 0x6f6d69));
  // call panel on the inner side of the far column: a grille, buttons, sockets
  plain.push(box(0.012, 0.34, 0.15, END - 0.088, 1.2, BACK, 0xb8b9b8)); for (let i = 0; i < 4; i++) plain.push(paint(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 18).rotateZ(Math.PI / 2).translate(END - 0.096, 1.26 - i * 0.05, BACK), BLACK));
  for (const o of [-0.045, 0, 0.045]) plain.push(box(0.006, 0.02, 0.026, END - 0.096, 1.33, BACK + o, 0x3a3d40));
  // post with the timetable
  plain.push(box(0.2, 0.5, 0.52, 5.2, 0.25, 0.75, NAVY), paint(plate(0.48, 2.0, 0.13, 0.045, 0.012).rotateY(Math.PI / 2).translate(5.2, 1.49, 0.75), 0x101216));
  // sign on its pole by the kerb
  metal.push(cyl(0.032, 0.032, 2.95, 6.7, 1.475, 2.35, 0x8d9194, 18), cyl(0.075, 0.075, 0.015, 6.7, 0.008, 2.35, 0x8d9194, 20)); plain.push(paint(plate(0.62, 0.86, 0.016, 0.035).rotateY(Math.PI / 2).translate(6.7 - 0.042, 2.55, 2.35), 0xa9adaf));
  // bins: a frame bent over a dark box
  for (const [x, z] of [[-3.75, -0.95], [3.3, -0.95]]) {
    plain.push(box(0.3, 0.17, 0.56, x, 0.085, z, NAVY)); for (const s of [1, -1]) metal.push(box(0.2, 0.68, 0.035, x, 0.5, z + s * 0.235, 0x57524d));
    metal.push(paint(new THREE.CylinderGeometry(0.0175, 0.0175, 0.2, 14).rotateZ(Math.PI / 2).translate(x, 0.84, z + 0.235), 0x57524d), paint(new THREE.CylinderGeometry(0.0175, 0.0175, 0.2, 14).rotateZ(Math.PI / 2).translate(x, 0.84, z - 0.235), 0x57524d), box(0.2, 0.035, 0.47, x, 0.84, z, 0x57524d));
    plain.push(box(0.19, 0.44, 0.42, x, 0.39, z, 0x3b3a39), box(0.15, 0.006, 0.36, x, 0.612, z, 0x050505));
  }
  return { metal: merge(metal), plain: merge(plain) };
}
/** Panes stand a finger apart; only what is behind them darkens a little. */
function panes() {
  const g: THREE.BufferGeometry[] = [], w = (2 * END - 0.2) / 3;
  for (const i of [-1, 0, 1]) g.push(new THREE.BoxGeometry(w - 0.012, 2.1, 0.01).translate(i * w, 1.43, BACK - 0.1));
  for (const s of [1, -1]) g.push(new THREE.BoxGeometry(0.01, 2.12, 1.38).translate(s * END, 1.42, 0.13));
  return merge(g);
}

// ---- pictures: posters, names, the map and the timetable, on one sheet
export type Pen = CanvasRenderingContext2D;
export interface Cell { x: number; y: number; w: number; h: number }
export class Sheet {
  private x = 4; private y = 4; private row = 0; readonly canvas = document.createElement('canvas'); private g: Pen;
  constructor(readonly W = 2048, readonly H = 2660) { this.canvas.width = this.W; this.canvas.height = this.H; this.g = this.canvas.getContext('2d')!; }
  /** `draw` works in pixels from the corner of a cell of w × h. */
  add(w: number, h: number, draw: (g: Pen) => void): Cell {
    if (this.x + w + 4 > this.W) { this.x = 4; this.y += this.row + 8; this.row = 0; }
    const c = { x: this.x, y: this.y, w, h }, g = this.g;
    g.save(); g.translate(c.x, c.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g); g.restore();
    this.x += w + 8; this.row = Math.max(this.row, h); return c;
  }
}
export const fit = (g: Pen, text: string, x: number, y: number, size: number, width: number, weight = 400) => { do g.font = `${weight} ${size}px Arial, sans-serif`; while (g.measureText(text).width > width && --size > 6); g.fillText(text, x, y); };
export const pill = (g: Pen, x: number, y: number, w: number, h: number, r: number, c: string | CanvasGradient) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

/** The poster of the photo: an oven on violet. */
function ovenPoster(g: Pen, w: number, h: number) {
  const back = g.createLinearGradient(0, 0, w * 0.6, h); back.addColorStop(0, '#4d2f86'); back.addColorStop(0.55, '#6a2f96'); back.addColorStop(1, '#8b2f97'); g.fillStyle = back; g.fillRect(0, 0, w, h);
  pill(g, 48, 48, 196, 132, 60, '#dc3f7d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'wb', 146, 108, 116, 160, 700);
  g.textAlign = 'left'; g.fillStyle = '#ffffff55'; for (let i = 0; i < 3; i++) g.fillRect(270, 62 + i * 18, 190 - i * 24, 6);
  // oven: its side, front, panel, window with a bird in warm light
  g.fillStyle = '#5d4a78'; g.beginPath(); g.moveTo(66, 330); g.lineTo(150, 262); g.lineTo(150, 660); g.lineTo(66, 700); g.fill();
  const front = g.createLinearGradient(150, 260, 480, 700); front.addColorStop(0, '#2c2a33'); front.addColorStop(1, '#0d0c11'); g.fillStyle = front; g.beginPath(); g.moveTo(150, 262); g.lineTo(486, 300); g.lineTo(486, 720); g.lineTo(150, 690); g.fill();
  g.strokeStyle = '#8f8a99'; g.lineWidth = 3; g.beginPath(); g.moveTo(150, 358); g.lineTo(486, 388); g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(172, 386); g.lineTo(466, 411); g.stroke();
  g.fillStyle = '#b9e2ff'; g.font = '700 22px Arial, sans-serif'; g.fillText('00:00  170', 238, 330); g.strokeStyle = '#c9c6d2'; g.lineWidth = 5; g.beginPath(); g.arc(430, 344, 22, 0, 7); g.stroke();
  const warm = g.createRadialGradient(320, 520, 10, 320, 530, 170); warm.addColorStop(0, '#ffd27a'); warm.addColorStop(0.6, '#c57a26'); warm.addColorStop(1, '#5e3210'); pill(g, 192, 440, 254, 178, 14, warm);
  g.strokeStyle = '#7a4a1c'; g.lineWidth = 3; for (const y of [476, 506, 536]) { g.beginPath(); g.moveTo(200, y); g.lineTo(438, y + 6); g.stroke(); }
  g.fillStyle = '#a2521a'; g.beginPath(); g.ellipse(316, 574, 78, 34, 0.05, 0, 7); g.fill(); g.fillStyle = '#d98a3c'; g.beginPath(); g.ellipse(300, 562, 54, 18, -0.1, 0, 7); g.fill(); g.fillStyle = '#3b2a20'; g.fillRect(214, 602, 212, 8);
  g.save(); g.translate(w / 2, 752); g.rotate(0.09); pill(g, -270, -110, 560, 420, 40, '#d1407f'); g.fillStyle = '#fff'; g.textAlign = 'center'; fit(g, 'НОВИНКИ', 0, -36, 100, 430, 900); fit(g, 'каждый день', 0, 48, 58, 330, 400); g.restore();
}
/** Quiet posters for the other light boxes. */
function parkPoster(g: Pen, w: number, h: number) {
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#f6c65b'); sky.addColorStop(0.55, '#f7e3ad'); sky.addColorStop(1, '#dfe9c0'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(w * 0.7, 430, 90, 0, 7); g.fill();
  [['#7fa66a', 560, 0.9], ['#4f8557', 640, 1.7], ['#2b6048', 740, 2.6]].forEach(([c, y, f]) => { g.fillStyle = c as string; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, (y as number) + 34 * Math.sin((x / w) * 4 * (f as number) + (f as number))); g.lineTo(w, h); g.fill(); });
  for (const [x, y, s] of [[90, 690, 1], [180, 660, 0.7], [470, 700, 1.1]]) { g.fillStyle = '#e8ece4'; g.fillRect(x - 5 * s, y, 10 * s, 190 * s); g.fillStyle = '#3c7a45'; g.beginPath(); g.ellipse(x, y - 30 * s, 52 * s, 96 * s, 0, 0, 7); g.fill(); }
  g.fillStyle = '#1f4a38'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ЛЕТО', w / 2, 130, 170, w - 90, 900); fit(g, 'В ПАРКЕ', w / 2, 252, 110, w - 90, 900); g.fillStyle = '#fff'; fit(g, 'каждый день', w / 2, h - 60, 54, w - 120, 700);
}
function bookPoster(g: Pen, w: number, h: number) {
  g.fillStyle = '#20457c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3efe3'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'ЧИТАЙТЕ', w / 2, 120, 130, w - 90, 900); fit(g, 'КНИГИ', w / 2, 235, 130, w - 90, 900);
  [['#c8332b', 400, 36], ['#e9b23c', 372, 52], ['#5d9a86', 420, 40], ['#efe6cf', 350, 46], ['#8a3f63', 396, 60], ['#e07b39', 410, 44]].reduce((y, [c, l, t], i) => { pill(g, (w - (l as number)) / 2 + (i % 2 ? 14 : -10), y, l as number, t as number, 6, c as string); g.fillStyle = '#ffffff66'; g.fillRect((w - (l as number)) / 2 + 40, y + (t as number) / 2 - 2, (l as number) * 0.5, 4); return y + (t as number) + 3; }, 430);
  g.fillStyle = '#f3efe3'; fit(g, 'библиотека рядом', w / 2, h - 90, 60, w - 100, 700);
}
/** The three bent lines of the city's transport, by the pixel. */
function wave(g: Pen, x: number, y: number, s: number, colours: string[]) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 9; g.lineCap = 'butt';
  [52, 36, 20].forEach((r, i) => { g.strokeStyle = colours[i % colours.length]; g.beginPath(); if (i < 2) { g.moveTo(-r - 24, 46); g.quadraticCurveTo(-r, 40, -r, 6); g.arc(0, 6, r, Math.PI, Math.PI * (i ? 1.95 : 1.9)); g.stroke(); g.beginPath(); g.moveTo(r - 8, 18); g.quadraticCurveTo(r - 2, 44, r + 26, 48); } else g.arc(0, 6, r, Math.PI * 0.75, Math.PI * 1.75); g.stroke(); });
  g.restore();
}
function namePanel(g: Pen, w: number, h: number, s: Stop) {
  g.fillStyle = '#eceeef'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(0, h * 0.6); g.rotate(-Math.PI / 2); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#17191d'; fit(g, s.name, 0, w * 0.5, 50, h * 0.55, 400); g.fillStyle = '#33373c'; fit(g, s.latin, 0, w * 0.72, 29, h * 0.45, 400); g.restore();
  wave(g, w * 0.5, h - 78, 1.2, ['#1d56a8', '#2f79c4', '#1d56a8']);
}
/** Buses of the stop in the photo; the boards of the others show only the hour. */
const BUSES: Record<string, [string, string][]> = { 'Посёлок Севводстрой': [['815', '#3fb8b4'], ['С994', '#e23b5a']] };
function board(g: Pen, w: number, h: number, s: Stop) {
  g.fillStyle = '#0e1014'; g.fillRect(0, 0, w, h); g.textAlign = 'left'; g.textBaseline = 'middle';
  pill(g, 20, 34, 40, 22, 5, '#e8eaec'); g.fillStyle = '#0e1014'; g.fillRect(25, 39, 30, 7);
  g.fillStyle = '#eef0f1'; fit(g, s.name, 20, 84, 22, w - 40, 700); g.fillStyle = '#9aa0a6'; fit(g, s.latin, 20, 108, 15, w - 40);
  const buses = BUSES[s.name] ?? [], top = 146;
  pill(g, 16, top, w - 32, 96, 4, '#dfe6cf');
  buses.forEach(([n, c], i) => { const x = 16 + (i * (w - 32)) / 2; g.fillStyle = c; g.fillRect(x, top, (w - 32) / 2 - 2, 48); g.fillStyle = '#fff'; g.textAlign = 'center'; fit(g, n, x + (w - 32) / 4, top + 25, 36, 84, 700); g.fillStyle = '#23272b'; fit(g, `${3 + i * 5} мин`, x + (w - 32) / 4, top + 73, 24, 84, 700); });
  if (!buses.length) { g.fillStyle = '#23272b'; g.textAlign = 'center'; fit(g, EVENING ? '19:40' : '15:55', w / 2, top + 50, 58, w - 60, 700); }
  g.fillStyle = '#07080a'; g.fillRect(10, top + 104, w - 20, 170); g.fillStyle = '#2a2d32'; g.fillRect(10, top + 282, w - 20, 5); g.fillStyle = '#16191e'; g.fillRect(8, top + 292, w - 16, h);
  wave(g, w / 2, h * 0.64, 0.5, ['#d6d9dc']); g.fillStyle = '#c3c7cb'; g.textAlign = 'center'; fit(g, 'Московский', w / 2, h * 0.7, 19, w - 60); fit(g, 'транспорт', w / 2, h * 0.7 + 21, 19, w - 60);
}
/** A plan of streets with coloured lines over it; not a real one. */
function plan(g: Pen, w: number, h: number, name: string) {
  g.fillStyle = '#f4f5f3'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d56a8'; g.fillRect(0, 0, w, 58); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; fit(g, 'Схема маршрутов', 16, 30, 26, w - 32, 700);
  g.fillStyle = '#dcead0'; g.fillRect(24, 90, 110, 130); g.fillRect(190, 330, 120, 120); g.strokeStyle = '#cdd1d3'; g.lineWidth = 9;
  for (const [a, b, c, d] of [[0, 130, w, 210], [0, 330, w, 290], [70, 60, 150, 560], [250, 60, 210, 560], [0, 480, w, 430]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  [['#3fb8b4', [[90, 70], [128, 300], [218, 296], [208, 540]]], ['#e23b5a', [[10, 142], [230, 188], [216, 440], [330, 424]]], ['#e39a2d', [[320, 292], [120, 318], [146, 540]]]].forEach(([c, p]) => { g.strokeStyle = c as string; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); (p as P2[]).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); for (const [x, y] of p as P2[]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.lineWidth = 3; g.stroke(); } });
  g.fillStyle = '#17191d'; fit(g, name, 16, h - 96, 24, w - 32, 700); g.fillStyle = '#a4a9ad'; for (let i = 0; i < 4; i++) g.fillRect(16, h - 70 + i * 15, w - 40 - i * 34, 6);
}
function busSign(g: Pen, w: number, h: number) {
  pill(g, 0, 0, w, h, 14, '#ffffff'); pill(g, 5, 5, w - 10, h - 10, 10, '#1650a6'); g.fillStyle = '#fff'; g.fillRect(24, 52, w - 48, h - 128);
  const y = h / 2 - 34; pill(g, 36, y - 34, w - 72, 72, 10, '#111'); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(44 + i * 28, y - 25, 22, 26); g.fillStyle = '#111'; for (const x of [66, w - 66]) { g.beginPath(); g.arc(x, y + 40, 13, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y + 40, 5, 0, 7); g.fill(); g.fillStyle = '#111'; }
}

/** Beige slabs laid in rows, their seams running across to the kerb; wet and dry like the rest of the ground. */
function slabs() {
  const { uv, positionWorld, texture, fract, floor, min, mix, smoothstep, vec2, vec3, float, sin } = T, m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.8, specularIntensity: 0.3 });
  const p = uv(), row = floor(p.y.div(0.4)), u = p.x.div(0.6).add(fract(sin(row.mul(12.99)).mul(43.7))), id = floor(u), f = vec2(fract(u), fract(p.y.div(0.4)));
  const edge = min(min(f.x, f.x.oneMinus()).mul(0.6), min(f.y, f.y.oneMinus()).mul(0.4)), far = smoothstep(45, 12, positionWorld.distance(T.cameraPosition)), seam = smoothstep(0.0025, 0.0065, edge).oneMinus().mul(far.mul(0.75).add(0.1));
  const w = positionWorld.xz, n = (s: number) => texture(noiseTexture(), w.mul(s)), tone = fract(sin(id.mul(78.23).add(row.mul(37.7))).mul(437.5)), grain = texture(noiseTexture(64), p.mul(2.9));
  let c = mix(vec3(0.4, 0.362, 0.295), vec3(0.51, 0.468, 0.392), tone.mul(0.6).add(n(0.21).r.mul(0.4)));
  // dark and light chips in the concrete
  c = c.mul(mix(float(1), smoothstep(0.2, 0.34, grain.r).mul(0.3).add(0.7), far)).add(smoothstep(0.7, 0.8, grain.g).mul(0.12).mul(far)).mul(smoothstep(0.45, 0.8, n(0.09).b).mul(0.2).oneMinus());
  c = mix(c, vec3(0.075, 0.068, 0.058), seam);
  const top = soaked({ color: c, rough: float(0.78), slope: vec2(0, 0) }, w, n(0.05).a.mul(0.6).add(n(0.07).g.mul(0.4)).add(seam.mul(0.04)), float(0.8));
  m.colorNode = top.color; m.roughnessNode = top.rough; m.specularIntensityNode = top.shine; m.normalNode = groundNormal(top.slope, float(1));
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  return m;
}

export function buildBusStops(scene: THREE.Scene, col: Collision) {
  const all = stopsHere(), at = all.map((s) => place(s.x, 0, s.z, s.yaw)), { metal, plain } = shelter();
  scene.add(instanced(metal, painted(0.36, 0.75), at), instanced(plain, painted(0.55), at));
  const clear = instanced(panes(), new THREE.MeshPhysicalNodeMaterial({ color: 0xc3d6d8, transparent: true, opacity: 0.09, roughness: 0.04, depthWrite: false }), at, false);
  clear.receiveShadow = false; scene.add(clear);

  const sheet = new Sheet(), posters = [ovenPoster, parkPoster, bookPoster].map((draw) => sheet.add(560, 860, (g) => draw(g, 560, 860))), sign = sheet.add(190, 264, (g) => busSign(g, 190, 264));
  const glowing: THREE.BufferGeometry[] = [], matt: THREE.BufferGeometry[] = [], paving: THREE.BufferGeometry[] = [];
  /** A picture w × h metres around a point of the shelter, facing ±x (or the road when `turn` is 0). */
  const show = (list: THREE.BufferGeometry[], i: number, c: Cell, w: number, h: number, x: number, y: number, z: number, turn: number) => {
    const g = new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z).applyMatrix4(at[i]), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (c.x + uv.getX(k) * c.w) / sheet.W, 1 - (c.y + (1 - uv.getY(k)) * c.h) / sheet.H);
    list.push(g);
  };
  const L = -Math.PI / 2, R = Math.PI / 2;
  all.forEach((s, i) => {
    const mine = s.name.includes('Севводстрой') ? 0 : 1 + (i % 2);
    show(glowing, i, posters[mine], 1.08, 1.66, -END - 0.142, 1.41, 0.14, L); show(glowing, i, posters[(mine + 1) % 3], 1.08, 1.66, -END + 0.142, 1.41, 0.14, R);
    const name = sheet.add(150, 710, (g) => namePanel(g, 150, 710, s)); show(matt, i, name, 0.43, 2.035, -END - 0.096, 1.485, BACK, L); show(matt, i, name, 0.43, 2.035, END + 0.096, 1.485, BACK, R);
    const time = sheet.add(200, 850, (g) => board(g, 200, 850, s)); show(glowing, i, time, 0.45, 1.95, 5.2 - 0.067, 1.49, 0.75, L); show(glowing, i, time, 0.45, 1.95, 5.2 + 0.067, 1.49, 0.75, R);
    const map = sheet.add(330, 690, (g) => plan(g, 330, 690, s.name)); show(glowing, i, map, 0.66, 1.4, -1.45, 1.5, BACK - 0.022, 0);
    show(matt, i, sign, 0.62, 0.86, 6.7 - 0.052, 2.55, 2.35, L);
    const ground = new THREE.PlaneGeometry(PAD.x1 - PAD.x0, PAD.z1 - PAD.z0, 13, 5).rotateX(-Math.PI / 2).translate((PAD.x0 + PAD.x1) / 2, 0.012, (PAD.z0 + PAD.z1) / 2), uv = ground.attributes.uv, p = ground.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, p.getX(k), p.getZ(k));
    paving.push(ground.applyMatrix4(at[i]));
    const c = Math.cos(s.yaw), q = Math.sin(s.yaw), solid = (x: number, z: number, hx: number, hz: number, h: number) => col.box(s.x + x * c + z * q, s.z - x * q + z * c, hx, hz, s.yaw, h);
    solid(0, BACK - 0.05, END + 0.1, 0.2, 2.6); solid(-END, 0.1, 0.14, 0.72, 2.6); solid(END, 0.1, 0.06, 0.72, 2.6); solid(0.3, -0.48, 1.75, 0.22, 0.5); solid(5.2, 0.75, 0.1, 0.26, 2.5); solid(6.7, 2.35, 0.05, 0.05, 2.9); for (const x of [-3.75, 3.3]) solid(x, -0.95, 0.15, 0.28, 0.85);
  });
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const light = new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.12 }); light.emissiveNode = T.texture(t).rgb.mul(EVENING ? 0.6 : 0.16);
  for (const [g, m] of [[glowing, light], [matt, new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.55 })], [paving, slabs()]] as const) { const o = new THREE.Mesh(merge(g), m); o.receiveShadow = true; scene.add(o); }
}
