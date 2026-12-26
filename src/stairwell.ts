// Inside entrance 4 of 2 к2, after photos: the glazed partition, the stair with yellow risers and rails for prams, letter boxes, the corridor with the lift,
// and the stairs up to the fourth floor, where a lattice shuts the way on. Walls, slabs and doors are boxes: the same boxes stop the light (bakeworker.ts) and whoever walks here.
import * as THREE from 'three/webgpu';
import { T, noiseTexture } from './util';
import { AMOUNT, layer, surfaceAt } from './textures';
import { EVENING } from './hour';
import { Sheet, fit, type Cell, type Pen } from './busstop';
import type { Bake, Baked } from './bakeworker';
import type { Room } from './collision';
import { DOOR_H, GAP, Lift, leaf, lining, stopper, type Shaft } from './lift';

/** Own axes are those of the entrance: x to the right as one faces the wall, z out of it, y from the asphalt. */
export type V = [number, number, number];
export type Box = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];
const FOOT = 0.48, FIRST = 1.44, FH = 2.8, HALF = FH / 2, RISE = HALF / 9, RUN = 0.3;
/** Lobby, landing, corridor and stairs in plan. */
const LL = -0.62, LR = 1.75, NICHE = 2.2, BACK = -5.75, EDGE = -4.15, LIFT = -4.3, HL = -1.75, FRONT = -0.3, END = -6.6, SL = -3.82, SR = -0.92, SA = -2.27, SB = -2.47;
/** Pieces of this size are never left out. */
const BACKING = 50;
/** The opening of the street door. */
export const DOORWAY = { x0: 0.145, x1: 1.1, top: 2.49 };
/** Middles of the panes in the wall over the half landings, and their heights above a floor. */
const PANES = [-2.24, -3.48], PANE_Y: [number, number] = [0.18, 1.02];
export const PAINT = 0, LIME = 1, TILE = 2, STONE = 3, ENAMEL = 4, DARK = 5, GLOW = 6, WORN = 7, OLD = 8, RISER = 9;
const TEAL = 0x4cdac4, WHITE = 0xd9dcd8, GREY = 0x9a9d98, STEEL = 0xa9aca9, SAND = 0xb9b3a0, DIM = 0x9a9b95, BLACK = 0x17161a, BROWN = 0x3a211b, FLOOR = 0x8d8578, OCHRE = 0xc08a26;

/** Collects surfaces, what stops light, and lamps of one part of the house. */
export class Part {
  quads: { a: V; b: V; c: V; d: V; kind: number; color: THREE.Color; size: number; glow: number }[] = [];
  solid: { box: Box; color: THREE.Color }[] = [];
  walls: Box[] = [];
  lamps: number[] = [];
  quad(a: V, b: V, c: V, d: V, kind: number, color: number, size = 0.17, glow = 1) { this.quads.push({ a, b, c, d, kind, color: new THREE.Color(color), size, glow }); }
  /** A box; `stop` makes it stop light, `wall` people as well. */
  box([x0, x1, y0, y1, z0, z1]: Box, kind: number, color: number, how: '' | 'stop' | 'wall' = '', top?: [number, number]) {
    const q = (a: V, b: V, c: V, d: V, k = kind, h = color) => this.quad(a, b, c, d, k, h, how ? 0.17 : 0.6);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], ...(top ?? [])); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ...(top && how ? [LIME, WHITE] : []));
    if (how) this.solid.push({ box: [x0, x1, y0, y1, z0, z1], color: new THREE.Color(kind === LIME ? WHITE : color) });
    if (how === 'wall') this.walls.push([x0, x1, y0, y1, z0, z1]);
  }
  /** A round bar as a six-sided prism. */
  bar(p: V, q: V, r: number, color: number, kind = ENAMEL, flat = 1) {
    const d = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize(), u = new THREE.Vector3(0, 1, 0).cross(d); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const w = d.clone().cross(u);
    const n = r > 0.019 ? 10 : 6, at = (o: V, i: number): V => { const a = ((i + 0.5) * 2 * Math.PI) / n, c = Math.cos(a) * r, s = Math.sin(a) * r * flat; return [o[0] + u.x * c + w.x * s, o[1] + u.y * c + w.y * s, o[2] + u.z * c + w.z * s]; };
    for (let i = 0; i < n; i++) this.quad(at(p, i), at(p, i + 1), at(q, i + 1), at(q, i), kind, color, 0.5);
    for (let i = 1; i < n - 1; i += 2) { this.quad(at(q, 0), at(q, i), at(q, i + 1), at(q, i + 2), kind, color, 1); this.quad(at(p, 0), at(p, i + 2), at(p, i + 1), at(p, i), kind, color, 1); }
  }
  lamp(p: V, k: V, bounce: number, d: V = [0, 0, 0]) { this.lamps.push(...p, ...k, ...d, bounce); }
}

/** Places things on a wall: `u` along it to the right as one looks at it, `y` up, `d` out of it. */
export interface Face { at(u: number, d: number): [number, number] }
export const face = (o: [number, number], u: [number, number], n: [number, number]): Face => ({ at: (a, d) => [o[0] + u[0] * a + n[0] * d, o[1] + u[1] * a + n[1] * d] });
export const on = (p: Part, f: Face, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, kind: number, color: number, how: '' | 'stop' | 'wall' = '') => {
  const a = f.at(u0, d0), b = f.at(u1, d1); p.box([Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[1], b[1]), Math.max(a[1], b[1])], kind, color, how);
};
export const spot = (f: Face, u: number, y: number, d: number): V => { const [x, z] = f.at(u, d); return [x, y, z]; };
/** A round thing on a wall: a button, a lock, the head of a screw. */
export const disc = (p: Part, f: Face, u: number, y: number, r: number, d0: number, d1: number, kind: number, color: number, n = 12) => {
  const at = (i: number, d: number) => { const a = (i * 2 * Math.PI) / n; return spot(f, u + Math.cos(a) * r, y + Math.sin(a) * r, d); };
  for (let i = 0; i < n; i++) p.quad(at(i, d0), at(i + 1, d0), at(i + 1, d1), at(i, d1), kind, color, 1); for (let i = 1; i < n - 1; i += 2) p.quad(at(0, d1), at(i, d1), at(i + 1, d1), at(i + 2, d1), kind, color, 1);
};
/** A wire or a tube along a wall through points [u, y, d]. */
export const wire = (p: Part, f: Face, pts: V[], r: number, color: number, kind = ENAMEL) => { for (let i = 0; i + 1 < pts.length; i++) p.bar(spot(f, ...pts[i]), spot(f, ...pts[i + 1]), r, color, kind); };
const FAR = face([0, BACK], [1, 0], [0, 1]), LEFT_END = face([END, 0], [0, -1], [1, 0]), RIGHT_END = face([SR, 0], [0, 1], [-1, 0]), LIFT_WALL = face([0, LIFT], [-1, 0], [0, -1]);
const LOBBY_L = face([LL, 0], [0, -1], [1, 0]), NICHE_R = face([NICHE, 0], [0, 1], [-1, 0]), STAIR_L = face([SL, 0], [0, -1], [1, 0]), STAIR_R = face([SR, 0], [0, 1], [-1, 0]);

/** The lift that stops at the floors and the one that stops half a floor higher. */
const LIFT_A = { f: LIFT_WALL, u: 5.05, button: 4.12, travel: 0.5 }, LIFT_B = { f: STAIR_L, u: 0.98, button: 1.86, travel: 0.42 };

