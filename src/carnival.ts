// Kia Carnival, fourth generation: 5155 x 1995 x 1775 mm, wheelbase 3090.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, GAP, RED, TINTED, carKit, disc, lettering, mirror, numberPlate, rect, round, type Face, type P2 } from './carkit';
import { AMBER, bar, corners, filler, fittings } from './models';
import { box, cyl, paint } from './util';

export const CARNIVAL: Shape = {
  name: 'Kia Carnival', half: 2.5775, hw: 0.9975, wheel: 0.37, axles: [-1.4475, 1.6425], glassFrom: -2.0, glassTo: 0.95, pillars: [-1.25, 0.05],
  stations: [
    [-2.5775, 0.42, 0.84, 0.68, 0.72, 0.72], [-2.535, 0.33, 0.915, 0.92, 0.98, 0.8], [-2.43, 0.29, 0.955, 1.12, 1.2, 0.81], [-2.12, 0.27, 0.982, 1.17, 1.61, 0.7],
    [-1.4, 0.26, 0.9975, 1.14, 1.71, 0.735], [-0.4, 0.25, 0.9975, 1.115, 1.745, 0.745], [0.45, 0.25, 0.9975, 1.095, 1.69, 0.73], [1.4, 0.25, 0.9975, 1.075, 1.15, 0.85],
    [1.8, 0.26, 0.988, 1.05, 1.12, 0.85], [2.2, 0.27, 0.96, 1.0, 1.07, 0.83], [2.43, 0.29, 0.925, 0.92, 0.985, 0.8], [2.535, 0.33, 0.88, 0.81, 0.86, 0.76], [2.5775, 0.42, 0.8, 0.69, 0.73, 0.69]],
};
const SATIN = 0xb4b9bd;
export function carnivalGeo() {
  const k = carKit(CARNIVAL, { front: 0.36, rear: 0.4, sill: 0.33 }, 1.2), { put, glass, decal, trim, at, H } = k, { on, cover, stick, lay, wipers, rails } = corners(k);
  put('front', round([[-0.8, 1.17], [0.8, 1.17], [0.655, 1.64], [-0.655, 1.64]], 0.06), GAP, 0.004);
  glass.push(decal('front', round([[-0.77, 1.19], [0.77, 1.19], [0.63, 1.62], [-0.63, 1.62]], 0.06), 0.009));
  put('rear', round([[-0.76, 1.19], [0.76, 1.19], [0.63, 1.57], [-0.63, 1.57]], 0.05), GAP, 0.004);
  glass.push(decal('rear', round([[-0.735, 1.21], [0.735, 1.21], [0.61, 1.55], [-0.61, 1.55]], 0.05), 0.009, 0.06, TINTED));
  const belt = (z: number) => 1.105 - z * 0.022;
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p)), top = (z: number) => at(z)[4] - 0.05;
    put(side, k.pane(1.3, -2.06, (z) => belt(z) - 0.012, 0.015), GAP, 0.004);
    // dark glass wraps towards the tailgate behind the bright panel, which leans forward
    glass.push(decal(side, k.pane(1.02, 0.1, (z) => belt(z) + 0.01, 0.04), 0.009), decal(side, k.pane(0.0, -1.02, (z) => belt(z) + 0.01, 0.04), 0.009, 0.06, TINTED), decal(side, k.pane(-1.5, -2.0, (z) => belt(z) + 0.01, 0.045), 0.009, 0.06, TINTED));
    { const lo = belt(-1.25) + 0.002, hi = top(-1.3) - 0.03, p = (t: number, y: number): P2 => { const q = (y - lo) / (hi - lo); return [-1.09 - t * 0.35 - q * 0.06, y]; };
      put(side, [p(0, lo), p(1, lo), p(1, hi), p(0, hi)], SATIN, 0.012);
      // diamonds pressed into the panel
      for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { const y = lo + ((i + 0.5) / 9) * (hi - lo), c = p((j + 0.5 + (i % 2) * 0.25 - 0.12) / 6, y), w = 0.024, h = 0.02; put(side, [[c[0] - w, y], [c[0], y - h], [c[0] + w, y], [c[0], y + h]], j % 2 ? 0x7f8487 : CHROME, 0.016, 0.3); } }
    // bright line under the windows, up the end and along the roof
    k.gap(side, Array.from({ length: 14 }, (_, i): P2 => { const z = 1.28 - i * 0.256; return [z, belt(z) - 0.018]; }), 0.008, CHROME, 0.011);
    k.gap(side, Array.from({ length: 12 }, (_, i): P2 => { const z = 0.72 - i * 0.245; return [z, top(z) - 0.012]; }), 0.005, CHROME, 0.009);
    // front door, sliding door, its rail under the last window
    k.gap(side, [[1.18, 1.07], [1.2, 0.86], [1.12, 0.36]]); k.gap(side, [[0.05, 1.1], [0.05, 0.36]]); k.gap(side, [[-1.12, 1.12], [-1.1, 0.94], [-1.0, 0.72], [-0.92, 0.36], [1.12, 0.355]]);
    k.gap(side, [[-1.12, 0.985], [-2.2, 1.01]], 0.007, GAP, 0.006);
    // crease through the handles, a bright strip on the black sill
    lay([k.strake(s, 1.17, -1.09, 0.905, 0.922, 0.006)]); lay([k.strake(s, 1.17, -0.94, 0.27, 0.35, 0.02)], BLACK); lay([k.strake(s, 1.15, -0.92, 0.355, 0.378, 0.02)], CHROME);
    fittings(k, s, side, [1.02, 1.19], [], true);
    trim.push(box(0.14, 0.014, 0.012, s * (k.widthAt(1.02, 1.13) + 0.13), 1.2, 1.068, AMBER));
    for (const z of [0.22, -0.14]) { put(side, round(rect(z, 0.975, 0.22, 0.062), 0.025), GAP, 0.005); trim.push(paint(new RoundedBoxGeometry(0.02, 0.028, 0.2, 2, 0.009).translate(s * (k.widthAt(z, 0.975) + 0.024), 0.975, z), CHROME)); }
    if (s > 0) { const p: P2[] = round(rect(-1.98, 0.86, 0.17, 0.16), 0.03); k.gap(side, [...p, p[0]], 0.003); }
    // narrow headlamp running on from the grille: three square lenses over a broken line of light
    const lamp: P2[] = round([[0.56, 0.79], [0.94, 0.8], [1.2, 0.87], [1.17, 0.925], [0.94, 0.918], [0.56, 0.898]], 0.018);
    on(1, m(lamp), 0x15181b, 0.006); for (const x of [0.63, 0.73, 0.83]) { on(1, m(round(rect(x, 0.862, 0.075, 0.046), 0.01)), 0x59636b, 0.01); on(1, m(round(rect(x, 0.862, 0.06, 0.033), 0.008)), 0x9fb2bf, 0.013); on(1, m(round(rect(x, 0.862, 0.03, 0.017), 0.004)), 0xf8fbfc, 0.016); }
    on(1, m([[0.58, 0.802], [0.88, 0.808], [0.9, 0.88], [1.14, 0.904], [1.14, 0.916], [0.887, 0.893], [0.868, 0.82], [0.58, 0.815]]), 0xe6edf1, 0.013); on(1, m([[0.93, 0.822], [1.1, 0.865], [1.12, 0.888], [0.94, 0.866]]), AMBER, 0.011); cover(1, m(lamp), 0.026);
    // side openings of the bumper
    on(1, m(round([[0.72, 0.44], [1.02, 0.46], [1.04, 0.66], [0.98, 0.7], [0.86, 0.6]], 0.02)), BLACK, 0.008); on(1, m([[0.76, 0.455], [1.0, 0.472], [1.0, 0.484], [0.765, 0.467]]), CHROME, 0.014); on(1, m(round(rect(0.92, 0.545, 0.12, 0.034), 0.01)), 0xe6edf1, 0.014);
    // tail lamps bent downwards at the ends of the bar of light
    on(-1, m(round([[0.42, 1.045], [0.98, 1.03], [1.2, 1.05], [1.2, 1.118], [0.98, 1.108], [0.42, 1.09]], 0.012)), RED, 0.014); on(-1, m(round([[0.86, 0.87], [1.0, 0.86], [1.12, 1.035], [0.98, 1.04]], 0.014)), RED, 0.013);
    on(-1, m([[0.44, 1.06], [0.98, 1.055], [1.17, 1.075], [1.17, 1.085], [0.98, 1.067], [0.44, 1.072]]), 0xf0d8d4, 0.018); on(-1, m([[0.9, 0.885], [0.985, 0.878], [1.03, 0.945], [0.935, 0.95]]), 0x7a0a0e, 0.017);
    k.gap('rear', m([[0.76, 0.6], [0.8, 0.87], [0.8, 1.17]]), 0.004, GAP, 0.005);
    on(-1, m(round(rect(0.78, 0.5, 0.26, 0.035), 0.01)), RED, 0.034);
    // bonnet: seams and two ridges
    trim.push(paint(k.crest([[s * 0.82, 1.42], [s * 0.82, 1.9], [s * 0.78, 2.25], [s * 0.66, 2.42]], 0.0035), GAP), box(0.03, 0.012, 0.022, s * 0.3, k.topAt(0.3, 1.52) + 0.008, 1.52, BLACK));
    lay([k.crest([[s * 0.56, 1.46], [s * 0.53, 1.95], [s * 0.47, 2.36]], 0.014, 0.006)]);
  }
  // grille: a broad black mouth with rows of bright diamonds, larger towards the edges
  put('front', round([[-0.53, 0.55], [0.53, 0.55], [0.575, 0.9], [-0.575, 0.9]], 0.03), CHROME, 0.008); put('front', round([[-0.515, 0.562], [0.515, 0.562], [0.56, 0.888], [-0.56, 0.888]], 0.025), GAP, 0.012);
  for (let r = 0; r < 7; r++) for (let i = -9; i <= 9; i++) {
    const y = 0.59 + r * 0.046, x = (i + (r % 2) * 0.5) * 0.058, w = 0.011 + Math.abs(x) * 0.018, h = 0.007 + Math.abs(x) * 0.012;
    if (Math.abs(x) < 0.505 + (y - 0.56) * 0.13) put('front', [[x - w * 1.6, y], [x, y - h * 1.4], [x + w * 1.6, y], [x, y + h * 1.4]], CHROME, 0.02, 0.3);
  }
  // both lamp bars meet the badge: on the bonnet edge in front, on the tailgate behind
  stick(lettering('KIA', 0.062, CHROME), 1, 0, 0.945, 0.012); stick(lettering('KIA', 0.06, CHROME), -1, 0, 0.965, 0.014);
  on(-1, bar(-0.44, 0.44, 1.047, 1.088), RED, 0.014); on(-1, bar(-0.44, 0.44, 1.061, 1.071), 0xf0d8d4, 0.018);
  // bumpers: lower opening, satin skid plates
  on(1, round([[-0.62, 0.395], [0.62, 0.395], [0.56, 0.485], [-0.56, 0.485]], 0.02), GAP, 0.006); for (const y of [0.42, 0.44, 0.46]) on(1, bar(-0.57, 0.57, y - 0.003, y + 0.003), 0x33383d, 0.01);
  lay(k.band(1, 0.27, 0.365, 0.026, 2.12), BLACK); on(1, round([[-0.52, 0.29], [0.52, 0.29], [0.58, 0.352], [-0.58, 0.352]], 0.015), SATIN, 0.032);
  for (const g of numberPlate('O PH')) trim.push(g.translate(0, 0.48, H + 0.024));
  lay(k.band(-1, 0.3, 0.41, 0.03, -1.93), BLACK); on(-1, round([[-0.55, 0.32], [0.55, 0.32], [0.62, 0.39], [-0.62, 0.39]], 0.015), SATIN, 0.036);
  put('rear', bar(-0.75, 0.75, 0.598, 0.606), GAP, 0.005); put('rear', round(bar(-0.36, 0.36, 0.7, 0.86), 0.02), 0x121315, 0.005, 0.045); stick(numberPlate('O PH'), -1, 0, 0.775, 0.018);
  stick(lettering('CARNIVAL', 0.036, CHROME), -1, 0.52, 0.66, 0.012);
  lay(k.lips(0.035, 0.008)); wipers(1.4, 0.72);
  // spoiler with its lamp, wiper, aerial fin, low rails
  const y = at(-2.14)[4] + 0.02; lay([new RoundedBoxGeometry(1.24, 0.03, 0.2, 2, 0.013).translate(0, y, -2.17)]); trim.push(box(0.4, 0.014, 0.01, 0, y, -2.272, RED));
  put('rear', [[-0.02, 1.225], [0.02, 1.225], [-0.42, 1.262], [-0.42, 1.248]], BLACK, 0.02); put('rear', disc(0, 1.215, 0.026), BLACK, 0.02);
  lay([new RoundedBoxGeometry(0.045, 0.05, 0.16, 2, 0.02).translate(0, at(-1.8)[4] + 0.045, -1.8)]);
  rails(0.68, [-1.95, -1.82, -1.1, -0.2, 0.3, 0.42], SATIN, 0.015, 0.04);
  k.cabin({ foot: 1.36, front: 0.0, rear: -0.95, back: -2.25, cloth: 0x3a3634, panel: 0x26282b, roof: 0x77746c }); filler(k, 1.34, 0.5);
  trim.push(cyl(0.028, 0.028, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.6, 0.3, -H + 0.05));
  return k.done();
}
