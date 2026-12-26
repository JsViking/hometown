// The two lifts of entrance 4 of 2 к2: cabins that travel, leaves that slide, buttons, and a screen that tells the floor.
// How the cabin looks inside is a guess: a common grey cabin that goes with the steel portals seen in the photos.
import * as THREE from 'three/webgpu';
import { T } from './util';
import { Sheet, type Cell, type Pen } from './busstop';
import { DARK, ENAMEL, GLOW, LEVEL, Part, WORN, disc, face, on, spot, wire, type Box, type Face, type V } from './stairwell';

/** Half the width of the doorway, its height, half the width of the cabin, its front and back behind the wall. */
export const GAP = 0.52, DOOR_H = 2.04, W = 0.6, NEAR = -0.28, DEEP = -1.55;
const TOP = 2.16;
export interface Shaft { f: Face; u: number; button: number; stops: number[]; travel: number }

/** A leaf of the doors on a floor; `s` is -1 for the left one. It runs behind the wall. */
export function leaf(p: Part, f: Face, u: number, y: number, s: number) {
  const a = s < 0 ? u - 0.525 : u + 0.002, b = s < 0 ? u - 0.002 : u + 0.525, e = u + s * 0.008, D = -0.045;
  on(p, f, a, b, y + 0.016, y + DOOR_H + 0.01, -0.075, D, ENAMEL, 0xa4a9aa); on(p, f, e - 0.005, e + 0.005, y + 0.016, y + DOOR_H, D, D + 0.003, ENAMEL, 0xb4b8b8);
  if (s > 0) disc(p, f, u + 0.1, y + 1.86, 0.009, D, D + 0.002, DARK, 0x0d0d0e);
  // scratches
  for (const [x, v, dx, dv] of s > 0 ? [[0.14, 1.12, 0.03, -0.09], [0.19, 1.13, -0.04, -0.07], [0.15, 1.06, 0.06, 0.012]] : [[-0.3, 1.3, 0.05, 0.04], [-0.28, 1.36, 0.02, -0.1]]) p.quad(spot(f, u + x, y + v, D + 0.001), spot(f, u + x + 0.0025, y + v, D + 0.001), spot(f, u + x + dx + 0.0025, y + v + dv, D + 0.001), spot(f, u + x + dx, y + v + dv, D + 0.001), DARK, 0x56595b, 1);
}
/** The frame of the hole in the wall, from the portal to the shaft. */
export function lining(p: Part, f: Face, u: number, y: number) {
  for (const s of [-1, 1]) on(p, f, u + s * (GAP - 0.002) - 0.002, u + s * (GAP - 0.002) + 0.002, y, y + DOOR_H, -0.17, 0.001, ENAMEL, 0x8c9091);
  on(p, f, u - GAP, u + GAP, y + DOOR_H - 0.004, y + DOOR_H, -0.17, 0.001, ENAMEL, 0x707475); on(p, f, u - GAP, u + GAP, y - 0.02, y + 0.012, -0.178, 0, ENAMEL, 0x77797a); for (const d of [-0.09, -0.065, -0.04]) on(p, f, u - GAP, u + GAP, y + 0.012, y + 0.0135, d, d + 0.008, DARK, 0x1c1c1d);
}