/** Door of a flat: a stepped frame, hinges, a lever on its plate, two locks and a spyhole; `panels` presses rows of fields into it. */
function flatDoor(p: Part, f: Face, u: number, y: number, color: number, panels = false) {
  const w = 0.46, h = 2.06, S = 0xbdbaae, B = 0xc4ab66, F = [[u - w - 0.075, u - w - 0.02, y, y + h + 0.075, 0.045], [u + w + 0.02, u + w + 0.075, y, y + h + 0.075, 0.045], [u - w - 0.02, u + w + 0.02, y + h + 0.02, y + h + 0.075, 0.045], [u - w - 0.02, u - w - 0.004, y, y + h + 0.02, 0.03], [u + w + 0.004, u + w + 0.02, y, y + h + 0.02, 0.03], [u - w - 0.004, u + w + 0.004, y + h + 0.004, y + h + 0.02, 0.03]];
  for (const [a, b, c, d, o] of F) on(p, f, a, b, c, d, 0, o, DARK, color);
  on(p, f, u - w, u + w, y + 0.02, y + h, 0, 0.036, DARK, color); on(p, f, u - w - 0.02, u + w + 0.02, y, y + 0.018, 0, 0.055, ENAMEL, 0x6f6a60);
  if (panels) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) { const a = u - 0.37 + c * 0.255, b = y + 0.14 + r * 0.38; on(p, f, a, a + 0.23, b, b + 0.28, 0.036, 0.042, DARK, color); on(p, f, a + 0.018, a + 0.212, b + 0.018, b + 0.262, 0.042, 0.047, DARK, color); on(p, f, a + 0.045, a + 0.185, b + 0.045, b + 0.235, 0.047, 0.053, DARK, color); }
  for (const v of [0.32, 1.72]) wire(p, f, [[u - w - 0.012, y + v, 0.052], [u - w - 0.012, y + v + 0.13, 0.052]], 0.011, 0x4a4742);
  const o = panels ? 0.053 : 0.036, k = u + 0.365;
  on(p, f, k - 0.021, k + 0.021, y + 0.93, y + 1.16, o, o + 0.008, ENAMEL, S); disc(p, f, k, y + 1.09, 0.017, o + 0.008, o + 0.03, ENAMEL, S); wire(p, f, [[k, y + 1.09, o + 0.02], [k, y + 1.09, o + 0.05], [k - 0.03, y + 1.092, o + 0.054], [k - 0.125, y + 1.085, o + 0.05]], 0.0095, 0xcfccc0);
  on(p, f, k - 0.004, k + 0.004, y + 0.975, y + 1.0, o + 0.008, o + 0.0095, DARK, 0x08080a); disc(p, f, k, y + 1.3, 0.03, o, o + 0.009, ENAMEL, S, 16); disc(p, f, k, y + 1.3, 0.012, o + 0.009, o + 0.013, ENAMEL, B); on(p, f, k - 0.003, k + 0.003, y + 1.292, y + 1.308, o + 0.013, o + 0.0145, DARK, 0x08080a);
  disc(p, f, u, y + 1.5, 0.017, o, o + 0.006, ENAMEL, B); disc(p, f, u, y + 1.5, 0.009, o + 0.006, o + 0.008, DARK, 0x07080a);
  // the bell and its wire
  on(p, f, u + 0.6, u + 0.65, y + 1.3, y + 1.39, 0, 0.018, ENAMEL, 0xe2e0d6); disc(p, f, u + 0.625, y + 1.345, 0.013, 0.018, 0.024, ENAMEL, 0xb8b4a6); wire(p, f, [[u + 0.625, y + 1.39, 0.006], [u + 0.623, y + 1.9, 0.006], [u + 0.61, y + 2.2, 0.006], [u + 0.5, y + 2.22, 0.006]], 0.0035, 0xd8d8cc);
}
/** Grey steel portal of a lift with two leaves, the indicator over it, the button beside it. */
function lift(p: Part, f: Face, u: number, y: number, button: number, still: boolean, reader = false) {
  const w = 0.52, h = 2.04, D = 0.13, T0 = y + h, screw = (a: number, b: number, d: number) => { disc(p, f, a, b, 0.0055, d, d + 0.002, ENAMEL, 0x8a8d8e, 8); };
  for (const s of [-1, 1]) on(p, f, Math.min(u + s * w, u + s * (w + 0.17)), Math.max(u + s * w, u + s * (w + 0.17)), y, T0 - 0.002, 0, D, ENAMEL, STEEL, 'stop');
  on(p, f, u - w - 0.17, u + w + 0.17, T0, T0 + 0.32, 0, D, ENAMEL, STEEL, 'stop');
  // the seams of the portal and its folded edge
  on(p, f, u - w - 0.17, u + w + 0.17, T0 - 0.004, T0, 0, D - 0.004, DARK, 0x2a2c2d); for (const s of [-1, 1]) { const a = u + s * (w + 0.006); on(p, f, a - 0.006, a + 0.006, y, T0 - 0.004, D, D + 0.005, ENAMEL, 0xb7bab8); const b = u + s * (w + 0.164); on(p, f, b - 0.006, b + 0.006, y, T0 + 0.32, D, D + 0.005, ENAMEL, 0xb7bab8); }
  // the sill with its grooves
  on(p, f, u - w, u + w, y, y + 0.012, 0, D, ENAMEL, 0x77797a); for (const d of [0.035, 0.06, 0.085]) on(p, f, u - w, u + w, y + 0.012, y + 0.0135, d, d + 0.008, DARK, 0x1c1c1d);
  lining(p, f, u, y); if (still) for (const q of [-1, 1]) leaf(p, f, u, y, q); { const [a, , , , c] = stopper({ f, u } as Shaft, y), b = stopper({ f, u } as Shaft, y); p.solid.push({ box: [a, b[1], b[2], b[3], c, b[5]], color: new THREE.Color(0xa4a9aa) }); }
  // the indicator: a brushed plate with four screws, a dark frame, a blue screen with an arrow and a digit
  on(p, f, u - 0.26, u + 0.26, T0 + 0.07, T0 + 0.25, D, D + 0.006, ENAMEL, 0xc2c5c5); for (const a of [-0.24, 0.24]) for (const b of [0.09, 0.23]) screw(u + a, T0 + b, D + 0.006);
  on(p, f, u - 0.075, u + 0.075, T0 + 0.095, T0 + 0.225, D + 0.006, D + 0.013, DARK, 0x101318); on(p, f, u - 0.055, u + 0.055, T0 + 0.112, T0 + 0.208, D + 0.013, D + 0.0145, GLOW, 0x2f6fe0);
  // the button: a white rim, a black glass, two rings
  const b = button; on(p, f, b - 0.055, b + 0.055, y + 0.99, y + 1.21, 0, 0.014, ENAMEL, 0xdcdeda); on(p, f, b - 0.034, b + 0.034, y + 1.02, y + 1.18, 0.014, 0.018, DARK, 0x101114);
  for (const v of [1.075, 1.12]) { disc(p, f, b, y + v, 0.0125, 0.018, 0.021, ENAMEL, 0xcfd1d2); disc(p, f, b, y + v, 0.0085, 0.021, 0.0235, ENAMEL, 0x9a9da0); } for (const a of [-0.045, 0.045]) for (const v of [1.0, 1.2]) disc(p, f, b + a, y + v, 0.004, 0.014, 0.016, ENAMEL, 0x9b9d9b, 6);
  if (reader) { on(p, f, b - 0.05, b + 0.05, y + 1.3, y + 1.48, 0, 0.035, DARK, 0x131418); on(p, f, b - 0.042, b + 0.042, y + 1.308, y + 1.472, 0.035, 0.039, DARK, 0x1b1c21); disc(p, f, b + 0.012, y + 1.42, 0.016, 0.039, 0.042, DARK, 0x2a2d34); on(p, f, b - 0.004, b + 0.004, y + 1.33, y + 1.338, 0.039, 0.0405, GLOW, 0x2bd15a); }
}
/** The electricity cabinet: two tall doors above, four meters behind little windows below. */
function meters(p: Part, u: number, y: number) {
  const C = 0x9da198, f = FAR, edge = (a: number, b: number, c: number, d: number, o: number, col: number) => { on(p, f, a, b, c, d, 0.035, o, ENAMEL, col); on(p, f, a + 0.008, b - 0.008, c + 0.008, d - 0.008, o, o + 0.003, ENAMEL, col); };
  on(p, f, u - 0.63, u + 0.63, y + 0.65, y + 2.19, 0, 0.035, ENAMEL, 0x868a82); for (const [a, b] of [[u - 0.63, u - 0.61], [u + 0.61, u + 0.63]]) on(p, f, a, b, y + 0.65, y + 2.19, 0.035, 0.045, ENAMEL, 0x979b92);
  edge(u - 0.6, u + 0.12, y + 1.36, y + 2.16, 0.05, C); edge(u + 0.14, u + 0.6, y + 0.68, y + 2.16, 0.05, C); edge(u - 0.6, u + 0.12, y + 0.68, y + 1.34, 0.066, 0xa6aaa1);
  // hinges on the left, triangular locks on the right
  for (const v of [0.8, 1.2, 1.5, 2.0]) wire(p, f, [[u - 0.607, y + v, 0.055], [u - 0.607, y + v + 0.07, 0.055]], 0.0085, 0x7c8078);
  for (const [a, v, d] of [[u + 0.085, 1.74, 0.053], [u + 0.18, 1.44, 0.053], [u + 0.085, 1.02, 0.069]]) { disc(p, f, a, y + v, 0.015, d, d + 0.007, ENAMEL, 0x6f726d); disc(p, f, a, y + v, 0.007, d + 0.007, d + 0.008, DARK, 0x0c0d0d, 3); }
  // two pairs of windows in one light frame each, a red eye in some, a label under every one
  for (let r = 0; r < 2; r++) { const b = y + 0.86 + r * 0.27; on(p, f, u - 0.5, u - 0.05, b - 0.012, b + 0.112, 0.069, 0.074, ENAMEL, 0xb1b4aa); }
  for (let i = 0; i < 4; i++) { const a = u - 0.41 + (i % 2) * 0.27, b = y + 0.86 + (i >> 1) * 0.27; on(p, f, a - 0.062, a + 0.062, b, b + 0.1, 0.074, 0.0755, DARK, 0x121819); on(p, f, a - 0.035, a + 0.03, b + 0.035, b + 0.07, 0.0755, 0.0762, DARK, 0x232c2a); on(p, f, a - 0.045, a + 0.045, b - 0.055, b - 0.028, 0.069, 0.0705, ENAMEL, 0xd5d6cd); if (i === 1 || i === 2) disc(p, f, a + 0.03, b + 0.075, 0.007, 0.0755, 0.078, GLOW, 0xff2412, 8); }
  // the tubes that feed it
  for (const [a, k] of [[-0.3, 0.013], [-0.24, 0.013], [0.36, 0.018]]) wire(p, f, [[u + a, y + 2.19, 0.022], [u + a, y + 2.5, 0.022]], k, 0xcfd6cd, PAINT);
}
/** A long lamp on its box, high on the far wall, and the pipe with the wires. */
function wallLamp(p: Part, u: number, y: number, lit: boolean) {
  const f = FAR, G = 0x777b7c;
  on(p, f, u - 0.2, u + 0.2, y + 2.0, y + 2.2, 0, 0.17, ENAMEL, G); on(p, f, u - 0.205, u + 0.205, y + 2.185, y + 2.205, 0, 0.177, ENAMEL, 0x888c8c); on(p, f, u - 0.004, u + 0.004, y + 2.0, y + 2.185, 0.17, 0.172, DARK, 0x3b3e3f); disc(p, f, u + 0.12, y + 2.1, 0.012, 0.17, 0.175, ENAMEL, 0xa5a8a6);
  // the tube between its two holders under a bent sheet
  on(p, f, u - 0.26, u + 0.26, y + 2.225, y + 2.24, 0.01, 0.12, ENAMEL, 0xd6d6d0); on(p, f, u - 0.26, u + 0.26, y + 2.24, y + 2.35, 0.01, 0.018, ENAMEL, 0xe2e2dc); for (const s of [-1, 1]) on(p, f, u + s * 0.245 - 0.014, u + s * 0.245 + 0.014, y + 2.24, y + 2.325, 0.018, 0.095, ENAMEL, 0xdcdbd2);
  wire(p, f, [[u - 0.231, y + 2.285, 0.058], [u + 0.231, y + 2.285, 0.058]], 0.024, lit ? 0xffe6b4 : 0xd6d6cc, lit ? GLOW : ENAMEL);
  if (lit) for (const o of [-0.15, 0, 0.15]) p.lamp([u + o, y + 2.33, BACK + 0.24], [1.5, 1.38, 1.1], o ? 0 : 3);
  wire(p, f, [[END + 0.1, y + 2.44, 0.03], [SR - 0.1, y + 2.44, 0.03]], 0.014, 0xcfd6cd, PAINT); wire(p, f, [[u + 0.12, y + 2.35, 0.03], [u + 0.12, y + 2.44, 0.03]], 0.01, 0xcfd6cd, PAINT);
  // clips, a white duct, wires that hang out of the box
  for (let a = END + 0.35; a < SR - 0.2; a += 0.62) on(p, f, a - 0.009, a + 0.009, y + 2.42, y + 2.46, 0, 0.047, ENAMEL, 0xb9beb8); on(p, f, u - 1.45, u - 0.62, y + 2.3, y + 2.335, 0, 0.022, ENAMEL, 0xdfe0da); on(p, f, u - 0.665, u - 0.62, y + 2.335, y + 2.43, 0, 0.022, ENAMEL, 0xdfe0da);
  wire(p, f, [[u + 0.2, y + 2.05, 0.05], [u + 0.235, y + 1.985, 0.045], [u + 0.29, y + 1.97, 0.03], [u + 0.34, y + 2.02, 0.012], [u + 0.36, y + 2.2, 0.01]], 0.0055, 0xb9c4b8); wire(p, f, [[u + 0.2, y + 2.09, 0.06], [u + 0.25, y + 2.03, 0.05], [u + 0.31, y + 2.05, 0.02], [u + 0.33, y + 2.42, 0.01]], 0.0045, 0x2b2c2c);
}
/** An old lamp with a grey glass that does not burn. */
function deadLamp(p: Part, f: Face, u: number, y: number) {
  on(p, f, u - 0.24, u + 0.24, y, y + 0.075, 0, 0.045, ENAMEL, 0x8b8f8a); on(p, f, u - 0.2, u + 0.2, y + 0.008, y + 0.067, 0.045, 0.085, DARK, 0x4c4a40); for (const s of [-1, 1]) { on(p, f, u + s * 0.22 - 0.02, u + s * 0.22 + 0.02, y - 0.004, y + 0.079, 0.045, 0.09, ENAMEL, 0xc9c9c0); disc(p, f, u + s * 0.22, y + 0.037, 0.006, 0.09, 0.092, ENAMEL, 0x7b7d79, 8); }
  wire(p, f, [[u - 0.24, y + 0.04, 0.015], [u - 0.34, y + 0.045, 0.012], [u - 0.36, y + 0.2, 0.012]], 0.0055, 0xb9c4b8);
}
/** Rows of letter boxes hanging on a wall: every column is a cabinet of its own with six flaps, a lock and a window for the name on each. */
function letters(p: Part, f: Face, u: number, y: number, columns: number) {
  const W = 0.36, H = 0.135, D = 0.2;
  for (let c = 0; c < columns; c++) {
    const a = u + c * W, o = (c % 2) * 0.006; on(p, f, a + 0.002, a + W - 0.002, y - 0.02, y + 6 * H, 0, D + o, ENAMEL, 0xb6bab8, 'stop'); on(p, f, a, a + W, y + 6 * H, y + 6 * H + 0.012, 0, D + o + 0.014, ENAMEL, 0xc4c8c5);
    for (let r = 0; r < 6; r++) {
      const b = y + r * H, d = D + o, bent = c === 1 && r === 2 ? 0.02 : 0;
      on(p, f, a + 0.014, a + W - 0.014, b + H - 0.03, b + H - 0.006, d, d + 0.002, DARK, 0x0b0c0d); on(p, f, a + 0.012, a + W - 0.012, b, b + H - 0.032, d, d + 0.009, ENAMEL, 0xcbcfcc);
      if (bent) p.quad(spot(f, a + 0.012, b + 0.09, d + 0.009), spot(f, a + W - 0.012, b + 0.09, d + 0.009), spot(f, a + W - 0.012, b + H - 0.03, d + 0.035), spot(f, a + 0.012, b + H - 0.03, d + 0.03), ENAMEL, 0xcbcfcc); else on(p, f, a + 0.012, a + W - 0.012, b + H - 0.036, b + H - 0.03, d + 0.009, d + 0.014, ENAMEL, 0xd7dad7);
      disc(p, f, a + 0.05, b + 0.055, 0.0125, d + 0.009, d + 0.015, ENAMEL, 0x9ba09f); on(p, f, a + 0.0475, a + 0.0525, b + 0.049, b + 0.061, d + 0.015, d + 0.016, DARK, 0x0b0b0c);
      on(p, f, a + 0.125, a + 0.275, b + 0.036, b + 0.074, d + 0.009, d + 0.0115, ENAMEL, 0xb4b8b6); on(p, f, a + 0.131, a + 0.269, b + 0.041, b + 0.069, d + 0.0115, d + 0.0122, ENAMEL, (r * 5 + c * 3) % 4 ? 0xe6e6df : 0x9fa3a1);
      if ((r * 7 + c * 5) % 9 === 2) p.quad(spot(f, a + 0.09, b + H - 0.022, d + 0.001), spot(f, a + 0.27, b + H - 0.022, d + 0.001), spot(f, a + 0.275, b + H - 0.012, d + 0.05), spot(f, a + 0.095, b + H - 0.008, d + 0.055), STONE, 0xdedcd0, 1); // a leaflet sticks out
    }
  }
}
/** Nine steps between x0 and x1 from `zs`, towards +z or -z. A strip beside the wall is painted, the middle is trodden bare. */
function flight(p: Part, x0: number, x1: number, zs: number, dir: 1 | -1, y0: number, wall: number) {
  const strip = wall > (x0 + x1) / 2 ? [x0, x1 - 0.17, x1] : [x0, x0 + 0.17, x1], under = (i: number) => y0 + i * RISE - 0.17;
  const flat = (a: number, b: number, y: number, z0: number, z1: number, k: number, c: number) => { const lo = Math.min(z0, z1), hi = Math.max(z0, z1); p.quad([a, y, hi], [b, y, hi], [b, y, lo], [a, y, lo], k, c); };
  for (let i = 0; i < 9; i++) {
    const z = zs + dir * RUN * i, z1 = z + dir * RUN, y = y0 + i * RISE, top = y + RISE;
    if (dir < 0) p.quad([x0, y, z], [x1, y, z], [x1, top, z], [x0, top, z], STONE, 0xa7a99f); else p.quad([x1, y, z], [x0, y, z], [x0, top, z], [x1, top, z], STONE, 0xa7a99f);
    p.box([x0, x1, top - 0.02, top + 0.001, Math.min(z, z - dir * 0.012), Math.max(z, z - dir * 0.012)], OLD, 0xb4b5ab);
    if (i === 8) break;
    for (let s = 0; s < 2; s++) { const painted = strip[s + 1] - strip[s] < 0.2; flat(strip[s], strip[s + 1], top, z, z1, painted ? STONE : WORN, painted ? 0xb1b2a9 : FLOOR); }
    // the sides, and the smooth slab under the steps
    const u0 = under(i), u1 = under(i + 1), S = 0xa3a69f;
    for (const [x, turn] of [[x1, dir < 0], [x0, dir > 0]] as const) { const a: V = [x, u0, z], b: V = [x, u1, z1], c: V = [x, top, z1], d: V = [x, top, z]; if (turn) p.quad(a, b, c, d, STONE, S); else p.quad(b, a, d, c, STONE, S); }
    if (dir > 0) p.quad([x0, u0, z], [x1, u0, z], [x1, u1, z1], [x0, u1, z1], LIME, 0xc3c8c4); else p.quad([x1, u0, z], [x0, u0, z], [x0, u1, z1], [x1, u1, z1], LIME, 0xc3c8c4);
    p.solid.push({ box: [x0, x1, y - 0.03, top - 0.004, Math.min(z, z1), Math.max(z, z1)], color: new THREE.Color(0x8b8880) });
    // the grey border on the wall
    const w = wall + (wall > (x0 + x1) / 2 ? -0.004 : 0.004), h = 0.16, a: V = [w, top - RISE, z], b: V = [w, top, z1], c: V = [w, top + h, z1], d: V = [w, top - RISE + h, z];
    if ((wall > (x0 + x1) / 2) === (dir > 0)) p.quad(a, b, c, d, ENAMEL, DIM); else p.quad(b, a, d, c, ENAMEL, DIM);
  }
}
function railing(p: Part, x: number, z0: number, y0: number, z1: number, y1: number) {
  const at = (t: number, h: number): V => [x, y0 + (y1 - y0) * t + h, z0 + (z1 - z0) * t], C = 0x8f928e, H = 0xbab7a8, T0 = -0.03, T1 = 1.03;
  // a flat rail with its ends bent down, three thin rods, posts welded to plates
  p.bar(at(T0, 0.92), at(T1, 0.92), 0.032, H, OLD, 0.62); for (const [t, s] of [[T0, -1], [T1, 1]] as const) { const e = at(t, 0.92), d = Math.sign(z1 - z0) * s; p.bar(e, [x, e[1] - 0.045, e[2] + d * 0.04], 0.03, H, OLD, 0.62); p.bar([x, e[1] - 0.045, e[2] + d * 0.04], [x, e[1] - 0.12, e[2] + d * 0.045], 0.027, H, OLD, 0.62); }
  for (const h of [0.3, 0.5, 0.7]) p.bar(at(0, h), at(1, h), 0.0095, C);
  for (const t of [0.02, 0.35, 0.68, 0.98]) { const [a, b, c] = at(t, 0); p.box([a - 0.017, a + 0.017, b - 0.05, b + 0.9, c - 0.006, c + 0.006], OLD, C); p.box([a - 0.03, a + 0.03, b - 0.07, b - 0.045, c - 0.05, c + 0.05], ENAMEL, 0x7e817b); }
}
const skirt = (p: Part, f: Face, u0: number, u1: number, y: number) => on(p, f, u0, u1, y, y + 0.13, 0, 0.007, ENAMEL, DIM);

