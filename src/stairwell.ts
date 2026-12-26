// Inside entrance 4 of 2 к2, after photos: the glazed partition, the stair with yellow risers and rails for prams, letter boxes, the corridor with the lift,
// and the stairs up to the fourth floor, where a lattice shuts the way on. Walls, slabs and doors are boxes: the same boxes stop the light (bakeworker.ts) and whoever walks here.
import * as THREE from 'three/webgpu';
import { T, noiseTexture } from './util';
import { AMOUNT, layer, surfaceAt } from './textures';
import { EVENING } from './hour';
import { Sheet, fit, type Cell, type Pen } from './busstop';
import type { Bake, Baked } from './bakeworker';
import type { Room } from './collision';

/** Own axes are those of the entrance: x to the right as one faces the wall, z out of it, y from the asphalt. */
type V = [number, number, number];
type Box = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];
const FOOT = 0.48, FIRST = 1.44, FH = 2.8, HALF = FH / 2, RISE = HALF / 9, RUN = 0.3;
/** Lobby, landing, corridor and stairs in plan. */
const LL = -0.62, LR = 1.75, NICHE = 2.2, BACK = -5.75, EDGE = -4.15, LIFT = -4.3, HL = -1.75, FRONT = -0.3, END = -6.6, SL = -3.82, SR = -0.92, SA = -2.27, SB = -2.47;
/** The opening of the street door. */
export const DOORWAY = { x0: 0.145, x1: 1.1, top: 2.49 };
/** Middles of the panes in the wall over the half landings, and their heights above a floor. */
const PANES = [-2.24, -3.48], PANE_Y: [number, number] = [0.18, 1.02];
const PAINT = 0, LIME = 1, TILE = 2, STONE = 3, ENAMEL = 4, DARK = 5, GLOW = 6, WORN = 7;
const TEAL = 0x42cfae, WHITE = 0xd9dcd8, GREY = 0x9a9d98, STEEL = 0xa9aca9, SAND = 0xb9b3a0, DIM = 0x9a9b95, BLACK = 0x17161a, BROWN = 0x3a211b, FLOOR = 0x8d8578, OCHRE = 0xb87a1c;

/** Collects surfaces, what stops light, and lamps of one part of the house. */
class Part {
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
    const at = (o: V, i: number): V => { const a = (i * Math.PI) / 3 + Math.PI / 6, c = Math.cos(a) * r, s = Math.sin(a) * r * flat; return [o[0] + u.x * c + w.x * s, o[1] + u.y * c + w.y * s, o[2] + u.z * c + w.z * s]; };
    for (let i = 0; i < 6; i++) this.quad(at(p, i), at(p, i + 1), at(q, i + 1), at(q, i), kind, color, 0.5);
    this.quad(at(q, 0), at(q, 1), at(q, 2), at(q, 3), kind, color, 1); this.quad(at(q, 3), at(q, 4), at(q, 5), at(q, 0), kind, color, 1);
  }
  lamp(p: V, k: V, bounce: number, d: V = [0, 0, 0]) { this.lamps.push(...p, ...k, ...d, bounce); }
}

/** Places things on a wall: `u` along it to the right as one looks at it, `y` up, `d` out of it. */
interface Face { at(u: number, d: number): [number, number] }
const face = (o: [number, number], u: [number, number], n: [number, number]): Face => ({ at: (a, d) => [o[0] + u[0] * a + n[0] * d, o[1] + u[1] * a + n[1] * d] });
const on = (p: Part, f: Face, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, kind: number, color: number, how: '' | 'stop' | 'wall' = '') => {
  const a = f.at(u0, d0), b = f.at(u1, d1); p.box([Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[1], b[1]), Math.max(a[1], b[1])], kind, color, how);
};
const FAR = face([0, BACK], [1, 0], [0, 1]), LEFT_END = face([END, 0], [0, -1], [1, 0]), RIGHT_END = face([SR, 0], [0, 1], [-1, 0]), LIFT_WALL = face([0, LIFT], [-1, 0], [0, -1]);
const LOBBY_L = face([LL, 0], [0, -1], [1, 0]), NICHE_R = face([NICHE, 0], [0, 1], [-1, 0]), STAIR_L = face([SL, 0], [0, -1], [1, 0]), STAIR_R = face([SR, 0], [0, 1], [-1, 0]);