const buttonAt = (i: number): [number, number] => [-0.545 + (i % 3) * 0.055, 1.0 + ((i / 3) | 0) * 0.062];
/** The cabin with its floor at 0. */
function cabin({ f, u }: Shaft, levels: number) {
  const p = new Part(), WALL = 0xb9b4a4, STEEL = 0xa3a8a9, right = sideOf(f, u, 1), left = sideOf(f, u, -1);
  const back = (a: number, b: number, c: number, d: number, e: number, g: number, k: number, col: number) => on(p, f, u + a, u + b, c, d, DEEP + e, DEEP + g, k, col);
  on(p, f, u - W - 0.05, u + W + 0.05, -0.08, 0, DEEP - 0.05, -0.185, WORN, 0x4c4b49, 'stop'); on(p, f, u - W - 0.05, u + W + 0.05, TOP, TOP + 0.05, DEEP - 0.05, -0.2, ENAMEL, 0xd5d6d2, 'stop');
  for (const s of [-1, 1]) { on(p, f, Math.min(u + s * W, u + s * (W + 0.05)), Math.max(u + s * W, u + s * (W + 0.05)), 0, TOP, DEEP - 0.05, NEAR + 0.04, ENAMEL, WALL, 'stop'); on(p, f, Math.min(u + s * GAP, u + s * W), Math.max(u + s * GAP, u + s * W), 0, TOP, NEAR, NEAR + 0.04, ENAMEL, STEEL, 'stop'); on(p, f, Math.min(u + s * GAP, u + s * (GAP + 0.05)), Math.max(u + s * GAP, u + s * (GAP + 0.05)), 0, DOOR_H, -0.205, -0.183, DARK, 0x2a2c2d); }
  back(-W, W, 0, TOP, -0.05, 0, ENAMEL, WALL, ); p.solid.push({ box: boxOf(f, u - W, u + W, 0, TOP, DEEP - 0.05, DEEP), color: new THREE.Color(WALL) });
  on(p, f, u - W, u + W, DOOR_H, TOP, NEAR, NEAR + 0.04, ENAMEL, STEEL, 'stop'); on(p, f, u - W, u + W, DOOR_H, DOOR_H + 0.1, -0.205, -0.183, DARK, 0x2a2c2d);
  p.solid.push({ box: boxOf(f, u - GAP, u + GAP, 0, DOOR_H, -0.232, -0.19), color: new THREE.Color(STEEL) });
  // the sill, the seams of the panels, a skirting, a rail to hold on to
  on(p, f, u - GAP, u + GAP, 0, 0.012, NEAR, -0.183, ENAMEL, 0x86898a); for (const d of [-0.262, -0.235, -0.21]) on(p, f, u - GAP, u + GAP, 0.012, 0.0135, d, d + 0.007, DARK, 0x1c1c1d);
  for (const x of [-0.2, 0.2]) back(x - 0.002, x + 0.002, 0.1, TOP, 0, 0.0015, DARK, 0x45443f); for (const g of [right, left]) for (const s of [0.7, 1.12]) { const q = g === right ? -s : s; on(p, g, q - 0.002, q + 0.002, 0.1, TOP, 0, 0.0015, DARK, 0x45443f); }
  back(-W, W, 0, 0.1, 0, 0.008, ENAMEL, 0x7e8283); on(p, right, DEEP, NEAR, 0, 0.1, 0, 0.008, ENAMEL, 0x7e8283); on(p, left, -NEAR, -DEEP, 0, 0.1, 0, 0.008, ENAMEL, 0x7e8283);
  wire(p, f, [[u - 0.46, 0.92, DEEP], [u - 0.46, 0.92, DEEP + 0.055], [u + 0.46, 0.92, DEEP + 0.055], [u + 0.46, 0.92, DEEP]], 0.017, 0xc4c8c8);
  // a steel sheet over the rail, polished, in a thin frame
  back(-0.5, 0.5, 1.04, 1.96, 0, 0.004, ENAMEL, 0x8d9293); back(-0.487, 0.487, 1.053, 1.947, 0.004, 0.006, DARK, 0x9fa5a7);
  // two lamps behind frosted glass, a grille
  for (const s of [-1, 1]) { on(p, f, u + s * 0.32 - 0.07, u + s * 0.32 + 0.07, TOP - 0.012, TOP - 0.001, DEEP + 0.2, NEAR - 0.16, ENAMEL, 0xb9bcba); on(p, f, u + s * 0.32 - 0.058, u + s * 0.32 + 0.058, TOP - 0.015, TOP - 0.011, DEEP + 0.212, NEAR - 0.172, GLOW, 0xf2f4ea); for (const d of [-1.15, -0.65]) { const [x, y, z] = spot(f, u + s * 0.32, TOP - 0.05, d); p.lamp([x, y, z], [0.36, 0.37, 0.35], d < -1 ? 2 : 0); } }
  for (let i = 0; i < 6; i++) on(p, f, u - 0.1, u + 0.1, TOP - 0.003, TOP - 0.001, -1.02 + i * 0.03, -1.005 + i * 0.03, DARK, 0x1a1b1b);
  // the panel: a plate from the floor to the ceiling, a dark screen, round buttons, the lock of the mechanics
  const B = right; on(p, B, -0.62, -0.36, 0.1, TOP, 0, 0.012, ENAMEL, 0xaeb3b4); on(p, B, -0.56, -0.42, 1.6, 1.74, 0.012, 0.016, DARK, 0x101318);
  for (let i = 0; i < levels; i++) { const [s, y] = buttonAt(i); disc(p, B, s, y, 0.02, 0.012, 0.016, ENAMEL, 0x7d8284, 14); disc(p, B, s, y, 0.0165, 0.016, 0.02, ENAMEL, 0xd0d4d3, 14); }
  disc(p, B, -0.525, 0.9, 0.02, 0.012, 0.02, ENAMEL, 0xc8b63a, 14); disc(p, B, -0.455, 0.9, 0.02, 0.012, 0.02, ENAMEL, 0xb5b9b8, 14); disc(p, B, -0.49, 0.78, 0.009, 0.012, 0.018, ENAMEL, 0x7d8284); for (let i = 0; i < 12; i++) disc(p, B, -0.515 + (i % 4) * 0.017, 1.5 + ((i / 4) | 0) * 0.017, 0.004, 0.012, 0.013, DARK, 0x111213, 6);
  for (const s of [-0.605, -0.375]) for (const y of [0.16, 1.1, 2.08]) disc(p, B, s, y, 0.005, 0.012, 0.014, ENAMEL, 0x7d8284, 6);
  return p;
}
/** The inner leaf that travels with the cabin. */
function inner({ f, u }: Shaft, s: number) { const p = new Part(); on(p, f, s < 0 ? u - 0.525 : u + 0.002, s < 0 ? u - 0.002 : u + 0.525, 0.016, DOOR_H + 0.01, -0.236, -0.212, ENAMEL, 0xa9aeaf); on(p, f, u + s * 0.35 - 0.0015, u + s * 0.35 + 0.0015, 0.016, DOOR_H, -0.2375, -0.236, DARK, 0x55595a); return p; }
const boxOf = (f: Face, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number): Box => { const a = f.at(u0, d0), b = f.at(u1, d1); return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[1], b[1]), Math.max(a[1], b[1])]; };
/** The wall of the cabin on the right (1) or on the left of whoever looks in from the landing. Along it runs the depth, on the left one backwards. */
function sideOf(f: Face, u: number, s: number): Face { const o = f.at(0, 0), a = f.at(1, 0), e = f.at(u + s * W, 0), n: [number, number] = [-s * (a[0] - o[0]), -s * (a[1] - o[1])]; return face(e, [n[1], -n[0]], n); }
/** What keeps people out of the shaft behind closed doors. */
export const stopper = (s: Shaft, y: number): Box => boxOf(s.f, s.u - GAP - 0.01, s.u + GAP + 0.01, y, y + DOOR_H, -0.1, -0.047);