/** The corridor of a floor and the stairs that leave it. */
function core(p: Part, y: number, first: boolean, shut: boolean, lid: boolean) {
  const up = y + FH, ceil = y + FH - 0.2;
  // slab of the corridor with a painted border, and of the half landing
  p.box([END - 0.2, SR, y - 0.2, y, BACK - 0.2, EDGE], STONE, first ? SAND : FLOOR, 'stop', [first ? TILE : WORN, first ? SAND : FLOOR]);
  if (!first) for (const b of [[END, SR, BACK, BACK + 0.14], [END, SL, LIFT - 0.16, LIFT], [SL, SR, EDGE - 0.12, EDGE], [END, END + 0.14, BACK, LIFT], [SR - 0.14, SR, BACK, EDGE]]) p.box([b[0], b[1], y, y + 0.002, b[2], b[3]], STONE, 0xa3a59d);
  p.box([SL, SR, y + HALF - 0.2, y + HALF, HL, FRONT], STONE, 0xa3a69f, 'stop', [WORN, FLOOR]);
  p.box([SL, SR, y + HALF, y + HALF + 0.002, FRONT - 0.14, FRONT], STONE, 0xa3a59d);
  // walls: far, end, lift, both sides of the stairs
  p.box([END - 0.2, first ? NICHE + 0.2 : SR, y, first ? up - 0.2 : up, BACK - 0.2, BACK], PAINT, TEAL, 'wall'); p.box([END - 0.2, END, y, up, BACK, LIFT + 0.2], PAINT, TEAL, 'wall');
  for (const [a, b, c] of [[END, -LIFT_A.u - GAP, y], [-LIFT_A.u + GAP, SL, y], [-LIFT_A.u - GAP, -LIFT_A.u + GAP, y + DOOR_H]]) p.box([a, b, c, up, LIFT, LIFT + 0.18], PAINT, TEAL, 'wall');
  { const a = -LIFT_B.u - GAP, b = -LIFT_B.u + GAP; for (const [c, d, e, g] of [[y, up, LIFT + 0.18, a], [y, up, b, 0], [first ? y : y + HALF + DOOR_H - FH, y + HALF, a, b]]) p.box([SL - 0.18, SL, c, d, e, g], PAINT, TEAL, 'wall'); }
  if (first) p.box([SR, LL, FOOT - 0.2, up, -4.55, 0], PAINT, TEAL, 'wall'); else p.box([SR, LL, y, up, BACK, 0], PAINT, TEAL, 'wall');
  // the outer wall with the panes over the half landing below
  const F = (x0: number, x1: number, y0: number, y1: number) => p.box([x0, x1, y0, y1, FRONT, -0.03], PAINT, TEAL, 'wall');
  // black sheets behind the walls: no daylight through the hairlines between their pieces
  const sheet = (a: V, b: V, c: V, d: V) => p.quad(a, b, c, d, DARK, 0x050606, BACKING), veil = (x0: number, x1: number, y0: number, y1: number, z: number) => sheet([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]), side = (z0: number, z1: number, y0: number, y1: number) => sheet([SL - 0.19, y0, z1], [SL - 0.19, y0, z0], [SL - 0.19, y1, z0], [SL - 0.19, y1, z1]);
  { const a = -LIFT_A.u - GAP - 0.04, b = -LIFT_A.u + GAP + 0.04, z = LIFT + 0.19, c = -LIFT_B.u - GAP - 0.04, d = -LIFT_B.u + GAP + 0.04, low = first ? y : y + HALF + DOOR_H - FH + 0.04; veil(END, a, y, up, z); veil(b, SL, y, up, z); veil(a - 0.1, b + 0.1, y + DOOR_H + 0.04, up, z); side(LIFT, c, y, up); side(d, 0, y, up); side(c - 0.1, d + 0.1, low, y + HALF - 0.02); }
  if (first) { F(SL, SR, y, up); veil(SL, SR, y, up, -0.026); } else {
    const [a0, b0] = PANE_Y, e = 0.27; veil(SL, SR, y, y + a0 + 0.03, -0.026); veil(SL, SR, y + b0 - 0.03, up, -0.026); veil(SL, PANES[1] - e, y, up, -0.026); veil(PANES[1] + e, PANES[0] - e, y, up, -0.026); veil(PANES[0] + e, SR, y, up, -0.026);
    const [a, b] = PANE_Y, xs = [SL, PANES[1] - 0.3, PANES[1] + 0.3, PANES[0] - 0.3, PANES[0] + 0.3, SR]; F(SL, SR, y, y + a); F(SL, SR, y + b, up); for (const i of [0, 2, 4]) F(xs[i], xs[i + 1], y + a, y + b);
    for (const x of PANES) {
      for (const [x0, x1, y0, y1] of [[x - 0.3, x - 0.24, a, b], [x + 0.24, x + 0.3, a, b], [x - 0.24, x + 0.24, a, a + 0.06], [x - 0.24, x + 0.24, b - 0.06, b]]) p.box([x0, x1, y + y0, y + y1, -0.19, -0.13], ENAMEL, 0xe8e9e6);
      p.box([x - 0.33, x + 0.33, y + a - 0.03, y + a, FRONT - 0.05, -0.19], ENAMEL, 0xdedfda);
      // rubber round the glass, a handle; one of the two stands open
      for (const [x0, x1, y0, y1] of [[-0.24, -0.232, a + 0.06, b - 0.06], [0.232, 0.24, a + 0.06, b - 0.06], [-0.24, 0.24, a + 0.06, a + 0.068], [-0.24, 0.24, b - 0.068, b - 0.06]]) p.box([x + x0, x + x1, y + y0, y + y1, -0.194, -0.15], DARK, 0x2a2c2d);
      for (const [x0, x1, y0, y1] of [[-0.3, -0.238, a, b], [0.238, 0.3, a, b], [-0.24, 0.24, a, a + 0.058], [-0.24, 0.24, b - 0.058, b]]) p.box([x + x0, x + x1, y + y0, y + y1, -0.14, 0.004], ENAMEL, 0xe8e9e6);
      if (x === PANES[0]) {
        const X = x + 0.262, z0 = -0.72, z1 = -0.2, C = 0xe8e9e6; for (const [y0, y1, a0, a1] of [[a + 0.02, a + 0.08, z0, z1], [b - 0.08, b - 0.02, z0, z1], [a + 0.08, b - 0.08, z0, z0 + 0.06], [a + 0.08, b - 0.08, z1 - 0.06, z1]]) p.box([X - 0.025, X + 0.025, y + y0, y + y1, a0, a1], ENAMEL, C);
        p.box([X - 0.036, X - 0.025, y + 0.53, y + 0.59, z0 + 0.018, z0 + 0.042], ENAMEL, 0xd5d6d2); p.box([X - 0.05, X - 0.036, y + 0.45, y + 0.575, z0 + 0.021, z0 + 0.039], ENAMEL, 0xdfe0dc); p.bar([x - 0.12, y + a, -0.25], [x - 0.12, y + a + 0.1, -0.25], 0.036, 0x8d6a3c); p.bar([x - 0.12, y + a + 0.095, -0.25], [x - 0.12, y + a + 0.102, -0.25], 0.031, 0x26221e, STONE);
      } else { p.box([x - 0.228, x - 0.212, y + 0.53, y + 0.59, -0.2, -0.19], ENAMEL, 0xd5d6d2); p.box([x - 0.227, x - 0.213, y + 0.45, y + 0.575, -0.215, -0.2], ENAMEL, 0xdfe0dc); }
      const k = EVENING ? 0.34 : 1; for (const [dx, dy] of [[-0.13, 0.3], [0.13, 0.3], [-0.13, 0.65], [0.13, 0.65]]) p.lamp([x + dx, y + a + dy, -0.24], [1.25 * k, 1.35 * k, 1.42 * k], dx < 0 && dy < 0.5 ? 4 : 0, [0, -0.25, -0.97]);
    }
  }
  p.box([END, SR, ceil - 0.2, ceil, EDGE - 0.12, EDGE + 0.1], LIME, WHITE, 'stop'); p.box([END, SR, ceil - 0.09, ceil, BACK, BACK + 0.13], LIME, WHITE);
  if (lid) p.box([END - 0.2, LL, up - 0.2, up, BACK - 0.2, 0], LIME, WHITE, 'stop');
  // stairs: up beside the entrance, back beside the lift
  flight(p, SA, SR, EDGE, 1, y, SR); flight(p, SL, SB, HL, -1, y + HALF, SL);
  railing(p, SA + 0.03, EDGE + 0.05, y + RISE, HL - 0.05, y + HALF); railing(p, SB - 0.03, HL - 0.05, y + HALF + RISE, EDGE + 0.05, up);
  p.bar([SB - 0.03, y + HALF + RISE + 0.92, HL - 0.05], [SA + 0.03, y + HALF + 0.92, HL - 0.03], 0.03, 0xb3b3a9);
  p.walls.push([SB, SA, y, up, EDGE + 0.04, HL - 0.04]);
  for (const [f, a, b] of [[FAR, END, first ? LL : SR], [LIFT_WALL, 3.82, 6.6]] as const) skirt(p, f, a, b, y); skirt(p, LEFT_END, -LIFT, -BACK, y); if (!first) skirt(p, RIGHT_END, BACK, EDGE, y);
  skirt(p, STAIR_L, -FRONT, -HL, y + HALF); skirt(p, STAIR_R, HL, FRONT, y + HALF); p.box([SL, SR, y + HALF, y + HALF + 0.13, FRONT - 0.007, FRONT], ENAMEL, DIM);
  // doors, lifts, meters, light
  flatDoor(p, LEFT_END, 5.03, y, first ? BLACK : BROWN); flatDoor(p, FAR, -5.92, y, 0x1b1d26, true);
  if (!first) { flatDoor(p, RIGHT_END, -5.03, y, 0x141318); flatDoor(p, FAR, -1.62, y, 0x1d2130); }
  lift(p, LIFT_WALL, LIFT_A.u, y, LIFT_A.button, lid, first); lift(p, STAIR_L, LIFT_B.u, y + HALF, LIFT_B.button, lid || shut);
  meters(p, -3.55, y); wallLamp(p, -4.72, y, true); deadLamp(p, FAR, -2.4, y + 2.27); deadLamp(p, STAIR_L, 2.35, y + HALF + 2.15);
  // on the half landing: a cabinet, a tall steel locker, pipes in the corner
  const M = y + HALF; on(p, STAIR_R, -1.7, -1.2, M + 1.05, M + 1.75, 0, 0.16, ENAMEL, 0x8f9a90, 'stop'); on(p, STAIR_R, -1.71, -1.19, M + 1.75, M + 1.765, 0, 0.175, ENAMEL, 0xa0aaa0);
  for (let i = 0; i < 6; i++) { const b = M + 1.07 + i * 0.112; on(p, STAIR_R, -1.685, -1.215, b, b + 0.085, 0.16, 0.166, ENAMEL, 0xb6bbb2); on(p, STAIR_R, -1.67, -1.23, b + 0.087, b + 0.104, 0.16, 0.162, DARK, 0x0e0f0f); disc(p, STAIR_R, -1.63, b + 0.04, 0.009, 0.166, 0.17, ENAMEL, 0x83887f, 8); }
  on(p, STAIR_R, -0.86, -0.42, M, M + 1.75, 0, 0.2, ENAMEL, 0x63c9ae, 'wall'); on(p, STAIR_R, -0.85, -0.43, M + 0.06, M + 1.735, 0.2, 0.214, ENAMEL, 0x6bd0b5); on(p, STAIR_R, -0.83, -0.45, M + 0.09, M + 1.7, 0.214, 0.217, ENAMEL, 0x66cbb0); disc(p, STAIR_R, -0.79, M + 0.95, 0.014, 0.217, 0.226, ENAMEL, 0x8b8f8a); for (const v of [0.25, 1.4]) wire(p, STAIR_R, [[-0.434, M + v, 0.217], [-0.434, M + v + 0.1, 0.217]], 0.009, 0x59b79e);
  for (let i = 0; i < 4; i++) on(p, STAIR_R, -0.74, -0.54, M + 1.5 + i * 0.03, M + 1.512 + i * 0.03, 0.217, 0.219, DARK, 0x183a32); on(p, STAIR_R, -0.38, -0.31, M, M + 0.05, 0.05, 0.15, STONE, 0x2a2826);
  // tubes that come down the corner, bend over the locker and go into the cabinet
  wire(p, STAIR_R, [[-0.32, M + 2.55, 0.03], [-0.42, M + 2.45, 0.03], [-1.3, M + 2.42, 0.03], [-1.38, M + 2.32, 0.03], [-1.38, M + 1.76, 0.05]], 0.02, TEAL, PAINT); wire(p, STAIR_R, [[-0.36, M + 2.56, 0.028], [-0.5, M + 2.53, 0.028], [-1.45, M + 2.5, 0.028], [-1.53, M + 2.4, 0.028], [-1.53, M + 1.76, 0.05]], 0.013, TEAL, PAINT);
  for (const [u, v] of [[-0.7, 2.44], [-1.15, 2.425]]) on(p, STAIR_R, u - 0.012, u + 0.012, M + v - 0.03, M + v + 0.02, 0, 0.055, ENAMEL, 0x7fbfae);
  for (const v of [0.5, 1.75, 2.55]) for (const [a, b] of [[SR - 0.05, FRONT - 0.05], [SR - 0.12, FRONT - 0.045]]) p.bar([a, y + v, b], [a, y + v + 0.05, b], 0.029, TEAL, PAINT);
  for (const [x, z] of [[SR - 0.05, FRONT - 0.05], [SR - 0.12, FRONT - 0.045]]) p.bar([x, y, z], [x, up, z], 0.022, TEAL, PAINT);
  if (shut) {
    // a lattice shuts the way further up
    for (let i = 0; i < 9; i++) p.bar([SA + 0.06 + i * 0.16, y, EDGE + 0.02], [SA + 0.06 + i * 0.16, y + 2.3, EDGE + 0.02], 0.011, 0x6f7472); for (const h of [0.1, 1.1, 2.25]) p.box([SA, SR, y + h, y + h + 0.04, EDGE, EDGE + 0.04], ENAMEL, 0x6f7472);
    p.walls.push([SA, SR, y, up, EDGE, EDGE + 0.05]);
  }
}