/** Door of a flat with its frame, handle, spyhole and lock; `panels` presses rows of fields into it. */
function flatDoor(p: Part, f: Face, u: number, y: number, color: number, panels = false, mat?: number) {
  const w = 0.46, h = 2.06;
  on(p, f, u - w - 0.06, u - w, y, y + h + 0.06, 0, 0.05, DARK, color); on(p, f, u + w, u + w + 0.06, y, y + h + 0.06, 0, 0.05, DARK, color); on(p, f, u - w, u + w, y + h, y + h + 0.06, 0, 0.05, DARK, color);
  on(p, f, u - w, u + w, y + 0.015, y + h, 0, 0.032, DARK, color);
  if (panels) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) on(p, f, u - 0.37 + c * 0.255, u - 0.14 + c * 0.255, y + 0.14 + r * 0.38, y + 0.42 + r * 0.38, 0.032, 0.041, DARK, color);
  on(p, f, u + 0.34, u + 0.385, y + 0.95, y + 1.17, 0.032, 0.042, ENAMEL, 0xb9b6a8); on(p, f, u + 0.25, u + 0.375, y + 1.045, y + 1.065, 0.075, 0.092, ENAMEL, 0xc9c6b6); on(p, f, u + 0.355, u + 0.375, y + 1.045, y + 1.065, 0.04, 0.09, ENAMEL, 0xc9c6b6);
  on(p, f, u + 0.34, u + 0.39, y + 1.27, y + 1.32, 0.032, 0.046, ENAMEL, 0xb9b6a8); on(p, f, u - 0.012, u + 0.012, y + 1.5, y + 1.524, 0.032, 0.04, ENAMEL, 0xc8b070);
  on(p, f, u + 0.6, u + 0.65, y + 1.3, y + 1.38, 0, 0.02, ENAMEL, 0xe2e0d6); // the bell
  if (mat !== undefined) on(p, f, u - 0.36, u + 0.36, y + 0.001, y + 0.014, 0.1, 0.58, WORN, mat);
}
/** Grey steel portal of a lift with two leaves, the indicator over it, the button beside it. */
function lift(p: Part, f: Face, u: number, y: number, button: number) {
  const w = 0.52, h = 2.04, D = 0.13;
  for (const s of [-1, 1]) on(p, f, Math.min(u + s * w, u + s * (w + 0.17)), Math.max(u + s * w, u + s * (w + 0.17)), y, y + h + 0.32, 0, D, ENAMEL, STEEL, 'stop');
  on(p, f, u - w, u + w, y + h, y + h + 0.32, 0, D, ENAMEL, STEEL, 'stop'); on(p, f, u - w, u + w, y, y + 0.012, 0, D, ENAMEL, 0x77797a);
  on(p, f, u - w, u - 0.004, y + 0.012, y + h, 0, 0.022, ENAMEL, 0xa4a9aa); on(p, f, u + 0.004, u + w, y + 0.012, y + h, 0, 0.028, ENAMEL, 0xa4a9aa); on(p, f, u - 0.004, u + 0.004, y + 0.012, y + h, 0, 0.01, DARK, 0x0c0c0d);
  on(p, f, u - 0.26, u + 0.26, y + h + 0.09, y + h + 0.24, D, D + 0.008, ENAMEL, 0xc2c5c5); on(p, f, u - 0.075, u + 0.075, y + h + 0.105, y + h + 0.225, D + 0.008, D + 0.012, DARK, 0x101318); on(p, f, u - 0.05, u + 0.05, y + h + 0.12, y + h + 0.21, D + 0.012, D + 0.014, GLOW, 0x2f6fe0);
  on(p, f, button - 0.05, button + 0.05, y + 1.0, y + 1.2, 0, 0.018, ENAMEL, 0xd6d8d6); on(p, f, button - 0.03, button + 0.03, y + 1.03, y + 1.17, 0.018, 0.022, DARK, 0x121316); on(p, f, button - 0.012, button + 0.012, y + 1.07, y + 1.094, 0.022, 0.027, ENAMEL, 0xd0d2d2);
}
/** The electricity cabinet: two tall doors above, four meters behind little windows below. */
function meters(p: Part, u: number, y: number) {
  const C = 0x9da198, f = FAR;
  on(p, f, u - 0.62, u + 0.62, y + 0.66, y + 2.18, 0, 0.035, ENAMEL, 0x8f938b);
  on(p, f, u - 0.6, u + 0.12, y + 1.36, y + 2.16, 0.035, 0.05, ENAMEL, C); on(p, f, u + 0.14, u + 0.6, y + 0.68, y + 2.16, 0.035, 0.05, ENAMEL, C); on(p, f, u - 0.6, u + 0.12, y + 0.68, y + 1.34, 0.035, 0.066, ENAMEL, 0xa6aaa1);
  for (let i = 0; i < 4; i++) { const a = u - 0.41 + (i % 2) * 0.27, b = y + 0.86 + (i >> 1) * 0.27; on(p, f, a - 0.06, a + 0.06, b, b + 0.1, 0.066, 0.069, DARK, 0x15191a); on(p, f, a - 0.05, a + 0.05, b - 0.045, b - 0.03, 0.066, 0.0675, ENAMEL, 0x6d716b); if (i === 1 || i === 2) on(p, f, a + 0.02, a + 0.034, b + 0.06, b + 0.074, 0.069, 0.071, GLOW, 0xff2412); }
  on(p, f, u + 0.085, u + 0.1, y + 1.7, y + 1.78, 0.05, 0.062, DARK, 0x26282a); on(p, f, u + 0.17, u + 0.185, y + 1.4, y + 1.48, 0.05, 0.062, DARK, 0x26282a);
}
/** A long lamp on its box, high on the far wall, and the pipe with the wires. */
function wallLamp(p: Part, u: number, y: number, lit: boolean) {
  on(p, FAR, u - 0.2, u + 0.2, y + 2.0, y + 2.2, 0, 0.17, ENAMEL, 0x777b7c); on(p, FAR, u - 0.24, u + 0.24, y + 2.235, y + 2.27, 0.02, 0.1, ENAMEL, 0xd6d6d0); on(p, FAR, u - 0.22, u + 0.22, y + 2.27, y + 2.32, 0.03, 0.09, lit ? GLOW : ENAMEL, lit ? 0xffe6b4 : 0xd6d6cc);
  if (lit) for (const o of [-0.15, 0, 0.15]) p.lamp([u + o, y + 2.33, BACK + 0.24], [1.5, 1.38, 1.1], o ? 0 : 3);
  p.bar([END + 0.1, y + 2.44, BACK + 0.03], [SR - 0.1, y + 2.44, BACK + 0.03], 0.014, 0xcfd6cd, PAINT); p.bar([u + 0.12, y + 2.32, BACK + 0.03], [u + 0.12, y + 2.44, BACK + 0.03], 0.01, 0xcfd6cd, PAINT);
}
/** Rows of letter boxes hanging on a wall. */
function letters(p: Part, f: Face, u: number, y: number, columns: number) {
  const W = 0.36, H = 0.135, D = 0.2;
  on(p, f, u, u + columns * W, y - 0.02, y + 6 * H, 0, D, ENAMEL, 0xb6bab8, 'stop');
  for (let c = 0; c < columns; c++) for (let r = 0; r < 6; r++) {
    const a = u + c * W, b = y + r * H; on(p, f, a + 0.012, a + W - 0.012, b, b + H - 0.03, D, D + 0.008, ENAMEL, 0xc9cdcb); on(p, f, a + 0.02, a + W - 0.02, b + H - 0.028, b + H - 0.008, D, D + 0.003, DARK, 0x101113);
    on(p, f, a + 0.05, a + 0.075, b + 0.045, b + 0.07, D + 0.008, D + 0.013, ENAMEL, 0x8b8f8e); on(p, f, a + 0.14, a + 0.26, b + 0.04, b + 0.068, D + 0.008, D + 0.01, ENAMEL, 0xe3e4e0);
  }
}
/** Nine steps between x0 and x1 from `zs`, towards +z or -z. A strip beside the wall is painted, the middle is trodden bare. */
function flight(p: Part, x0: number, x1: number, zs: number, dir: 1 | -1, y0: number, wall: number) {
  const strip = wall > (x0 + x1) / 2 ? [x0, x1 - 0.17, x1] : [x0, x0 + 0.17, x1], under = (i: number) => y0 + i * RISE - 0.17;
  const flat = (a: number, b: number, y: number, z0: number, z1: number, k: number, c: number) => { const lo = Math.min(z0, z1), hi = Math.max(z0, z1); p.quad([a, y, hi], [b, y, hi], [b, y, lo], [a, y, lo], k, c); };
  for (let i = 0; i < 9; i++) {
    const z = zs + dir * RUN * i, z1 = z + dir * RUN, y = y0 + i * RISE, top = y + RISE;
    if (dir < 0) p.quad([x0, y, z], [x1, y, z], [x1, top, z], [x0, top, z], STONE, 0xa7a99f); else p.quad([x1, y, z], [x0, y, z], [x0, top, z], [x1, top, z], STONE, 0xa7a99f);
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
  const at = (t: number, h: number): V => [x, y0 + (y1 - y0) * t + h, z0 + (z1 - z0) * t], C = 0x8f928e;
  p.bar(at(-0.03, 0.92), at(1.03, 0.92), 0.034, 0xb3b3a9, ENAMEL, 0.7); for (const h of [0.3, 0.5, 0.7]) p.bar(at(0, h), at(1, h), 0.011, C); for (const t of [0.02, 0.35, 0.68, 0.98]) p.bar(at(t, -0.02), at(t, 0.9), 0.014, C);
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
  p.box([END, SL, y, up, LIFT, LIFT + 0.18], PAINT, TEAL, 'wall'); p.box([SL - 0.18, SL, y, up, LIFT + 0.18, 0], PAINT, TEAL, 'wall');
  if (first) p.box([SR, LL, FOOT - 0.2, up, -4.55, 0], PAINT, TEAL, 'wall'); else p.box([SR, LL, y, up, BACK, 0], PAINT, TEAL, 'wall');
  // the outer wall with the panes over the half landing below
  const F = (x0: number, x1: number, y0: number, y1: number) => p.box([x0, x1, y0, y1, FRONT, -0.03], PAINT, TEAL, 'wall');
  if (first) F(SL, SR, y, up); else {
    const [a, b] = PANE_Y, xs = [SL, PANES[1] - 0.3, PANES[1] + 0.3, PANES[0] - 0.3, PANES[0] + 0.3, SR]; F(SL, SR, y, y + a); F(SL, SR, y + b, up); for (const i of [0, 2, 4]) F(xs[i], xs[i + 1], y + a, y + b);
    for (const x of PANES) {
      p.quad([x + 0.27, y + a + 0.03, -0.14], [x - 0.27, y + a + 0.03, -0.14], [x - 0.27, y + b - 0.03, -0.14], [x + 0.27, y + b - 0.03, -0.14], GLOW, EVENING ? 0xffd9b0 : 0xf4f8ff, 0.4, EVENING ? 0.35 : 0.6);
      for (const [x0, x1, y0, y1] of [[x - 0.3, x - 0.24, a, b], [x + 0.24, x + 0.3, a, b], [x - 0.24, x + 0.24, a, a + 0.06], [x - 0.24, x + 0.24, b - 0.06, b]]) p.box([x0, x1, y + y0, y + y1, -0.19, -0.13], ENAMEL, 0xe8e9e6);
      p.box([x - 0.33, x + 0.33, y + a - 0.03, y + a, FRONT - 0.05, -0.19], ENAMEL, 0xdedfda);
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
  flatDoor(p, LEFT_END, 5.03, y, first ? BLACK : BROWN, false, first ? 0x1b1a1c : 0x4b2a28); flatDoor(p, FAR, -5.92, y, 0x1b1d26, true, 0x2c2622);
  if (!first) { flatDoor(p, RIGHT_END, -5.03, y, 0x141318); flatDoor(p, FAR, -1.62, y, 0x1d2130, false, 0x4a2430); }
  lift(p, LIFT_WALL, 5.05, y, 4.12); lift(p, STAIR_L, 0.98, y + HALF, 1.86);
  meters(p, -3.55, y); wallLamp(p, -4.72, y, true); on(p, FAR, -2.62, -2.2, y + 2.28, y + 2.36, 0, 0.07, ENAMEL, 0xbfc0ba);
  // on the half landing: a cabinet, a tall steel locker, pipes in the corner
  on(p, STAIR_R, -1.7, -1.2, y + HALF + 1.05, y + HALF + 1.75, 0, 0.16, ENAMEL, 0x8f9a90, 'stop'); on(p, STAIR_R, -0.86, -0.42, y + HALF, y + HALF + 1.75, 0, 0.22, ENAMEL, 0x63c9ae, 'wall');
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
  for (const [a, b, c, d] of [[-4.62, -4.55, y, y + 2.12], [BACK + 0.1, BACK + 0.17, y, y + 2.12], [BACK + 0.17, -4.62, y + 2.05, y + 2.12]]) p.box([SR - 0.03, LL + 0.03, c, d, a, b], ENAMEL, G);
  p.box([LL + 0.04, LL + 0.98, y + 0.02, y + 2.04, BACK + 0.05, BACK + 0.09], ENAMEL, 0x93938f, 'wall'); p.box([LL + 0.66, LL + 0.88, y + 0.5, y + 1.94, BACK + 0.09, BACK + 0.096], ENAMEL, 0x8b8b87);
  // front wall round the street door
  const { x0, x1, top } = DOORWAY, F = (a: number, b: number, c: number, d: number) => p.box([a, b, c, d, FRONT, -0.025], PAINT, TEAL, 'wall'); F(LL, x0, FOOT, TOP); F(x1, LR, FOOT, TOP); F(x0, x1, top, TOP);
  // floors: grey tiles below, sand-coloured ones above
  p.box([LL, LR, FOOT - 0.2, FOOT, -2.55, 0.02], TILE, 0x8f918f, 'stop'); p.box([SR, NICHE, y - 0.2, y, BACK, -4.05], TILE, SAND, 'stop');
  // six steps: yellow in the middle, dark along the walls
  const Z = (i: number) => -2.55 - i * RUN, h = (y - FOOT) / 6;
  for (let i = 0; i < 6; i++) {
    const b = FOOT + i * h, t = b + h, z = Z(i), a = LL + 0.22, c = LR - 0.32;
    for (const [u, v, col, k] of [[LL, a, 0x6d706d, STONE], [a, c, OCHRE, WORN], [c, LR, 0x6d706d, STONE]] as const) { p.quad([u, b, z], [v, b, z], [v, t, z], [u, t, z], k, col); if (i < 5) p.quad([u, t, z], [v, t, z], [v, t, Z(i + 1)], [u, t, Z(i + 1)], k === WORN ? WORN : STONE, k === WORN ? 0x7a746b : 0x9a9c98); }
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
  const z = -1.8, w = 0.07, d0 = 0.12, d1 = 1.08, L = FOOT + 2.08, post = (a: number, b: number, c: number, d: number, how: '' | 'wall' = '') => p.box([a, b, c, d, z - 0.045, z + 0.045], ENAMEL, 0xa3a09f, how);
  post(LL, LL + 0.05, FOOT, TOP); post(LR - 0.05, LR, FOOT, TOP); post(d0 - w, d0, FOOT, L); post(d1, d1 + w, FOOT, L); post(LL + 0.05, LR - 0.05, L, L + 0.09); post(0.56, 0.63, L + 0.09, TOP); post(LL, LR, TOP - 0.06, TOP);
  post(d0, d1, FOOT, FOOT + 0.03);
  for (const [a, b] of [[LL + 0.05, d0 - w], [d1 + w, LR - 0.05]]) { post(a, b, FOOT, FOOT + 0.5); post(a, b, FOOT + 0.5, FOOT + 0.56); post(a, b, FOOT + 0.86, FOOT + 0.92); p.walls.push([a - w, b + w, FOOT, TOP, z - 0.05, z + 0.05]); }
  for (const s of [d0, d1]) p.box([s - 0.012, s + 0.012, FOOT, L, z + 0.045, z + 0.06], ENAMEL, 0xb0adab);
  // letter boxes on both sides, a box for flyers, the cardboard one under the letter boxes, a small junction box
  letters(p, LOBBY_L, 3.05, y + 1.0, 3); letters(p, NICHE_R, -5.45, y + 1.0, 2);
  on(p, LOBBY_L, 2.0, 2.3, FOOT + 1.2, FOOT + 1.62, 0, 0.2, ENAMEL, 0xb9c0bd); on(p, LOBBY_L, 1.98, 2.32, FOOT + 1.6, FOOT + 1.64, 0, 0.23, ENAMEL, 0x3c4142); on(p, LOBBY_L, 1.99, 2.31, FOOT + 1.18, FOOT + 1.21, 0, 0.21, ENAMEL, 0x3c4142);
  for (const [a, b, c, d] of [[3.3, 3.62, 0, 0.012], [3.3, 3.62, 0.2, 0.212], [3.3, 3.312, 0, 0.21], [3.608, 3.62, 0, 0.21]]) on(p, LOBBY_L, a, b, y + 0.2, y + 0.56, c + 0.01, d + 0.01, STONE, 0x4a2f63); on(p, LOBBY_L, 3.31, 3.61, y + 0.2, y + 0.21, 0.01, 0.21, STONE, 0x8b6b48);
  on(p, FAR, 0.62, 0.76, y + 2.0, y + 2.12, 0, 0.04, ENAMEL, 0x8fdcc6); p.bar([0.69, y, BACK + 0.012], [0.69, y + 2.0, BACK + 0.012], 0.01, TEAL, PAINT); p.box([LL, NICHE, TOP - 0.16, TOP, BACK, BACK + 0.12], PAINT, TEAL); p.box([LL, LL + 0.1, TOP - 0.14, TOP, -4.6, FRONT], PAINT, TEAL);
  flatDoor(p, FAR, 1.5, y, BLACK);
  for (const lz of [-3.35, -4.95]) { p.box([0.38, 0.72, TOP - 0.05, TOP, lz - 0.06, lz + 0.06], ENAMEL, 0xc8c4b4); p.box([0.4, 0.7, TOP - 0.1, TOP - 0.05, lz - 0.05, lz + 0.05], GLOW, 0xfff0cc); for (const o of [-0.1, 0.1]) p.lamp([0.55 + o, TOP - 0.16, lz], [1.05, 1.02, 0.88], o < 0 ? 2 : 0); }
  // daylight through the street door
  const k = EVENING ? 0.45 : 1.2; for (const dx of [0.25, 0.7]) for (const dy of [0.5, 1.45]) p.lamp([x0 + dx, FOOT + dy, -0.02], [0.5 * k, 0.52 * k, 0.55 * k], dx < 0.5 && dy < 1 ? 4 : 0, [0, -0.12, -0.99]);
  // the store under the stairs: a grey partition with a dark opening
  const H = y + 1.5, C = 0xa3a79c; p.box([SB - 0.02, SA - 0.03, y, H, -4.12, -2.7], ENAMEL, C, 'wall'); p.box([SL, SL + 0.42, y, H, -4.16, -4.08], ENAMEL, C, 'wall'); p.box([SB - 0.32, SB - 0.02, y, H, -4.16, -4.08], ENAMEL, C, 'wall'); p.box([SL, SB, y, y + 0.06, -4.2, -4.0], WORN, 0x8a857a);
  p.walls.push([SL, SB, y, H, -4.12, -4.08]);
  p.box([SL, SR, y - 0.2, y, EDGE, FRONT], STONE, 0x55524c, 'stop', [WORN, 0x55524c]);
}

/** Splits every surface into small pieces, leaves out what is buried in walls, and lists the corners for the light. */
function build(p: Part, extents: Box, neighbours: Part['solid']) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], kind: number[] = [], origin: number[] = [], index: number[] = [], all = [...p.solid.map((s) => s.box)];
  const buried = (x: number, y: number, z: number) => x < extents[0] || x > extents[1] || y < extents[2] || y > extents[3] || z < extents[4] || z > extents[5] || (x < SL - 0.02 && z > LIFT + 0.02) || all.some((b) => x > b[0] && x < b[1] && y > b[2] && y < b[3] && z > b[4] && z < b[5]);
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
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if ([[0.5, 0.5], [0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]].every(([s, t]) => { const m = at((i + s) / nu, (j + t) / nv); return buried(m[0] + N.x * 0.005, m[1] + N.y * 0.005, m[2] + N.z * 0.005); })) continue; const [a, b, c, d] = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]; index.push(a, b, c, a, c, d); }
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
function coat() {
  const m = new THREE.MeshBasicNodeMaterial(), { attribute, varying, positionGeometry: p, normalGeometry: n, positionWorld, cameraPosition, modelWorldMatrix, modelWorldMatrixInverse, vec2, vec3, vec4, float, mix, step, smoothstep, abs, fract, floor, min, max, sin, texture, fwidth } = T;
  const raw = attribute('light', 'vec3'), E = raw.div(raw.mul(0.16).add(1)), aim = attribute('aim', 'vec4'), kind = varying(aim.w).add(0.5).floor(), is = (k: number) => step(abs(kind.sub(k)), 0.1), base = attribute('color', 'vec3');
  const y = varying(modelWorldMatrix.mul(vec4(p, 1)).y), up = step(0.6, abs(n.y)), side = p.x.add(p.z.mul(0.93)), q = mix(vec2(side, y), p.xz, up), away = positionWorld.distance(cameraPosition), near = smoothstep(9, 1.5, away);
  const a = texture(noiseTexture(), q.mul(0.21)), b = texture(noiseTexture(), q.mul(0.83)), fine = texture(noiseTexture(64), q.mul(0.9)), P = surfaceAt(float(layer('plaster')), q.mul(vec2(1, -1)).div(1.1)), C = surfaceAt(float(layer('concrete')), q.mul(vec2(1, -1)).div(1.4));
  // rollered oil paint: soft patches, runs, dirt along the floor, scuffs, a few places where it has come off
  const wall = base.mul(a.r.mul(0.2).add(0.9)).mul(b.g.mul(0.1).add(0.95)).mul(mix(vec3(1), P.ratio, AMOUNT.mul(0.35))), gone = smoothstep(0.775, 0.79, b.b.mul(0.55).add(a.a.mul(0.45))), scuff = smoothstep(0.7, 0.78, texture(noiseTexture(), q.mul(vec2(0.37, 1.9))).g).mul(0.05);
  const oil = mix(wall.mul(scuff.oneMinus()), vec3(0.42, 0.44, 0.4), gone.mul(0.7));
  const lime = base.mul(a.g.mul(0.16).add(0.88)).mul(mix(vec3(1), P.ratio, AMOUNT.mul(0.3)));
  // tiles of 30 cm, each a little different, with dark joints
  const S = 0.3, t = p.xz.div(S), cell = floor(t), f = fract(t), e = min(min(f.x, f.x.oneMinus()), min(f.y, f.y.oneMinus())).mul(S), w = fwidth(p.xz.length()).mul(1.5).add(0.0015), joint = smoothstep(0.002, w.add(0.003), e).oneMinus().mul(up), tone = fract(sin(cell.x.mul(12.9).add(cell.y.mul(78.2))).mul(437.5));
  const dirt = smoothstep(0.42, 0.72, a.r.mul(0.6).add(b.r.mul(0.4))), tile = base.mul(tone.mul(0.16).add(0.88)).mul(dirt.mul(0.3).oneMinus()).mul(fine.r.mul(0.12).add(0.94)).mul(joint.mul(0.66).oneMinus());
  const stone = base.mul(mix(vec3(1), C.ratio, AMOUNT.mul(0.8))).mul(a.b.mul(0.25).add(0.86));
  // trodden: paint worn to the concrete, grit, dark spots
  const worn = mix(base, vec3(0.19, 0.175, 0.15), smoothstep(0.5, 0.62, b.r.mul(0.55).add(a.g.mul(0.45))).mul(0.6)).mul(mix(vec3(1), C.ratio, AMOUNT.mul(0.9))).mul(fine.g.mul(0.3).add(0.84)).add(vec3(0.05).mul(smoothstep(0.8, 0.95, texture(noiseTexture(64), q.mul(2.3)).b)).mul(near));
  const enamel = base.mul(a.b.mul(0.14).add(0.92)).mul(smoothstep(0.62, 0.72, b.a).mul(0.045).oneMinus());
  let c = oil.mul(is(PAINT)).add(lime.mul(is(LIME))).add(tile.mul(is(TILE))).add(stone.mul(is(STONE))).add(worn.mul(is(WORN))).add(enamel.mul(is(ENAMEL))).add(base.mul(b.g.mul(0.2).add(0.9)).mul(is(DARK)));
  // relief: the roller's grain, the stone's pores, hollows of the joints
  const right = mix(vec3(n.z, 0, n.x.negate()), vec3(1, 0, 0), up), high = mix(vec3(0, 1, 0), vec3(0, 0, -1), up), h = 0.004, bump = (d: any) => texture(noiseTexture(64), q.add(d).mul(0.75)).r, b0 = bump(vec2(0, 0));
  const grain = vec2(b0.sub(bump(vec2(h, 0))), b0.sub(bump(vec2(0, h)))).mul(near).mul(is(PAINT).mul(0.9).add(is(DARK).mul(0.35)).add(is(ENAMEL).mul(0.3)).add(is(WORN).mul(0.8)));
  const slope = grain.add(P.slope.mul(is(PAINT).add(is(LIME)).mul(0.36))).add(C.slope.mul(is(STONE).add(is(WORN)).mul(0.6)).mul(AMOUNT)), N = n.add(right.mul(slope.x)).add(high.mul(slope.y)).normalize();
  // light from the baked directions
  const l = aim.xyz, power = l.length(), sum = E.dot(vec3(0.3333)).max(1e-4), D = l.div(power.max(1e-5)), k = power.div(sum).min(1), flat = n.dot(D).max(0.22), turned = N.dot(D).max(0).div(flat).min(1.7);
  const lit = E.mul(mix(float(1), turned, k.mul(0.85)));
  const V = modelWorldMatrixInverse.mul(vec4(cameraPosition.sub(positionWorld), 0)).xyz.normalize(), H = V.add(D).normalize(), gloss = is(PAINT).mul(0.55).add(is(TILE).mul(0.75)).add(is(ENAMEL).mul(0.7)).add(is(DARK).mul(1.0)).add(is(WORN).mul(0.12)).mul(joint.oneMinus()), s = mix(float(26), float(90), is(DARK).add(is(ENAMEL)).min(1));
  const rim = N.dot(V).max(0).oneMinus().pow(5).mul(0.55).add(0.045), shine = N.dot(H).max(0).pow(s).mul(s.mul(0.045).add(0.3)).mul(k).mul(E).mul(rim).add(E.mul(rim).mul(0.35)).mul(gloss);
  // a little of the wall's own green in every reflection
  c = c.mul(lit).add(shine.mul(vec3(0.85, 1, 0.95)));
  m.colorNode = mix(c.mul(LEVEL), base.mul(EVENING ? 3.2 : 4.4), is(GLOW)); return m;
}
/** Brightness of everything lit inside against the daylight outside. */
export const LEVEL = T.uniform(EVENING ? 1.5 : 2);

/** Papers, numbers and signs. */
function prints(floors: number) {
  const sheet = new Sheet(1024, 512), g: { cell: Cell; f: Face; u: number; y: number; w: number; h: number; d: number }[] = [], put = (cell: Cell, f: Face, u: number, y: number, w: number, h: number, d: number) => g.push({ cell, f, u, y, w, h, d });
  const digit = (n: number) => sheet.add(96, 96, (c: Pen) => { c.fillStyle = '#a9aeaa'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 88px Arial, sans-serif'; c.fillText(String(n), 48, 52); });
  const paper = sheet.add(150, 210, (c) => { c.fillStyle = '#e9e9e4'; c.fillRect(0, 0, 150, 210); c.fillStyle = '#3a3d42'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, 'ОБЪЯВЛЕНИЕ', 75, 24, 18, 130, 700); for (let i = 0; i < 13; i++) c.fillRect(14, 46 + i * 12, 122 - ((i * 37) % 40), 3); });
  const rules = sheet.add(150, 210, (c) => { c.fillStyle = '#f0f1ee'; c.fillRect(0, 0, 150, 210); c.fillStyle = '#6fae3c'; c.fillRect(0, 0, 150, 38); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, 'ПРАВИЛА', 75, 20, 22, 130, 700); c.fillStyle = '#55595c'; for (let i = 0; i < 12; i++) c.fillRect(12, 52 + i * 12, 126 - ((i * 29) % 44), 3); });
  const volt = sheet.add(96, 96, (c) => { c.fillStyle = '#9da198'; c.fillRect(0, 0, 96, 96); c.fillStyle = '#e8c21c'; c.strokeStyle = '#1a1a1a'; c.lineWidth = 6; c.beginPath(); c.moveTo(48, 10); c.lineTo(88, 82); c.lineTo(8, 82); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#1a1a1a'; c.beginPath(); c.moveTo(54, 30); c.lineTo(36, 58); c.lineTo(47, 58); c.lineTo(42, 76); c.lineTo(61, 48); c.lineTo(50, 48); c.closePath(); c.fill(); });
  const flyer = sheet.add(180, 180, (c) => { c.fillStyle = '#e7efe9'; c.fillRect(0, 0, 180, 180); c.fillStyle = '#d9a23a'; for (const [x, w, h] of [[30, 26, 60], [66, 34, 88], [110, 26, 54]]) c.fillRect(x, 130 - h, w, h); c.fillStyle = '#2f6d4b'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, 'ДЛЯ ГАЗЕТ', 90, 24, 24, 160, 700); fit(c, 'И ЛИСТОВОК', 90, 154, 20, 150, 700); });
  for (let k = 1; k <= floors; k++) { const y = FIRST + FH * (k - 1); put(digit(k), FAR, -4.72 + 0.42, y + 1.72, 0.17, 0.17, 0.002); put(volt, FAR, -3.8, y + 1.86, 0.075, 0.075, 0.0515); }
  put(paper, FAR, -2.62, FIRST + 1.45, 0.21, 0.297, 0.004); put(rules, FAR, -2.36, FIRST + 1.42, 0.21, 0.297, 0.004); put(paper, LIFT_WALL, 5.9, FIRST + 1.7, 0.21, 0.297, 0.004); put(flyer, LOBBY_L, 2.15, FOOT + 1.4, 0.24, 0.26, 0.202);
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (const { cell: c, f, u, y, w, h, d } of g) { const n = pos.length / 3; for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { const [x, z] = f.at(u + a * w, d); pos.push(x, y + b * h, z); uv.push((c.x + (a + 0.5) * c.w) / sheet.W, 1 - (c.y + (0.5 - b) * c.h) / sheet.H); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index); geo.computeVertexNormals();
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.alphaTest = 0.5; m.opacityNode = T.texture(t).a; m.colorNode = T.texture(t).rgb.mul(LEVEL).mul(0.5); return new THREE.Mesh(geo, m);
}
function panes() {
  const z = -1.8, L = FOOT + 2.17, TOP = FIRST + FH - 0.26, g = new THREE.BufferGeometry(), pos: number[] = []; for (const [a, b, c, d] of [[LL + 0.05, 0.05, FOOT + 0.92, FOOT + 2.08], [1.15, LR - 0.05, FOOT + 0.92, FOOT + 2.08], [LL + 0.05, 0.05, FOOT + 0.56, FOOT + 0.86], [1.15, LR - 0.05, FOOT + 0.56, FOOT + 0.86], [LL + 0.05, 0.56, L, TOP], [0.63, LR - 0.05, L, TOP]]) pos.push(a, c, z, b, c, z, b, d, z, a, c, z, b, d, z, a, d, z);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), { positionGeometry: p, texture, vec2, vec3, normalView, positionViewDirection, smoothstep } = T, n = texture(noiseTexture(), p.xy.mul(vec2(0.5, 0.35))), rim = normalView.dot(positionViewDirection).abs().oneMinus().pow(4);
  m.colorNode = vec3(0.3, 0.4, 0.37).mul(LEVEL).mul(0.5); m.opacityNode = rim.mul(0.5).add(0.05).add(smoothstep(0.55, 0.8, n.r).mul(0.06)); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; return mesh;
}

export class Stairwell implements Room {
  /** Shut by default; `E` opens it. */
  open = false;
  private swing = 0; private leaf: THREE.Matrix4; private parts: { mesh: THREE.Mesh; floor: number }[] = []; private extra: THREE.Mesh[] = [];
  private back: THREE.Matrix4; private own: Part; private each: Part; private v = new THREE.Vector3();
  constructor(scene: THREE.Scene, readonly at: THREE.Matrix4, readonly leaves: THREE.Object3D[], readonly floors: number, private gate: { h: number }, private side: { h: number }) {
    this.back = at.clone().invert(); this.leaf = new THREE.Matrix4();
    const first = new Part(), each = new Part(), last = new Part(), lid = new Part(); lobby(first); core(first, FIRST, true, false, false); core(each, 0, false, false, false); core(last, 0, false, true, false); core(lid, 0, false, false, true); this.own = first; this.each = each;
    first.walls.push([-3, DOORWAY.x0, 0, 4, -0.03, 0], [DOORWAY.x1, 4, 0, 4, -0.03, 0]);
    const over = raise(each, FIRST + FH), above = raise(each, FH), below = raise(each, -FH), m = coat(), jobs: { g: THREE.BufferGeometry; bake: Bake }[] = [];
    const make = (p: Part, e: Box, near: ReturnType<typeof raise>[]) => { const b = build(p, e, near.flatMap((q) => q.solid)); b.bake.lamps = new Float32Array([...p.lamps, ...near.flatMap((q) => q.lamps)]); jobs.push(b); return b.g; };
    const wide: Box = [END - 0.01, SR + 0.01, -0.21, FH + 1.2, BACK - 0.01, 0.01], g1 = make(first, [END - 0.01, NICHE + 0.01, FOOT - 0.01, FIRST + FH + 1.2, BACK - 0.01, 0.03], [over]), g2 = make(each, wide, [below, above]), g3 = make(last, wide, [below, above]), g4 = make(lid, wide, [below]);
    const add = (g: THREE.BufferGeometry, y: number, floor: number) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.matrix.copy(at).multiply(new THREE.Matrix4().makeTranslation(0, y, 0)); o.matrixWorldNeedsUpdate = true; o.castShadow = o.receiveShadow = false; scene.add(o); this.parts.push({ mesh: o, floor }); };
    add(g1, 0, 1); for (let k = 2; k <= floors + 1; k++) add(k > floors ? g4 : k === floors ? g3 : g2, FIRST + FH * (k - 1), k);
    for (const o of [prints(floors), panes()]) { o.matrixAutoUpdate = false; o.matrix.copy(at); o.matrixWorldNeedsUpdate = true; scene.add(o); this.extra.push(o); }
    const worker = new Worker(new URL('./bakeworker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Baked[]>) => { e.data.forEach(({ light, aim }, i) => { const g = jobs[i].g, a = g.attributes.aim as THREE.BufferAttribute; (g.attributes.light as THREE.BufferAttribute).copyArray(light).needsUpdate = true; for (let v = 0; v < a.count; v++) a.setXYZ(v, aim[v * 3], aim[v * 3 + 1], aim[v * 3 + 2]); a.needsUpdate = true; }); worker.terminate(); this.lit = true; };
    worker.postMessage(jobs.map((j) => j.bake)); this.pose();
  }
  lit = false;
  private local(x: number, z: number) { return this.v.set(x, 0, z).applyMatrix4(this.back); }
  has(x: number, z: number) { const p = this.local(x, z); return (p.x > END && p.x < NICHE && p.z > BACK && p.z < -0.01) || (p.x > DOORWAY.x0 && p.x < DOORWAY.x1 && p.z > -0.02 && p.z < 0.5); }
  /** Deep enough inside for the rain to stay out. */
  deep(x: number, z: number) { return this.has(x, z) && this.local(x, z).z < -0.1; }
  /** May the street door be reached from here? */
  away(x: number, z: number) { const p = this.local(x, z); return Math.hypot(p.x - 0.6, p.z - 0.1); }
  near(x: number, z: number, y: number) { const p = this.local(x, z); return y < 0.9 && Math.hypot(p.x - 0.6, p.z - 0.1) < 1.7; }
  height(x: number, z: number, y: number) {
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
    const push = (b: Box) => {
      if (y - dy + 1.5 < b[2] || y - dy + 0.35 > b[3]) return; const cx = Math.max(b[0], Math.min(b[1], px)), cz = Math.max(b[4], Math.min(b[5], pz)), dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz); if (d >= r) return;
      if (d > 1e-5) { px = cx + (dx / d) * r; pz = cz + (dz / d) * r; nx += dx / d; nz += dz / d; } else { const o = [px - b[0], b[1] - px, pz - b[4], b[5] - pz], i = o.indexOf(Math.min(...o)); if (i === 0) px = b[0] - r; else if (i === 1) px = b[1] + r; else if (i === 2) pz = b[4] - r; else pz = b[5] + r; }
      hit = true;
    };
    for (let pass = 0; pass < 3; pass++) { for (const b of walls) push(b); if (k === this.floors - 1) push([SA, SR, 0, FH, EDGE, EDGE + 0.05]); if (this.swing < 0.7) push([DOORWAY.x0 - 0.1, DOORWAY.x1 + 0.1, 0, 3, 0.02, 0.16]); }
    const o = this.v.set(px, 0, pz).applyMatrix4(this.at), l = Math.hypot(nx, nz) || 1; return { x: o.x, z: o.z, nx: nx / l, nz: nz / l, hit };
  }
  /** Returns false while somebody stands in the doorway. */
  toggle(x: number, z: number) { const p = this.local(x, z); if (this.open && p.z > -0.35 && p.z < 1.3 && p.x > DOORWAY.x0 - 0.3 && p.x < DOORWAY.x1 + 0.4) return false; this.open = !this.open; return true; }
  /** The leaf turns outwards on its right-hand hinges. */
  private pose() { const a = this.swing * 1.75, X = DOORWAY.x1 + 0.004, Z = 0.165; this.leaf.copy(this.at).multiply(new THREE.Matrix4().makeTranslation(X, 0, Z)).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeTranslation(-X, 0, -Z)); for (const o of this.leaves) { o.matrixAutoUpdate = false; o.matrix.copy(this.leaf); o.matrixWorldNeedsUpdate = true; } this.gate.h = this.swing > 0.7 ? 0 : 3; this.side.h = this.swing > 0.7 ? 3 : 0; }
  /** Ends of the open leaf in the world, for those outside. */
  static leafLine(at: THREE.Matrix4): [number, number, number, number] { const a = new THREE.Vector3(DOORWAY.x1, 0, 0.17).applyMatrix4(at), b = new THREE.Vector3(DOORWAY.x1 + 0.17, 0, 1.1).applyMatrix4(at); return [a.x, a.z, b.x, b.z]; }
  turn(dt: number) {
    const to = this.open ? 1 : 0; if (this.swing !== to) { const s = Math.sign(to - this.swing); this.swing = Math.max(0, Math.min(1, this.swing + s * dt * 1.1)); if ((to - this.swing) * s < 0) this.swing = to; this.pose(); }
  }
  /** Shows the floors that can be seen from (x, y, z), y being the feet. */
  look(x: number, y: number, z: number) {
    const p = this.local(x, z), inside = p.x > END && p.x < NICHE && p.z > BACK - 0.2 && p.z < 0, k = inside ? Math.max(1, Math.floor((y - FIRST) / FH) + 1) : 1, close = inside || (this.swing > 0 && p.lengthSq() < 45 * 45 && p.z > 0);
    for (const o of this.parts) o.mesh.visible = close && Math.abs(o.floor - k) <= (inside ? 2 : 1); for (const o of this.extra) o.visible = close;
  }
}
