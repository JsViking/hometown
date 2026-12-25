// Four cars from the yard, built like the X-Trail: published dimensions, photographs used as reference only.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, COVER, GAP, RED, carKit, disc, lettering, mirror, numberPlate, rect, round, type Face, type P2 } from './carkit';
import { box, cyl, paint } from './util';

export const AMBER = 0xd98420;
type Kit = ReturnType<typeof carKit>;
export const bar = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Mirrors and handles, alike on all of them. */
export function fittings(k: Kit, s: number, side: Face, mirrorAt: P2, handles: P2[], painted: boolean) {
  const [mz, my] = mirrorAt, w = k.widthAt(mz, my - 0.06), x = s * (w + 0.12);
  const cap = new RoundedBoxGeometry(0.2, 0.13, 0.1, 2, 0.035).translate(x, my, mz);
  if (painted) k.body.push(k.plain(cap)); else k.trim.push(paint(cap, BLACK));
  k.trim.push(box(0.16, 0.095, 0.008, x, my, mz - 0.052, 0x9fb2bf), box(0.1, 0.04, 0.05, s * (w + 0.02), my - 0.05, mz + 0.01, BLACK));
  for (const [z, y] of handles) {
    k.put(side, round(rect(z, y, 0.19, 0.05), 0.02), GAP, 0.004);
    const bar = new THREE.CapsuleGeometry(0.013, 0.13, 2, 6).rotateX(Math.PI / 2).translate(s * (k.widthAt(z, y) + 0.02), y, z);
    if (painted) k.body.push(k.plain(bar)); else k.trim.push(paint(bar, BLACK));
  }
}
export const filler = (k: Kit, w: number, y: number) => k.trim.push(box(w, 0.44, k.H * 2 - 0.5, 0, y, 0, GAP));