/** What lies between the street door and the corridor of the first floor. */
function lobby(p: Part) {
  const y = FIRST, TOP = FIRST + FH - 0.2, G = 0x9c9a9b;
  p.box([LL, NICHE + 0.2, TOP, TOP + 0.2, BACK - 0.2, 0], LIME, 0xc9d3ce, 'stop'); p.box([LR, NICHE + 0.2, FOOT - 0.2, TOP, -4.3, 0], PAINT, TEAL, 'wall'); p.box([NICHE, NICHE + 0.2, y - 0.2, TOP, BACK, -4.3], PAINT, TEAL, 'wall');
  // the way to the corridor with its frame and the grey leaf that stands open against the far wall
  p.box([SR, LL, y + 2.12, TOP, BACK, -4.55], PAINT, TEAL, 'stop'); p.box([SR, LL, y, TOP, BACK, BACK + 0.1], PAINT, TEAL, 'wall');
  for (const [a, b, c, d] of [[-4.62, -4.55, y, y + 2.12], [BACK + 0.1, BACK + 0.17, y, y + 2.12], [BACK + 0.17, -4.62, y + 2.05, y + 2.12]]) { p.box([SR - 0.03, LL + 0.03, c, d, a, b], OLD, G); p.box([LL + 0.03, LL + 0.045, c, d + 0.0, a - 0.02, b + 0.03], OLD, 0xa5a2a1); }
  p.box([LL + 0.04, LL + 0.98, y + 0.02, y + 2.04, BACK + 0.05, BACK + 0.09], ENAMEL, 0x93938f, 'wall'); on(p, FAR, LL + 0.72, LL + 0.88, y + 0.42, y + 1.94, 0.09, 0.0915, DARK, 0x6c6b68); on(p, FAR, LL + 0.728, LL + 0.872, y + 0.428, y + 1.932, 0.0915, 0.093, ENAMEL, 0x979692); on(p, FAR, LL + 0.04, LL + 0.98, y + 0.02, y + 0.16, 0.09, 0.092, ENAMEL, 0x7f7e7a);
  wire(p, FAR, [[LL + 0.93, y + 0.93, 0.09], [LL + 0.93, y + 0.94, 0.125], [LL + 0.93, y + 1.09, 0.125], [LL + 0.93, y + 1.1, 0.09]], 0.008, 0x8b8b87); disc(p, FAR, LL + 0.93, y + 1.2, 0.012, 0.09, 0.095, ENAMEL, 0xa9a69c);
  // front wall round the street door
  const { x0, x1, top } = DOORWAY, F = (a: number, b: number, c: number, d: number) => p.box([a, b, c, d, FRONT, -0.025], PAINT, TEAL, 'wall'); F(LL, x0, FOOT, TOP); F(x1, LR, FOOT, TOP); F(x0, x1, top, TOP);
  // floors: grey tiles below, sand-coloured ones above
  p.box([LL, LR, FOOT - 0.2, FOOT, -2.55, 0.02], TILE, 0x8f918f, 'stop'); p.box([SR, NICHE, y - 0.2, y, BACK, -4.05], TILE, SAND, 'stop');
  // six steps: yellow in the middle, dark along the walls
  const Z = (i: number) => -2.55 - i * RUN, h = (y - FOOT) / 6;
  for (let i = 0; i < 6; i++) {
    const b = FOOT + i * h, t = b + h, z = Z(i), a = LL + 0.22, c = LR - 0.32;
    for (const [u, v, col, k] of [[LL, a, 0x6d706d, STONE], [a, c, OCHRE, RISER], [c, LR, 0x6d706d, STONE]] as const) { p.quad([u, b, z], [v, b, z], [v, t, z], [u, t, z], k, col); if (i < 5) p.quad([u, t, z], [v, t, z], [v, t, Z(i + 1)], [u, t, Z(i + 1)], k === RISER ? WORN : STONE, k === RISER ? 0x7a746b : 0x9a9c98); }
    if (i < 5) p.solid.push({ box: [LL, LR, FOOT - 0.2, t - 0.004, Z(i + 1), z], color: new THREE.Color(0x847c70) });
    if (i === 5) p.box([a, c, t, t + 0.002, z - 0.06, z], WORN, 0xc49226);
  }
  // borders on the walls: level, along the steps, level
  const right = face([LR, 0], [0, 1], [-1, 0]);
  skirt(p, LOBBY_L, 0.3, 2.55, FOOT); skirt(p, right, -2.55, -0.3, FOOT); skirt(p, NICHE_R, BACK, -4.3, y); skirt(p, FAR, LL + 1, NICHE, y); skirt(p, LOBBY_L, 4.05, 4.55, y);
  p.quad([LL + 0.004, FOOT, -2.55], [LL + 0.004, y, -4.05], [LL + 0.004, y + 0.28, -4.05], [LL + 0.004, FOOT + 0.28, -2.55], ENAMEL, DIM); p.quad([LR - 0.004, y, -4.05], [LR - 0.004, FOOT, -2.55], [LR - 0.004, FOOT + 0.28, -2.55], [LR - 0.004, y + 0.28, -4.05], ENAMEL, DIM);
  // two channels for prams
  for (const x of [0.72, 1.2]) for (const [dx, w, up] of [[0, 0.1, 0.014], [-0.045, 0.012, 0.05], [0.045, 0.012, 0.05]]) {
    const a = x + dx - w / 2, b = x + dx + w / 2, P = (v: number, s: number, o: number): V => [v, s ? y + o + 0.01 : FOOT + o, s ? -4.12 : -2.32]; p.quad(P(a, 0, up), P(b, 0, up), P(b, 1, up), P(a, 1, up), ENAMEL, 0x85837d, 0.3); p.quad(P(b, 0, 0), P(b, 1, 0), P(b, 1, up), P(b, 0, up), ENAMEL, 0x7a7872, 0.3); p.quad(P(a, 1, 0), P(a, 0, 0), P(a, 0, up), P(a, 1, up), ENAMEL, 0x7a7872, 0.3);
  }
  // the partition: a painted frame, glass at the sides and above, sheets of wood below
  const z = -1.8, w = 0.07, d0 = 0.12, d1 = 1.08, L = FOOT + 2.08, post = (a: number, b: number, c: number, d: number, how: '' | 'wall' = '') => p.box([a, b, c, d, z - 0.045, z + 0.045], OLD, 0xa3a09f, how);
  post(LL, LL + 0.05, FOOT, TOP); post(LR - 0.05, LR, FOOT, TOP); post(d0 - w, d0, FOOT, L); post(d1, d1 + w, FOOT, L); post(LL + 0.05, LR - 0.05, L, L + 0.09); post(0.56, 0.63, L + 0.09, TOP); post(LL, LR, TOP - 0.06, TOP);
  post(d0, d1, FOOT, FOOT + 0.03);
  for (const [a, b] of [[LL + 0.05, d0 - w], [d1 + w, LR - 0.05]]) { post(a, b, FOOT, FOOT + 0.5); post(a, b, FOOT + 0.5, FOOT + 0.56); post(a, b, FOOT + 0.86, FOOT + 0.92); p.walls.push([a - w, b + w, FOOT, TOP, z - 0.05, z + 0.05]); }
  for (const s of [d0, d1]) p.box([s - 0.012, s + 0.012, FOOT, L, z + 0.045, z + 0.06], OLD, 0xb0adab); p.box([d0 - 0.012, d1 + 0.012, L - 0.012, L + 0.012, z + 0.045, z + 0.06], OLD, 0xb0adab);
  // a step in the frame of the doorway, beads round every pane
  for (const [a, b, c, d] of [[d0, d0 + 0.022, FOOT + 0.03, L], [d1 - 0.022, d1, FOOT + 0.03, L], [d0, d1, L - 0.022, L]]) p.box([a, b, c, d, z - 0.045, z + 0.01], OLD, 0x9b9897);
  for (const [a, b, c, d] of [[LL + 0.05, d0 - w, FOOT + 0.92, L], [d1 + w, LR - 0.05, FOOT + 0.92, L], [LL + 0.05, d0 - w, FOOT + 0.56, FOOT + 0.86], [d1 + w, LR - 0.05, FOOT + 0.56, FOOT + 0.86], [LL + 0.05, 0.56, L + 0.09, TOP - 0.06], [0.63, LR - 0.05, L + 0.09, TOP - 0.06]]) for (const [e, g, h, k] of [[a, a + 0.016, c, d], [b - 0.016, b, c, d], [a, b, c, c + 0.016], [a, b, d - 0.016, d]]) for (const o of [0.012, -0.03]) p.box([e, g, h, k, z + o, z + o + 0.018], OLD, 0xaaa7a5);
  // where hinges were moved, the bare wood shows
  for (const [v, h] of [[0.36, 0.15], [1.06, 0.12], [1.62, 0.17]]) { p.box([d1 - 0.0235, d1 - 0.022, FOOT + v, FOOT + v + h, z - 0.02, z + 0.008], STONE, 0x9a7046); p.box([d1 - 0.024, d1 - 0.0222, FOOT + v + h * 0.2, FOOT + v + h * 0.72, z - 0.034, z - 0.006], STONE, 0x6d4a2c); p.box([d1 - 0.004, d1 + 0.012, FOOT + v + 0.02, FOOT + v + h * 0.8, z + 0.06, z + 0.0612], STONE, 0x9c7850); }
  // the leaf stands open towards the street
  { const a = 1.2, b = 1.24, z0 = -1.72, z1 = -0.8, h = FOOT + 2.03; p.box([a, b, FOOT + 0.015, h, z0, z1], OLD, 0x9d9a99, 'wall'); const f = face([a, 0], [0, 1], [-1, 0]); for (const [u0, u1, y0, y1] of [[z0 + 0.1, z1 - 0.1, 0.12, 0.86], [z0 + 0.1, z1 - 0.1, 1.0, 1.92]]) { on(p, f, u0, u1, FOOT + y0, FOOT + y1, 0, 0.004, OLD, 0x8f8c8b); on(p, f, u0 + 0.02, u1 - 0.02, FOOT + y0 + 0.02, FOOT + y1 - 0.02, 0.004, 0.009, OLD, 0xa6a3a2); }
    wire(p, f, [[z1 - 0.05, FOOT + 0.88, 0], [z1 - 0.05, FOOT + 0.89, 0.04], [z1 - 0.05, FOOT + 1.05, 0.04], [z1 - 0.05, FOOT + 1.06, 0]], 0.009, 0x8d8a80); for (const v of [0.3, 1.7]) p.bar([a - 0.004, FOOT + v, z0 + 0.004], [a - 0.004, FOOT + v + 0.11, z0 + 0.004], 0.011, 0x8b8784); }
  // letter boxes on both sides, a box for flyers, the cardboard one under the letter boxes, a small junction box
  letters(p, LOBBY_L, 3.05, y + 1.0, 3); letters(p, NICHE_R, -5.45, y + 1.0, 2);
  { // the box for flyers has a sloping dark lid with a slot
    const f = LOBBY_L, a = 2.0, b = 2.3, B = FOOT + 1.2, C = 0xb9c0bd, K = 0x34393b, q = (u0: number, y0: number, d0: number, u1: number, y1: number, d1: number, u2: number, y2: number, d2: number, u3: number, y3: number, d3: number, c: number) => p.quad(spot(f, u0, y0, d0), spot(f, u1, y1, d1), spot(f, u2, y2, d2), spot(f, u3, y3, d3), ENAMEL, c);
    q(a, B, 0.2, b, B, 0.2, b, B + 0.34, 0.2, a, B + 0.34, 0.2, C); q(b, B, 0.2, b, B, 0, b, B + 0.45, 0, b, B + 0.34, 0.2, C); q(a, B, 0, a, B, 0.2, a, B + 0.34, 0.2, a, B + 0.45, 0, C);
    q(a - 0.012, B + 0.335, 0.225, b + 0.012, B + 0.335, 0.225, b + 0.012, B + 0.465, 0, a - 0.012, B + 0.465, 0, K); q(a - 0.012, B + 0.317, 0.225, b + 0.012, B + 0.317, 0.225, b + 0.012, B + 0.335, 0.225, a - 0.012, B + 0.335, 0.225, K); for (const [u, s] of [[a - 0.012, 1], [b + 0.012, 0]]) { const e = [u, B + 0.317, 0.225, u, B + 0.335, 0.225, u, B + 0.465, 0, u, B + 0.44, 0]; if (s) q(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9], e[10], e[11], K); else q(e[9], e[10], e[11], e[6], e[7], e[8], e[3], e[4], e[5], e[0], e[1], e[2], K); }
    q(a + 0.09, B + 0.383, 0.143, b - 0.09, B + 0.383, 0.143, b - 0.09, B + 0.394, 0.125, a + 0.09, B + 0.394, 0.125, 0x07080a); on(p, f, a - 0.01, b + 0.01, B - 0.02, B + 0.01, 0, 0.21, ENAMEL, K); disc(p, f, b - 0.03, B + 0.3, 0.009, 0.2, 0.204, ENAMEL, 0x8b8f8e);
  }
  for (const [a, b, c, d] of [[3.3, 3.62, 0, 0.012], [3.3, 3.62, 0.2, 0.212], [3.3, 3.312, 0, 0.21], [3.608, 3.62, 0, 0.21]]) on(p, LOBBY_L, a, b, y + 0.2, y + 0.56, c + 0.01, d + 0.01, STONE, 0x4a2f63); on(p, LOBBY_L, 3.31, 3.61, y + 0.2, y + 0.21, 0.01, 0.21, STONE, 0x8b6b48);
  for (const [a, b, h, t] of [[3.33, 3.52, 0.48, 0.05], [3.38, 3.58, 0.44, 0.09], [3.34, 3.57, 0.4, 0.13]]) p.quad(spot(LOBBY_L, a, y + 0.22, t + 0.02), spot(LOBBY_L, b, y + 0.22, t + 0.03), spot(LOBBY_L, b + 0.01, y + h, t + 0.05), spot(LOBBY_L, a + 0.01, y + h + 0.02, t + 0.04), STONE, 0xd9d6ca); // old leaflets thrown in
  on(p, FAR, 0.62, 0.76, y + 2.0, y + 2.12, 0, 0.04, ENAMEL, 0x8fdcc6); p.bar([0.69, y, BACK + 0.012], [0.69, y + 2.0, BACK + 0.012], 0.01, TEAL, PAINT); p.box([LL, NICHE, TOP - 0.16, TOP, BACK, BACK + 0.12], PAINT, TEAL); p.box([LL, LL + 0.1, TOP - 0.14, TOP, -4.6, FRONT], PAINT, TEAL);
  flatDoor(p, FAR, 1.5, y, BLACK);
  // the wire that feeds both lamps, clipped to the ceiling; an empty holder on it
  p.bar([0.55, TOP - 0.008, -3.29], [0.56, TOP - 0.01, -4.1], 0.006, 0x6d706c); p.bar([0.56, TOP - 0.01, -4.1], [0.55, TOP - 0.008, -4.9], 0.006, 0x6d706c); p.bar([0.55, TOP - 0.008, -5.0], [0.55, TOP - 0.008, BACK + 0.12], 0.006, 0x6d706c); p.bar([0.55, TOP - 0.1, -3.42], [0.55, TOP - 0.02, -3.42], 0.004, 0x35312a); p.bar([0.55, TOP - 0.15, -3.42], [0.55, TOP - 0.1, -3.42], 0.019, 0xd9d6c8);
  // tubes in the corners of the stair, one of them thick and low beside the first step
  wire(p, LOBBY_L, [[0.45, TOP - 0.16, 0.025], [2.9, TOP - 0.16, 0.025], [2.96, TOP - 0.22, 0.025], [2.96, y + 1.83, 0.025]], 0.012, TEAL, PAINT);
  for (const lz of [-3.35, -4.95]) { p.box([0.38, 0.72, TOP - 0.05, TOP, lz - 0.06, lz + 0.06], ENAMEL, 0xc8c4b4); p.box([0.4, 0.7, TOP - 0.1, TOP - 0.05, lz - 0.05, lz + 0.05], GLOW, 0xfff0cc); for (const o of [0.39, 0.55, 0.71]) p.box([o - 0.006, o + 0.006, TOP - 0.106, TOP - 0.05, lz - 0.056, lz + 0.056], ENAMEL, 0xc8c4b4); for (const o of [-0.1, 0.1]) p.lamp([0.55 + o, TOP - 0.16, lz], [1.05, 1.02, 0.88], o < 0 ? 2 : 0); }
  // daylight through the street door
  const k = EVENING ? 0.45 : 1.2; for (const dx of [0.25, 0.7]) for (const dy of [0.5, 1.45]) p.lamp([x0 + dx, FOOT + dy, -0.02], [0.5 * k, 0.52 * k, 0.55 * k], dx < 0.5 && dy < 1 ? 4 : 0, [0, -0.12, -0.99]);
  // the store under the stairs: a grey partition with a dark opening
  const H = y + 1.5, C = 0xa3a79c; p.box([SB - 0.02, SA - 0.03, y, H, -4.12, -2.7], ENAMEL, C, 'wall'); p.box([SL, SL + 0.42, y, H, -4.16, -4.08], ENAMEL, C, 'wall'); p.box([SB - 0.32, SB - 0.02, y, H, -4.16, -4.08], ENAMEL, C, 'wall'); p.box([SL, SB, y, y + 0.06, -4.2, -4.0], WORN, 0x8a857a);
  p.walls.push([SL, SB, y, H, -4.12, -4.08]);
  p.box([SB - 0.33, SA - 0.02, H, H + 0.018, -4.17, -4.07], OLD, 0xb4b7aa); p.box([SL, SL + 0.43, H, H + 0.018, -4.17, -4.07], OLD, 0xb4b7aa); p.bar([SB - 0.3, y + 0.86, -4.165], [SB - 0.3, y + 0.86, -4.2], 0.007, 0x85887f); p.bar([SB - 0.3, y + 0.86, -4.2], [SB - 0.36, y + 0.84, -4.205], 0.006, 0x85887f);
  { const f = face([0, -4.16], [-1, 0], [0, -1]); disc(p, f, 3.45, y + 0.95, 0.018, 0, 0.006, ENAMEL, 0x8c8f86); wire(p, f, [[3.45, y + 0.95, 0.006], [3.45, y + 0.95, 0.03], [3.42, y + 0.92, 0.035], [3.4, y + 0.96, 0.03]], 0.004, 0x9a9c94); }
  p.box([SL, SR, y - 0.2, y, EDGE, FRONT], STONE, 0x55524c, 'stop', [WORN, 0x55524c]);
}

