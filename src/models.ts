// Four cars from the yard, built like the X-Trail: published dimensions, photographs used as reference only.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, GAP, RED, carKit, disc, mirror, rect, round, type Face, type P2 } from './carkit';
import { box, cyl, paint } from './util';

const LENS = 0xb7c1c8, DEEP = 0x59636b, AMBER = 0xd98420, PLATE = 0xeceae4, COARSE = 1.7;
type Kit = ReturnType<typeof carKit>;
const bar = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Mirrors and handles, alike on all of them. */
function fittings(k: Kit, s: number, side: Face, mirrorAt: P2, handles: P2[], painted: boolean) {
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
const plates = (k: Kit, front: number, rear: number, z: number) => k.trim.push(box(0.52, 0.112, 0.014, 0, front, k.H + 0.012, PLATE), box(0.52, 0.112, 0.014, 0, rear, z, PLATE));
const filler = (k: Kit, w: number, y: number) => k.trim.push(box(w, 0.44, k.H * 2 - 0.5, 0, y, 0, GAP));

// ---------------------------------------------------------------- Kia Sorento II: 4685 x 1885 x 1710 mm, wheelbase 2700
export const SORENTO: Shape = {
  name: 'Kia Sorento', half: 2.3425, hw: 0.9425, wheel: 0.368, axles: [-1.3, 1.4], glassFrom: -1.75, glassTo: 0.75, pillars: [-1.06, -0.29],
  stations: [
    [-2.3425, 0.42, 0.78, 0.66, 0.7, 0.68], [-2.3, 0.32, 0.87, 0.86, 0.92, 0.78], [-2.2, 0.28, 0.915, 1.08, 1.14, 0.8], [-1.85, 0.26, 0.935, 1.18, 1.59, 0.66],
    [-1.1, 0.24, 0.9425, 1.15, 1.665, 0.68], [-0.3, 0.23, 0.9425, 1.13, 1.68, 0.68], [0.25, 0.23, 0.9425, 1.11, 1.61, 0.66], [1.12, 0.23, 0.9425, 1.09, 1.17, 0.8],
    [1.6, 0.24, 0.935, 1.06, 1.13, 0.8], [2.05, 0.25, 0.9, 0.97, 1.03, 0.78], [2.21, 0.27, 0.86, 0.85, 0.9, 0.75], [2.3, 0.32, 0.8, 0.68, 0.73, 0.69], [2.3425, 0.42, 0.7, 0.56, 0.6, 0.6]],
};
export function sorentoGeo() {
  const k = carKit(SORENTO, { front: 0.36, rear: 0.62, sill: 0.4 }, COARSE), { put, glass, decal, trim, at, H } = k;
  put('front', round([[-0.75, 1.2], [0.75, 1.2], [0.61, 1.575], [-0.61, 1.575]], 0.05), GAP, 0.004);
  glass.push(decal('front', round([[-0.72, 1.215], [0.72, 1.215], [0.59, 1.56], [-0.59, 1.56]], 0.05), 0.009));
  glass.push(decal('rear', round([[-0.66, 1.2], [0.66, 1.2], [0.58, 1.54], [-0.58, 1.54]], 0.07), 0.008));
  const belt = (z: number) => 1.135 - z * 0.035 + (z < -1.2 ? (-1.2 - z) * 0.16 : 0);
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.98, -1.86, (z) => belt(z) - 0.015, 0.02), GAP, 0.004);
    glass.push(decal(side, k.pane(0.9, -0.25, belt, 0.04), 0.009), decal(side, k.pane(-0.34, -1.02, belt, 0.04), 0.009), decal(side, k.pane(-1.1, -1.72, belt, 0.04), 0.009));
    k.gap(side, Array.from({ length: 10 }, (_, i): P2 => { const z = 0.93 - i * 0.29; return [z, belt(z) - 0.022]; }), 0.007, CHROME, 0.008);
    k.gap(side, [[0.95, 1.07], [0.99, 0.9], [0.97, 0.42]]); k.gap(side, [[-0.295, 1.13], [-0.31, 0.42]]); k.gap(side, [[-1.06, 1.15], [-1.08, 0.95], [-0.88, 0.66], [-0.82, 0.42]]);
    put(side, bar(-0.78, 0.92, 0.47, 0.5), CHROME, 0.007);
    fittings(k, s, side, [0.78, 1.2], [[-0.14, 0.98], [-0.9, 1.0]], true);
    const rail = [-1.85, -1.7, -1.1, -0.4, 0.15, 0.3].map((z, i) => new THREE.Vector3(s * 0.62, at(z)[4] + (i % 5 ? 0.05 : -0.01), z));
    trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 20, 0.022, 6), CHROME));
    // swept-back headlamp with two lenses and an amber corner
    put('front', m(round([[0.5, 0.8], [0.74, 0.79], [0.85, 0.86], [0.862, 0.975], [0.74, 0.985], [0.53, 0.9]], 0.03)), 0x24282c, 0.005, 0.045);
    put('front', m(disc(0.6, 0.845, 0.043)), LENS, 0.01, 0.045); put('front', m(disc(0.71, 0.875, 0.055)), LENS, 0.01, 0.045); put('front', m(disc(0.71, 0.875, 0.034)), 0xf2f6f8, 0.013, 0.045);
    put('front', m(round([[0.785, 0.86], [0.838, 0.88], [0.845, 0.95], [0.79, 0.95]], 0.01)), AMBER, 0.009, 0.045);
    put('front', m(round([[0.5, 0.42], [0.72, 0.42], [0.74, 0.56], [0.56, 0.54]], 0.03)), BLACK, 0.006); put('front', m(disc(0.65, 0.485, 0.042)), 0xe8ecee, 0.011, 0.045);
    // tail lamps lie across, wrapping round the corner
    put('rear', m(round([[0.52, 0.87], [0.86, 0.86], [0.85, 1.05], [0.79, 1.09], [0.56, 1.05]], 0.03)), RED, 0.006, 0.045);
    put('rear', m(round([[0.58, 0.93], [0.76, 0.93], [0.76, 0.975], [0.59, 0.975]], 0.015)), 0xf0d8d4, 0.01, 0.045);
    put(side, round([[-2.29, 0.87], [-2.06, 0.93], [-2.0, 1.05], [-2.2, 1.07]], 0.02), RED, 0.006, 0.045);
    put('rear', m(rect(0.62, 0.53, 0.2, 0.045)), RED, 0.008);
  }
  // the "tiger nose" grille: pinched in the middle, chrome rim
  const nose = (o: number): P2[] => [[-0.4 - o, 0.75 - o], [-0.12, 0.765 - o], [0.12, 0.765 - o], [0.4 + o, 0.75 - o], [0.45 + o, 0.89 + o], [0.13, 0.872 + o], [-0.13, 0.872 + o], [-0.45 - o, 0.89 + o]];
  put('front', nose(0.016), CHROME, 0.006, 0.045); put('front', nose(0), BLACK, 0.011, 0.045);
  put('front', Array.from({ length: 16 }, (_, i): P2 => [0.075 * Math.cos((i * Math.PI) / 8), 0.93 + 0.034 * Math.sin((i * Math.PI) / 8)]), CHROME, 0.012, 0.045);
  put('front', round([[-0.42, 0.4], [0.42, 0.4], [0.47, 0.53], [-0.47, 0.53]], 0.03), BLACK, 0.006);
  put('rear', Array.from({ length: 16 }, (_, i): P2 => [0.07 * Math.cos((i * Math.PI) / 8), 1.12 + 0.032 * Math.sin((i * Math.PI) / 8)]), CHROME, 0.012, 0.045);
  put('rear', rect(0, 1.045, 0.8, 0.035), CHROME, 0.012); put('rear', bar(-0.85, 0.85, 0.625, 0.632), GAP, 0.004);
  plates(k, 0.63, 0.93, k.endAt(0, 0.93, -1) - 0.014); filler(k, 1.26, 0.5);
  trim.push(box(1.0, 0.025, 0.14, 0, at(-1.87)[4] + 0.01, -1.91, 0x24272a), cyl(0.03, 0.03, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.55, 0.33, -H + 0.09));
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
  const k = carKit(JAZZ, { front: 0.47, rear: 0.53, sill: 0 }, COARSE), { put, glass, decal, trim, H } = k;
  put('front', round([[-0.63, 0.968], [0.63, 0.968], [0.55, 1.35], [-0.55, 1.35]], 0.04), GAP, 0.004, 0.04);
  glass.push(decal('front', round([[-0.6, 1.005], [0.6, 1.005], [0.525, 1.33], [-0.525, 1.33]], 0.04), 0.014, 0.04));
  put('rear', round([[-0.655, 0.94], [0.655, 0.94], [0.58, 1.335], [-0.58, 1.335]], 0.05), GAP, 0.004);
  glass.push(decal('rear', round([[-0.625, 0.96], [0.625, 0.96], [0.555, 1.315], [-0.555, 1.315]], 0.05), 0.009));
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.76, -1.3, 0.9, 0.015), GAP, 0.004);
    glass.push(decal(side, k.pane(0.68, -0.24, 0.925, 0.04), 0.009), decal(side, k.pane(-0.32, -1.24, 0.925, 0.04), 0.009));
    k.gap(side, [[0.7, 0.88], [0.7, 0.24]]); k.gap(side, [[-0.28, 0.9], [-0.29, 0.24]]);
    put(side, bar(-0.82, 0.71, 0.48, 0.545), BLACK, 0.008); put(side, bar(1.4, 1.6, 0.48, 0.545), BLACK, 0.008); put(side, bar(-1.62, -1.51, 0.48, 0.545), BLACK, 0.008);
    fittings(k, s, side, [0.56, 0.99], [[-0.16, 0.78]], false);
    // round headlamp in a bright square, indicator in the bumper below it
    put('front', m(round(rect(0.585, 0.615, 0.23, 0.225), 0.03)), BLACK, 0.005, 0.045);
    put('front', m(disc(0.585, 0.615, 0.105)), CHROME, 0.01, 0.045); put('front', m(disc(0.585, 0.615, 0.09)), 0xdfe6ea, 0.014, 0.045); put('front', m(disc(0.585, 0.615, 0.03)), 0xf8fbfc, 0.017, 0.045);
    put('front', m(round(rect(0.55, 0.415, 0.17, 0.05), 0.01)), AMBER, 0.01, 0.045);
    // upright tail lamp: amber, red, white
    put('rear', m(round(bar(0.565, 0.715, 0.6, 0.87), 0.015)), 0x3a0c0e, 0.005, 0.045);
    put('rear', m(bar(0.575, 0.705, 0.79, 0.86)), AMBER, 0.01, 0.045); put('rear', m(bar(0.575, 0.705, 0.68, 0.782)), RED, 0.01, 0.045); put('rear', m(bar(0.575, 0.705, 0.61, 0.672)), 0xe8e6e2, 0.01, 0.045);
    put('rear', m(rect(0.52, 0.45, 0.18, 0.045)), RED, 0.012, 0.045);
  }
  put('front', bar(-0.455, 0.455, 0.53, 0.71), BLACK, 0.006, 0.045);
  for (const y of [0.565, 0.615, 0.665]) put('front', rect(0, y, 0.88, 0.012), 0x5a5f63, 0.011);
  put('front', rect(0.3, 0.64, 0.06, 0.05), CHROME, 0.015, 0.045); put('rear', rect(0, 0.9, 0.06, 0.045), CHROME, 0.012, 0.045);
  // proud bumpers of black plastic
  k.trim.push(paint(new RoundedBoxGeometry(1.48, 0.15, 0.1, 2, 0.035).translate(0, 0.42, H - 0.005), BLACK), paint(new RoundedBoxGeometry(1.48, 0.16, 0.1, 2, 0.035).translate(0, 0.45, -H + 0.005), BLACK));
  for (const s of [1, -1]) trim.push(box(0.17, 0.05, 0.01, s * 0.55, 0.42, H + 0.047, AMBER), box(0.18, 0.045, 0.01, s * 0.5, 0.46, -H - 0.047, RED));
  trim.push(box(0.52, 0.112, 0.014, 0, 0.41, H + 0.052, PLATE), box(0.52, 0.112, 0.014, 0, 0.73, k.endAt(0, 0.73, -1) - 0.014, PLATE)); filler(k, 1.0, 0.42);
  for (const x of [-0.25, 0.2]) trim.push(box(0.42, 0.012, 0.012, x, 0.985, k.endAt(x, 0.985, 1) + 0.02, GAP));
  trim.push(cyl(0.022, 0.022, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.4, 0.24, -H + 0.05));
  return k.done();
}