// ---------------------------------------------------------------- Kia Sorento II: 4685 x 1885 x 1710 mm, wheelbase 2700
export const SORENTO: Shape = {
  name: 'Kia Sorento', half: 2.3425, hw: 0.9425, wheel: 0.368, axles: [-1.3, 1.4], glassFrom: -1.75, glassTo: 0.75, pillars: [-1.06, -0.29],
  stations: [
    [-2.3425, 0.42, 0.78, 0.66, 0.7, 0.68], [-2.3, 0.32, 0.87, 0.86, 0.92, 0.78], [-2.2, 0.28, 0.915, 1.08, 1.14, 0.8], [-1.85, 0.26, 0.935, 1.18, 1.59, 0.66],
    [-1.1, 0.24, 0.9425, 1.15, 1.665, 0.68], [-0.3, 0.23, 0.9425, 1.13, 1.68, 0.68], [0.25, 0.23, 0.9425, 1.11, 1.61, 0.66], [1.12, 0.23, 0.9425, 1.09, 1.17, 0.8],
    [1.6, 0.24, 0.935, 1.06, 1.13, 0.8], [2.05, 0.25, 0.905, 0.985, 1.05, 0.78], [2.22, 0.27, 0.87, 0.89, 0.95, 0.75], [2.305, 0.32, 0.825, 0.8, 0.855, 0.71], [2.3425, 0.42, 0.74, 0.665, 0.705, 0.63]],
};
export function sorentoGeo() {
  const k = carKit(SORENTO, { front: 0.42, rear: 0.62, sill: 0.4 }, 1.3), { put, glass, decal, trim, at, H } = k, { on, cover, stick, lay, wipers, rails } = corners(k);
  put('front', round([[-0.75, 1.2], [0.75, 1.2], [0.61, 1.575], [-0.61, 1.575]], 0.05), GAP, 0.004);
  glass.push(decal('front', round([[-0.72, 1.215], [0.72, 1.215], [0.59, 1.56], [-0.59, 1.56]], 0.05), 0.009));
  put('rear', round([[-0.7, 1.18], [0.7, 1.18], [0.6, 1.555], [-0.6, 1.555]], 0.07), GAP, 0.004);
  glass.push(decal('rear', round([[-0.67, 1.2], [0.67, 1.2], [0.58, 1.54], [-0.58, 1.54]], 0.07), 0.008));
  const belt = (z: number) => 1.135 - z * 0.035 + (z < -1.2 ? (-1.2 - z) * 0.16 : 0);
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.98, -1.86, (z) => belt(z) - 0.015, 0.02), GAP, 0.004);
    glass.push(decal(side, k.pane(0.9, -0.25, belt, 0.04), 0.009), decal(side, k.pane(-0.34, -1.02, belt, 0.04), 0.009), decal(side, k.pane(-1.1, -1.8, belt, 0.04), 0.009));
    k.gap(side, Array.from({ length: 10 }, (_, i): P2 => { const z = 0.93 - i * 0.29; return [z, belt(z) - 0.022]; }), 0.006, CHROME, 0.008);
    k.gap(side, [[0.95, 1.07], [0.99, 0.9], [0.97, 0.42]]); k.gap(side, [[-0.295, 1.13], [-0.31, 0.42]]); k.gap(side, [[-1.06, 1.15], [-1.08, 0.95], [-0.88, 0.66], [-0.82, 0.42]]);
    // black sills run into the black arches; a crease rises along the doors above them
    lay([k.strake(s, 0.95, -0.83, 0.4, 0.5, 0.016)], BLACK); for (const z of [-0.31]) k.gap(side, [[z, 0.4], [z, 0.5]], 0.004, GAP, 0.018);
    lay([k.strake(s, 0.965, -0.86, 0.26, 0.39, 0.02)], BLACK); lay([k.strake(s, 0.93, -0.84, 0.575, 0.6, 0.006)]);
    fittings(k, s, side, [0.78, 1.2], [], true);
    trim.push(box(0.13, 0.018, 0.012, s * (k.widthAt(0.78, 1.14) + 0.13), 1.205, 0.828, 0xf0d8d4));
    for (const [z, y] of [[-0.14, 0.98], [-0.9, 1.0]]) {
      put(side, round(rect(z, y, 0.2, 0.06), 0.025), GAP, 0.005);
      trim.push(paint(new THREE.CapsuleGeometry(0.015, 0.16, 3, 8).rotateX(Math.PI / 2).translate(s * (k.widthAt(z, y) + 0.024), y, z), CHROME));
    }
    if (s > 0) { const flap = disc(-1.69, 0.93, 0.08); k.gap(side, [...flap, flap[0]], 0.003); }
    // headlamp swept back onto the wing: dark bowl, two lenses, long amber corner, clear cover
    const lamp: P2[] = round([[0.485, 0.755], [0.74, 0.765], [0.94, 0.835], [1.17, 0.95], [1.04, 0.968], [0.76, 0.93], [0.5, 0.865]], 0.02);
    on(1, m(lamp), 0x202428, 0.005);
    for (const [x, y, r] of [[0.605, 0.82, 0.04], [0.745, 0.848, 0.052]]) { on(1, m(disc(x, y, r * 1.12)), 0x59636b, 0.008); on(1, m(disc(x, y, r)), CHROME, 0.011); on(1, m(disc(x, y, r * 0.8)), 0x9fb2bf, 0.014); on(1, m(disc(x, y, r * 0.48)), 0xe6edf1, 0.017); on(1, m(disc(x, y, r * 0.2)), 0xf8fbfc, 0.02); }
    on(1, m([[0.825, 0.825], [0.93, 0.858], [1.1, 0.944], [1.03, 0.952], [0.83, 0.92]]), AMBER, 0.01);
    for (const x of [0.86, 0.9, 0.94, 0.98]) on(1, m([[x, 0.845 + (x - 0.86) * 0.45], [x + 0.004, 0.845 + (x - 0.86) * 0.45], [x + 0.004, 0.915 + (x - 0.86) * 0.17], [x, 0.915 + (x - 0.86) * 0.17]]), 0xb56a14, 0.013);
    cover(1, m(lamp), 0.026);
    // deep black pocket with the fog lamp
    on(1, m(round([[0.58, 0.47], [0.95, 0.455], [0.97, 0.58], [0.86, 0.635], [0.7, 0.605]], 0.03)), BLACK, 0.016); on(1, m(round([[0.625, 0.485], [0.925, 0.475], [0.935, 0.565], [0.85, 0.605], [0.72, 0.58]], 0.03)), GAP, 0.02);
    for (const y of [0.505, 0.53, 0.555]) on(1, m(bar(0.68, 0.925, y - 0.002, y + 0.002)), 0x33383d, 0.023);
    { const { p, n } = k.around(1, s * 0.77, 0.54), yaw = Math.atan2(n[0], n[2]); for (const [r, d, c] of [[0.056, 0.036, 0x7f8487], [0.047, 0.04, 0x59636b], [0.036, 0.043, 0x9fb2bf], [0.014, 0.046, 0xf8fbfc]]) trim.push(cyl(r, r, 0.05, 0, 0, 0, c, 20).rotateX(Math.PI / 2).translate(0, 0, d - 0.025).rotateY(yaw).translate(p[0], 0.54, p[2])); }
    // tail lamp in two halves, clear strip along the foot
    const tail: P2[] = round([[0.485, 0.885], [1.03, 0.85], [1.0, 1.085], [0.76, 1.095], [0.545, 1.06]], 0.02);
    on(-1, m(tail), RED, 0.012); on(-1, m([[0.55, 0.89], [1.015, 0.86], [1.008, 0.915], [0.565, 0.935]]), 0xf0d8d4, 0.016);
    for (const y of [0.955, 0.985, 1.015, 1.045]) on(-1, m([[0.55, y], [1.0, y - 0.012], [1.0, y - 0.007], [0.55, y + 0.005]]), 0x7a0a0e, 0.017);
    on(-1, m([[0.7, 0.865], [0.707, 0.865], [0.742, 1.1], [0.735, 1.1]]), GAP, 0.02);
    k.gap('rear', m([[0.6, 0.64], [0.69, 0.87]]), 0.004, GAP, 0.005); k.gap('rear', m([[0.735, 1.095], [0.72, 1.17]]), 0.004, GAP, 0.005);
    // bonnet: seams and the two ridges
    trim.push(paint(k.crest([[s * 0.76, 1.2], [s * 0.77, 1.6], [s * 0.73, 2.0], [s * 0.6, 2.18]], 0.0035), GAP), box(0.03, 0.012, 0.022, s * 0.3, k.topAt(0.3, 1.32) + 0.008, 1.32, BLACK));
    lay([k.crest([[s * 0.52, 1.25], [s * 0.5, 1.7], [s * 0.43, 2.1]], 0.012, 0.005)]);
    on(-1, m(round(rect(0.66, 0.565, 0.24, 0.04), 0.012)), RED, 0.05);
  }
  // the "tiger nose" grille: pinched in the middle, bright rim, honeycomb
  const nose = (o: number): P2[] => [[-0.385 - o, 0.735 - o], [-0.13, 0.735 - o], [-0.1, 0.752 - o], [0.1, 0.752 - o], [0.13, 0.735 - o], [0.385 + o, 0.735 - o], [0.445 + o, 0.905 + o], [0.15, 0.898 + o], [0.11, 0.882 + o], [-0.11, 0.882 + o], [-0.15, 0.898 + o], [-0.445 - o, 0.905 + o]];
  const half = (p: P2[], s: number) => { const q = p.filter(([x]) => x * s > 0), top = Math.max(...q.filter(([x]) => Math.abs(x) < 0.12).map(([, y]) => y)), low = Math.min(...q.filter(([x]) => Math.abs(x) < 0.12).map(([, y]) => y)); return [...q, [0, s > 0 ? top : low], [0, s > 0 ? low : top]] as P2[]; };
  for (const s of [1, -1]) {
    const rot = (p: P2[]) => { const c: P2 = [s * 0.22, 0.82]; return [...p].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); };
    on(1, rot(half(nose(0.018), s)), CHROME, 0.008); on(1, rot(half(nose(0), s)), GAP, 0.013);
  }
  [0.752, 0.781, 0.81, 0.839, 0.868].forEach((y, r) => {
    const w = 0.375 + (y - 0.735) * 0.33;
    lay([k.strakeFront(-w, w, y - 0.0035, y + 0.0035, 0.02)], 0x33383d);
    if (r < 4) for (let x = -w + 0.02 + (r % 2) * 0.022; x < w; x += 0.044) on(1, bar(x - 0.003, x + 0.003, y, y + 0.029), 0x33383d, 0.018);
  });
  const oval = (r: number, y: number): P2[] => disc(0, 0, r).map(([x, q]): P2 => [x, y + q * 0.5]);
  for (const [dir, y] of [[1, 0.822], [-1, 1.115]]) { on(dir, oval(0.088, y), CHROME, 0.026); on(dir, oval(0.08, y), 0x17181a, 0.03); stick(lettering('KIA', 0.042, CHROME), dir, 0, y, dir > 0 ? 0.044 : 0.04); }
  // bumpers: slit under the painted bar, black lower part, chin
  on(1, round([[-0.5, 0.565], [0.5, 0.565], [0.42, 0.625], [-0.42, 0.625]], 0.015), GAP, 0.006);
  lay(k.band(1, 0.27, 0.45, 0.026, 1.85), BLACK); on(1, round([[-0.5, 0.31], [0.5, 0.31], [0.46, 0.37], [-0.46, 0.37]], 0.02), GAP, 0.03);
  for (const g of numberPlate('K CA')) trim.push(g.translate(0, 0.47, H + 0.034));
  lay(k.band(-1, 0.32, 0.625, 0.035, -1.75), BLACK); on(-1, round([[-0.58, 0.43], [0.58, 0.43], [0.62, 0.51], [-0.62, 0.51]], 0.02), GAP, 0.041);
  for (const y of [0.45, 0.47, 0.49]) on(-1, bar(-0.57, 0.57, y - 0.002, y + 0.002), 0x33383d, 0.044);
  lay(k.lips(0.055, 0.016), BLACK);
  // tailgate: bright bar over the plate, name, wiper, brake light in the spoiler
  put('rear', bar(-0.6, 0.6, 0.636, 0.643), GAP, 0.005); put('rear', round(bar(-0.3, 0.3, 0.84, 0.995), 0.02), 0x121315, 0.005, 0.045);
  for (const g of [new RoundedBoxGeometry(0.86, 0.045, 0.03, 2, 0.012)]) trim.push(paint(g.translate(0, 1.025, k.endAt(0, 1.025, -1) - 0.012), CHROME));
  stick(numberPlate('K CA'), -1, 0, 0.915, 0.018); stick(lettering('SORENTO', 0.036, CHROME), -1, 0.5, 0.8, 0.012);
  put('rear', [[-0.02, 1.215], [0.02, 1.215], [-0.4, 1.25], [-0.4, 1.237]], BLACK, 0.02); put('rear', disc(0, 1.205, 0.026), BLACK, 0.02);
  const spoiler = at(-1.87)[4] + 0.012;
  lay([new RoundedBoxGeometry(1.14, 0.03, 0.17, 2, 0.013).translate(0, spoiler, -1.9)]); trim.push(box(0.34, 0.016, 0.01, 0, spoiler, -1.986, RED));
  rails(0.62, [-1.8, -1.68, -1.1, -0.4, 0.15, 0.28], CHROME, 0.018, 0.055); wipers(1.14, 0.66);
  k.cabin({ foot: 1.08, front: -0.36, rear: -1.25, back: -2.0, cloth: 0x34373a, panel: 0x26282b, roof: 0x5f5e5a }); filler(k, 1.26, 0.5);
  trim.push(cyl(0.03, 0.03, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.55, 0.33, -H + 0.05), cyl(0.004, 0.002, 0.3, 0, 0, 0, GAP, 5).rotateX(-0.9).translate(0, at(-1.65)[4] + 0.11, -1.75));
  return k.done();
}