/** Splits every surface into small pieces, leaves out what is buried in walls, and lists the corners for the light. */
function build(p: Part, extents: Box, neighbours: Part['solid'], shaft = true) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], kind: number[] = [], origin: number[] = [], index: number[] = [], all = [...p.solid.map((s) => s.box)];
  const buried = (x: number, y: number, z: number) => x < extents[0] || x > extents[1] || y < extents[2] || y > extents[3] || z < extents[4] || z > extents[5] || (shaft && x < SL - 0.172 && z > LIFT + 0.172) || all.some((b) => x > b[0] && x < b[1] && y > b[2] && y < b[3] && z > b[4] && z < b[5]);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  for (const q of p.quads) {
    N.crossVectors(A.set(q.c[0] - q.a[0], q.c[1] - q.a[1], q.c[2] - q.a[2]), B.set(q.d[0] - q.b[0], q.d[1] - q.b[1], q.d[2] - q.b[2])); if (N.lengthSq() < 1e-14) continue; N.normalize();
    const len = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), nu = Math.max(1, Math.ceil(Math.max(len(q.a, q.b), len(q.d, q.c)) / q.size)), nv = Math.max(1, Math.ceil(Math.max(len(q.a, q.d), len(q.b, q.c)) / q.size));
    const at = (u: number, v: number): V => [0, 1, 2].map((k) => (q.a[k] * (1 - u) + q.b[k] * u) * (1 - v) + (q.d[k] * (1 - u) + q.c[k] * u) * v) as V, ids = new Map<number, number>();
    const id = (i: number, j: number) => {
      const k = j * (nu + 1) + i, old = ids.get(k); if (old !== undefined) return old;
      const v = at(i / nu, j / nv), o = at(Math.min(Math.max(i / nu, 0.012), 0.988), Math.min(Math.max(j / nv, 0.012), 0.988)), n = position.length / 3; ids.set(k, n);
      position.push(...v); normal.push(N.x, N.y, N.z); color.push(q.color.r * q.glow, q.color.g * q.glow, q.color.b * q.glow); kind.push(q.kind); origin.push(o[0] + N.x * 0.012, o[1] + N.y * 0.012, o[2] + N.z * 0.012); return n;
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (q.size !== BACKING && [[0.5, 0.5], [0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]].every(([s, t]) => { const m = at((i + s) / nu, (j + t) / nv); return buried(m[0] + N.x * 0.005, m[1] + N.y * 0.005, m[2] + N.z * 0.005); })) continue; const [a, b, c, d] = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]; index.push(a, b, c, a, c, d); }
  }
  const n = kind.length, g = new THREE.BufferGeometry(), aim = new Float32Array(n * 4), light = new Float32Array(n * 3).fill(0.12); for (let i = 0; i < n; i++) aim[i * 4 + 3] = kind[i];
  for (const [name, a, s] of [['position', new Float32Array(position), 3], ['normal', new Float32Array(normal), 3], ['color', new Float32Array(color), 3], ['light', light, 3], ['aim', aim, 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, s));
  g.setIndex(index); g.computeBoundingSphere();
  const boxes = new Float32Array([...p.solid, ...neighbours].flatMap(({ box: b, color: c }) => [b[0], b[2], b[4], b[1], b[3], b[5], c.r, c.g, c.b]));
  const bake: Bake = { boxes, lamps: new Float32Array(p.lamps), origins: new Float32Array(origin), normals: new Float32Array(normal), index: new Uint32Array(index) };
  return { g, bake };
}
const raise = (p: Part, dy: number) => ({ solid: p.solid.map(({ box: b, color }) => ({ box: [b[0], b[1], b[2] + dy, b[3] + dy, b[4], b[5]] as Box, color })), lamps: p.lamps.map((v, i) => (i % 10 === 1 ? v + dy : v)) });