/** A floating picture on a wall or on the ceiling. */
interface Mark { cell: Cell; f: Face; u: number; y: number; w: number; h: number; d: number }
function pictures(marks: Mark[], W0: number, H0: number) {
  const pos: number[] = [], uv: number[] = [], index: number[] = []; for (const { cell: c, f, u, y, w, h, d } of marks) { const n = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(...spot(f, u + (a - 0.5) * w, y + (b - 0.5) * h, d)); uv.push((c.x + a * c.w) / W0, 1 - (c.y + (1 - b) * c.h) / H0); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const flat = (canvas: HTMLCanvasElement, power: number) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), x = T.texture(t); m.colorNode = x.rgb.mul(LEVEL).mul(power); m.opacityNode = x.a; return { m, t }; };
/** Texts inside a cabin. */
function signs(s: Shaft, levels: number) {
  const sheet = new Sheet(512, 512), marks: Mark[] = [], right = sideOf(s.f, s.u, 1), left = sideOf(s.f, s.u, -1);
  for (let i = 0; i < levels; i++) { const [x, y] = buttonAt(i); marks.push({ cell: sheet.add(48, 48, (c: Pen) => { c.fillStyle = '#17191b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 34px Arial, sans-serif'; c.fillText(String(i + 1), 24, 26); }), f: right, u: x, y, w: 0.027, h: 0.027, d: 0.0212 }); }
  const rules = sheet.add(200, 280, (c: Pen) => { c.fillStyle = '#eceee9'; c.fillRect(0, 0, 200, 280); c.fillStyle = '#23508c'; c.fillRect(0, 0, 200, 40); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 17px Arial, sans-serif'; c.fillText('ПРАВИЛА', 100, 14); c.fillText('ПОЛЬЗОВАНИЯ ЛИФТОМ', 100, 30, 186); c.fillStyle = '#5a5f63'; for (let i = 0; i < 15; i++) c.fillRect(14, 56 + i * 14, 172 - ((i * 53) % 60), 4); });
  const load = sheet.add(180, 60, (c: Pen) => { c.fillStyle = '#1d2022'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 22px Arial, sans-serif'; c.fillText('400 кг · 5 чел.', 90, 30, 170); });
  marks.push({ cell: rules, f: left, u: 0.92, y: 1.5, w: 0.21, h: 0.294, d: 0.004 }, { cell: load, f: right, u: -0.49, y: 1.84, w: 0.18, h: 0.06, d: 0.0135 });
  return new THREE.Mesh(pictures(marks, sheet.W, sheet.H), flat(sheet.canvas, 0.75).m);
}

export class Lift {
  y: number; at: number; v = 0;
  /** 0 shut, 1 open. */
  open = 0;
  private goals: number[] = []; private opening = false; private hold = 0; private moving = false;
  readonly cabin: Part; readonly leaves: [Part, Part];
  private screen = document.createElement('canvas'); private skin: ReturnType<typeof flat>; private shown = '';
  /** Pictures that stay on the floors and those that travel. */
  readonly fixed: THREE.Mesh; readonly travelling: THREE.Mesh[]; private called: THREE.Mesh; private pressed: THREE.Mesh; readonly calls: THREE.Mesh;
  constructor(readonly s: Shaft, start: number, levels: number, floorsShown: number[]) {
    this.at = start; this.y = s.stops[start]; this.cabin = cabin(s, levels); this.leaves = [inner(s, -1), inner(s, 1)];
    this.screen.width = 128; this.screen.height = 112; this.skin = flat(this.screen, 0.9); const cell = { x: 0, y: 0, w: 128, h: 112 } as Cell, right = sideOf(s.f, s.u, 1);
    this.fixed = new THREE.Mesh(pictures(floorsShown.map((y) => ({ cell, f: s.f, u: s.u, y: y + DOOR_H + 0.16, w: 0.108, h: 0.0945, d: 0.1465 })), 128, 112), this.skin.m);
    const ring = (f: Face, u: number, y: number, d: number, r: number) => { const p: number[] = []; for (let i = 0; i < 20; i++) { const a = (i * Math.PI) / 10, b = ((i + 1) * Math.PI) / 10, q = (t: number, k: number) => spot(f, u + Math.cos(t) * r * k, y + Math.sin(t) * r * k, d); p.push(...q(a, 1), ...q(b, 1), ...q(b, 1.35), ...q(a, 1), ...q(b, 1.35), ...q(a, 1.35)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = T.vec3(1, 0.32, 0.05).mul(LEVEL).mul(1.6); return new THREE.Mesh(g, m); };
    this.calls = this.called = ring(s.f, s.button, 1.12, 0.0215, 0.0125); this.pressed = ring(right, 0, 0, 0.0207, 0.0165);
    this.travelling = [signs(s, levels), new THREE.Mesh(pictures([{ cell, f: right, u: -0.49, y: 1.67, w: 0.12, h: 0.105, d: 0.0165 }], 128, 112), this.skin.m), this.pressed]; this.draw();
  }
  get busy() { return this.moving || this.goals.length > 0; }
  /** Asks for a stop; at its own floor the lift opens again. */
  call(i: number) { if (i === this.at && !this.moving) { this.opening = true; this.hold = 5; return; } if (!this.goals.includes(i)) this.goals.push(i); if (this.open) this.hold = Math.min(this.hold, 0.5); }
  waits(i: number) { return this.goals.includes(i); }
  /** Position in its own frame: along the wall from the middle of the doors, out of the wall. */
  frame(x: number, z: number): [number, number] { const o = this.s.f.at(this.s.u, 0), a = this.s.f.at(this.s.u + 1, 0), b = this.s.f.at(this.s.u, 1); return [(x - o[0]) * (a[0] - o[0]) + (z - o[1]) * (a[1] - o[1]), (x - o[0]) * (b[0] - o[0]) + (z - o[1]) * (b[1] - o[1])]; }
  /** Is somebody with feet at y in the cabin or on its threshold? */
  holds(x: number, z: number, y: number) { const [u, d] = this.frame(x, z); return Math.abs(u) < W + 0.03 && d < -0.02 && d > DEEP - 0.05 && Math.abs(y - this.y) < 0.8; }
  /** The stop at height y in front of which (x, z) is, or -1. */
  before(x: number, z: number, y: number) { const [u, d] = this.frame(x, z), i = this.s.stops.findIndex((h) => Math.abs(h - y) < 0.5); return d > 0 && d < 1.15 && Math.min(Math.abs(u), Math.abs(u + this.s.u - this.s.button)) < 0.65 ? i : -1; }
  /** Boxes that stop whoever stands at height y; closed doors, and the cabin when it is there. */
  boxes(y: number): Box[] {
    const { f, u, stops } = this.s, here = Math.abs(y - this.y) < 0.8, out: Box[] = [], b = (a: number, c: number, d0: number, d1: number) => out.push(boxOf(f, u + a, u + c, 0, 1, d0, d1));
    if (stops.some((h) => Math.abs(h - y) < 0.8) && !(here && this.open > 0.7)) b(-GAP - 0.05, GAP + 0.05, -0.1, -0.03);
    if (here) { b(-W - 0.3, -W, DEEP, -0.2); b(W, W + 0.3, DEEP, -0.2); b(-W, W, DEEP - 0.3, DEEP); b(-W, -GAP, NEAR, -0.18); b(GAP, W, NEAR, -0.18); if (this.open <= 0.7) b(-W, W, -0.24, -0.1); }
    return out;
  }
  /** Returns what can be heard. `inWay`: somebody stands between the leaves. */
  update(dt: number, inWay: boolean): string {
    let heard = ''; const { stops } = this.s;
    if (this.moving) {
      const to = stops[this.goals[0]], r = to - this.y, l = Math.abs(r), want = Math.min(1.15, Math.sqrt(1.1 * l) + 0.015); this.v = Math.min(want, this.v + dt * 0.7);
      if (l <= Math.max(0.002, this.v * dt)) { this.y = to; this.v = 0; this.moving = false; this.at = this.goals.shift()!; this.opening = true; this.hold = 5; heard = 'arrive'; } else this.y += Math.sign(r) * this.v * dt;
    } else if (this.opening) { if (this.open === 0) heard = 'doors'; this.open = Math.min(1, this.open + dt / 1.5); if (this.open === 1) this.opening = false; }
    else if (this.open > 0) { if (inWay) { this.hold = Math.max(this.hold, 1); if (this.open < 1) this.opening = true; } else if ((this.hold -= dt) <= 0) { if (this.open === 1) heard = 'doors'; this.open = Math.max(0, this.open - dt / 1.7); if (this.open === 0) heard = 'shut'; } }
    else if (this.goals.length) { if (this.goals[0] === this.at) { this.goals.shift(); this.opening = true; this.hold = 5; } else { this.moving = true; heard = 'start'; } }
    this.draw(); return heard;
  }
  /** How far the leaves have moved. */
  get slide() { const k = this.open; return this.s.travel * k * k * (3 - 2 * k); }
  private draw() {
    const { stops } = this.s; let n = 0; stops.forEach((h, i) => { if (Math.abs(h - this.y) < Math.abs(stops[n] - this.y)) n = i; });
    const way = this.moving ? Math.sign(stops[this.goals[0]] - this.y) : 0, key = `${n}${way}`;
    if (this.goals.length) { const [s, y] = buttonAt(this.goals[0]), q = sideOf(this.s.f, this.s.u, 1), o = q.at(0, 0), e = q.at(s, 0); this.pressed.position.set(e[0] - o[0], y, e[1] - o[1]); }
    this.pressed.visible = this.called.visible = this.goals.length > 0;
    if (key === this.shown) return; this.shown = key;
    const c = this.screen.getContext('2d')!; c.fillStyle = '#1e5bd0'; c.fillRect(0, 0, 128, 112); c.fillStyle = '#eaf3ff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 84px Arial, sans-serif'; c.fillText(String(n + 1), way ? 86 : 64, 60);
    if (way) { c.save(); c.translate(32, 56); c.scale(1, way < 0 ? -1 : 1); c.beginPath(); for (const [x, y] of [[0, -34], [22, -6], [8, -6], [8, 32], [-8, 32], [-8, -6], [-22, -6]]) c.lineTo(x, y); c.fill(); c.restore(); } this.skin.t.needsUpdate = true;
  }
  get goal() { return this.goals[0]; }
}
