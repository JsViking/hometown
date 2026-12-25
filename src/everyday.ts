// The ordinary cars that fill the yards: no particular make, but with lamps, grilles, door gaps, windows to look through and seats.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, GAP, RED, carKit, disc, mirror, numberPlate, pipe, rect, round, type Face, type P2 } from './carkit';
import { AMBER, bar, corners, filler, fittings } from './models';
import { box, cyl, paint } from './util';

export const SEDAN: Shape = {
  name: 'седан', half: 2.25, hw: 0.88, wheel: 0.32, axles: [-1.32, 1.38], glassFrom: -1.25, glassTo: 0.55, pillars: [-0.25],
  stations: [
    [-2.25, 0.32, 0.74, 0.66, 0.7, 0.66], [-2.2, 0.28, 0.82, 0.9, 0.95, 0.72], [-2.08, 0.25, 0.855, 0.965, 1.02, 0.74], [-1.66, 0.22, 0.875, 0.975, 1.05, 0.73], [-0.85, 0.2, 0.88, 0.96, 1.39, 0.585],
    [-0.25, 0.2, 0.88, 0.95, 1.445, 0.6], [0.3, 0.2, 0.88, 0.94, 1.405, 0.59], [1.12, 0.21, 0.88, 0.92, 0.985, 0.73], [1.6, 0.22, 0.87, 0.885, 0.945, 0.73], [2.0, 0.24, 0.845, 0.8, 0.85, 0.71],
    [2.15, 0.27, 0.81, 0.71, 0.755, 0.69], [2.22, 0.32, 0.765, 0.6, 0.64, 0.65], [2.25, 0.33, 0.7, 0.52, 0.55, 0.6]],
};
export const HATCH: Shape = {
  name: 'хэтчбек', half: 2.02, hw: 0.87, wheel: 0.31, axles: [-1.2, 1.28], glassFrom: -1.5, glassTo: 0.5, pillars: [-0.98, -0.22],
  stations: [
    [-2.02, 0.34, 0.73, 0.62, 0.66, 0.64], [-1.97, 0.29, 0.81, 0.86, 0.91, 0.7], [-1.88, 0.25, 0.845, 0.97, 1.06, 0.71], [-1.5, 0.22, 0.865, 0.98, 1.41, 0.6], [-0.9, 0.2, 0.87, 0.965, 1.465, 0.61],
    [-0.2, 0.2, 0.87, 0.95, 1.48, 0.61], [0.3, 0.2, 0.87, 0.94, 1.43, 0.6], [1.1, 0.21, 0.868, 0.92, 0.985, 0.71], [1.5, 0.22, 0.855, 0.875, 0.935, 0.71], [1.8, 0.24, 0.825, 0.79, 0.84, 0.69],
    [1.94, 0.28, 0.785, 0.68, 0.725, 0.66], [2.0, 0.33, 0.73, 0.57, 0.61, 0.61], [2.02, 0.34, 0.68, 0.51, 0.54, 0.57]],
};
export const SUV: Shape = {
  name: 'внедорожник', half: 2.3, hw: 0.94, wheel: 0.38, axles: [-1.38, 1.4], glassFrom: -1.75, glassTo: 0.5, pillars: [-1.08, -0.28],
  stations: [
    [-2.3, 0.5, 0.8, 0.74, 0.78, 0.7], [-2.25, 0.38, 0.88, 0.95, 1.0, 0.77], [-2.16, 0.34, 0.915, 1.1, 1.17, 0.79], [-1.85, 0.32, 0.935, 1.14, 1.62, 0.68], [-1.1, 0.3, 0.94, 1.12, 1.715, 0.69],
    [-0.3, 0.3, 0.94, 1.1, 1.73, 0.69], [0.25, 0.3, 0.94, 1.085, 1.66, 0.67], [1.02, 0.3, 0.94, 1.07, 1.145, 0.8], [1.6, 0.31, 0.93, 1.035, 1.1, 0.8], [2.02, 0.33, 0.905, 0.96, 1.02, 0.78],
    [2.18, 0.36, 0.87, 0.87, 0.925, 0.75], [2.27, 0.42, 0.82, 0.74, 0.79, 0.7], [2.3, 0.5, 0.75, 0.66, 0.69, 0.64]],
};
export const VAN: Shape = {
  name: 'фургон', half: 2.75, hw: 1.0, wheel: 0.36, axles: [-1.75, 1.75], glassFrom: 0.72, glassTo: 1.6, pillars: [],
  stations: [
    [-2.75, 0.5, 0.95, 1.2, 2.3, 0.84], [-2.7, 0.38, 0.985, 1.22, 2.4, 0.87], [-2.4, 0.34, 1.0, 1.22, 2.42, 0.88], [0.7, 0.32, 1.0, 1.2, 2.42, 0.88], [1.2, 0.32, 1.0, 1.17, 2.25, 0.83],
    [1.98, 0.33, 0.99, 1.13, 1.25, 0.87], [2.4, 0.35, 0.965, 1.02, 1.08, 0.83], [2.6, 0.38, 0.925, 0.9, 0.95, 0.78], [2.71, 0.44, 0.86, 0.74, 0.78, 0.71], [2.75, 0.52, 0.78, 0.66, 0.69, 0.64]],
};