// ---------------------------------------------------------------- Volkswagen Passat B5: 4675 x 1740 x 1460 mm, wheelbase 2703
export const PASSAT: Shape = {
  name: 'Volkswagen Passat', half: 2.3375, hw: 0.87, wheel: 0.316, axles: [-1.293, 1.41], glassFrom: -1.3, glassTo: 0.6, pillars: [-0.98, -0.26],
  stations: [
    [-2.3375, 0.4, 0.72, 0.6, 0.64, 0.64], [-2.29, 0.28, 0.81, 0.8, 0.86, 0.72], [-2.18, 0.24, 0.845, 0.93, 1.0, 0.74], [-1.72, 0.22, 0.865, 0.96, 1.06, 0.7],
    [-0.8, 0.2, 0.87, 0.955, 1.395, 0.57], [-0.25, 0.19, 0.87, 0.945, 1.432, 0.58], [0.2, 0.19, 0.87, 0.935, 1.4, 0.575], [1.08, 0.2, 0.87, 0.92, 0.99, 0.72],
    [1.6, 0.21, 0.862, 0.875, 0.94, 0.73], [2.05, 0.23, 0.835, 0.77, 0.825, 0.71], [2.21, 0.25, 0.8, 0.67, 0.72, 0.68], [2.3, 0.3, 0.75, 0.55, 0.59, 0.64], [2.3375, 0.38, 0.69, 0.5, 0.53, 0.58]],
};
export function passatGeo() {
  const k = carKit(PASSAT, { front: 0.24, rear: 0.3, sill: 0.27 }, COARSE), { put, glass, decal, trim, H } = k;
  put('front', round([[-0.67, 1.01], [0.67, 1.01], [0.525, 1.365], [-0.525, 1.365]], 0.05), GAP, 0.004);
  glass.push(decal('front', round([[-0.64, 1.025], [0.64, 1.025], [0.505, 1.35], [-0.505, 1.35]], 0.05), 0.009));
  put('rear', round([[-0.62, 1.09], [0.62, 1.09], [0.53, 1.36], [-0.53, 1.36]], 0.05), GAP, 0.004);
  glass.push(decal('rear', round([[-0.595, 1.1], [0.595, 1.1], [0.51, 1.345], [-0.51, 1.345]], 0.05), 0.009));
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.93, -1.46, 0.955, 0.012), GAP, 0.004);
    glass.push(decal(side, k.pane(0.84, -0.22, 0.975, 0.035), 0.009), decal(side, k.pane(-0.3, -0.95, 0.975, 0.035), 0.009), decal(side, k.pane(-1.01, -1.38, 0.975, 0.035), 0.009));
    k.gap(side, [[0.9, 0.92], [0.95, 0.75], [0.93, 0.28]]); k.gap(side, [[-0.26, 0.95], [-0.27, 0.28]]); k.gap(side, [[-0.98, 0.95], [-1.0, 0.8], [-0.86, 0.58], [-0.82, 0.28]]);
    // rubbing strip along the doors, carried on round the bumpers
    put(side, bar(-0.88, 1.0, 0.5, 0.55), BLACK, 0.009); put(side, bar(1.82, 2.2, 0.49, 0.54), BLACK, 0.009); put(side, bar(-2.26, -1.7, 0.55, 0.6), BLACK, 0.009);
    fittings(k, s, side, [0.7, 1.02], [[-0.12, 0.8], [-0.83, 0.815]], true);
    put(side, rect(1.12, 0.72, 0.05, 0.025), AMBER, 0.008, 0.045);
    put('front', m(round([[0.4, 0.6], [0.7, 0.6], [0.765, 0.64], [0.75, 0.745], [0.42, 0.725]], 0.02)), LENS, 0.005, 0.045);
    put('front', m(round([[0.43, 0.615], [0.64, 0.615], [0.64, 0.725], [0.44, 0.712]], 0.02)), DEEP, 0.009, 0.045); put('front', m(disc(0.54, 0.667, 0.043)), 0xe6edf1, 0.013, 0.045);
    put('front', m([[0.67, 0.612], [0.74, 0.64], [0.732, 0.73], [0.67, 0.725]]), AMBER, 0.009, 0.045);
    put('front', m(round(rect(0.56, 0.37, 0.16, 0.06), 0.02)), 0xd5dbdf, 0.008, 0.045);
    put('rear', m(round([[0.49, 0.67], [0.79, 0.67], [0.8, 0.87], [0.52, 0.89]], 0.02)), RED, 0.006, 0.045);
    put('rear', m(round([[0.52, 0.69], [0.62, 0.69], [0.63, 0.745], [0.525, 0.745]], 0.01)), 0xf0d8d4, 0.01, 0.045); put('rear', m([[0.655, 0.795], [0.775, 0.79], [0.785, 0.855], [0.665, 0.865]]), AMBER, 0.01, 0.045);
    put(side, round([[-2.27, 0.68], [-2.1, 0.69], [-2.05, 0.86], [-2.22, 0.88]], 0.02), RED, 0.006, 0.045);
  }
  put('front', round([[-0.375, 0.6], [0.375, 0.6], [0.395, 0.725], [-0.395, 0.725]], 0.02), BLACK, 0.006, 0.045);
  for (const y of [0.63, 0.662, 0.694]) put('front', rect(0, y, 0.75, 0.008), 0x7b8287, 0.011);
  put('front', disc(0, 0.663, 0.062), CHROME, 0.016, 0.045); put('front', disc(0, 0.663, 0.05), 0x2b3034, 0.02, 0.045); put('front', [[-0.034, 0.7], [-0.018, 0.7], [0, 0.652], [0.018, 0.7], [0.034, 0.7], [0.008, 0.625], [-0.008, 0.625]], CHROME, 0.024, 0.045);
  put('front', bar(-0.72, 0.72, 0.485, 0.535), BLACK, 0.012); put('front', round(bar(-0.42, 0.42, 0.32, 0.41), 0.02), BLACK, 0.007);
  put('rear', bar(-0.76, 0.76, 0.55, 0.6), BLACK, 0.012); put('rear', bar(-0.47, 0.47, 0.655, 0.661), GAP, 0.004);
  put('rear', disc(0, 0.93, 0.045), CHROME, 0.012, 0.045); put('rear', disc(0, 0.93, 0.035), 0x2b3034, 0.016, 0.045);
  plates(k, 0.45, 0.78, k.endAt(0, 0.78, -1) - 0.014); filler(k, 1.14, 0.44);
  trim.push(cyl(0.025, 0.025, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(0.5, 0.25, -H + 0.08), cyl(0.004, 0.002, 0.45, 0, 0, 0, GAP, 5).rotateX(-0.9).translate(0, 1.5, -0.95));
  return k.done();
}

