// What the downloaded X-Trail needs to become the player's car: a cluster behind the wheel on the left, number plates,
// and the places of the moving parts (wheel, needles, mirrors, wipers), measured on that model.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BLACK, numberPlate, type Seat, type Wipers } from './carkit';
import { box, cyl, merge, paint } from './util';
import type { OwnModel } from './ownmodels';

/** Height of the windscreen over a point of the car, true to within a centimetre. */
const screen = (x: number, z: number) => { const t = 1.18 - z; return 1.145 + 0.64 * t - 0.06 * t * t - 0.15 * x * x; };

function wipers(): Wipers {
  const z = 1.085, w = 0.62, g: THREE.BufferGeometry[] = [];
  const rod = (a: [number, number], b: [number, number], r: number, lift: number) => g.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => { const x = a[0] + ((b[0] - a[0]) * i) / 6, q = a[1] + ((b[1] - a[1]) * i) / 6; return new THREE.Vector3(x, screen(x, q) + lift, q); })), 12, r, 6), BLACK));
  for (const [a, b] of [[w, 0.03], [-0.03, -w]]) { rod([a, z - 0.008], [b, z - 0.05], 0.005, 0.017); rod([a, z - 0.008], [b, z - 0.05], 0.0035, 0.024); rod([a - 0.02, z + 0.015], [(a + b) / 2, z - 0.026], 0.0065, 0.03); g.push(cyl(0.014, 0.011, 0.024, a - 0.02, screen(a - 0.02, z + 0.015) + 0.022, z + 0.015, BLACK, 14)); }
  return { roots: [w - 0.02, -0.03], z, reach: w - 0.05, topAt: screen, parked: merge(g) };
}

export function fitXtrail(): NonNullable<OwnModel['live']> {
  const seat: Seat = { y: 1.3185, foot: 1.133, eye: 0, mirror: [1.49, 0.4655] }, g: THREE.BufferGeometry[] = [];
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, tilt = 0, r = 0.02) => g.push(paint(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, h * 0.45, d * 0.45, w * 0.45)).rotateX(tilt).translate(x, y, z), c));
  // the cluster stands on the dashboard: a hood, its sides and a back behind the dials
  const dy = seat.y - 0.195, dark = 0x1b1c1e;
  block(0.4, 0.024, 0.34, 0.36, dy + 0.085, 0.75, dark, 0.1, 0.011);
  for (const x of [0.17, 0.55]) block(0.022, 0.19, 0.3, x, dy - 0.005, 0.76, dark, 0.1, 0.01);
  block(0.38, 0.18, 0.02, 0.36, dy, 0.71, BLACK, 0.45, 0.006); block(0.4, 0.06, 0.3, 0.36, dy - 0.09, 0.74, dark, 0, 0.02);
  // the middle of the dashboard: vents, a radio with its screen, three knobs, and the console with the gear lever
  const face = 0.632, silver = 0x7f8487, knob = (x: number, y: number, r: number) => g.push(cyl(r, r * 0.88, 0.024, 0, 0, 0, dark, 28).rotateX(-Math.PI / 2).translate(x, y, face - 0.012), cyl(r * 1.14, r * 1.14, 0.006, 0, 0, 0, silver, 28).rotateX(-Math.PI / 2).translate(x, y, face - 0.002), box(0.003, r * 0.6, 0.003, x, y + r * 0.45, face - 0.025, 0xe9e6dc));
  const vent = (x: number, y: number, z: number, w: number) => { block(w + 0.014, 0.074, 0.02, x, y, z, silver, 0, 0.009); block(w, 0.06, 0.022, x, y, z - 0.002, BLACK, 0, 0.007); for (let i = -2; i <= 2; i++) block(w - 0.012, 0.0045, 0.012, x, y + i * 0.0108, z - 0.011, 0x3a3d40, 0.35, 0.002); block(0.012, 0.018, 0.012, x, y, z - 0.016, dark, 0, 0.004); };
  block(0.33, 0.36, 0.2, 0, 0.83, face + 0.1, dark, 0, 0.02); for (const x of [0.16, -0.16]) block(0.012, 0.35, 0.02, x, 0.83, face + 0.002, silver, 0, 0.005);
  for (const x of [0.076, -0.076]) vent(x, 0.955, face, 0.125); for (const x of [0.66, -0.64]) vent(x, 0.95, 0.68, 0.12);
  block(0.285, 0.115, 0.014, 0, 0.852, face, BLACK, 0, 0.006); block(0.15, 0.05, 0.006, 0, 0.872, face - 0.007, 0x5a2c0a, 0, 0.002); block(0.12, 0.006, 0.004, 0, 0.836, face - 0.007, 0x050505, 0, 0.001);
  for (const s of [1, -1]) { knob(s * 0.112, 0.845, 0.017); for (const y of [0.882, 0.866]) block(0.022, 0.009, 0.006, s * 0.09, y, face - 0.008, 0x34373a, 0, 0.002); }
  for (let i = 0; i < 6; i++) block(0.03, 0.013, 0.008, -0.0875 + i * 0.035, 0.813, face - 0.007, 0x34373a, 0, 0.003);
  for (const x of [0.096, 0, -0.096]) knob(x, 0.742, 0.028);
  block(0.23, 0.26, 0.62, 0, 0.51, 0.5, dark, 0, 0.03); block(0.13, 0.012, 0.2, 0, 0.642, 0.44, BLACK, 0, 0.005); block(0.145, 0.008, 0.215, 0, 0.64, 0.44, silver, 0, 0.004);
  g.push(cyl(0.009, 0.008, 0.1, 0, 0.69, 0.44, silver, 16)); block(0.05, 0.062, 0.058, 0, 0.755, 0.435, BLACK, -0.15, 0.022);
  g.push(...numberPlate('X TP').map((q) => q.translate(0, 0.6, 2.262)), ...numberPlate('X TP').map((q) => q.rotateY(Math.PI).translate(0, 0.905, -2.172)));
  // bulbs in front of the reflectors: these are what lights up
  for (const s of [1, -1]) g.push(paint(new THREE.SphereGeometry(0.03, 16, 12).translate(s * 0.6, 0.92, 2.0), 0xe4e9f0));
  g.push(box(0.09, 0.05, 0.02, 0, 1.49, 0.475, BLACK));
  return { extras: merge(g.map((q) => (q.index ? q.toNonIndexed() : q))), seat, wipers: wipers(), mirrors: [1, -1].map((s) => ({ x: s * 0.925, y: 1.165, z: 0.684, w: 0.18, h: 0.125, skew: -s * 0.37 })) };
}
