// What shows below a car and inside its wheel arches: springs, arms, axles, shafts, tanks and the exhaust.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { box, cyl, paint } from './util';

const IRON = 0x1d1f21, DARK = 0x111213, STEEL = 0x54595c, WORN = 0x6d6a66;
type V = [number, number, number];
/** A round bar between two points. */
export function rod(a: V, b: V, r: number, c: number, seg = 12) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length();
  return paint(new THREE.CylinderGeometry(r, r, l, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c);
}
/** A pipe bent through several points. */
export const hose = (p: V[], r: number, c: number, n = 40, seg = 12) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.25), n, r, seg), c);
/** A coil spring standing on `y0`, with its damper inside. */
function coil(x: number, y0: number, y1: number, z: number, r: number, lean: number) {
  const N = 96, p = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = t * Math.PI * 2 * 5.5; return new THREE.Vector3(x + lean * t + Math.cos(a) * r, y0 + (y1 - y0) * t, z + Math.sin(a) * r); });
  return [paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), N * 2, 0.0075, 7), WORN), rod([x, y0 - 0.12, z], [x + lean * 0.55, y0 + (y1 - y0) * 0.55, z], 0.026, IRON, 16), rod([x + lean * 0.5, y0 + (y1 - y0) * 0.5, z], [x + lean, y1 + 0.02, z], 0.011, 0xc6cbcf), cyl(r + 0.012, r + 0.02, 0.012, x, y0 - 0.006, z, IRON, 22)];
}
/** Suspension of an ordinary car, seen past its wheels, and the silencer below the tail. */
export function suspension(sh: Shape) {
  const g: THREE.BufferGeometry[] = [], w = sh.wheel, inner = sh.hw - 0.36;
  sh.axles.forEach((z, i) => { for (const s of [1, -1]) {
    g.push(...coil(s * (inner + 0.055), w + 0.05, w + 0.33, z, 0.05, -s * 0.03));
    // wishbone, hub carrier, drive shaft or trailing arm, stabiliser
    g.push(rod([s * 0.32, w - 0.09, z + 0.16], [s * (inner + 0.1), w - 0.13, z], 0.018, IRON), rod([s * 0.32, w - 0.09, z - 0.16], [s * (inner + 0.1), w - 0.13, z], 0.018, IRON), rod([s * 0.3, w, z], [s * (inner + 0.12), w, z], i ? 0.017 : 0.024, STEEL), rod([s * (inner + 0.08), w - 0.14, z], [s * (inner + 0.06), w + 0.07, z], 0.03, IRON), hose([[s * (inner + 0.05), w + 0.2, z - 0.05], [s * (inner + 0.09), w + 0.1, z - 0.12], [s * (inner + 0.12), w + 0.02, z - 0.06]], 0.005, DARK, 14, 7));
  } });
  const back = -sh.half, low = sh.stations[2][1], y = Math.max(0.2, low + 0.005);
  g.push(paint(new RoundedBoxGeometry(0.56, 0.13, 0.2, 5, 0.06).translate(-0.24, y, back + 0.36), WORN), hose([[-0.24, y, back + 0.4], [-0.1, y + 0.02, back + 0.6], [-0.08, y + 0.02, sh.axles[0] + 0.1]], 0.024, WORN, 20));
  return g;
}
/** The frame of a small off-road van: beams, leaf springs, two driven axles, shafts, tanks and exhaust, all in plain sight. */
export function frame(sh: Shape, fine: boolean) {
  const g: THREE.BufferGeometry[] = [], [ra, fa] = sh.axles, w = sh.wheel, H = sh.half, seg = fine ? 20 : 10, X = 0.43, top = 0.5;
  for (const s of [1, -1]) {
    for (const [y, h, x] of [[top, 0.13, X], [top + 0.058, 0.014, X - 0.03], [top - 0.058, 0.014, X - 0.03]] as const) g.push(box(h > 0.1 ? 0.012 : 0.07, h, H * 2 - 0.3, s * x, y, 0, IRON));
    // tank along the body with its straps, lids and outlet; only the lower half shows
    const tx = s * 0.7, ty = 0.44, tz = -0.02, r = 0.125;
    g.push(cyl(r, r, 0.62, 0, 0, 0, DARK, seg).rotateX(Math.PI / 2).translate(tx, ty, tz)); for (const e of [-1, 1]) g.push(cyl(r * 0.8, r * 0.8, 0.012, 0, 0, 0, IRON, seg).rotateX(Math.PI / 2).translate(tx, ty, tz + e * 0.315));
    if (fine) { for (const e of [-0.18, 0.18]) g.push(cyl(r + 0.005, r + 0.005, 0.035, 0, 0, 0, STEEL, seg).rotateX(Math.PI / 2).translate(tx, ty, tz + e), box(0.03, 0.03, 0.05, tx, ty - r - 0.008, tz + e, STEEL)); g.push(cyl(0.016, 0.016, 0.02, tx, ty - r - 0.006, tz, WORN, 6)); }
    for (const z of [ra, fa]) {
      // leaves, each shorter than the one above, bent upwards at the ends; shackles, clamps and damper
      const leaves = fine ? 6 : 2, sy = w + 0.075;
      for (let i = 0; i < leaves; i++) { const L = 0.56 * (1 - i * (fine ? 0.13 : 0.4)), n = fine ? 10 : 4, y = (u: number) => sy - i * 0.0105 + 0.17 * u * u; for (let j = 0; j < n; j++) { const u0 = -L + (2 * L * j) / n, u1 = -L + (2 * L * (j + 1)) / n, a = Math.atan2(y(u1) - y(u0), u1 - u0); g.push(box(0.06, 0.0085, (u1 - u0) / Math.cos(a) + 0.002, 0, 0, 0, i % 2 ? IRON : 0x26282a).rotateX(-a).translate(s * X, (y(u0) + y(u1)) / 2, z + (u0 + u1) / 2)); } }
      if (!fine) continue;
      for (const e of [-1, 1]) g.push(cyl(0.02, 0.02, 0.085, 0, 0, 0, STEEL, 14).rotateZ(Math.PI / 2).translate(s * X, sy + 0.055, z + e * 0.565), box(0.012, 0.09, 0.04, s * (X + 0.042), sy + 0.085, z + e * 0.565, IRON), box(0.012, 0.09, 0.04, s * (X - 0.042), sy + 0.085, z + e * 0.565, IRON));
      for (const e of [-0.045, 0.045]) for (const d of [-0.036, 0.036]) g.push(rod([s * X + d, w - 0.08, z + e], [s * X + d, sy + 0.02, z + e], 0.006, STEEL, 8), cyl(0.011, 0.011, 0.012, s * X + d, w - 0.076, z + e, WORN, 6));
      g.push(box(0.1, 0.012, 0.12, s * X, w - 0.062, z, IRON), rod([s * (X + 0.1), w + 0.02, z - 0.09], [s * (X + 0.02), 0.6, z - 0.24], 0.026, DARK, 16), rod([s * (X + 0.06), 0.47, z - 0.165], [s * (X + 0.02), 0.62, z - 0.24], 0.032, IRON, 16));
    }
  }
  for (const z of [H - 0.25, 0.62, -0.42, -H + 0.25]) g.push(box(X * 2, 0.09, 0.07, 0, top, z, IRON));
  const D = -0.13; // both differentials sit left of the middle, the shafts run at a slant
  for (const [z, f] of [[ra, 1], [fa, -1]]) {
    g.push(cyl(0.042, 0.042, 1.36, 0, 0, 0, IRON, seg).rotateZ(Math.PI / 2).translate(0, w, z));
    for (const e of [-1, 1]) g.push(cyl(0.062, 0.046, 0.12, 0, 0, 0, IRON, seg).rotateZ((-e * Math.PI) / 2).translate(e * 0.64, w, z));
    g.push(paint(new THREE.SphereGeometry(0.135, seg, seg >> 1).scale(0.9, 1, 1).translate(D, w, z), 0x232527), cyl(0.05, 0.085, 0.16, 0, 0, 0, IRON, seg).rotateX((f * Math.PI) / 2).translate(D, w + 0.01, z + f * 0.15));
    if (fine) { g.push(cyl(0.142, 0.142, 0.014, 0, 0, 0, IRON, 28).rotateX(Math.PI / 2).translate(D, w, z - f * 0.03)); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5; g.push(cyl(0.008, 0.008, 0.026, 0, 0, 0, WORN, 6).rotateX(Math.PI / 2).translate(D + Math.cos(a) * 0.128, w + Math.sin(a) * 0.128, z - f * 0.03)); } }
    const a: V = [D, w + 0.015, z + f * 0.24], b: V = [-0.06, 0.45, 0.24 - f * 0.17]; g.push(rod(a, b, 0.032, STEEL, seg));
    if (fine) for (const q of [a, b]) g.push(paint(new THREE.SphereGeometry(0.047, 14, 10).translate(...q), WORN));
  }
  // transfer case, gearbox and sump
  g.push(paint(new RoundedBoxGeometry(0.34, 0.26, 0.24, fine ? 4 : 1, 0.05).translate(-0.02, 0.48, 0.24), 0x3a3d3f), paint(new RoundedBoxGeometry(0.24, 0.24, 0.5, fine ? 4 : 1, 0.06).translate(0.04, 0.52, 0.62), 0x3a3d3f), paint(new RoundedBoxGeometry(0.3, 0.2, 0.5, fine ? 4 : 1, 0.05).translate(0.04, 0.5, 1.12), IRON));
  // exhaust: down from the engine, silencer across the tail, out on the right
  g.push(cyl(0.085, 0.085, 0.52, 0, 0, 0, WORN, seg).rotateX(Math.PI / 2).translate(-0.24, 0.45, -0.72 + 0.2));
  if (fine) g.push(hose([[-0.2, 0.5, 1.0], [-0.27, 0.45, 0.7], [-0.27, 0.43, 0.2], [-0.24, 0.45, -0.25]], 0.022, WORN), hose([[-0.24, 0.45, -0.76], [-0.3, 0.5, -0.92], [-0.32, 0.56, -1.15], [-0.45, 0.48, -1.5], [-0.6, 0.42, -1.75], [-0.62, 0.42, -2.05]], 0.021, WORN));
  else g.push(rod([-0.24, 0.45, -0.7], [-0.6, 0.42, -1.75], 0.021, WORN, 6));
  if (fine) g.push(rod([0.6, w - 0.02, fa + 0.15], [-0.6, w - 0.02, fa + 0.15], 0.014, STEEL), rod([0.55, 0.5, fa + 0.42], [0.55, w, fa + 0.15], 0.012, STEEL), rod([0.62, w - 0.02, fa + 0.15], [0.62, w, fa], 0.016, IRON), rod([-0.62, w - 0.02, fa + 0.15], [-0.62, w, fa], 0.016, IRON), hose([[0.36, 0.46, 1.5], [0.36, 0.445, 0.4], [0.36, 0.445, -0.7], [0.1, w + 0.07, ra]], 0.005, WORN, 30, 6));
  return g;
}