// ---------------------------------------------------------------- BMW 5 series Touring (E34): 4720 x 1751 x 1417 mm, wheelbase 2761
export const E34: Shape = {
  name: 'BMW E34 Touring', half: 2.36, hw: 0.8755, wheel: 0.318, axles: [-1.236, 1.525], glassFrom: -1.8, glassTo: 0.5, pillars: [-1.02, -0.24],
  stations: [
    [-2.36, 0.4, 0.74, 0.6, 0.64, 0.66], [-2.31, 0.28, 0.83, 0.86, 0.92, 0.74], [-2.2, 0.25, 0.855, 0.925, 1.03, 0.74], [-1.78, 0.22, 0.87, 0.94, 1.35, 0.61],
    [-1.0, 0.2, 0.8755, 0.935, 1.385, 0.595], [-0.3, 0.19, 0.8755, 0.925, 1.392, 0.595], [0.18, 0.19, 0.8755, 0.915, 1.355, 0.585], [0.98, 0.2, 0.8755, 0.9, 0.965, 0.73],
    [1.6, 0.21, 0.868, 0.865, 0.92, 0.74], [2.08, 0.23, 0.85, 0.8, 0.85, 0.73], [2.27, 0.25, 0.83, 0.74, 0.785, 0.72], [2.32, 0.29, 0.81, 0.58, 0.63, 0.71], [2.36, 0.38, 0.75, 0.5, 0.53, 0.63]],
};
export function e34Geo() {
  const k = carKit(E34, { front: 0.27, rear: 0.3, sill: 0.25 }, COARSE), { put, glass, decal, trim, at, H } = k, BLUE = 0x1f6fb5;
  put('front', round([[-0.68, 0.985], [0.68, 0.985], [0.54, 1.325], [-0.54, 1.325]], 0.04), GAP, 0.004);
  glass.push(decal('front', round([[-0.65, 1.0], [0.65, 1.0], [0.52, 1.31], [-0.52, 1.31]], 0.04), 0.009));
  put('rear', round([[-0.65, 1.0], [0.65, 1.0], [0.55, 1.32], [-0.55, 1.32]], 0.04), GAP, 0.004);
  glass.push(decal('rear', round([[-0.62, 1.015], [0.62, 1.015], [0.53, 1.305], [-0.53, 1.305]], 0.04), 0.009));
  /** The last side window ends in the kink that every BMW has. */
  const quarter = (z: number, low: number, m: number): P2[] => [...Array.from({ length: 7 }, (_, i): P2 => { const q = z + ((-1.72 + m - z) * i) / 6; return [q, at(q)[4] - 0.062 - m]; }), [-1.86 + m, 1.05], [-1.77 + m, low], [z, low]];
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(0.85, -1.05, 0.94, 0.012), GAP, 0.004); put(side, quarter(-1.04, 0.94, 0), GAP, 0.004);
    glass.push(decal(side, k.pane(0.76, -0.2, 0.96, 0.035), 0.009), decal(side, k.pane(-0.28, -0.98, 0.96, 0.035), 0.009), decal(side, quarter(-1.07, 0.96, 0.025), 0.009));
    k.gap(side, [[0.86, 0.9], [0.92, 0.74], [0.9, 0.27]]); k.gap(side, [[-0.24, 0.92], [-0.25, 0.27]]); k.gap(side, [[-1.02, 0.93], [-1.0, 0.78], [-0.82, 0.58], [-0.78, 0.27]]);
    // the crease below the windows and the rubbing strip, carried on round the bumpers
    k.gap(side, [[2.05, 0.735], [0.9, 0.79], [-0.9, 0.81], [-2.1, 0.8]], 0.003);
    put(side, bar(-0.84, 1.1, 0.46, 0.515), BLACK, 0.009); put(side, bar(1.95, 2.3, 0.46, 0.515), BLACK, 0.009); put(side, bar(-2.3, -1.66, 0.5, 0.555), BLACK, 0.009);
    fittings(k, s, side, [0.66, 0.99], [[-0.1, 0.845], [-0.86, 0.855]], true);
    put(side, round([[2.19, 0.6], [2.315, 0.6], [2.29, 0.69], [2.19, 0.705]], 0.01), AMBER, 0.007, 0.045);
    // black roof rails
    const rail = [-1.7, -1.62, -1.0, -0.4, 0.02, 0.1].map((z, i) => new THREE.Vector3(s * 0.55, at(z)[4] + (i % 5 ? 0.045 : 0), z));
    trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 18, 0.014, 6), BLACK));
    // two round headlamps side by side in the dark band
    put('front', m(round(bar(0.17, 0.76, 0.592, 0.725), 0.015)), BLACK, 0.006, 0.045);
    for (const [x, r] of [[0.43, 0.058], [0.62, 0.064]]) {
      put('front', m(disc(x, 0.658, r)), CHROME, 0.011, 0.045); put('front', m(disc(x, 0.658, r * 0.88)), LENS, 0.015, 0.045); put('front', m(disc(x, 0.658, r * 0.4)), 0xf4f8fa, 0.019, 0.045);
    }
    for (const y of [0.625, 0.658, 0.691]) put('front', m(bar(0.18, 0.35, y - 0.004, y + 0.004)), 0x4a4f53, 0.011);
    // kidney: bright rim, dark inside, upright bars
    put('front', m(round(bar(0.012, 0.142, 0.585, 0.742), 0.03)), CHROME, 0.013, 0.045); put('front', m(round(bar(0.024, 0.13, 0.597, 0.73), 0.025)), BLACK, 0.018, 0.045);
    for (const x of [0.045, 0.068, 0.091, 0.114]) put('front', m(bar(x - 0.004, x + 0.004, 0.605, 0.722)), 0x7b8287, 0.022);
    put('front', m(round(rect(0.6, 0.36, 0.17, 0.075), 0.015)), 0xd5dbdf, 0.009, 0.045);
    // tail lamp: a tall outer part on the wing, a low inner part on the tailgate
    put('rear', m(round([[0.57, 0.64], [0.81, 0.64], [0.81, 0.84], [0.57, 0.84]], 0.015)), RED, 0.006, 0.045); put('rear', m(bar(0.585, 0.775, 0.775, 0.832)), AMBER, 0.01, 0.045);
    put('rear', m(round(bar(0.32, 0.555, 0.64, 0.765), 0.012)), RED, 0.006, 0.045); put('rear', m(bar(0.335, 0.54, 0.7, 0.755)), 0xe9dcd8, 0.01, 0.045);
    put(side, round([[-2.335, 0.64], [-2.17, 0.64], [-2.15, 0.84], [-2.31, 0.84]], 0.012), RED, 0.006, 0.045);
    k.gap('rear', m([[0.563, 0.6], [0.563, 0.9], [0.68, 0.99]]));
    trim.push(cyl(0.022, 0.022, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.48 - s * 0.03, 0.25, -H + 0.08));
  }
  put('front', bar(-0.74, 0.74, 0.46, 0.515), BLACK, 0.012); put('front', round(bar(-0.46, 0.46, 0.31, 0.415), 0.02), BLACK, 0.007);
  put('rear', bar(-0.76, 0.76, 0.5, 0.555), BLACK, 0.012); put('rear', bar(-0.56, 0.56, 0.612, 0.62), GAP, 0.004);
  // badges: white and blue quarters in a dark ring
  const by = at(2.2)[4] + 0.027, tilt = Math.atan2(at(2.12)[4] - at(2.26)[4], 0.14);
  const badge = [cyl(0.041, 0.041, 0.008, 0, 0, 0, 0x1a1c1e, 20), cyl(0.028, 0.028, 0.01, 0, 0.001, 0, 0xf2f4f5, 16), box(0.019, 0.004, 0.019, 0.0095, 0.006, 0.0095, BLUE), box(0.019, 0.004, 0.019, -0.0095, 0.006, -0.0095, BLUE)];
  for (const g of badge) trim.push(g.rotateX(tilt).translate(0, by, 2.2));
  put('rear', disc(0, 0.9, 0.041), 0x1a1c1e, 0.01, 0.045); put('rear', disc(0, 0.9, 0.028), 0xf2f4f5, 0.014, 0.045); put('rear', bar(0, 0.019, 0.9, 0.919), BLUE, 0.018, 0.045); put('rear', bar(-0.019, 0, 0.881, 0.9), BLUE, 0.018, 0.045);
  plates(k, 0.4, 0.71, k.endAt(0, 0.71, -1) - 0.014); filler(k, 1.14, 0.44);
  trim.push(box(0.36, 0.012, 0.012, 0.16, 1.02, k.endAt(0.16, 1.02, -1) - 0.02, GAP));
  return k.done();
}