// ---------------------------------------------------------------- Honda Jazz (AA) 1983: 3380 x 1570 x 1470 mm, wheelbase 2220
export const JAZZ: Shape = {
  name: 'Honda Jazz', half: 1.69, hw: 0.785, wheel: 0.272, axles: [-1.164, 1.056], glassFrom: -1.25, glassTo: 0.55, pillars: [-0.28],
  stations: [
    [-1.69, 0.36, 0.7, 0.48, 0.52, 0.64], [-1.63, 0.26, 0.75, 0.66, 0.7, 0.68], [-1.57, 0.23, 0.768, 0.88, 0.93, 0.69], [-1.27, 0.21, 0.78, 0.91, 1.37, 0.62],
    [-0.9, 0.2, 0.785, 0.905, 1.42, 0.63], [-0.2, 0.19, 0.785, 0.895, 1.425, 0.63], [0.12, 0.19, 0.785, 0.89, 1.385, 0.62], [0.82, 0.19, 0.782, 0.87, 0.94, 0.7],
    [1.2, 0.2, 0.778, 0.82, 0.885, 0.7], [1.5, 0.22, 0.77, 0.755, 0.81, 0.7], [1.6, 0.24, 0.76, 0.69, 0.745, 0.7], [1.645, 0.27, 0.745, 0.5, 0.55, 0.69], [1.69, 0.36, 0.7, 0.45, 0.48, 0.65]],
};
export function jazzGeo() {
  const k = carKit(JAZZ, { front: 0.47, rear: 0.53, sill: 0 }, 1.3), { put, glass, decal, trim, at, H } = k, { on, stick, lay, wipers } = corners(k), STRIPE = 0xc0281e;
  /** Round part facing forwards. */
  const dial = (x: number, y: number, z: number, r0: number, r1: number, d: number, c: number) => trim.push(cyl(r1, r0, d, 0, 0, 0, c, 28).rotateX(Math.PI / 2).translate(x, y, z - d / 2));
  put('front', round([[-0.63, 0.968], [0.63, 0.968], [0.55, 1.35], [-0.55, 1.35]], 0.04), GAP, 0.004, 0.04);
  glass.push(decal('front', round([[-0.6, 1.005], [0.6, 1.005], [0.525, 1.33], [-0.525, 1.33]], 0.04), 0.014, 0.04));
  put('rear', round([[-0.655, 0.94], [0.655, 0.94], [0.58, 1.335], [-0.58, 1.335]], 0.05), GAP, 0.004);
  glass.push(decal('rear', round([[-0.625, 0.96], [0.625, 0.96], [0.555, 1.315], [-0.555, 1.315]], 0.05), 0.009));
  const lampZ = k.endAt(0.575, 0.57, 1) - 0.012;
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.76, -1.3, 0.9, 0.015), GAP, 0.004);
    glass.push(decal(side, k.pane(0.68, -0.24, 0.925, 0.04), 0.009), decal(side, k.pane(-0.32, -1.24, 0.925, 0.04), 0.009));
    put(side, bar(0.4, 0.418, 0.925, at(0.41)[4] - 0.09), GAP, 0.014); // post of the quarter light
    for (const z of [-1.215, -1.195, -1.175]) k.gap(side, [[z, 0.95], [z + 0.02, 1.2]], 0.004, 0x33383d, 0.013); // air outlet behind the side window
    k.gap(side, [[0.7, 0.88], [0.7, 0.24]]); k.gap(side, [[-0.28, 0.9], [-0.29, 0.24]]);
    lay([k.strake(s, 0.71, -0.275, 0.48, 0.55, 0.014)], BLACK); lay([k.strake(s, -0.295, -0.82, 0.48, 0.55, 0.014)], BLACK);
    for (let i = 0; i < 5; i++) k.gap(side, [[-0.52, 0.49 + i * 0.0125], [-0.76, 0.49 + i * 0.0125]], 0.002, 0x3a3e41, 0.017);
    lay([k.strake(s, 0.71, -0.82, 0.215, 0.255, 0.008)]);
    fittings(k, s, side, [0.56, 0.99], [], false);
    // upright grip in a black cup with the lock below
    put(side, round(rect(-0.2, 0.79, 0.075, 0.095), 0.02), BLACK, 0.007, 0.045); put(side, round(rect(-0.2, 0.785, 0.05, 0.06), 0.012), GAP, 0.01, 0.045); trim.push(box(0.014, 0.022, 0.06, s * (k.widthAt(-0.2, 0.81) + 0.014), 0.815, -0.2, BLACK)); put(side, disc(-0.2, 0.715, 0.012), CHROME, 0.008, 0.045);
    put(side, round(rect(0.9, 0.665, 0.05, 0.034), 0.012), AMBER, 0.01, 0.045);
    if (s > 0) k.gap(side, [[-1.0, 0.7], [-1.0, 0.83], [-0.88, 0.83], [-0.88, 0.7], [-1.0, 0.7]], 0.003);
    // round headlamp standing out in a black pod
    const x = s * 0.575, y = 0.64;
    dial(x, y, lampZ, 0.142, 0.118, 0.16, BLACK); dial(x, y, lampZ + 0.004, 0.107, 0.107, 0.01, CHROME); dial(x, y, lampZ + 0.007, 0.098, 0.098, 0.01, 0x59636b); dial(x, y, lampZ + 0.0085, 0.085, 0.085, 0.01, 0x9fb2bf); dial(x, y, lampZ + 0.01, 0.045, 0.045, 0.01, 0xe6edf1); dial(x, y, lampZ + 0.013, 0.02, 0.02, 0.01, 0xf8fbfc);
    for (const q of [-0.06, -0.03, 0, 0.03, 0.06]) trim.push(box(0.0025, 2 * Math.sqrt(0.09 ** 2 - q * q), 0.003, x + q, y, lampZ + 0.012, 0xb7c1c8));
    glass.push(paint(new THREE.SphereGeometry(0.2, 20, 6, 0, Math.PI * 2, 0, 0.55).rotateX(Math.PI / 2).translate(x, y, lampZ - 0.162), COVER));
    on(1, m(round(rect(0.5, 0.43, 0.17, 0.06), 0.01)), GAP, 0.052); on(1, m(round(rect(0.5, 0.43, 0.155, 0.046), 0.008)), AMBER, 0.056);
    // upright tail lamp round the corner: amber, red, white
    on(-1, m(round([[0.575, 0.6], [0.815, 0.6], [0.79, 0.885], [0.565, 0.885]], 0.015)), 0x17181a, 0.012);
    on(-1, m([[0.588, 0.8], [0.785, 0.8], [0.778, 0.872], [0.585, 0.872]]), AMBER, 0.017); on(-1, m([[0.59, 0.675], [0.795, 0.675], [0.786, 0.793], [0.588, 0.793]]), RED, 0.017); on(-1, m([[0.592, 0.612], [0.8, 0.612], [0.796, 0.668], [0.59, 0.668]]), 0xf0d8d4, 0.017);
    for (const q of [0.705, 0.735, 0.765]) on(-1, m([[0.592, q], [0.79, q], [0.79, q + 0.004], [0.592, q + 0.004]]), 0x7a0a0e, 0.02);
    on(-1, m(round(rect(0.49, 0.45, 0.17, 0.05), 0.01)), RED, 0.056);
    // mud flaps, seams of the bonnet, roof gutters
    trim.push(box(0.2, 0.2, 0.012, s * 0.665, 0.2, -1.51, BLACK));
    for (const g of lettering('HONDA', 0.026, 0xd5dbdf)) trim.push(g.rotateY(Math.PI).translate(s * 0.665, 0.15, -1.518));
    trim.push(paint(k.crest([[s * 0.635, 0.88], [s * 0.64, 1.2], [s * 0.635, 1.56]], 0.0035), GAP), paint(k.crest([[s * 0.592, 0.0], [s * 0.6, -0.5], [s * 0.592, -1.18]], 0.006, 0.007), BLACK));
  }
  // painted panel with two slots, the badge beside them
  for (const [y0, y1] of [[0.592, 0.632], [0.648, 0.688]]) {
    put('front', round(bar(-0.41, 0.23, y0, y1), 0.008), GAP, 0.007, 0.045);
    for (let x = -0.4; x < 0.225; x += 0.02) put('front', bar(x - 0.002, x + 0.002, y0 + 0.004, y1 - 0.004), 0x33383d, 0.01, 0.09);
    put('front', bar(-0.405, 0.225, (y0 + y1) / 2 - 0.002, (y0 + y1) / 2 + 0.002), 0x33383d, 0.011, 0.09);
  }
  const honda = (dir: number, x: number, y: number, r: number) => {
    const f: Face = dir > 0 ? 'front' : 'rear', b = (p: P2[]) => put(f, p.map(([u, v]): P2 => [x + u * r, y + v * r]), 0xe6edf1, 0.021, 0.09);
    put(f, round(([[-0.85, -1], [0.85, -1], [1.1, 1], [-1.1, 1]] as P2[]).map(([u, v]): P2 => [x + u * r, y + v * r]), 0.008), CHROME, 0.009, 0.09); put(f, round(([[-0.7, -0.84], [0.7, -0.84], [0.92, 0.84], [-0.92, 0.84]] as P2[]).map(([u, v]): P2 => [x + u * r, y + v * r]), 0.006), 0x33383d, 0.012, 0.09);
    for (const q of [1, -1]) b([[q * 0.28, -0.7], [q * 0.52, -0.7], [q * 0.74, 0.7], [q * 0.46, 0.7]]);
    b([[-0.4, -0.12], [0.4, -0.12], [0.44, 0.14], [-0.44, 0.14]]);
  };
  honda(1, 0.335, 0.64, 0.036); honda(-1, 0, 0.892, 0.028);
  // thick bumpers of black plastic with a red line, wrapped to the arches
  lay(k.band(1, 0.25, 0.535, 0.048, 1.4), BLACK); lay(k.band(1, 0.488, 0.5, 0.054, 1.42), STRIPE); on(1, round(bar(-0.36, 0.36, 0.3, 0.335), 0.01), GAP, 0.052);
  lay(k.band(-1, 0.28, 0.585, 0.048, -1.5), BLACK); lay(k.band(-1, 0.54, 0.552, 0.054, -1.52), STRIPE);
  for (const g of numberPlate('H OH')) trim.push(g.translate(0, 0.405, k.endAt(0, 0.405, 1) + 0.062));
  // tailgate: plate, black handle, names, wiper
  stick(numberPlate('H OH'), -1, 0, 0.73, 0.022);
  trim.push(paint(new RoundedBoxGeometry(0.2, 0.034, 0.03, 2, 0.01).translate(0, 0.825, k.endAt(0, 0.825, -1) - 0.012), BLACK));
  put('rear', bar(-0.55, 0.55, 0.592, 0.599), GAP, 0.005); for (const s of [1, -1]) k.gap('rear', s > 0 ? [[0.556, 0.6], [0.55, 0.9], [0.66, 0.94]] : [[-0.556, 0.6], [-0.55, 0.9], [-0.66, 0.94]], 0.004, GAP, 0.005);
  stick(lettering('HONDA', 0.032, 0x17181a), -1, 0.43, 0.85, 0.014); stick(lettering('JAZZ', 0.032, 0x17181a), -1, -0.44, 0.85, 0.014);
  put('rear', [[-0.1, 0.985], [-0.06, 0.985], [0.28, 1.09], [0.275, 1.102]], BLACK, 0.02); put('rear', disc(-0.08, 0.98, 0.024), BLACK, 0.02);
  // louvred cowl under the windscreen
  trim.push(paint(k.crest([[-0.6, 0.81], [0.6, 0.81]], 0.055, 0.007), BLACK)); for (let i = 0; i < 24; i++) { const x = -0.575 + i * 0.05; trim.push(paint(k.crest([[x, 0.768], [x, 0.852]], 0.006, 0.011), GAP)); }
  wipers(0.79, 0.5);
  k.cabin({ foot: 0.78, front: -0.3, rear: -0.98, back: -1.42, cloth: 0x5a5048, panel: 0x2b2a29, roof: 0x66625a }); filler(k, 1.0, 0.42);
  trim.push(cyl(0.022, 0.022, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.4, 0.22, -H + 0.03), cyl(0.003, 0.003, 0.5, 0, 0, 0, CHROME, 5).rotateX(-0.75).translate(0.58, at(0.1)[4] + 0.12, 0.02));
  return k.done();
}

