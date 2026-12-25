// Dodge Caravan (fourth generation, short wheelbase): 4803 x 1997 x 1749 mm, wheelbase 2878. Shaped after photographs of the one from the yard.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, GAP, RED, TINTED, carKit, disc, lettering, mirror, numberPlate, rect, round, type Face, type P2 } from './carkit';
import { AMBER, bar, corners, filler, fittings } from './models';
import { box, cyl, paint } from './util';

export const CARAVAN: Shape = {
  name: 'Dodge Caravan', half: 2.4015, hw: 0.9985, wheel: 0.345, axles: [-1.412, 1.466], glassFrom: -1.85, glassTo: 0.72, pillars: [-1.09, -0.05],
  stations: [
    [-2.4015, 0.42, 0.8, 0.6, 0.64, 0.7], [-2.36, 0.33, 0.9, 0.8, 0.86, 0.79], [-2.25, 0.3, 0.945, 1.06, 1.13, 0.81], [-1.84, 0.27, 0.982, 1.125, 1.6, 0.69],
    [-1.2, 0.25, 0.9985, 1.115, 1.7, 0.72], [-0.4, 0.25, 0.9985, 1.1, 1.715, 0.725], [0.35, 0.25, 0.9985, 1.085, 1.63, 0.7], [1.3, 0.25, 0.9985, 1.06, 1.125, 0.83],
    [1.75, 0.26, 0.985, 1.0, 1.06, 0.82], [2.1, 0.27, 0.945, 0.9, 0.955, 0.79], [2.27, 0.29, 0.895, 0.82, 0.87, 0.76], [2.36, 0.33, 0.83, 0.68, 0.72, 0.71], [2.4015, 0.42, 0.74, 0.58, 0.61, 0.64]],
};
export function caravanGeo() {
  const k = carKit(CARAVAN, { front: 0.3, rear: 0.32, sill: 0.27 }, 1.2), { put, glass, decal, trim, at, H } = k, { on, cover, stick, lay, wipers } = corners(k);
  put('front', round([[-0.8, 1.13], [0.8, 1.13], [0.645, 1.6], [-0.645, 1.6]], 0.06), GAP, 0.004);
  glass.push(decal('front', round([[-0.77, 1.15], [0.77, 1.15], [0.62, 1.58], [-0.62, 1.58]], 0.06), 0.009));
  put('rear', round([[-0.74, 1.13], [0.74, 1.13], [0.62, 1.58], [-0.62, 1.58]], 0.07), GAP, 0.004);
  glass.push(decal('rear', round([[-0.71, 1.15], [0.71, 1.15], [0.595, 1.56], [-0.595, 1.56]], 0.07), 0.009, 0.06, TINTED));
  const belt = (z: number) => 1.095 - z * 0.022;
  /** The long last window: its top edge falls to the corner in one curve. */
  const last = (z0: number, m: number): P2[] => {
    const top = Array.from({ length: 12 }, (_, i): P2 => { const t = i / 11, z = z0 + (-2.02 + m - z0) * t; return [z, Math.min(at(z)[4] - 0.06 - m, belt(-2.02) + 0.07 + 0.42 * Math.sqrt(1 - t ** 2.6))]; });
    return [...top, [-1.98 + m, belt(-2) + m], [z0, belt(z0) + m]];
  };
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(1.08, -1.09, (z) => belt(z) - 0.012, 0.015), GAP, 0.004); put(side, last(-1.08, 0), GAP, 0.004);
    glass.push(decal(side, k.pane(0.94, 0.03, (z) => belt(z) + 0.012, 0.045), 0.009), decal(side, k.pane(-0.06, -1.07, (z) => belt(z) + 0.012, 0.03), 0.009, 0.06, TINTED), decal(side, last(-1.105, 0.02), 0.009, 0.06, TINTED));
    // front door, sliding door with its slanted rear edge
    k.gap(side, [[1.06, 1.06], [1.08, 0.85], [0.98, 0.3]]); k.gap(side, [[-0.05, 1.1], [-0.05, 0.28]]); k.gap(side, [[-1.09, 1.12], [-1.07, 0.92], [-0.93, 0.5], [-0.84, 0.3], [0.98, 0.29]]);
    for (const [z0, z1] of [[0.95, -0.04], [-0.06, -0.93]]) lay([k.strake(s, z0, z1, 0.575, 0.635, 0.018)]);
    fittings(k, s, side, [0.97, 1.19], [], false);
    for (const z of [0.13, -0.24]) {
      put(side, round(rect(z, 0.865, 0.25, 0.092), 0.035), 0x3c474b, 0.004, 0.045);
      k.body.push(k.plain(new THREE.CapsuleGeometry(0.016, 0.17, 3, 8).rotateX(Math.PI / 2).translate(s * (k.widthAt(z, 0.865) + 0.02), 0.865, z)));
    }
    if (s > 0) { const flap = disc(-1.2, 0.925, 0.078); k.gap(side, [...flap, flap[0]], 0.003); }
    // headlamp: large reflector, amber wedge on the wing
    const lamp: P2[] = round([[0.55, 0.63], [0.76, 0.645], [0.95, 0.72], [1.04, 0.79], [1.0, 0.87], [0.8, 0.868], [0.56, 0.825]], 0.03);
    on(1, m(lamp), 0x59636b, 0.005); on(1, m(round([[0.565, 0.645], [0.76, 0.66], [0.85, 0.695], [0.85, 0.858], [0.79, 0.855], [0.575, 0.815]], 0.03)), 0x9fb2bf, 0.008);
    on(1, m(disc(0.715, 0.762, 0.078)), CHROME, 0.012); on(1, m(disc(0.715, 0.762, 0.066)), 0xe6edf1, 0.015); on(1, m(disc(0.715, 0.762, 0.024)), 0xf8fbfc, 0.018); on(1, m(disc(0.632, 0.69, 0.034)), 0xe6edf1, 0.013);
    on(1, m([[0.87, 0.705], [0.95, 0.738], [1.022, 0.795], [0.985, 0.856], [0.87, 0.858]]), AMBER, 0.011); for (const x of [0.89, 0.915, 0.94]) on(1, m([[x, 0.73], [x + 0.004, 0.73], [x + 0.004, 0.85], [x, 0.85]]), 0xb56a14, 0.014);
    cover(1, m(lamp), 0.026);
    // two of the four grille openings with honeycomb; the painted cross between them is the body itself
    const cells = (p: P2[], y0: number, y1: number, x1: (y: number) => number) => {
      on(1, m(round(p, 0.022)), GAP, 0.006);
      const rows = 5, h = (y1 - y0) / rows;
      for (let r = 0; r < rows; r++) {
        const y = y0 + r * h, e = x1(y);
        if (r) on(1, m(bar(0.09, e, y - 0.0022, y + 0.0022)), 0x3a3e41, 0.011);
        for (let x = 0.1 + (r % 2) * 0.017; x < e; x += 0.034) on(1, m(bar(x - 0.0022, x + 0.0022, y, y + h)), 0x3a3e41, 0.01);
      }
    };
    cells([[0.062, 0.735], [0.455, 0.745], [0.5, 0.855], [0.055, 0.84]], 0.746, 0.838, (y) => 0.445 + (y - 0.746) * 0.35);
    cells([[0.085, 0.59], [0.3, 0.605], [0.385, 0.69], [0.07, 0.69]], 0.6, 0.685, (y) => 0.262 + (y - 0.6) * 0.95);
    // bonnet: seams and the two creases
    trim.push(paint(k.crest([[s * 0.79, 1.3], [s * 0.785, 1.75], [s * 0.755, 2.05], [s * 0.7, 2.19], [s * 0.6, 2.28]], 0.0035), GAP)); lay([k.crest([[s * 0.6, 1.36], [s * 0.56, 1.8], [s * 0.49, 2.2]], 0.014, 0.005)]);
    on(1, m([[0.47, 0.565], [0.8, 0.6], [1.06, 0.655], [1.06, 0.661], [0.8, 0.606], [0.47, 0.571]]), GAP, 0.004);
    // tail lamp on the corner: clear above, amber glow in the red below
    const tail: P2[] = round([[0.735, 0.83], [0.95, 0.8], [1.13, 0.97], [1.16, 1.1], [0.77, 1.1]], 0.03);
    on(-1, m(tail), RED, 0.012); on(-1, m([[0.775, 1.03], [1.135, 1.03], [1.145, 1.088], [0.785, 1.088]]), 0xf0d8d4, 0.016); on(-1, m(disc(0.93, 0.955, 0.036)), AMBER, 0.017);
    for (const y of [0.89, 0.925, 0.99, 1.015]) on(-1, m([[0.77, y], [1.02, y], [1.02, y + 0.004], [0.77, y + 0.004]]), 0x7a0a0e, 0.016);
    k.gap('rear', m([[0.68, 0.67], [0.715, 0.85], [0.75, 1.12]]), 0.004, GAP, 0.005);
    // mud flaps, washers, roof gutters
    trim.push(box(0.2, 0.2, 0.014, s * 0.87, 0.26, 1.02, BLACK), box(0.03, 0.012, 0.022, s * 0.3, k.topAt(0.3, 1.42) + 0.008, 1.42, BLACK));
    trim.push(paint(k.crest([[s * 0.66, 0.3], [s * 0.69, -0.4], [s * 0.66, -1.7]], 0.006, 0.006), BLACK));
  }
  trim.push(paint(k.crest([[-0.78, 1.33], [0.78, 1.33]], 0.06, 0.006), BLACK)); for (let i = 0; i < 38; i++) { const x = -0.74 + i * 0.04; trim.push(paint(k.crest([[x, 1.3], [x, 1.375]], 0.005, 0.01), GAP)); }
  // badge: bright shield with the ram's head
  const shield = (r: number, y: number): P2[] => ([[0, -1.15], [0.62, -0.72], [0.8, 0.1], [0.78, 1], [-0.78, 1], [-0.8, 0.1], [-0.62, -0.72]] as P2[]).map(([a, b]): P2 => [a * r, y + b * r]);
  for (const [dir, y] of [[1, 0.715], [-1, 1.02]] as const) {
    on(dir, shield(0.044, y), CHROME, 0.012); on(dir, shield(0.037, y), 0x17181a, 0.015);
    on(dir, [[0, y - 0.032], [0.012, y - 0.012], [0.009, y + 0.012], [-0.009, y + 0.012], [-0.012, y - 0.012]], CHROME, 0.018);
    for (const s of [1, -1]) { const h: P2[] = [[0.006, 0.006], [0.018, 0.014], [0.026, 0], [0.02, -0.014], [0.013, -0.008]]; k.gap(dir > 0 ? 'front' : 'rear', h.map(([a, b]): P2 => [s * a, y + b]), 0.0035, CHROME, 0.019); }
  }
  // bumpers and plates
  lay(k.band(1, 0.3, 0.375, 0.03, 1.93)); on(1, round(bar(-0.36, 0.36, 0.385, 0.415), 0.012), GAP, 0.004); for (const g of numberPlate('P BM')) trim.push(g.translate(0, 0.475, H + 0.012));
  lay(k.band(-1, 0.34, 0.655, 0.03, -1.86)); lay(k.band(-1, 0.6, 0.64, 0.04, -1.88)); lay(k.lips(0.06, 0.012));
  put('rear', bar(-0.68, 0.68, 0.664, 0.672), GAP, 0.005); put('rear', round(bar(-0.32, 0.32, 0.765, 0.935), 0.02), 0x121315, 0.005, 0.045);
  trim.push(paint(new RoundedBoxGeometry(0.62, 0.035, 0.03, 2, 0.012).translate(0, 0.955, k.endAt(0, 0.955, -1) - 0.012), BLACK));
  stick(numberPlate('P BM'), -1, 0, 0.845, 0.018); stick(lettering('CARAVAN', 0.036, CHROME), -1, 0.5, 0.735, 0.012); stick(lettering('DODGE', 0.036, CHROME), -1, -0.52, 0.735, 0.012);
  put('rear', [[-0.02, 1.165], [0.02, 1.165], [-0.4, 1.215], [-0.4, 1.2]], BLACK, 0.02); put('rear', disc(0, 1.155, 0.028), BLACK, 0.02); put('rear', rect(0, 1.592, 0.4, 0.016), RED, 0.016);
  wipers(1.27, 0.7);
  k.cabin({ foot: 1.22, front: -0.12, rear: -1.0, back: -2.05, cloth: 0x6d6a64, panel: 0x4a4946, roof: 0x77746c }); filler(k, 1.34, 0.48);
  trim.push(cyl(0.028, 0.028, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.6, 0.3, -H + 0.05), cyl(0.004, 0.003, 0.75, -0.86, 1.42, 1.3, GAP, 5));
  return k.done();
}