interface Look {
  cuts: { front: number; rear: number; sill: number };
  /** Screens: foot, top, half width at the foot and at the top. */
  screen: number[]; back?: number[];
  belt: (z: number) => number; frame: [number, number]; panes: [number, number][];
  doors: P2[][]; handles: P2[]; mirror: P2; painted: boolean;
  /** Lamps as outlines of (distance round the corner, height). */
  lamp: P2[]; bulbs: [number, number, number][]; turn: P2[]; tail: P2[]; white: P2[]; amber?: P2[];
  grille: P2[]; slats: number[]; intake: P2[]; fog?: P2;
  plate: string; frontPlate: number; rearPlate: number; lid: number; badge: [number, number];
  seats: { foot: number; front: number; rear: number; back: number };
}
function build(sh: Shape, o: Look) {
  const k = carKit(sh, o.cuts, 1.5), { put, glass, decal, trim, at, H } = k, { on, cover, stick, lay, wipers } = corners(k);
  /** Height of the reflectors and sensors in the rear bumper: on a shallow one near its upper edge. */
  const low = o.cuts.rear - (o.cuts.rear > 0.5 ? 0.045 : 0.008);
  const pane = ([y0, y1, x0, x1]: number[], m: number) => round([[-x0 + m, y0 + m * 0.7], [x0 - m, y0 + m * 0.7], [x1 - m, y1 - m * 0.7], [-x1 + m, y1 - m * 0.7]], 0.05);
  put('front', pane(o.screen, 0), GAP, 0.004); glass.push(decal('front', pane(o.screen, 0.028), 0.009));
  if (o.back) { put('rear', pane(o.back, 0), GAP, 0.004); glass.push(decal('rear', pane(o.back, 0.028), 0.009)); }
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, k.pane(...o.frame, (z) => o.belt(z) - 0.02, 0.013), GAP, 0.004);
    for (const [a, b] of o.panes) glass.push(decal(side, k.pane(a, b, o.belt, 0.036), 0.009));
    for (const d of o.doors) k.gap(side, d);
    fittings(k, s, side, o.mirror, o.handles, o.painted);
    if (s < 0) { const z = sh.axles[0] - 0.28, y = o.belt(z) - 0.17; k.gap(side, [[z, y], [z, y + 0.13], [z + 0.14, y + 0.13], [z + 0.14, y], [z, y]], 0.003); }
    k.socket(1, m(round(o.lamp, 0.02)), 0x2b3136);
    o.bulbs.forEach(([x, y, r], i) => k.bowl(1, s * x, y, r * 0.94, i > 0)); k.inside(1, m(o.turn), AMBER, 0.005); cover(1, m(round(o.lamp, 0.02)), 0.024);
    on(-1, m(round(o.tail, 0.02)), RED, 0.012); on(-1, m(o.white), 0xf0d8d4, 0.016); if (o.amber) on(-1, m(o.amber), AMBER, 0.016);
    if (o.fog) { on(1, m(round(rect(o.fog[0], o.fog[1], 0.19, 0.1), 0.03)), GAP, 0.03); on(1, m(disc(o.fog[0], o.fog[1], 0.036)), CHROME, 0.034); on(1, m(disc(o.fog[0], o.fog[1], 0.028)), 0xe6edf1, 0.037); }
    const [r] = sh.axles, top = Math.min(...o.tail.map(([x]) => x)) - 0.02;
    k.gap('rear', m([[top, o.lid], [top, Math.max(...o.tail.map((p) => p[1])) + 0.03]]), 0.004, GAP, 0.005);
    on(-1, m(round(rect(0.6, low, 0.2, 0.035), 0.01)), RED, 0.034);
    trim.push(box(0.17, 0.17, 0.012, s * (sh.hw - 0.12), 0.22, r - sh.wheel - 0.07, BLACK));
    const f = o.seats.foot;
    trim.push(paint(k.crest([[s * (at(f)[5] - 0.03), f + 0.06], [s * (at(f + 0.45)[5] - 0.02), f + 0.45], [s * (at(H - 0.2)[5] - 0.05), H - 0.2], [s * (at(H - 0.1)[5] - 0.13), H - 0.1]], 0.0035), GAP));
  }
  // grille with slats, a bright rim and a plain oval badge; dark lower parts of the bumpers
  put('front', round(o.grille.map(([x, y]): P2 => [x + Math.sign(x) * 0.012, y + (y > 0.66 ? 0.01 : -0.01)]), 0.025), CHROME, 0.007, 0.06); put('front', round(o.grille, 0.02), GAP, 0.012, 0.06);
  const gw = Math.min(...o.grille.filter(([x]) => x > 0).map(([x]) => x)) - 0.012;
  for (const y of o.slats) lay([k.strakeFront(-gw, gw, y - 0.006, y + 0.006, 0.022)], 0x3a3e41);
  o.badge.forEach((y, i) => { const p = disc(0, 0, 0.055).map(([x, q]): P2 => [x, y + q * 0.62]); put(i ? 'rear' : 'front', p, CHROME, i ? 0.012 : 0.03, 0.04); put(i ? 'rear' : 'front', p.map(([x, q]): P2 => [x * 0.8, y + (q - y) * 0.76]), 0x33383d, i ? 0.016 : 0.034, 0.04); });
  lay(k.band(1, sh.stations[8][1] + 0.01, o.cuts.front + 0.02, 0.022, sh.axles[1] + sh.wheel + 0.07), BLACK); on(1, round(o.intake, 0.02), GAP, 0.028);
  const ys = o.intake.map(([, y]) => y), iw = Math.min(...o.intake.map(([x]) => Math.abs(x))); for (const t of [0.3, 0.5, 0.7]) { const y = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * t; on(1, bar(-iw, iw, y - 0.003, y + 0.003), 0x3a3e41, 0.031); }
  lay(k.band(-1, sh.stations[2][1] + 0.02, o.cuts.rear + 0.02, 0.026, sh.axles[0] - sh.wheel - 0.07), BLACK);
  lay(k.lips(0.035, 0.01), sh === SUV ? BLACK : undefined);
  if (sh !== VAN) k.sensors(-1, low, [0.24, 0.78], 0.031);
  if (o.back && sh !== SEDAN) { const y = o.back[0]; put('rear', [[-0.012, y + 0.035], [0.012, y + 0.035], [0.3, y + 0.085], [0.3, y + 0.095]], BLACK, 0.018); put('rear', disc(0, y + 0.03, 0.024), BLACK, 0.02); }
  put('rear', bar(-0.6, 0.6, o.lid, o.lid + 0.008), GAP, 0.005);
  for (const g of numberPlate(o.plate)) trim.push(g.translate(0, o.frontPlate, H + 0.034));
  put('rear', round(bar(-0.3, 0.3, o.rearPlate - 0.075, o.rearPlate + 0.075), 0.02), 0x121315, 0.005, 0.045); stick(numberPlate(o.plate), -1, 0, o.rearPlate, 0.016);
  wipers(o.seats.foot + 0.04, o.screen[2] - 0.08);
  k.cabin({ ...o.seats, cloth: 0x3b3e42, panel: 0x26282b, roof: 0x5f5e5a }); filler(k, sh.hw * 1.3, sh.wheel + 0.12);
  trim.push(pipe(0.022, 0.12).translate(-0.5, sh.stations[1][1] - 0.02, -H + 0.05));
  return k;
}