/** Tools for parts that go round the corners of a car. */
export function corners(k: Kit) {
  const on = (dir: number, p: P2[], c: number, lift: number) => k.trim.push(paint(k.wrap(dir, p, lift), c));
  return {
    on, cover: (dir: number, p: P2[], lift: number) => k.glass.push(paint(k.wrap(dir, p, lift), COVER)),
    stick: (g: THREE.BufferGeometry[], dir: number, x: number, y: number, lift: number) => g.forEach((q) => k.trim.push((dir < 0 ? q.rotateY(Math.PI) : q).translate(x, y, k.endAt(x, y, dir) + dir * lift))),
    /** Painted when no colour is given. */
    lay: (gs: THREE.BufferGeometry[], c?: number) => gs.forEach((g) => (c === undefined ? k.body.push(k.plain(g)) : k.trim.push(paint(g, c)))),
    /** Wiper arms and blades at the foot of the windscreen. */
    wipers: (z: number, w: number) => { for (const [a, b] of [[w, 0.03], [-0.03, -w]]) k.trim.push(paint(k.crest([[a, z], [b, z - 0.05]], 0.008, 0.024), BLACK), paint(k.crest([[a, z + 0.01], [(a + b) / 2, z]], 0.006, 0.032), BLACK)); },
    rails: (x: number, zs: number[], c: number, r: number, up: number) => { for (const s of [1, -1]) k.trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zs.map((z, i) => new THREE.Vector3(s * x, k.topAt(x, z) + (i && i < zs.length - 1 ? up : -0.005), z))), 28, r, 7), c)); },
  };
}
/** The last side window of an estate: top edge along the roof, slanted end, `kink` moves its foot forward. */
const quarter = (k: Kit, z: number, low: number, top: number, foot: number, kink: number, m: number): P2[] => [...Array.from({ length: 8 }, (_, i): P2 => { const q = z + ((top + m - z) * i) / 7; return [q, k.at(q)[4] - 0.062 - m]; }), [foot + m, low + 0.09], [foot + kink + m, low], [z, low]];