/** Paint, tiles, trodden stone and enamel, lit by what the worker found. Neither the sun nor the sky reaches in here. */
function coat(travels = false) {
  const m = new THREE.MeshBasicNodeMaterial(), { attribute, varying, positionGeometry: p, normalGeometry: n, positionWorld, cameraPosition, modelWorldMatrix, modelWorldMatrixInverse, vec2, vec3, vec4, float, mix, step, smoothstep, abs, fract, floor, min, max, sin, texture, fwidth } = T;
  const raw = attribute('light', 'vec3'), E = raw.div(raw.mul(0.16).add(1)), aim = attribute('aim', 'vec4'), kind = varying(aim.w).add(0.5).floor(), is = (k: number) => step(abs(kind.sub(k)), 0.1), base = attribute('color', 'vec3');
  const y = travels ? p.y : varying(modelWorldMatrix.mul(vec4(p, 1)).y), up = step(0.6, abs(n.y)), side = p.x.add(p.z.mul(0.93)), q = mix(vec2(side, y), p.xz, up), away = positionWorld.distance(cameraPosition), near = smoothstep(9, 1.5, away), nearby_ = smoothstep(7, 1, away);
  const a = texture(noiseTexture(), q.mul(0.21)), b = texture(noiseTexture(), q.mul(0.83)), fine = texture(noiseTexture(64), q.mul(0.9)), P = surfaceAt(float(layer('plaster')), q.mul(vec2(1, -1)).div(1.1)), C = surfaceAt(float(layer('concrete')), q.mul(vec2(1, -1)).div(1.4));
  // rollered oil paint: soft patches, runs, dirt along the floor, scuffs, a few places where it has come off
  const wall = base.mul(a.r.mul(0.2).add(0.9)).mul(b.g.mul(0.1).add(0.95)).mul(mix(vec3(1), P.ratio, AMOUNT.mul(0.35))), chip = texture(noiseTexture(), q.mul(1.7)), flake = chip.b.mul(0.62).add(a.a.mul(0.38)), gone = smoothstep(0.822, 0.826, flake), lift_ = smoothstep(0.806, 0.822, flake).mul(gone.oneMinus()), crack = smoothstep(0.007, 0.002, abs(chip.r.mul(0.5).add(a.g.mul(0.5)).sub(0.47))).mul(smoothstep(0.56, 0.7, a.b)).mul(near), scuff = smoothstep(0.7, 0.78, texture(noiseTexture(), q.mul(vec2(0.37, 1.9))).g).mul(0.05);
  const run_ = (d: any) => texture(noiseTexture(), vec2(q.x.add(d).mul(1.9), q.y.mul(0.16))).a, oil = mix(wall.mul(scuff.oneMinus()).mul(lift_.mul(0.22).oneMinus()).mul(crack.mul(0.3).oneMinus()), mix(vec3(0.36, 0.5, 0.42), vec3(0.45, 0.45, 0.4), chip.g), gone.mul(0.6));
  const lime = base.mul(a.g.mul(0.16).add(0.88)).mul(mix(vec3(1), P.ratio, AMOUNT.mul(0.3)));
  // tiles of 30 cm, each a little different, with dark joints
  const S = 0.3, t = p.xz.div(S), cell = floor(t), f = fract(t), e = min(min(f.x, f.x.oneMinus()), min(f.y, f.y.oneMinus())).mul(S), w = fwidth(p.xz.length()).mul(1.5).add(0.0015), joint = smoothstep(0.0012, w.add(0.0014), e).oneMinus().mul(up), tone = fract(sin(cell.x.mul(12.9).add(cell.y.mul(78.2))).mul(437.5));
  const dirt = smoothstep(0.42, 0.72, a.r.mul(0.6).add(b.r.mul(0.4))), tile = base.mul(tone.mul(0.16).add(0.88)).mul(dirt.mul(0.3).oneMinus()).mul(fine.r.mul(0.12).add(0.94)).mul(joint.mul(0.52).oneMinus()).mul(mix(vec3(1), vec3(0.88, 0.8, 0.68), smoothstep(0.02, 0, e).mul(dirt).mul(up)));
  const stone = base.mul(mix(vec3(1), C.ratio, AMOUNT.mul(0.8))).mul(a.b.mul(0.25).add(0.86));
  // trodden: paint worn to the concrete, grit, dark spots
  const worn = mix(base, vec3(0.19, 0.175, 0.15), smoothstep(0.5, 0.62, b.r.mul(0.55).add(a.g.mul(0.45))).mul(0.6)).mul(mix(vec3(1), C.ratio, AMOUNT.mul(0.9))).mul(fine.g.mul(0.3).add(0.84)).add(vec3(0.05).mul(smoothstep(0.8, 0.95, texture(noiseTexture(64), q.mul(2.3)).b)).mul(near));
  const enamel = base.mul(a.b.mul(0.14).add(0.92)).mul(smoothstep(0.62, 0.72, b.a).mul(0.045).oneMinus());
  // oil paint on wood and steel, laid on many times with a brush: streaks along the grain, runs, chips down to an older coat and the wood
  const wood = smoothstep(0.868, 0.874, texture(noiseTexture(), q.mul(vec2(2.9, 1.3))).b.mul(0.7).add(b.r.mul(0.3))).mul(up.oneMinus()), old = mix(base.mul(texture(noiseTexture(64), q.mul(vec2(1.6, 0.09))).r.mul(0.08).add(0.95)).mul(a.g.mul(0.16).add(0.9)), mix(vec3(0.42, 0.24, 0.11), vec3(0.27, 0.27, 0.24), chip.g), wood);
  // the yellow of the risers: rubbed by shoes in the middle, black under the edge and in the corner below
  const foot = fract(p.y.div(0.16)), soot = smoothstep(0.5, 1, foot).mul(0.45).add(smoothstep(0.3, 0, foot).mul(0.75)).mul(b.r.mul(1.5).add(0.15)), riser = mix(mix(base.mul(fine.g.mul(0.3).add(0.8)), vec3(0.2, 0.17, 0.12), smoothstep(0.6, 0.72, b.b.mul(0.6).add(chip.r.mul(0.4))).mul(0.55)), vec3(0.05, 0.043, 0.035), soot.clamp(0, 0.88));
  let c = oil.mul(is(PAINT)).add(lime.mul(is(LIME))).add(tile.mul(is(TILE))).add(stone.mul(is(STONE))).add(worn.mul(is(WORN))).add(enamel.mul(is(ENAMEL))).add(old.mul(is(OLD))).add(riser.mul(is(RISER))).add(base.mul(b.g.mul(0.2).add(0.9)).mul(is(DARK)));
  // relief: the roller's grain, the stone's pores, hollows of the joints
  const right = mix(vec3(n.z, 0, n.x.negate()), vec3(1, 0, 0), up), high = mix(vec3(0, 1, 0), vec3(0, 0, -1), up), h = 0.004, bump = (d: any) => texture(noiseTexture(64), q.add(d).mul(0.75)).r, b0 = bump(vec2(0, 0));
  const grain = vec2(b0.sub(bump(vec2(h, 0))), b0.sub(bump(vec2(0, h)))).mul(near).mul(is(PAINT).mul(0.5).add(is(DARK).mul(0.3)).add(is(ENAMEL).mul(0.07)).add(is(OLD).mul(0.2)).add(is(WORN).add(is(RISER)).mul(0.8))), drip = vec2(run_(0).sub(run_(0.006)), 0).mul(nearby_).mul(is(PAINT).mul(1.5).add(is(OLD).mul(0.5))).mul(up.oneMinus());
  const slope = grain.add(drip).add(P.slope.mul(is(PAINT).mul(0.2).add(is(LIME).mul(0.3)))).add(C.slope.mul(is(STONE).add(is(WORN)).mul(0.6)).mul(AMOUNT)), N = n.add(right.mul(slope.x)).add(high.mul(slope.y)).normalize();
  // light from the baked directions
  const l = aim.xyz, power = l.length(), sum = E.dot(vec3(0.3333)).max(1e-4), D = l.div(power.max(1e-5)), k = power.div(sum).min(1), flat = n.dot(D).max(0.22), turned = N.dot(D).max(0).div(flat).min(1.7);
  const lit = E.mul(mix(float(1), turned, k.mul(0.85)));
  const V = modelWorldMatrixInverse.mul(vec4(cameraPosition.sub(positionWorld), 0)).xyz.normalize(), H = V.add(D).normalize(), gloss = is(PAINT).mul(0.55).add(is(TILE).mul(0.75)).add(is(ENAMEL).mul(0.7)).add(is(DARK).mul(1.0)).add(is(OLD).mul(0.8)).add(is(WORN).mul(0.12)).mul(joint.oneMinus()), s = mix(float(26), float(90), is(DARK).add(is(ENAMEL)).add(is(OLD).mul(0.6)).min(1));
  const rim = N.dot(V).max(0).oneMinus().pow(5).mul(0.55).add(0.045), shine = N.dot(H).max(0).pow(s).mul(s.mul(0.045).add(0.3)).mul(k).mul(E).mul(rim).add(E.mul(rim).mul(0.35)).mul(gloss);
  // a little of the wall's own green in every reflection
  c = c.mul(lit).add(shine.mul(vec3(0.85, 1, 0.95)));
  m.colorNode = mix(c.mul(LEVEL), base.mul(EVENING ? 3.2 : 4.4), is(GLOW)); return m;
}
/** Brightness of everything lit inside against the daylight outside. */
export const LEVEL = T.uniform(EVENING ? 1.5 : 2);