export function sedanGeo() {
  const k = build(SEDAN, {
    cuts: { front: 0.29, rear: 0.33, sill: 0.25 }, screen: [1.025, 1.385, 0.68, 0.55], back: [1.075, 1.37, 0.65, 0.54],
    belt: (z) => 0.972 - z * 0.012, frame: [0.95, -1.42], panes: [[0.85, -0.2], [-0.28, -0.98], [-1.03, -1.34]],
    doors: [[[0.92, 0.93], [0.96, 0.75], [0.93, 0.27]], [[-0.25, 0.95], [-0.26, 0.27]], [[-1.06, 0.97], [-1.02, 0.8], [-0.87, 0.6], [-0.82, 0.27]]],
    handles: [[-0.1, 0.835], [-0.86, 0.85]], mirror: [0.73, 1.03], painted: true,
    lamp: [[0.43, 0.6], [0.72, 0.605], [0.98, 0.665], [1.08, 0.745], [0.82, 0.742], [0.46, 0.7]], bulbs: [[0.55, 0.652, 0.042], [0.7, 0.67, 0.052]], turn: [[0.8, 0.645], [0.94, 0.672], [1.03, 0.73], [0.82, 0.728]],
    tail: [[0.46, 0.73], [0.98, 0.7], [1.06, 0.9], [0.8, 0.9], [0.48, 0.86]], white: [[0.48, 0.745], [0.72, 0.735], [0.72, 0.78], [0.485, 0.785]], amber: [[0.76, 0.735], [0.96, 0.725], [0.98, 0.775], [0.76, 0.78]],
    grille: [[-0.33, 0.575], [0.33, 0.575], [0.38, 0.69], [-0.38, 0.69]], slats: [0.6, 0.63, 0.66], intake: [[-0.42, 0.3], [0.42, 0.3], [0.46, 0.365], [-0.46, 0.365]], fog: [0.64, 0.36],
    plate: 'E TX', frontPlate: 0.45, rearPlate: 0.79, lid: 0.62, badge: [0.635, 0.92], seats: { foot: 1.08, front: -0.32, rear: -1.12, back: -1.62 },
  });
  const { trim } = k;
  trim.push(paint(new RoundedBoxGeometry(0.62, 0.022, 0.02, 2, 0.008).translate(0, 0.875, k.endAt(0, 0.875, -1) - 0.008), CHROME), box(0.3, 0.014, 0.02, 0, k.topAt(0, -1.52) + 0.012, -1.52, RED));
  return k.done();
}
export function hatchGeo() {
  const k = build(HATCH, {
    cuts: { front: 0.3, rear: 0.38, sill: 0.25 }, screen: [1.025, 1.41, 0.66, 0.55], back: [1.02, 1.385, 0.62, 0.53],
    belt: (z) => 0.97 - z * 0.02, frame: [0.92, -1.5], panes: [[0.82, -0.17], [-0.26, -0.94], [-1.04, -1.44]],
    doors: [[[0.9, 0.93], [0.93, 0.75], [0.9, 0.27]], [[-0.22, 0.95], [-0.23, 0.27]], [[-0.99, 0.97], [-0.96, 0.8], [-0.79, 0.6], [-0.74, 0.27]]],
    handles: [[-0.08, 0.84], [-0.8, 0.86]], mirror: [0.7, 1.03], painted: true,
    lamp: [[0.4, 0.6], [0.66, 0.6], [0.94, 0.67], [1.1, 0.79], [0.88, 0.79], [0.45, 0.69]], bulbs: [[0.56, 0.645, 0.045], [0.72, 0.685, 0.05]], turn: [[0.84, 0.675], [0.95, 0.7], [1.05, 0.775], [0.9, 0.775]],
    tail: [[0.55, 0.8], [0.94, 0.78], [1.0, 0.99], [0.66, 1.0], [0.58, 0.9]], white: [[0.59, 0.815], [0.78, 0.805], [0.78, 0.855], [0.6, 0.86]], amber: [[0.8, 0.805], [0.93, 0.8], [0.945, 0.85], [0.8, 0.855]],
    grille: [[-0.27, 0.585], [0.27, 0.585], [0.32, 0.655], [-0.32, 0.655]], slats: [0.605, 0.633], intake: [[-0.44, 0.31], [0.44, 0.31], [0.38, 0.385], [-0.38, 0.385]], fog: [0.62, 0.38],
    plate: 'A HP', frontPlate: 0.46, rearPlate: 0.76, lid: 0.61, badge: [0.62, 0.93], seats: { foot: 1.06, front: -0.3, rear: -1.05, back: -1.68 },
  });
  k.put('rear', [[-0.02, 1.045], [0.02, 1.045], [-0.32, 1.085], [-0.32, 1.072]], BLACK, 0.02); k.put('rear', disc(0, 1.035, 0.024), BLACK, 0.02); k.put('rear', rect(0, 1.392, 0.3, 0.012), RED, 0.014);
  k.body.push(k.plain(new RoundedBoxGeometry(1.06, 0.024, 0.13, 2, 0.01).translate(0, k.at(-1.53)[4] + 0.01, -1.56)));
  return k.done();
}
export function suvGeo() {
  const k = build(SUV, {
    cuts: { front: 0.48, rear: 0.64, sill: 0.46 }, screen: [1.185, 1.625, 0.75, 0.61], back: [1.18, 1.58, 0.71, 0.61],
    belt: (z) => 1.125 - z * 0.02, frame: [0.88, -1.86], panes: [[0.79, -0.23], [-0.32, -1.03], [-1.13, -1.78]],
    doors: [[[0.86, 1.08], [0.9, 0.9], [0.88, 0.47]], [[-0.28, 1.1], [-0.29, 0.47]], [[-1.08, 1.13], [-1.09, 0.96], [-0.9, 0.7], [-0.83, 0.47]]],
    handles: [[-0.13, 0.98], [-0.92, 0.995]], mirror: [0.68, 1.2], painted: false,
    lamp: [[0.46, 0.73], [0.96, 0.76], [1.08, 0.86], [1.0, 0.905], [0.47, 0.88]], bulbs: [[0.57, 0.808, 0.056], [0.74, 0.822, 0.06]], turn: [[0.86, 0.785], [0.95, 0.795], [1.03, 0.862], [0.86, 0.878]],
    tail: [[0.7, 0.8], [0.98, 0.78], [0.97, 1.13], [0.74, 1.13]], white: [[0.73, 0.9], [0.95, 0.89], [0.95, 0.955], [0.735, 0.96]], amber: [[0.735, 0.97], [0.95, 0.965], [0.95, 1.02], [0.735, 1.025]],
    grille: [[-0.37, 0.7], [0.37, 0.7], [0.4, 0.86], [-0.4, 0.86]], slats: [0.73, 0.765, 0.8, 0.835], intake: [[-0.5, 0.39], [0.5, 0.39], [0.45, 0.45], [-0.45, 0.45]], fog: [0.68, 0.44],
    plate: 'O CT', frontPlate: 0.555, rearPlate: 0.9, lid: 0.66, badge: [0.785, 1.07], seats: { foot: 0.98, front: -0.36, rear: -1.18, back: -1.95 },
  });
  const { trim } = k, c = corners(k);
  for (const s of [1, -1]) { c.lay([k.strake(s, 0.94, -0.9, 0.33, 0.47, 0.02)], BLACK); c.lay([k.strake(s, 0.88, -0.86, 0.62, 0.68, 0.014)], BLACK); }
  c.rails(0.62, [-1.72, -1.62, -1.0, -0.4, 0.05, 0.16], 0x7f8487, 0.017, 0.055);
  k.put('rear', [[-0.02, 1.205], [0.02, 1.205], [-0.38, 1.245], [-0.38, 1.23]], BLACK, 0.02); k.put('rear', disc(0, 1.195, 0.026), BLACK, 0.02); trim.push(box(0.34, 0.014, 0.012, 0, k.at(-1.86)[4] - 0.01, -1.9, RED));
  return k.done();
}
export function vanGeo() {
  const k = build(VAN, {
    cuts: { front: 0.6, rear: 0.62, sill: 0.42 }, screen: [1.29, 2.16, 0.83, 0.74],
    belt: (z) => (z > 1.35 ? 1.2 : 1.24), frame: [1.86, 0.7], panes: [[1.76, 0.78]],
    doors: [[[1.72, 1.18], [1.6, 0.98], [1.35, 0.88], [1.26, 0.45]], [[0.66, 2.3], [0.64, 0.44]], [[0.5, 2.28], [0.48, 0.44]], [[-0.72, 2.28], [-0.72, 0.44], [0.48, 0.44]]],
    handles: [[0.8, 1.06], [0.36, 1.06]], mirror: [1.6, 1.42], painted: false,
    lamp: [[0.52, 0.77], [0.84, 0.77], [1.0, 0.86], [1.06, 1.02], [0.92, 1.01], [0.56, 0.9]], bulbs: [[0.66, 0.835, 0.052], [0.82, 0.872, 0.062]], turn: [[0.92, 0.86], [0.99, 0.89], [1.03, 1.0], [0.94, 0.99]],
    tail: [[0.87, 0.86], [1.0, 0.86], [1.0, 1.42], [0.87, 1.42]], white: [[0.88, 0.98], [0.99, 0.98], [0.99, 1.07], [0.88, 1.07]], amber: [[0.88, 1.09], [0.99, 1.09], [0.99, 1.18], [0.88, 1.18]],
    grille: [[-0.42, 0.69], [0.42, 0.69], [0.46, 0.83], [-0.46, 0.83]], slats: [0.72, 0.76, 0.8], intake: [[-0.55, 0.44], [0.55, 0.44], [0.5, 0.52], [-0.5, 0.52]],
    plate: 'T KM', frontPlate: 0.6, rearPlate: 0.86, lid: 0.64, badge: [0.76, 1.5], seats: { foot: 1.86, front: 0.62, rear: 0.4, back: 0.3 },
  });
  const { trim } = k, c = corners(k), gap = (p: P2[]) => k.gap('rear', p, 0.005, GAP, 0.006);
  // two rear doors on hinges, rubbing strips, the rail of the sliding door, a wall behind the seats
  gap([[0, 0.65], [0, 2.3]]); for (const s of [1, -1]) {
    gap([[s * 0.84, 0.65], [s * 0.84, 1.3], [s * 0.76, 2.28]]); for (const y of [0.78, 1.95]) trim.push(box(0.05, 0.09, 0.03, s * 0.8, y, k.endAt(0.8, y, -1) - 0.006, BLACK));
    c.lay([k.strake(s, 1.2, -1.2, 0.62, 0.74, 0.018)], BLACK); c.lay([k.strake(s, -0.75, -2.35, 1.255, 1.285, 0.01)], BLACK);
    k.gap(s > 0 ? 'left' : 'right', [[-0.85, 1.45], [-0.85, 2.1], [-2.4, 2.1], [-2.4, 1.45], [-0.85, 1.45]], 0.007, 0x9a9d9e, 0.004);
  }
  trim.push(box(0.04, 0.16, 0.03, -0.05, 1.1, k.endAt(0.05, 1.1, -1) - 0.014, BLACK), box(1.6, 1.5, 0.03, 0, 1.45, 0.45, 0x4a4946), box(0.3, 0.02, 0.012, 0, 2.33, k.endAt(0, 2.33, -1) - 0.006, RED));
  return k.done();
}