// ---------------------------------------------------------------- Volkswagen Passat B5 Variant: 4669 x 1740 x 1498 mm with rails, wheelbase 2703
export const PASSAT: Shape = {
  name: 'Volkswagen Passat Variant', half: 2.3345, hw: 0.87, wheel: 0.316, axles: [-1.293, 1.41], glassFrom: -1.86, glassTo: 0.6, pillars: [-1.04, -0.26],
  stations: [
    [-2.3345, 0.4, 0.73, 0.6, 0.64, 0.66], [-2.3, 0.29, 0.815, 0.82, 0.87, 0.74], [-2.21, 0.25, 0.848, 0.94, 1.03, 0.76], [-1.86, 0.22, 0.863, 0.965, 1.385, 0.635],
    [-1.1, 0.2, 0.87, 0.96, 1.43, 0.605], [-0.3, 0.19, 0.87, 0.95, 1.437, 0.59], [0.2, 0.19, 0.87, 0.935, 1.4, 0.575], [1.08, 0.2, 0.87, 0.92, 0.99, 0.72],
    [1.6, 0.21, 0.862, 0.875, 0.945, 0.73], [2.05, 0.23, 0.838, 0.785, 0.84, 0.72], [2.21, 0.25, 0.81, 0.7, 0.75, 0.7], [2.295, 0.3, 0.765, 0.56, 0.6, 0.66], [2.3345, 0.38, 0.7, 0.5, 0.53, 0.59]],
};
export function passatGeo() {
  const k = carKit(PASSAT, { front: 0.27, rear: 0.32, sill: 0.28 }, 1.2), { put, glass, decal, trim, at, H } = k, { on, cover, stick, lay, wipers, rails } = corners(k);
  put('front', round([[-0.67, 1.01], [0.67, 1.01], [0.53, 1.37], [-0.53, 1.37]], 0.05), GAP, 0.004);
  glass.push(decal('front', round([[-0.64, 1.025], [0.64, 1.025], [0.505, 1.355], [-0.505, 1.355]], 0.05), 0.009));
  put('rear', round([[-0.665, 1.0], [0.665, 1.0], [0.575, 1.36], [-0.575, 1.36]], 0.05), GAP, 0.004);
  glass.push(decal('rear', round([[-0.63, 1.025], [0.63, 1.025], [0.55, 1.34], [-0.55, 1.34]], 0.05), 0.009));
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.93, -1.07, 0.958, 0.012), GAP, 0.004); put(side, quarter(k, -1.06, 0.965, -1.76, -1.94, 0.03, 0), GAP, 0.004);
    glass.push(decal(side, k.pane(0.84, -0.22, 0.978, 0.035), 0.009), decal(side, k.pane(-0.3, -1.0, 0.98, 0.035), 0.009), decal(side, quarter(k, -1.09, 0.985, -1.76, -1.94, 0.03, 0.025), 0.009));
    k.gap(side, Array.from({ length: 12 }, (_, i): P2 => { const z = 0.93 - i * 0.255; return [z, 0.957 + (z < -0.9 ? 0.006 : 0)]; }), 0.005, CHROME, 0.011);
    k.gap(side, [[0.9, 0.92], [0.95, 0.75], [0.93, 0.29]]); k.gap(side, [[-0.26, 0.95], [-0.27, 0.29]]); k.gap(side, [[-1.04, 0.96], [-1.02, 0.82], [-0.86, 0.6], [-0.81, 0.29]]);
    for (const [z0, z1] of [[0.92, -0.255], [-0.285, -0.84]]) lay([k.strake(s, z0, z1, 0.49, 0.555, 0.016)], BLACK);
    lay([k.strake(s, 0.97, -0.86, 0.2, 0.275, 0.018)], BLACK);
    fittings(k, s, side, [0.7, 1.03], [[-0.12, 0.81], [-0.9, 0.825]], true);
    put(side, round(rect(1.13, 0.73, 0.055, 0.03), 0.012), AMBER, 0.009, 0.045);
    if (s < 0) k.gap(side, [[-1.68, 0.74], [-1.68, 0.88], [-1.52, 0.88], [-1.52, 0.74], [-1.68, 0.74]], 0.003);
    // headlamp: bowl and reflector under a clear cover, amber corner on the wing
    const lamp: P2[] = [[0.42, 0.6], [0.72, 0.602], [0.86, 0.62], [0.95, 0.645], [0.96, 0.715], [0.84, 0.735], [0.6, 0.735], [0.43, 0.725]];
    on(1, m(round(lamp, 0.02)), 0x59636b, 0.004); on(1, m(round([[0.435, 0.612], [0.78, 0.616], [0.78, 0.724], [0.445, 0.714]], 0.02)), 0x9fb2bf, 0.007);
    on(1, m(disc(0.665, 0.662, 0.058)), CHROME, 0.011); on(1, m(disc(0.665, 0.662, 0.046)), 0xe6edf1, 0.014); on(1, m(disc(0.665, 0.662, 0.017)), 0xf8fbfc, 0.017); on(1, m(disc(0.525, 0.66, 0.045)), 0xe6edf1, 0.011); on(1, m(disc(0.525, 0.66, 0.015)), 0xf8fbfc, 0.014);
    on(1, m([[0.795, 0.625], [0.86, 0.632], [0.94, 0.655], [0.948, 0.708], [0.84, 0.725], [0.795, 0.725]]), AMBER, 0.009); cover(1, m(round(lamp, 0.02)), 0.024);
    on(1, m([[0.41, 0.572], [0.95, 0.585], [1.0, 0.72], [1.006, 0.72], [0.956, 0.579], [0.41, 0.565]]), GAP, 0.005);
    // tall tail lamp round the corner
    const tail: P2[] = [[0.565, 0.655], [1.0, 0.655], [0.965, 0.875], [0.585, 0.885]];
    on(-1, m(round(tail, 0.025)), RED, 0.012); on(-1, m([[0.59, 0.71], [0.78, 0.71], [0.785, 0.765], [0.592, 0.765]]), 0xf0d8d4, 0.016); on(-1, m([[0.585, 0.825], [0.968, 0.817], [0.962, 0.865], [0.598, 0.873]]), 0x7a0a0e, 0.016);
    for (const y of [0.693, 0.782, 0.8]) on(-1, m([[0.58, y], [0.96, y], [0.96, y + 0.005], [0.58, y + 0.005]]), 0x7a0a0e, 0.017);
    k.gap('rear', m([[0.552, 0.63], [0.565, 0.9], [0.69, 1.0]]), 0.004, GAP, 0.005);
    // seat of the bonnet
    trim.push(paint(k.crest([[s * 0.7, 1.12], [s * 0.72, 1.6], [s * 0.66, 2.0], [s * 0.55, 2.13]], 0.0035), GAP), paint(k.crest([[s * 0.42, 1.15], [s * 0.4, 1.7], [s * 0.36, 2.1]], 0.003, 0.002), 0x1b1c1e), box(0.03, 0.012, 0.022, s * 0.28, k.topAt(0.28, 1.25) + 0.008, 1.25, BLACK));
  }
  // grille: black slats with bright edges, the badge in the middle
  put('front', round([[-0.398, 0.588], [0.398, 0.588], [0.41, 0.732], [-0.41, 0.732]], 0.02), CHROME, 0.007, 0.045); put('front', round([[-0.388, 0.597], [0.388, 0.597], [0.4, 0.723], [-0.4, 0.723]], 0.02), GAP, 0.012, 0.045);
  for (const y of [0.612, 0.636, 0.66, 0.684, 0.708]) lay([k.strakeFront(-0.385, 0.385, y - 0.007, y + 0.007, 0.024)], 0x25282b);
  const vw = (dir: number, y: number, r: number, l: number) => {
    const f: Face = dir > 0 ? 'front' : 'rear', bar2 = (a: P2, b: P2) => k.gap(f, [[a[0] * r, y + a[1] * r], [b[0] * r, y + b[1] * r]], r * 0.085, CHROME, l + 0.008);
    put(f, disc(0, y, r * 1.12), CHROME, l, 0.03); put(f, disc(0, y, r * 0.95), 0x23272a, l + 0.004, 0.03);
    for (const q of [1, -1]) { bar2([q * 0.34, 0.88], [0, 0.12]); bar2([q * 0.86, 0.36], [q * 0.42, -0.78]); bar2([q * 0.42, -0.78], [0, 0.0]); }
  };
  vw(1, 0.662, 0.062, 0.03); vw(-1, 0.905, 0.046, 0.012);
  // bumpers: painted shell, black strip with a gap for the plate, dark lower part with slots
  lay(k.band(1, 0.29, 0.56, 0.022, 1.83)); lay(k.band(1, 0.475, 0.53, 0.036, 1.86, 0.27), BLACK); lay(k.band(1, 0.2, 0.3, 0.03, 1.84), BLACK);
  for (const p of [[[-0.42, 0.335], [0.42, 0.335], [0.42, 0.41], [-0.42, 0.41]], [[0.47, 0.335], [0.74, 0.345], [0.74, 0.405], [0.47, 0.41]], [[-0.47, 0.335], [-0.74, 0.345], [-0.74, 0.405], [-0.47, 0.41]]] as P2[][]) on(1, round(p, 0.02), GAP, 0.028);
  for (const y of [0.355, 0.373, 0.391]) on(1, rect(0, y, 0.8, 0.006), 0x3a3e41, 0.031);
  lay(k.band(-1, 0.34, 0.62, 0.03, -1.72)); lay(k.band(-1, 0.535, 0.595, 0.044, -1.75, 0.5), BLACK); lay(k.band(-1, 0.24, 0.35, 0.034, -1.72), BLACK);
  lay(k.lips(0.035, 0.01));
  // tailgate: recess with the plate under a handle, name on the left, wiper, brake light
  put('rear', round([[-0.33, 0.665], [0.33, 0.665], [0.33, 0.83], [-0.33, 0.83]], 0.02), 0x121315, 0.006, 0.045); put('rear', rect(0, 0.84, 0.6, 0.02), CHROME, 0.016, 0.045);
  stick(numberPlate('B KE'), -1, 0, 0.742, 0.016); stick(lettering('PASSAT', 0.036, CHROME), -1, 0.4, 0.9, 0.012);
  for (const g of numberPlate('B KE')) trim.push(g.translate(0, 0.475, H + 0.036));
  put('rear', bar(-0.56, 0.56, 0.632, 0.64), GAP, 0.005); put('rear', [[-0.02, 1.03], [0.02, 1.03], [-0.36, 1.075], [-0.36, 1.062]], BLACK, 0.02); put('rear', disc(0, 1.02, 0.026), BLACK, 0.02);
  put('rear', rect(0, 1.35, 0.3, 0.014), RED, 0.014);
  rails(0.545, [-1.78, -1.7, -1.1, -0.45, 0.02, 0.1], BLACK, 0.014, 0.05); wipers(1.0, 0.6);
  k.cabin({ foot: 1.04, front: -0.33, rear: -1.18, back: -1.98, cloth: 0x3b3e42, panel: 0x26282b, roof: 0x5f5e5a }); filler(k, 1.14, 0.44);
  trim.push(cyl(0.02, 0.02, 0.14, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(0.5, 0.235, -H + 0.05), cyl(0.02, 0.02, 0.14, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(0.55, 0.235, -H + 0.05), cyl(0.004, 0.002, 0.42, 0, 0, 0, GAP, 5).rotateX(-0.9).translate(0, at(-1.65)[4] + 0.15, -1.8));
  return k.done();
}

// ---------------------------------------------------------------- BMW 5 series Touring (E34): 4720 x 1751 x 1417 mm, wheelbase 2761
export const E34: Shape = {
  name: 'BMW E34 Touring', half: 2.36, hw: 0.8755, wheel: 0.318, axles: [-1.236, 1.525], glassFrom: -1.8, glassTo: 0.5, pillars: [-1.02, -0.24],
  stations: [
    [-2.36, 0.4, 0.76, 0.6, 0.64, 0.68], [-2.32, 0.28, 0.835, 0.84, 0.89, 0.75], [-2.22, 0.25, 0.858, 0.92, 0.985, 0.755], [-1.8, 0.22, 0.87, 0.94, 1.345, 0.615],
    [-1.0, 0.2, 0.8755, 0.935, 1.385, 0.595], [-0.3, 0.19, 0.8755, 0.925, 1.392, 0.595], [0.18, 0.19, 0.8755, 0.915, 1.355, 0.585], [0.98, 0.2, 0.8755, 0.9, 0.96, 0.74],
    [1.6, 0.21, 0.87, 0.87, 0.92, 0.76], [2.08, 0.23, 0.856, 0.81, 0.855, 0.755], [2.26, 0.25, 0.842, 0.758, 0.8, 0.745], [2.32, 0.29, 0.825, 0.585, 0.63, 0.735], [2.36, 0.38, 0.77, 0.5, 0.53, 0.66]],
};
export function e34Geo() {
  const k = carKit(E34, { front: 0.27, rear: 0.3, sill: 0.25 }, 1), { put, glass, decal, trim, at, H } = k, { on, cover, stick, lay, wipers, rails } = corners(k), BLUE = 0x1f6fb5;
  put('front', round([[-0.69, 0.98], [0.69, 0.98], [0.545, 1.325], [-0.545, 1.325]], 0.04), GAP, 0.004);
  glass.push(decal('front', round([[-0.66, 0.995], [0.66, 0.995], [0.525, 1.31], [-0.525, 1.31]], 0.04), 0.009));
  put('rear', round([[-0.68, 0.965], [0.68, 0.965], [0.56, 1.325], [-0.56, 1.325]], 0.04), GAP, 0.004);
  glass.push(decal('rear', round([[-0.65, 0.985], [0.65, 0.985], [0.54, 1.305], [-0.54, 1.305]], 0.04), 0.009));
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.85, -1.05, 0.94, 0.012), GAP, 0.004); put(side, quarter(k, -1.04, 0.94, -1.7, -1.88, 0.1, 0), GAP, 0.004);
    glass.push(decal(side, k.pane(0.76, -0.2, 0.96, 0.035), 0.009), decal(side, k.pane(-0.28, -0.79, 0.96, 0.035), 0.009), decal(side, k.pane(-0.82, -0.98, 0.96, 0.035), 0.009), decal(side, quarter(k, -1.07, 0.96, -1.7, -1.88, 0.1, 0.025), 0.009));
    k.gap(side, [[0.86, 0.9], [0.92, 0.74], [0.9, 0.27]]); k.gap(side, [[-0.24, 0.92], [-0.25, 0.27]]); k.gap(side, [[-1.02, 0.93], [-1.0, 0.78], [-0.82, 0.58], [-0.78, 0.27]]);
    // the crease below the windows is pressed out of the metal; rubbing strip in three pieces
    lay([k.strake(s, 2.0, -2.05, 0.775, 0.797, 0.006)]);
    for (const [z0, z1] of [[1.1, 0.93], [0.89, -0.235], [-0.265, -0.79]]) lay([k.strake(s, z0, z1, 0.47, 0.53, 0.018)], BLACK);
    lay([k.strake(s, 1.1, -0.82, 0.19, 0.27, 0.02)]);
    fittings(k, s, side, [0.66, 0.99], [[-0.1, 0.835], [-0.74, 0.845]], false);
    put(side, round(rect(1.03, 0.63, 0.075, 0.028), 0.008), AMBER, 0.01, 0.045);
    if (s < 0) k.gap(side, [[-1.68, 0.62], [-1.68, 0.75], [-1.54, 0.75], [-1.54, 0.62], [-1.68, 0.62]], 0.003);
    // two round headlamps in the dark band, amber corner on the wing
    on(1, m(round([[0.17, 0.588], [0.83, 0.588], [0.83, 0.745], [0.17, 0.745]], 0.012)), BLACK, 0.004);
    on(1, m(round([[0.84, 0.635], [1.0, 0.635], [0.985, 0.73], [0.84, 0.747]], 0.012)), AMBER, 0.012); for (const y of [0.66, 0.685, 0.71]) on(1, m([[0.845, y], [0.97, y], [0.97, y + 0.004], [0.845, y + 0.004]]), 0xb56a14, 0.015);
    for (const [x, r] of [[0.47, 0.062], [0.68, 0.071]]) {
      on(1, m(disc(x, 0.666, r * 1.08)), 0x2b3136, 0.008); on(1, m(disc(x, 0.666, r)), CHROME, 0.012); on(1, m(disc(x, 0.666, r * 0.86)), 0x9fb2bf, 0.015); on(1, m(disc(x, 0.666, r * 0.5)), 0xe6edf1, 0.018); on(1, m(disc(x, 0.666, r * 0.2)), 0xf8fbfc, 0.021);
      cover(1, m(disc(x, 0.666, r)), 0.032);
    }
    for (const y of [0.612, 0.639, 0.666, 0.693, 0.72]) on(1, m(bar(0.185, 0.395, y - 0.004, y + 0.004)), 0x4a4f53, 0.012);
    // kidney: bright rim, dark inside, upright bars
    on(1, m(round(bar(0.01, 0.165, 0.582, 0.75), 0.035)), CHROME, 0.02); on(1, m(round(bar(0.023, 0.152, 0.595, 0.737), 0.03)), GAP, 0.025);
    for (let x = 0.04; x < 0.145; x += 0.0185) on(1, m(bar(x - 0.003, x + 0.003, 0.605, 0.727)), 0x6a7176, 0.03);
    // tail lamps: amber over red on the corner, red with a white window on the tailgate
    on(-1, m(round([[0.565, 0.64], [1.03, 0.64], [0.985, 0.855], [0.565, 0.855]], 0.018)), RED, 0.01); on(-1, m([[0.572, 0.768], [1.0, 0.768], [0.98, 0.848], [0.572, 0.848]]), AMBER, 0.014);
    for (const y of [0.68, 0.72, 0.764]) on(-1, m([[0.57, y], [1.015, y], [1.015, y + 0.005], [0.57, y + 0.005]]), 0x7a0a0e, 0.015);
    on(-1, m(round([[0.28, 0.64], [0.55, 0.64], [0.55, 0.77], [0.28, 0.77]], 0.014)), RED, 0.01); on(-1, m([[0.292, 0.712], [0.54, 0.712], [0.54, 0.76], [0.292, 0.76]]), 0xe9dcd8, 0.014);
    k.gap('rear', m([[0.557, 0.62], [0.557, 0.9], [0.7, 0.965]]), 0.004, GAP, 0.005);
    // bonnet: seam near the wings and the two creases running to the kidneys
    trim.push(paint(k.crest([[s * 0.755, 1.02], [s * 0.765, 1.6], [s * 0.755, 2.05], [s * 0.745, 2.24]], 0.0035), GAP), paint(k.crest([[s * 0.4, 1.02], [s * 0.3, 1.6], [s * 0.185, 2.22]], 0.004, 0.003), 0x0e2516), box(0.028, 0.012, 0.022, s * 0.3, k.topAt(0.3, 1.2) + 0.008, 1.2, BLACK));
    trim.push(cyl(0.024, 0.024, 0.14, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(0.48 + s * 0.032, 0.27, -H + 0.04));
  }
  // bumpers stand proud of the body: painted, with a thick black strip and a dark lip
  lay(k.band(1, 0.3, 0.565, 0.035, 1.93)); lay(k.band(1, 0.465, 0.545, 0.05, 1.95), BLACK); lay(k.band(1, 0.24, 0.315, 0.03, 1.94), BLACK);
  on(1, round(bar(-0.4, 0.4, 0.335, 0.43), 0.02), GAP, 0.04); for (const y of [0.36, 0.383, 0.406]) on(1, rect(0, y, 0.77, 0.006), 0x3a3e41, 0.043);
  for (const s of [1, -1]) { on(1, round(rect(s * 0.6, 0.38, 0.24, 0.085), 0.015), GAP, 0.04); on(1, round(rect(s * 0.6, 0.38, 0.19, 0.065), 0.012), 0xe6edf1, 0.044); cover(1, round(rect(s * 0.6, 0.38, 0.21, 0.075), 0.012), 0.052); }
  lay(k.band(-1, 0.33, 0.6, 0.035, -1.66)); lay(k.band(-1, 0.495, 0.58, 0.05, -1.68), BLACK); lay(k.band(-1, 0.26, 0.34, 0.03, -1.66), BLACK);
  lay(k.lips(0.03, 0.01));
  // badges: white and blue quarters in a dark ring
  const by = at(2.17)[4] + 0.027, tilt = Math.atan2(at(2.1)[4] - at(2.24)[4], 0.14);
  const badge = [cyl(0.041, 0.041, 0.008, 0, 0, 0, 0x1a1c1e, 24), cyl(0.043, 0.043, 0.004, 0, -0.001, 0, CHROME, 24), cyl(0.028, 0.028, 0.01, 0, 0.001, 0, 0xf2f4f5, 20), box(0.019, 0.004, 0.019, 0.0095, 0.006, 0.0095, BLUE), box(0.019, 0.004, 0.019, -0.0095, 0.006, -0.0095, BLUE)];
  for (const g of badge) trim.push(g.rotateX(tilt).translate(0, by, 2.17));
  put('rear', disc(0, 0.9, 0.043), CHROME, 0.008, 0.03); put('rear', disc(0, 0.9, 0.04), 0x1a1c1e, 0.011, 0.03); put('rear', disc(0, 0.9, 0.028), 0xf2f4f5, 0.014, 0.03); put('rear', bar(0, 0.019, 0.9, 0.919), BLUE, 0.018, 0.03); put('rear', bar(-0.019, 0, 0.881, 0.9), BLUE, 0.018, 0.03);
  put('rear', bar(-0.275, 0.275, 0.64, 0.775), 0x121315, 0.006, 0.045); stick(numberPlate('M BM'), -1, 0, 0.708, 0.014); stick(lettering('525i', 0.036, CHROME), -1, -0.42, 0.815, 0.012);
  for (const g of numberPlate('M BM')) trim.push(g.translate(0, 0.42, H + 0.058));
  put('rear', bar(-0.56, 0.56, 0.612, 0.62), GAP, 0.005); put('rear', rect(0, 1.318, 0.42, 0.016), RED, 0.016);
  trim.push(paint(new RoundedBoxGeometry(1.08, 0.022, 0.1, 2, 0.01).rotateX(-0.12).translate(0, at(-1.83)[4] + 0.004, -1.86), 0x15161a));
  put('rear', [[0.02, 0.985], [-0.02, 0.985], [0.4, 1.03], [0.4, 1.043]], BLACK, 0.02); put('rear', disc(0, 0.98, 0.024), BLACK, 0.02);
  rails(0.55, [-1.72, -1.64, -1.0, -0.4, 0.02, 0.1], BLACK, 0.013, 0.035); wipers(0.95, 0.62);
  k.cabin({ foot: 0.94, front: -0.34, rear: -1.14, back: -1.96, cloth: 0x7d766a, panel: 0x35332f, roof: 0x6e6a60 }); filler(k, 1.14, 0.44);
  return k.done();
}