/** Papers, numbers, mats and scribbles. They take their light from the surface behind them, once it is known. */
function prints(floors: number) {
  type Mark = { cell: Cell; at: V[]; n: V };
  const sheet = new Sheet(1024, 1024), g: Mark[] = [], corners = (w: number, h: number, turn: number) => ([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const).map(([a, b]) => { const x = a * w, y = b * h; return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]; });
  const put = (cell: Cell, f: Face, u: number, y: number, w: number, h: number, d: number, turn = 0) => { const o = f.at(0, 0), q = f.at(0, 1); g.push({ cell, at: corners(w, h, turn).map(([a, b]) => spot(f, u + a, y + b, d)), n: [q[0] - o[0], 0, q[1] - o[1]] }); };
  /** On the floor; the top of the picture looks along -z before it is turned. */
  const lay = (cell: Cell, x: number, y: number, z: number, w: number, h: number, turn = 0) => g.push({ cell, at: corners(w, h, turn).map(([a, b]): V => [x + a, y, z - b]), n: [0, 1, 0] });
  const mid = (c: Pen) => { c.textAlign = 'center'; c.textBaseline = 'middle'; }, lines = (c: Pen, x: number, y: number, w: number, n: number, step: number, color: string) => { c.fillStyle = color; for (let i = 0; i < n; i++) c.fillRect(x, y + i * step, w - ((i * 37) % 11) * w * 0.035, step * 0.26); };
  const R = (k: number) => { const v = Math.sin(k * 127.1) * 43758.5; return v - Math.floor(v); };
  // painted by hand with a brush
  const digit = (n: number) => sheet.add(110, 130, (c: Pen) => { mid(c); c.font = '400 112px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive'; c.fillStyle = c.strokeStyle = '#8fa796'; c.lineWidth = 2.5; c.fillText(String(n), 55, 68); c.strokeText(String(n), 55, 68); });
  const paper = sheet.add(150, 210, (c) => { c.fillStyle = '#e9e9e4'; c.fillRect(0, 0, 150, 210); c.fillStyle = '#3a3d42'; mid(c); fit(c, 'ОБЪЯВЛЕНИЕ', 75, 24, 18, 130, 700); lines(c, 14, 46, 122, 13, 12, '#5a5d62'); c.fillStyle = 'rgba(120,110,80,0.16)'; c.fillRect(0, 104, 150, 2); });
  const rules = sheet.add(150, 210, (c) => { c.fillStyle = '#f0f1ee'; c.fillRect(0, 0, 150, 210); c.fillStyle = '#6fae3c'; c.fillRect(0, 0, 150, 38); c.fillStyle = '#fff'; mid(c); fit(c, 'ПРАВИЛА', 75, 20, 22, 130, 700); lines(c, 12, 52, 126, 12, 12, '#55595c'); });
  const torn = sheet.add(110, 60, (c) => { c.fillStyle = '#e8e8e2'; c.beginPath(); c.moveTo(6, 22); for (const [x, y] of [[30, 12], [58, 18], [84, 8], [104, 20], [92, 34], [99, 46], [70, 44], [52, 53], [28, 45], [10, 48]]) c.lineTo(x, y); c.fill(); lines(c, 22, 24, 54, 2, 8, '#a9a9a2'); });
  const volt = sheet.add(96, 96, (c) => { c.fillStyle = '#e8c21c'; c.strokeStyle = '#1a1a1a'; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); c.moveTo(48, 10); c.lineTo(88, 82); c.lineTo(8, 82); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#1a1a1a'; c.beginPath(); c.moveTo(54, 30); c.lineTo(36, 58); c.lineTo(47, 58); c.lineTo(42, 76); c.lineTo(61, 48); c.lineTo(50, 48); c.closePath(); c.fill(); });
  const flyer = sheet.add(180, 180, (c) => { c.fillStyle = '#e7efe9'; c.fillRect(0, 0, 180, 180); c.fillStyle = '#d9a23a'; for (const [x, w, h] of [[30, 26, 60], [66, 34, 88], [110, 26, 54]]) c.fillRect(x, 130 - h, w, h); c.fillStyle = '#2f6d4b'; mid(c); fit(c, 'ДЛЯ ГАЗЕТ', 90, 24, 24, 160, 700); fit(c, 'И ЛИСТОВОК', 90, 154, 20, 150, 700); });
  // the side of the cardboard box: a violet picture of some machine
  const carton = sheet.add(260, 290, (c) => { const q = c.createLinearGradient(0, 0, 260, 290); q.addColorStop(0, '#5a3b86'); q.addColorStop(0.5, '#3a2160'); q.addColorStop(1, '#1d1036'); c.fillStyle = q; c.fillRect(0, 0, 260, 290); c.fillStyle = 'rgba(170,130,220,0.35)'; c.beginPath(); c.ellipse(170, 170, 90, 60, -0.5, 0, 7); c.fill(); c.fillStyle = '#15121c'; c.beginPath(); c.roundRect(110, 120, 96, 104, 14); c.fill(); c.fillStyle = '#4b4658'; c.fillRect(122, 134, 72, 20); c.fillStyle = '#c9c3d6'; c.beginPath(); c.arc(158, 186, 22, 0, 7); c.fill(); c.fillStyle = '#e8e6ee'; c.fillRect(18, 22, 74, 32); lines(c, 18, 76, 84, 5, 12, '#a893c8'); c.fillStyle = 'rgba(210,190,160,0.5)'; c.fillRect(0, 0, 260, 5); c.fillRect(0, 0, 4, 290); });
  const rug = sheet.add(300, 200, (c) => { c.fillStyle = '#4a201f'; c.fillRect(0, 0, 300, 200); for (const [o, k] of [[10, '#8b6a46'], [18, '#5e2927'], [34, '#8f7552'], [40, '#3a1a1c']] as const) { c.fillStyle = k; c.fillRect(o, o, 300 - 2 * o, 200 - 2 * o); } for (let i = 0; i < 70; i++) { c.fillStyle = ['#8c6f4b', '#6d3230', '#51606a'][i % 3]; const x = 46 + (i % 14) * 15.4, y = 48 + ((i / 14) | 0) * 24; c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 6, y); c.lineTo(x, y + 8); c.lineTo(x - 6, y); c.fill(); } c.fillStyle = '#93805f'; for (let y = 2; y < 200; y += 5) { c.fillRect(0, y, 5, 2); c.fillRect(295, y, 5, 2); } });
  const ribbed = sheet.add(240, 170, (c) => { c.fillStyle = '#191817'; c.fillRect(0, 0, 240, 170); for (let x = 8; x < 232; x += 7) { c.fillStyle = x % 2 ? '#35322e' : '#2c2a27'; c.fillRect(x, 8, 4, 154); } for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(170,155,125,${R(i) * 0.35})`; c.fillRect(R(i + 0.3) * 236, R(i + 0.7) * 166, 2, 2); } });
  const oval = sheet.add(260, 170, (c) => { c.save(); c.beginPath(); c.moveTo(4, 4); c.lineTo(256, 4); c.bezierCurveTo(256, 120, 200, 166, 130, 166); c.bezierCurveTo(60, 166, 4, 120, 4, 4); c.clip(); c.fillStyle = '#17161a'; c.fillRect(0, 0, 260, 170); c.fillStyle = '#26252a'; for (let y = 6; y < 166; y += 7) for (let x = (y % 14) + 2; x < 258; x += 14) c.fillRect(x, y, 8, 3); c.restore(); });
  // a tear in the plaster, a scribble, a scratch on the lift, dirt from hands
  const tear = sheet.add(90, 170, (c) => { const P = [[58, 6], [66, 30], [60, 62], [68, 92], [50, 120], [30, 158], [16, 162], [30, 128], [34, 96], [28, 84], [44, 58], [48, 30]]; c.fillStyle = '#b9c6b6'; c.beginPath(); P.forEach(([x, y], i) => c.lineTo(x + (i < 5 ? 5 : -5), y)); c.fill(); c.fillStyle = '#12110f'; c.beginPath(); P.forEach(([x, y]) => c.lineTo(x, y)); c.fill(); });
  const scribble = sheet.add(120, 90, (c) => { c.strokeStyle = 'rgba(28,48,56,0.85)'; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(12, 54); c.bezierCurveTo(30, 10, 44, 14, 40, 60); c.bezierCurveTo(38, 82, 60, 60, 66, 34); c.bezierCurveTo(72, 14, 82, 40, 70, 66); c.moveTo(52, 46); c.lineTo(110, 34); c.moveTo(84, 26); c.lineTo(98, 70); c.stroke(); });
  const smudge = sheet.add(200, 200, (c) => { const q = c.createRadialGradient(100, 100, 6, 100, 100, 98); q.addColorStop(0, 'rgba(52,50,40,0.42)'); q.addColorStop(0.55, 'rgba(52,50,40,0.17)'); q.addColorStop(1, 'rgba(52,50,40,0)'); c.fillStyle = q; c.fillRect(0, 0, 200, 200); });
  const spill = sheet.add(200, 150, (c) => { for (let i = 0; i < 16; i++) { const x = 40 + R(i) * 120, y = 35 + R(i + 0.4) * 80, r = 12 + R(i + 0.8) * 26, q = c.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, 'rgba(38,33,25,0.09)'); q.addColorStop(1, 'rgba(30,26,20,0)'); c.fillStyle = q; c.fillRect(0, 0, 200, 150); } });
  const plate_ = sheet.add(60, 40, (c) => { c.fillStyle = '#e4e4de'; c.fillRect(0, 0, 60, 40); lines(c, 12, 12, 36, 2, 10, '#77797a'); });

  for (let k = 1; k <= floors; k++) {
    const y = FIRST + FH * (k - 1), M = y + HALF, first = k === 1;
    put(digit(k), FAR, -4.72 + 0.44, y + 1.76, 0.17, 0.2, 0.002, -0.05 + R(k) * 0.12); put(volt, FAR, -3.74, y + 1.86, 0.07, 0.07, 0.0545); put(torn, FAR, -3.5 + R(k + 5) * 0.1, y + 1.245, 0.13, 0.07, 0.0745, R(k) * 0.4 - 0.2); if (k % 2) put(paper, FAR, -3.2, y + 1.62, 0.16, 0.225, 0.0545, 0.03);
    // hands: round the buttons, the handles, the corner of the stair; feet: before the doors
    put(smudge, LIFT_WALL, 4.12, y + 1.02, 0.5, 0.7, 0.0015); put(smudge, STAIR_L, 1.86, M + 1.05, 0.5, 0.7, 0.0015); put(smudge, STAIR_R, -3.1, y + 1.45, 0.9, 0.5, 0.0015); if (k > 1) put(smudge, FAR, -0.98, y + 1.12, 0.3, 0.55, 0.0015); put(smudge, FAR, -5.25, y + 1.1, 0.34, 0.6, 0.0015);
    lay(spill, -5.0, y + 0.0035, -5.0, 1.5, 0.9, k); lay(spill, -2.6, M + 0.0035, -1.0, 1.3, 1.0, k * 2); lay(spill, -1.9, y + 0.0035, -4.9, 1.2, 0.8, k * 3);
    if (first) { lay(oval, END + 0.3, y + 0.008, -5.03, 0.84, 0.5, -Math.PI / 2); lay(ribbed, -5.92, y + 0.006, BACK + 0.32, 0.6, 0.36); }
    else { lay(rug, END + 0.34, y + 0.007, -5.03, 0.78, 0.48, -Math.PI / 2 + 0.03); lay(ribbed, -5.9, y + 0.0095, BACK + 0.38, 0.62, 0.42, 0.06); lay(k % 2 ? rug : ribbed, -1.62, y + 0.007, BACK + 0.34, 0.7, 0.42, -0.04); put(plate_, FAR, -5.92 - 0.12, y + 1.62, 0.055, 0.036, 0.055); }
    if (k !== 2) lay(torn, -1.5 + R(k) * 0.3, y + RISE * (2 + k) + 0.004, EDGE + RUN * (1.5 + k), 0.13, 0.07, k); // a scrap on the steps
  }
  put(paper, FAR, -2.62, FIRST + 1.45, 0.21, 0.297, 0.004, 0.02); put(rules, FAR, -2.36, FIRST + 1.42, 0.21, 0.297, 0.004, -0.015); put(paper, FAR, -2.5, FIRST + 1.12, 0.21, 0.297, 0.0055, 0.09); put(paper, LIFT_WALL, 5.92, FIRST + 1.9, 0.21, 0.297, 0.004, -0.03); put(flyer, LOBBY_L, 2.17, FOOT + 1.36, 0.22, 0.24, 0.202);
  put(carton, LOBBY_L, 3.46, FIRST + 0.38, 0.318, 0.358, 0.2235); put(tear, FAR, -1.12, FIRST + 2.02, 0.13, 0.26, 0.003); put(scribble, LOBBY_L, 1.98, FOOT + 0.98, 0.2, 0.15, 0.003); put(plate_, FAR, 1.5, FIRST + 1.72, 0.06, 0.04, 0.0375);
  put(smudge, LOBBY_L, 1.3, FOOT + 1.1, 0.8, 0.9, 0.0015); put(smudge, FAR, 0.42, FIRST + 1.05, 0.3, 0.6, 0.0015); lay(torn, 0.02, FOOT + 0.16 * 3 + 0.004, -2.55 - RUN * 2.5, 0.17, 0.09, 0.35); lay(spill, 0.6, FOOT + 0.0035, -1.2, 1.5, 1.2); lay(spill, 0.55, FOOT + 0.0035, -2.2, 1.2, 0.6, 2); lay(spill, 0.3, FIRST + 0.0035, -4.7, 1.6, 0.9, 1);

  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (const { cell: c, at } of g) { const n = pos.length / 3; at.forEach((v, i) => { const a = i === 1 || i === 2 ? 1 : 0, b = i > 1 ? 1 : 0; pos.push(...v); uv.push((c.x + a * c.w) / sheet.W, 1 - (c.y + (1 - b) * c.h) / sheet.H); }); index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const geo = new THREE.BufferGeometry(), light = new THREE.BufferAttribute(new Float32Array(pos.length).fill(0.25), 3); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('light', light); geo.setIndex(index); geo.computeVertexNormals();
  /** Looks for the nearest lit corner that faces the same way. `parts` are the pieces of the house and how high they stand. */
  const lit = (parts: { g: THREE.BufferGeometry; y: number }[]) => {
    g.forEach(({ at, n }, m) => { const c: V = [0, 1, 2].map((k) => (at[0][k] + at[2][k]) / 2) as V; let best = 0.12; const out = [0.3, 0.3, 0.3];
      for (const { g: q, y } of parts) { const P = q.attributes.position.array, N = q.attributes.normal.array, E = q.attributes.light.array; for (let i = 0; i < P.length; i += 3) { const a = P[i] - c[0]; if (a > 0.35 || a < -0.35) continue; const b = P[i + 1] + y - c[1], e = P[i + 2] - c[2], d = a * a + b * b + e * e; if (d < best && N[i] * n[0] + N[i + 1] * n[1] + N[i + 2] * n[2] > 0.8 && E[i] + E[i + 1] > 0.01) { best = d; for (let k = 0; k < 3; k++) out[k] = E[i + k]; } } }
      for (let v = 0; v < 4; v++) light.setXYZ(m * 4 + v, out[0], out[1], out[2]); }); light.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), tex = T.texture(t), raw = T.attribute('light', 'vec3');
  m.opacityNode = tex.a; m.colorNode = tex.rgb.mul(raw.div(raw.mul(0.16).add(1))).mul(LEVEL); const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 1; return { mesh, lit };
}
function panes(floors: number) {
  const z = -1.8, L = FOOT + 2.17, TOP = FIRST + FH - 0.26, g = new THREE.BufferGeometry(), pos: number[] = []; for (const [a, b, c, d] of [[LL + 0.05, 0.05, FOOT + 0.92, FOOT + 2.08], [1.15, LR - 0.05, FOOT + 0.92, FOOT + 2.08], [LL + 0.05, 0.05, FOOT + 0.56, FOOT + 0.86], [1.15, LR - 0.05, FOOT + 0.56, FOOT + 0.86], [LL + 0.05, 0.56, L, TOP], [0.63, LR - 0.05, L, TOP]]) pos.push(a, c, z, b, c, z, b, d, z, a, c, z, b, d, z, a, d, z);
  for (let k = 2; k <= floors + 1; k++) for (const x of PANES) { const y = FIRST + FH * (k - 1), a = y + PANE_Y[0] + 0.05, b = y + PANE_Y[1] - 0.05, c = x - 0.25, d = x + 0.25, e = -0.15; pos.push(d, a, e, c, a, e, c, b, e, d, a, e, c, b, e, d, b, e); }
  for (let k = 2; k <= floors; k++) { const y = FIRST + FH * (k - 1), X = PANES[0] + 0.262, a = y + PANE_Y[0] + 0.08, b = y + PANE_Y[1] - 0.08; pos.push(X, a, -0.66, X, a, -0.26, X, b, -0.26, X, a, -0.66, X, b, -0.26, X, b, -0.66); } // the open windows
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), { positionGeometry: p, texture, vec2, vec3, normalView, positionViewDirection, smoothstep } = T, n = texture(noiseTexture(), p.xy.mul(vec2(0.5, 0.35))), rim = normalView.dot(positionViewDirection).abs().oneMinus().pow(4);
  m.colorNode = vec3(0.3, 0.4, 0.37).mul(LEVEL).mul(0.5); m.opacityNode = rim.mul(0.5).add(0.05).add(smoothstep(0.55, 0.8, n.r).mul(0.06)); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; return mesh;
}

export class Stairwell implements Room {
  /** Shut by default; `E` opens it. */
  open = false;
  private swing = 0; private leaf: THREE.Matrix4; private parts: { mesh: THREE.Mesh; floor: number }[] = []; private extra: THREE.Mesh[] = [];
  private back: THREE.Matrix4; private own: Part; private each: Part; private v = new THREE.Vector3();
  readonly lifts: Lift[]; private moving: { mesh: THREE.Mesh; lift: Lift; side: number; y: number | null; floor: number }[] = [];
  /** What has happened since it was last asked: words for the sounds, and where. */
  heard: string[] = [];
  constructor(scene: THREE.Scene, readonly at: THREE.Matrix4, readonly leaves: THREE.Object3D[], readonly floors: number, levels: number, private gate: { h: number }, private side: { h: number }) {
    this.back = at.clone().invert(); this.leaf = new THREE.Matrix4();
    const first = new Part(), each = new Part(), last = new Part(), lid = new Part(); lobby(first); core(first, FIRST, true, false, false); core(each, 0, false, false, false); core(last, 0, false, true, false); core(lid, 0, false, false, true); this.own = first; this.each = each;
    first.walls.push([-3, DOORWAY.x0, 0, 4, -0.03, 0], [DOORWAY.x1, 4, 0, 4, -0.03, 0]);
    const over = raise(each, FIRST + FH), above = raise(each, FH), below = raise(each, -FH), m = coat(), jobs: { g: THREE.BufferGeometry; bake: Bake }[] = [];
    const make = (p: Part, e: Box, near: ReturnType<typeof raise>[]) => { const b = build(p, e, near.flatMap((q) => q.solid)); b.bake.lamps = new Float32Array([...p.lamps, ...near.flatMap((q) => q.lamps)]); jobs.push(b); return b.g; };
    const wide: Box = [END - 0.01, SR + 0.01, -0.21, FH + 1.2, BACK - 0.01, 0.01], g1 = make(first, [END - 0.01, NICHE + 0.01, FOOT - 0.01, FIRST + FH + 1.2, BACK - 0.01, 0.03], [over]), g2 = make(each, wide, [below, above]), g3 = make(last, wide, [below, above]), g4 = make(lid, wide, [below]);
    const add = (g: THREE.BufferGeometry, y: number, floor: number) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.matrix.copy(at).multiply(new THREE.Matrix4().makeTranslation(0, y, 0)); o.matrixWorldNeedsUpdate = true; o.castShadow = o.receiveShadow = false; scene.add(o); this.parts.push({ mesh: o, floor }); };
    add(g1, 0, 1); for (let k = 2; k <= floors + 1; k++) add(k > floors ? g4 : k === floors ? g3 : g2, FIRST + FH * (k - 1), k);
    // the lifts: a cabin each, and a pair of leaves on every floor
    const heights = (n: number, h: number) => Array.from({ length: n }, (_, i) => FIRST + h + FH * i), M2 = coat(true), free: Box = [-1e3, 1e3, -1e3, 1e3, -1e3, 1e3];
    this.lifts = [new Lift({ ...LIFT_A, stops: heights(floors, 0) }, 2, levels, heights(floors + 1, 0)), new Lift({ ...LIFT_B, stops: heights(floors - 1, HALF) }, 0, levels, heights(floors + 1, HALF))];
    const piece = (p: Part, near: ReturnType<typeof raise>[]) => { const b = build(p, free, near.flatMap((q) => q.solid), false); b.bake.lamps = new Float32Array([...p.lamps, ...near.flatMap((q) => q.lamps)]); jobs.push(b); return b.g; };
    const hang = (g: THREE.BufferGeometry | THREE.Mesh, lift: Lift, side: number, y: number | null, floor: number) => { const o = g instanceof THREE.Mesh ? g : new THREE.Mesh(g, M2), own = new THREE.Group(); own.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = false; own.add(o); scene.add(own); this.moving.push({ mesh: own as unknown as THREE.Mesh, lift, side, y, floor }); };
    for (const [n, lift] of this.lifts.entries()) {
      const { f, u } = lift.s, h = n ? HALF : 0, sets: [Part, number, Part[], number[]][] = [[first, FIRST, [over], [1]], [each, 0, [below, above], Array.from({ length: floors - 2 }, (_, i) => i + 2)], [last, 0, [below, above], n ? [] : [floors]]].map((q) => [q[0], q[1], (q[2] as any[]), q[3]] as any);
      for (const [core_, base, near, at_] of sets) if (at_.length) for (const side of [-1, 1]) { const p = new Part(); leaf(p, f, u, base + h, side); const g = piece(p, [raise(core_, 0), ...(near as any)]); for (const k of at_) hang(g, lift, side, base ? 0 : FIRST + FH * (k - 1), k); }
      hang(piece(lift.cabin, []), lift, 0, null, 0); lift.leaves.forEach((p, i) => hang(piece(p, [raise(lift.cabin, 0)]), lift, i ? 1 : -1, null, 0)); for (const o of lift.travelling) hang(o, lift, 0, null, 0);
      for (const o of [lift.fixed, lift.calls]) { const own = new THREE.Group(); own.matrixAutoUpdate = false; own.matrix.copy(at); own.matrixWorldNeedsUpdate = true; own.add(o); scene.add(own); this.extra.push(own as unknown as THREE.Mesh); }
    }
    const marks = prints(floors); for (const o of [marks.mesh, panes(floors)]) { o.matrixAutoUpdate = false; o.matrix.copy(at); o.matrixWorldNeedsUpdate = true; scene.add(o); this.extra.push(o); }
    const worker = new Worker(new URL('./bakeworker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Baked[]>) => { e.data.forEach(({ light, aim }, i) => { const g = jobs[i].g, a = g.attributes.aim as THREE.BufferAttribute; (g.attributes.light as THREE.BufferAttribute).copyArray(light).needsUpdate = true; for (let v = 0; v < a.count; v++) a.setXYZ(v, aim[v * 3], aim[v * 3 + 1], aim[v * 3 + 2]); a.needsUpdate = true; }); marks.lit([{ g: g1, y: 0 }, ...Array.from({ length: floors - 1 }, (_, i) => ({ g: i + 2 === floors ? g3 : g2, y: FIRST + FH * (i + 1) }))]); worker.terminate(); this.lit = true; };
    worker.postMessage(jobs.map((j) => j.bake)); this.pose();
  }
  lit = false;
  private local(x: number, z: number) { return this.v.set(x, 0, z).applyMatrix4(this.back); }
  /** Puts cabins and leaves where they are now. */
  private hoist() { for (const { mesh, lift, side, y, floor } of this.moving) { const o = lift.s.f.at(0, 0), a = lift.s.f.at(1, 0), s = side * lift.slide * (!floor || Math.abs(FIRST + FH * (floor - 1) + (lift === this.lifts[1] ? HALF : 0) - lift.y) < 0.1 ? 1 : 0); mesh.matrix.copy(this.at).multiply(this.shift.makeTranslation((a[0] - o[0]) * s, y ?? lift.y, (a[1] - o[1]) * s)); mesh.matrixWorldNeedsUpdate = true; } for (const l of this.lifts) if (l.goal !== undefined) l.calls.position.y = l.s.stops[l.goal]; }
  private shift = new THREE.Matrix4();
  /** The lift that carries whoever stands here. */
  aboard(x: number, z: number, y: number) { const p = this.local(x, z); return this.lifts.find((l) => l.holds(p.x, p.z, y)); }
  /** What `E` or a number does here, or null. */
  offer(x: number, z: number, y: number): { text: string; press(n?: number): void } | null {
    if (!this.has(x, z)) return null; const lift = this.aboard(x, z, y), p = this.local(x, z);
    if (lift) { const n = lift.s.stops.length; return { text: lift.busy ? 'Лифт едет' : `1–${n} — выбрать этаж, E — следующий`, press: (k) => { if (k !== undefined && k >= n) return; if (k === undefined && lift.busy) return; lift.call(k ?? (lift.at + 1) % n); } }; }
    for (const l of this.lifts) { const i = l.before(p.x, p.z, y); if (i >= 0) return { text: l.at === i && l.open > 0.5 ? 'Лифт здесь — заходите' : l.waits(i) ? 'Лифт едет' : 'E — вызвать лифт', press: (k) => { if (k === undefined) l.call(i); } }; }
    return null;
  }
  has(x: number, z: number) { const p = this.local(x, z); return (p.x > END && p.x < NICHE && p.z > BACK && p.z < -0.01) || (p.x > DOORWAY.x0 && p.x < DOORWAY.x1 && p.z > -0.02 && p.z < 0.5); }
  /** Deep enough inside for the rain to stay out. */
  deep(x: number, z: number) { return this.has(x, z) && this.local(x, z).z < -0.1; }
  /** May the street door be reached from here? */
  away(x: number, z: number) { const p = this.local(x, z); return Math.hypot(p.x - 0.6, p.z - 0.1); }
  near(x: number, z: number, y: number) { const p = this.local(x, z); return y < 0.9 && Math.hypot(p.x - 0.6, p.z - 0.1) < 1.7; }
  height(x: number, z: number, y: number) {
    const ride = this.aboard(x, z, y); if (ride) return ride.y;
    const p = this.local(x, z), k = Math.max(0, Math.floor((y + 0.3 - FIRST) / FH)); let best = -1;
    const floor = (h: number) => { if (h <= y + 0.45 && h > best) best = h; }, slope = (a: number, b: number, v: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
    if (p.x > LL - 0.001) floor(p.z > -4.25 ? FOOT + (FIRST - FOOT) * slope(-2.45, -4.1, p.z) : FIRST);
    else for (const f of [k - 1, k, k + 1]) {
      if (f < 0 || f >= this.floors) continue; const h = FIRST + f * FH;
      if (p.z < EDGE || p.x < SL) floor(h);
      else if (p.x > (SA + SB) / 2) floor(h + HALF * slope(EDGE - 0.1, HL, p.z)); else { floor(p.z > HL ? h + HALF : h + HALF + HALF * slope(HL + 0.1, EDGE, p.z)); }
      if (p.z > EDGE && p.z > HL) floor(h + HALF);
    }
    return best < 0 ? (p.x > LL ? FOOT : FIRST) : best;
  }
  resolve(x: number, z: number, r: number, y: number) {
    const p = this.local(x, z); let px = p.x, pz = p.z, hit = false, nx = 0, nz = 0; const k = Math.floor((y + 0.05 - FIRST) / FH), dy = k >= 1 ? FIRST + k * FH : 0, walls = k >= 1 ? this.each.walls : this.own.walls;
    const push = (b: Box, any = false) => {
      if (!any && (y - dy + 1.5 < b[2] || y - dy + 0.35 > b[3])) return; const cx = Math.max(b[0], Math.min(b[1], px)), cz = Math.max(b[4], Math.min(b[5], pz)), dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz); if (d >= r) return;
      if (d > 1e-5) { px = cx + (dx / d) * r; pz = cz + (dz / d) * r; nx += dx / d; nz += dz / d; } else { const o = [px - b[0], b[1] - px, pz - b[4], b[5] - pz], i = o.indexOf(Math.min(...o)); if (i === 0) px = b[0] - r; else if (i === 1) px = b[1] + r; else if (i === 2) pz = b[4] - r; else pz = b[5] + r; }
      hit = true;
    };
    for (let pass = 0; pass < 3; pass++) { for (const b of walls) push(b); for (const l of this.lifts) for (const b of l.boxes(y)) push(b, true); if (k === this.floors - 1) push([SA, SR, 0, FH, EDGE, EDGE + 0.05]); if (this.swing < 0.7) push([DOORWAY.x0 - 0.1, DOORWAY.x1 + 0.1, 0, 3, 0.02, 0.16]); }
    const o = this.v.set(px, 0, pz).applyMatrix4(this.at), l = Math.hypot(nx, nz) || 1; return { x: o.x, z: o.z, nx: nx / l, nz: nz / l, hit };
  }
  /** Returns false while somebody stands in the doorway. */
  toggle(x: number, z: number) { const p = this.local(x, z); if (this.open && p.z > -0.35 && p.z < 1.3 && p.x > DOORWAY.x0 - 0.3 && p.x < DOORWAY.x1 + 0.4) return false; this.open = !this.open; this.heard.push(this.open ? 'open' : ''); return true; }
  /** The leaf turns outwards on its right-hand hinges. */
  private pose() { const a = this.swing * 1.75, X = DOORWAY.x1 + 0.004, Z = 0.165; this.leaf.copy(this.at).multiply(new THREE.Matrix4().makeTranslation(X, 0, Z)).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeTranslation(-X, 0, -Z)); for (const o of this.leaves) { o.matrixAutoUpdate = false; o.matrix.copy(this.leaf); o.matrixWorldNeedsUpdate = true; } this.gate.h = this.swing > 0.7 ? 0 : 3; this.side.h = this.swing > 0.7 ? 3 : 0; }
  /** Ends of the open leaf in the world, for those outside. */
  static leafLine(at: THREE.Matrix4): [number, number, number, number] { const a = new THREE.Vector3(DOORWAY.x1, 0, 0.17).applyMatrix4(at), b = new THREE.Vector3(DOORWAY.x1 + 0.17, 0, 1.1).applyMatrix4(at); return [a.x, a.z, b.x, b.z]; }
  /** Moves the door and the lifts, and whoever rides. */
  turn(dt: number, who: { x: number; y: number; z: number; soft: number } | null = null) {
    const p = who && this.has(who.x, who.z) ? this.local(who.x, who.z) : null, px = p?.x ?? 0, pz = p?.z ?? 0;
    for (const l of this.lifts) {
      const was = l.y, rides = !!p && l.holds(px, pz, who!.y), [u, d] = p ? l.frame(px, pz) : [9, 9], sound = l.update(dt, !!p && Math.abs(who!.y - l.y) < 0.8 && Math.abs(u) < 0.62 && d > -0.42 && d < 0.2);
      if (rides) { who!.y += l.y - was; who!.soft += l.y - was; } if (sound) this.heard.push(`${sound} ${this.lifts.indexOf(l)}`);
    }
    this.hoist();
    const to = this.open ? 1 : 0; if (this.swing !== to) { const s = Math.sign(to - this.swing); this.swing = Math.max(0, Math.min(1, this.swing + s * dt * 1.1)); if ((to - this.swing) * s <= 0) { this.swing = to; if (!to) this.heard.push('slam'); } this.pose(); }
  }
  /** Shows the floors that can be seen from (x, y, z), y being the feet. */
  look(x: number, y: number, z: number) {
    const p = this.local(x, z), inside = p.x > END && p.x < NICHE && p.z > BACK - 0.2 && p.z < 0, k = inside ? Math.max(1, Math.floor((y - FIRST) / FH) + 1) : 1, close = inside || (this.swing > 0 && p.lengthSq() < 45 * 45 && p.z > 0);
    for (const o of this.parts) o.mesh.visible = close && Math.abs(o.floor - k) <= (inside ? 2 : 1); for (const o of this.extra) o.visible = close; for (const o of this.moving) o.mesh.visible = close && (!o.floor || Math.abs(o.floor - k) <= (inside ? 2 : 1));
  }
}
