// UAZ-2206, the "loaf": 4363 x 1940 x 2064 mm, wheelbase 2300. The cab stands over the front wheels, the sides are flat with pressed ribs.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, COVER, GAP, RED, carKit, disc, lettering, mirror, numberPlate, pipe, rect, round, type Face, type P2 } from './carkit';
import { AMBER, bar, corners, filler, pod } from './models';
import { frame, rod } from './underbody';
import { box, cyl, paint } from './util';

export const UAZ: Shape = {
  name: 'УАЗ-2206', half: 2.1815, hw: 0.97, wheel: 0.372, axles: [-1.1, 1.2], glassFrom: -1.75, glassTo: 1.6, pillars: [0.8, 0, -0.84],
  stations: [
    [-2.1815, 0.62, 0.85, 0.92, 0.97, 0.78], [-2.155, 0.55, 0.925, 1.2, 1.32, 0.81], [-2.05, 0.52, 0.96, 1.25, 1.94, 0.76], [-1.85, 0.51, 0.97, 1.25, 2.02, 0.8],
    [-0.5, 0.5, 0.97, 1.25, 2.038, 0.81], [1.0, 0.5, 0.97, 1.25, 2.035, 0.81], [1.5, 0.5, 0.968, 1.25, 1.99, 0.8], [1.79, 0.5, 0.96, 1.25, 1.85, 0.77],
    [2.05, 0.51, 0.94, 1.22, 1.3, 0.8], [2.12, 0.53, 0.905, 1.12, 1.19, 0.78], [2.165, 0.57, 0.86, 0.96, 1.01, 0.75], [2.1815, 0.63, 0.79, 0.82, 0.86, 0.68]],
};
const STEEL = 0x54595c, X2 = 0.62;
export function uazGeo() {
  const k = carKit(UAZ, { front: 0, rear: 0, sill: 0 }, 1.2), { put, glass, decal, trim, at, H } = k, { on, stick, lay, wipers } = corners(k);
  /** Round part facing forwards; painted when no colour is given. */
  const dial = (x: number, y: number, z: number, r0: number, r1: number, d: number, c?: number) => { const g = cyl(r1, r0, d, 0, 0, 0, c ?? 0, 28).rotateX(Math.PI / 2).translate(x, y, z - d / 2); if (c === undefined) k.body.push(k.plain(g)); else trim.push(g); };
  // a wide windscreen in a thick rubber seal, with a post in the middle
  put('front', round([[-0.8, 1.3], [0.8, 1.3], [0.72, 1.815], [-0.72, 1.815]], 0.09), GAP, 0.004);
  for (const s of [1, -1]) { const p: P2[] = [[0.018, 1.33], [0.768, 1.33], [0.695, 1.788], [0.018, 1.788]]; glass.push(decal('front', round(s > 0 ? p : mirror(p), 0.05), 0.009)); }
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    // door window with its slanted front edge and quarter light, then three windows with round corners
    put(side, round([[0.9, 1.3], [1.68, 1.3], [1.5, 1.79], [0.9, 1.79]], 0.06), GAP, 0.004);
    glass.push(decal(side, round([[0.93, 1.33], [1.33, 1.33], [1.33, 1.76], [0.93, 1.76]], 0.03), 0.009), decal(side, round([[1.36, 1.33], [1.635, 1.33], [1.475, 1.76], [1.36, 1.76]], 0.03), 0.009));
    for (const [a, b] of [[0.03, 0.72], [-0.81, -0.05], [-1.7, -0.89]]) {
      put(side, round(bar(a, b, 1.31, 1.77), 0.09), GAP, 0.004); glass.push(decal(side, round(bar(a + 0.028, b - 0.028, 1.338, 1.742), 0.07), 0.009));
    }
    // pressed ribs along the body
    for (const [y, d] of [[1.215, 0.014], [0.955, 0.009]]) for (const [z0, z1] of [[1.78, 0.875], [0.845, -2.02]]) lay([k.strake(s, z0, z1, y, y + 0.032, d)]);
    // doors: the driver's round the wheel arch, on the right one more behind it
    k.gap(side, [[0.86, 1.83], [0.86, 0.83], [1.64, 0.83], [1.79, 1.0], [1.8, 1.26], [1.56, 1.83], [0.86, 1.83]], 0.005);
    const grip = (z: number, y: number) => { put(side, round(rect(z, y, 0.17, 0.05), 0.015), STEEL, 0.012, 0.045); trim.push(paint(new THREE.CapsuleGeometry(0.012, 0.11, 3, 8).rotateX(Math.PI / 2).translate(s * (k.widthAt(z, y) + 0.034), y, z), CHROME)); };
    const hinge = (z: number, y: number) => trim.push(cyl(0.013, 0.013, 0.09, s * (k.widthAt(z, y) + 0.01), y, z, STEEL, 8));
    grip(1.0, 1.1); hinge(1.8, 1.17); hinge(1.8, 1.06);
    if (s < 0) { k.gap(side, [[0.77, 1.83], [0.77, 0.56], [-0.02, 0.56], [-0.02, 1.83], [0.77, 1.83]], 0.005); grip(0.12, 1.1); hinge(0.775, 1.16); hinge(0.775, 0.68); }
    // fuel fillers behind square flaps, a tank on either side
    k.gap(side, [[-1.86, 0.98], [-1.86, 1.14], [-1.7, 1.14], [-1.7, 0.98], [-1.86, 0.98]], 0.0035);
    // mirror on a long bracket
    { const x = s * 1.13, w = k.widthAt(1.7, 1.42) * s; for (const y of [1.36, 1.64]) trim.push(cyl(0.008, 0.008, Math.abs(x - w) + 0.02, 0, 0, 0, STEEL, 6).rotateZ(Math.PI / 2).translate((x + w) / 2, y, 1.7)); trim.push(cyl(0.008, 0.008, 0.29, x, 1.5, 1.7, STEEL, 6), paint(new RoundedBoxGeometry(0.17, 0.25, 0.045, 2, 0.02).translate(x, 1.5, 1.685), BLACK), box(0.15, 0.225, 0.006, x, 1.5, 1.66, 0x9fb2bf)); k.reflects(x, 1.5, 1.655, 0.15, 0.225); }
    // round headlamp in a painted ring, a lamp for the indicator above it
    const x = s * 0.665, y = 0.9, z = k.endAt(x, y, 1) + 0.03;
    pod(k, x, y, z, 0.142, 0.122, 0.108, 0.09); k.dish(1, [x, y, z], 0, y, 0.1);
    for (const q of [-0.066, -0.033, 0, 0.033, 0.066]) trim.push(box(0.0025, 2 * Math.sqrt(0.096 ** 2 - q * q), 0.003, x + q, y, z + 0.013, 0xb7c1c8));
    glass.push(paint(new THREE.SphereGeometry(0.21, 20, 6, 0, Math.PI * 2, 0, 0.53).rotateX(Math.PI / 2).translate(x, y, z - 0.166), COVER));
    { const a = s * 0.7, b = 1.12, c = k.endAt(a, b, 1); dial(a, b, c + 0.022, 0.055, 0.05, 0.05, BLACK); dial(a, b, c + 0.03, 0.043, 0.036, 0.02, AMBER); }
    put(side, disc(1.72, 1.12, 0.026), AMBER, 0.014, 0.045);
    // tail lamps, one above the other, and a reflector
    for (const [q, c, r] of [[1.0, AMBER, 0.045], [0.885, RED, 0.05], [0.775, 0xf0d8d4, 0.04]]) { const a = s * 0.77, b = k.endAt(a, q, -1); trim.push(cyl(r + 0.012, r + 0.012, 0.03, 0, 0, 0, BLACK, 20).rotateX(Math.PI / 2).translate(a, q, b - 0.012), cyl(r, r * 0.86, 0.03, 0, 0, 0, c, 20).rotateX(Math.PI / 2).translate(a, q, b - 0.032)); }
    on(-1, m(round(rect(0.6, 0.68, 0.1, 0.04), 0.01)), RED, 0.012);
    // two rear doors, each with a window and hinges outside
    put('rear', m(round([[0.05, 1.31], [0.65, 1.31], [0.62, 1.76], [0.05, 1.76]], 0.08)), GAP, 0.004); glass.push(decal('rear', m(round([[0.078, 1.338], [0.62, 1.338], [0.592, 1.732], [0.078, 1.732]], 0.06)), 0.009));
    k.gap('rear', m([[0.69, 0.66], [0.695, 1.3], [0.66, 1.83], [0, 1.83]]), 0.005, GAP, 0.005); k.gap('rear', m([[0, 0.66], [0.69, 0.66]]), 0.005, GAP, 0.005);
    for (const y of [0.78, 1.18, 1.68]) trim.push(cyl(0.013, 0.013, 0.09, s * 0.7, y, k.endAt(s * 0.7, y, -1) - 0.01, STEEL, 8));
    // roof gutter, mud flaps, step under the door, short bumpers at the back
    lay([k.crest([[s * 0.8, 1.45], [s * 0.803, 0.4], [s * 0.803, -1.3], [s * 0.79, -1.98]], 0.012, 0.014)]);
    trim.push(box(0.2, 0.24, 0.012, s * 0.84, 0.42, -1.1 - 0.44, BLACK), box(0.2, 0.2, 0.012, s * 0.84, 0.42, 1.2 - 0.44, BLACK), box(0.16, 0.025, 0.4, s * 0.93, 0.43, 0.42, STEEL), box(0.3, 0.1, 0.05, s * 0.74, 0.56, -H - 0.035, STEEL), box(0.05, 0.06, 0.12, s * 0.66, 0.56, -H + 0.03, BLACK), box(0.05, 0.08, 0.14, s * 0.5, 0.56, H + 0.01, BLACK));
    // raised edge of the arches, step hangers, tow hooks, side reflectors, bolts on the lamps, lock of the filler flap
    lay(k.lips(0.03, 0.01)); for (const z of [0.27, 0.57]) trim.push(box(0.03, 0.12, 0.03, s * 0.9, 0.485, z, STEEL), box(0.3, 0.02, 0.03, s * 0.78, 0.535, z, STEEL));
    for (let i = 0; i < 5; i++) trim.push(box(0.13, 0.006, 0.012, s * 0.93, 0.446, 0.26 + i * 0.08, 0x7f8487));
    for (const z of [0.05, -1.75]) put(side, round(rect(z, 0.7, 0.08, 0.035), 0.01), AMBER, 0.008);
    k.lock(s, -1.725, 1.06); k.lock(s, 0.985, 1.045);
    trim.push(paint(new THREE.TorusGeometry(0.035, 0.011, 8, 20, Math.PI * 1.5).rotateY(Math.PI / 2).translate(s * 0.43, 0.47, H + 0.06), STEEL));
    if (k.FINE) {
      trim.push(paint(new THREE.TorusGeometry(0.112, 0.004, 8, 48).translate(x, y, z + 0.003), CHROME));
      for (const [q, r] of [[1.0, 0.045], [0.885, 0.05], [0.775, 0.04]]) { const a = s * 0.77, b = k.endAt(a, q, -1); for (const e of [-1, 1]) trim.push(cyl(0.005, 0.005, 0.006, 0, 0, 0, CHROME, 8).rotateX(Math.PI / 2).translate(a + e * r * 0.62, q, b - 0.047)); for (const t of [0.35, 0.7]) trim.push(paint(new THREE.TorusGeometry(r * t, 0.0016, 5, 26).translate(a, q, b - 0.0475), 0x7a0a0e)); }
      // handle and catch of the quarter light, bolts of the hinges, bracket of the mirror
      trim.push(box(0.012, 0.05, 0.014, s * (k.widthAt(1.38, 1.4) + 0.012), 1.4, 1.385, CHROME));
      for (const [hz, hy] of [[1.8, 1.17], [1.8, 1.06]]) for (const e of [-0.03, 0.03]) trim.push(cyl(0.006, 0.006, 0.01, 0, 0, 0, 0x7f8487, 6).rotateZ(Math.PI / 2).translate(s * (k.widthAt(hz - 0.03, hy) + 0.004), hy + e, hz - 0.03));
      for (const my of [1.36, 1.64]) trim.push(box(0.012, 0.05, 0.035, s * (k.widthAt(1.7, my) + 0.004), my, 1.7, STEEL));
    }
  }
  k.gap('rear', [[0, 0.66], [0, 1.83]], 0.005, GAP, 0.005);
  trim.push(box(0.03, 0.12, 0.03, 0.05, 1.08, k.endAt(0.05, 1.08, -1) - 0.02, CHROME));
  // air intake between the headlamps: four slats in the paint of the body, the name above
  put('front', round(bar(-0.46, 0.46, 0.8, 1.0), 0.07), GAP, 0.007);
  for (const y of [0.832, 0.877, 0.922, 0.967]) lay([k.strakeFront(-0.45, 0.45, y - 0.012, y + 0.012, 0.02)]);
  lay([k.strakeFront(-0.6, 0.6, 1.05, 1.062, 0.012)]); stick(lettering('УAЗ', 0.085, CHROME), 1, 0, 1.135, 0.014);
  // a steel channel for a bumper
  lay([new RoundedBoxGeometry(1.78, 0.13, 0.055, 2, 0.02).translate(0, 0.56, H + 0.075)], STEEL); for (const s of [1, -1]) trim.push(cyl(0.018, 0.018, 0.02, 0, 0, 0, CHROME, 10).rotateX(Math.PI / 2).translate(s * 0.5, 0.56, H + 0.105));
  for (const g of numberPlate('T OP')) trim.push(g.translate(0, 0.56, H + 0.112));
  stick(numberPlate('T OP'), -1, -0.34, 0.84, 0.02); trim.push(box(0.1, 0.03, 0.04, -0.34, 0.925, k.endAt(-0.34, 0.925, -1) - 0.02, BLACK));
  // running gear below the high floor
  trim.push(...frame(UAZ, k.FINE));
  // ventilation hatch in the roof, tow hitch between the rear bumpers, lamp over the number plate
  { const y = k.topAt(0, 1.22); lay([new RoundedBoxGeometry(0.46, 0.035, 0.34, 3, 0.012).translate(0, y + 0.012, 1.22)]); trim.push(box(0.5, 0.012, 0.38, 0, y + 0.001, 1.22, GAP)); }
  trim.push(box(0.16, 0.12, 0.03, 0, 0.5, -H - 0.01, STEEL), rod([0, 0.5, -H], [0, 0.5, -H - 0.09], 0.017, STEEL), paint(new THREE.TorusGeometry(0.034, 0.012, 8, 20, Math.PI * 1.6).rotateY(Math.PI / 2).translate(0, 0.5, -H - 0.11), STEEL), box(X2 * 2, 0.08, 0.05, 0, 0.56, -H + 0.1, BLACK));
  wipers(2.02, 0.66);
  k.cabin({ foot: 1.96, front: 0.92, rear: -0.55, back: -2.0, cloth: 0x4a4038, panel: 0x6f756c, roof: 0xb5b2a6 }); filler(k, 1.2, 0.84);
  trim.push(pipe(0.024, 0.14).translate(-0.62, 0.42, -H + 0.07), cyl(0.004, 0.002, 0.6, 0, 0, 0, GAP, 5).rotateX(-0.35).translate(0.72, at(1.55)[4] + 0.2, 1.5));
  return k.done();
}
