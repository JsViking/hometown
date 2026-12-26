// The old gas-control house behind the bus stop «Посёлок Севводстрой» (2 к2 с1), after two photos: whitewashed brick with flat pilasters,
// arched windows behind grilles, a stepped cornice and pediments, a slate roof, grey pipes along the frieze and a dark red door.
import * as THREE from 'three/webgpu';
import { town } from './map';
import { T, box, cyl, merge, paint, painted, noiseTexture } from './util';
import { masonry } from './textures';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
const O = town.buildings.find((b) => b.style === 'gashouse')!.outer;
/** Own axes: z out towards the street, x to the right as seen from there, that is to the end with the door. */
const HX = 4.53, HZ = 2.39, WALL = 3.45, EAVE = 3.98, RISE = 0.92, OVER = 0.4;
const WHITE = 0xe9e8e3, SHADE = 0xdcdbd5, RED = 0x4c2c29, DOOR = 0x5f1f24, GREY = 0x7d898f, DARK = 0x17191a, RUST = 0x54332d;

/** Whitewash that has come off in a ragged band above the ground, green damp below it. */
function whitewash() {
  const m = masonry(1.6), { positionGeometry: p, normalGeometry: n, texture, vec2, vec3, mix, smoothstep, abs } = T, s = mix(p.x, p.z.add(3.7), smoothstep(0.4, 0.6, abs(n.x)));
  const a = texture(noiseTexture(), vec2(s.mul(0.085), p.y.mul(0.13))), b = texture(noiseTexture(), vec2(s.mul(0.31), p.y.mul(0.42)));
  const up = abs(n.y).oneMinus(), line = p.y.sub(a.r.sub(0.5).mul(0.35)).sub(0.93), band = smoothstep(0.17, 0.03, abs(line)), gone = smoothstep(0.52, 0.535, texture(noiseTexture(), vec2(s.mul(1.7), p.y.mul(2.1))).r.sub(0.5).mul(0.16).add(b.g.mul(0.62)).add(a.b.mul(0.42)).add(band.mul(0.14)).sub(0.12)).mul(band).mul(up);
  const damp = smoothstep(1.15, 0.2, p.y.add(b.r.sub(0.5).mul(1.3))).mul(up), yellow = smoothstep(0.52, 0.72, a.g).mul(smoothstep(1.9, 0.9, p.y)).mul(up);
  m.colorNode = (m.colorNode as any).mul(mix(vec3(1), vec3(0.72, 0.73, 0.52), damp.mul(0.75))).mul(mix(vec3(1), vec3(0.95, 0.89, 0.72), yellow.mul(0.6))).mul(mix(vec3(1), vec3(0.46, 0.38, 0.32), gone));
  return m;
}

/** One side: `s` to the right, `y` up, `o` out of the wall. */
class Side {
  constructor(private turn: number, private out: number) {}
  put(g: G) { return g.translate(0, 0, this.out).rotateY(this.turn); }
  slab(s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, c: number) { return this.put(box(s1 - s0, y1 - y0, o1 - o0, (s0 + s1) / 2, (y0 + y1) / 2, (o0 + o1) / 2, c)); }
}
const arch = (p: THREE.Path, s: number, y0: number, spring: number, r: number) => { p.moveTo(s - r, y0); p.lineTo(s + r, y0); p.lineTo(s + r, spring); p.absarc(s, spring, r, 0, Math.PI, false); p.lineTo(s - r, y0); return p; };
/** A band that follows an arch. */
const hoop = (s: number, y: number, r0: number, r1: number, d: number, o: number, c: number) => { const h = new THREE.Shape(); h.moveTo(s + r1, y); h.absarc(s, y, r1, 0, Math.PI, false); h.lineTo(s - r0, y); h.absarc(s, y, r0, Math.PI, 0, true); h.lineTo(s + r1, y); return paint(new THREE.ExtrudeGeometry(h, { depth: d, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, o), c); };

const SILL = 1.92, SPRING = 2.12, R = 0.55;
/** Open grass before the door: no trees there. */
export const byGasHouse = (x: number, z: number) => Math.hypot(x - (O[0][0] + O[1][0]) / 2, z - (O[0][1] + O[1][1]) / 2) < 9;

export function buildGasHouse(scene: THREE.Scene, col: Collision) {
  const white: G[] = [], solid: G[] = [], metal: G[] = [], panes: G[] = [];
  const front = new Side(0, HZ), back = new Side(Math.PI, HZ), door = new Side(Math.PI / 2, HX), blind = new Side(-Math.PI / 2, HX);

  const wall = (f: Side, half: number, windows: number[], y: number, gate?: [number, number]) => {
    const h = new THREE.Shape(); h.moveTo(-half, 0); h.lineTo(half, 0); h.lineTo(half, WALL + 0.1); h.lineTo(-half, WALL + 0.1); h.lineTo(-half, 0);
    for (const s of windows) h.holes.push(arch(new THREE.Path(), s, y, y + 0.2, R));
    if (gate) { const q = new THREE.Path(); q.moveTo(gate[0], 0.06); q.lineTo(gate[1], 0.06); q.lineTo(gate[1], 2.04); q.lineTo(gate[0], 2.04); q.lineTo(gate[0], 0.06); h.holes.push(q); }
    white.push(f.put(paint(new THREE.ExtrudeGeometry(h, { depth: 0.38, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.38), WHITE)));
  };
  /** Dark old frame, dusty glass, sill, and the grille on its brackets. */
  const window = (f: Side, s: number, y: number, w = 1.4) => {
    const spring = y + 0.2, h = new THREE.Shape(); arch(h, s, y, spring, R);
    panes.push(f.put(new THREE.ShapeGeometry(h, 20).translate(0, 0, -0.24)));
    solid.push(f.put(hoop(s, spring, R - 0.055, R, 0.05, -0.25, 0x3a3029)), f.put(hoop(s, spring, R * 0.45, R * 0.45 + 0.03, 0.04, -0.25, 0x3a3029)), f.slab(s - R, s + R, y, y + 0.05, -0.25, -0.2, 0x3a3029), f.slab(s - R, s + R, spring - 0.015, spring + 0.02, -0.25, -0.2, 0x3a3029));
    for (const a of [-0.36, 0, 0.36]) solid.push(f.slab(s + a * R - 0.012, s + a * R + 0.012, y, spring + R * Math.sqrt(1 - a * a) - 0.02, -0.25, -0.205, 0x3a3029));
    white.push(f.slab(s - 0.78, s + 0.78, y - 0.09, y, -0.05, 0.11, WHITE), f.put(hoop(s, spring, R + 0.03, R + 0.1, 0.03, -0.004, WHITE)));
    const a = s - w / 2, b = s + w / 2, y0 = y - 0.01, y1 = y + 0.95, o = 0.13;
    for (const [p, q, u, v] of [[a, b, y0, y0 + 0.045], [a, b, y1 - 0.045, y1], [a, a + 0.045, y0, y1], [b - 0.045, b, y0, y1]]) metal.push(f.slab(p, q, u, v, o, o + 0.045, GREY));
    for (let i = 1, n = Math.round(w / 0.095); i < n; i++) metal.push(f.slab(a + (i * w) / n - 0.005, a + (i * w) / n + 0.005, y0, y1, o + 0.012, o + 0.022, 0x5a6569));
    for (let i = 1; i < 10; i++) metal.push(f.slab(a, b, y0 + i * 0.096 - 0.005, y0 + i * 0.096 + 0.005, o + 0.022, o + 0.032, 0x5a6569));
    for (const p of [a + 0.02, b - 0.02]) for (const v of [y0 + 0.12, y1 - 0.12]) metal.push(f.slab(p - 0.012, p + 0.012, v - 0.012, v + 0.012, -0.01, o + 0.02, GREY));
  };
  const niche = (f: Side, s: number) => { white.push(f.put(hoop(s, 2.12, 0.6, 0.7, 0.045, -0.004, WHITE)), f.slab(s - 0.76, s - 0.44, 2.02, 2.12, 0, 0.07, WHITE), f.slab(s + 0.44, s + 0.76, 2.02, 2.12, 0, 0.07, WHITE)); };

  // ---- the long sides: three windows and a walled-up arch each; narrow flat panels under them
  const WINDOWS = [-1.29, 0.57, 2.62], SEAMS = [-3.46, -2.54, -1.72, -0.78, 0.06, 1.07, 2.02, 3.1, 3.66];
  for (const [f, k] of [[front, 1], [back, -1]] as const) {
    wall(f, HX, WINDOWS.map((s) => s * k), SILL); WINDOWS.forEach((s) => window(f, s * k, SILL)); niche(f, -3.0 * k);
    for (let i = 0; i + 1 < SEAMS.length; i++) { const a = SEAMS[i] * k, b = SEAMS[i + 1] * k; white.push(f.slab(Math.min(a, b) + 0.02, Math.max(a, b) - 0.02, 0.2, i ? 1.8 : 1.98, -0.02, 0.028, i % 2 ? WHITE : SHADE)); }
    white.push(f.slab(-HX - 0.06, -HX + 0.62, 0, WALL, -0.02, 0.06, WHITE), f.slab(HX - 0.72, HX + 0.06, 0, WALL, -0.02, 0.06, WHITE));
    solid.push(f.slab(-HX - 0.13, HX + 0.13, 0, 0.2, -0.05, 0.13, RED), f.slab(-HX - 0.1, HX + 0.1, 0.2, 0.245, -0.05, 0.1, RED));
  }
  // two holes left by pipes that are gone
  for (const [s, y, r] of [[-3.05, 1.2, 0.05], [-2.69, 1.21, 0.075], [-2.31, 2.52, 0.04]]) solid.push(front.put(paint(new THREE.CircleGeometry(r, 18).translate(s, y, 0.031), 0x090909)));

  // ---- the end with the door, and the blind one
  const AT = 0.28, WIN = 0.45;
  wall(door, HZ - 0.38, [WIN], 2.2, [AT - 0.46, AT + 0.46]); window(door, WIN, 2.2, 1.42);
  wall(blind, HZ - 0.38, [], 0); niche(blind, 0);
  for (const f of [door, blind]) white.push(f.slab(-HZ + 0.02, -HZ + 0.8, 0, WALL, -0.02, 0.06, WHITE), f.slab(HZ - 0.8, HZ - 0.02, 0, WALL, -0.02, 0.06, WHITE));
  white.push(door.slab(AT - 0.66, AT - 0.48, 0.2, 2.11, -0.02, 0.045, WHITE), door.slab(AT + 0.48, AT + 0.66, 0.2, 2.11, -0.02, 0.045, WHITE), door.slab(AT - 0.66, AT + 0.66, 2.05, 2.11, -0.02, 0.05, WHITE));
  solid.push(door.slab(AT - 0.45, AT + 0.45, 0.07, 2.03, -0.1, -0.05, DOOR), door.slab(AT - 0.8, AT + 0.8, 0, 0.07, -0.3, 0.28, 0x8d8a84));
  for (const [a, b, y0, y1] of [[-0.46, -0.41, 0.06, 2.04], [0.41, 0.46, 0.06, 2.04], [-0.46, 0.46, 1.99, 2.04]]) solid.push(door.slab(AT + a, AT + b, y0, y1, -0.1, -0.035, 0x54191e));
  metal.push(door.slab(AT - 0.37, AT - 0.33, 0.98, 1.2, -0.05, -0.035, 0x9a9c9b), door.put(cyl(0.011, 0.011, 0.17, AT - 0.35, 1.09, 0, 0xb4b6b5, 10)), door.slab(AT - 0.36, AT - 0.34, 1.35, 1.4, -0.05, -0.04, 0x9a9c9b)); for (const y of [0.4, 1.7]) metal.push(door.put(cyl(0.016, 0.016, 0.13, AT + 0.43, y, -0.03, 0x3f1417, 10)));
  for (const [f, a, b] of [[door, -HZ - 0.1, AT - 0.68], [door, AT + 0.68, HZ + 0.1], [blind, -HZ - 0.1, HZ + 0.1]] as const) solid.push(f.slab(a, b, 0, 0.2, -0.05, 0.13, RED), f.slab(a, b, 0.2, 0.245, -0.05, 0.1, RED));

  // ---- frieze and cornice in steps all round, pediments over the ends
  const course = (y0: number, y1: number, o: number, c = WHITE) => white.push(box(2 * (HX + o), y1 - y0, 2 * (HZ + o), 0, (y0 + y1) / 2, 0, c));
  course(2.98, 3.05, 0.1); course(3.38, 3.56, 0.075); course(3.56, 3.62, 0.13); course(3.62, 3.7, 0.17); course(3.7, 3.77, 0.23); course(3.77, 3.86, 0.29); course(3.86, 3.92, 0.35);
  const DEPTH = HZ + OVER, pitch = Math.atan2(RISE, DEPTH), slope = Math.hypot(RISE, DEPTH);
  for (const f of [door, blind]) {
    const t = new THREE.Shape(); t.moveTo(-DEPTH + 0.1, 0); t.lineTo(DEPTH - 0.1, 0); t.lineTo(0, RISE - 0.03); t.lineTo(-DEPTH + 0.1, 0);
    white.push(f.put(paint(new THREE.ExtrudeGeometry(t, { depth: 0.3, bevelEnabled: false }).translate(0, EAVE - 0.08, -0.32), SHADE)));
    for (const s of [1, -1]) for (const [d, h, o] of [[0.1, 0.09, 0.3], [0.19, 0.09, 0.22], [0.27, 0.07, 0.13]]) white.push(f.put(paint(new THREE.BoxGeometry(slope, h, o + 0.05).rotateZ(-s * pitch).translate((s * DEPTH) / 2, EAVE + RISE / 2 - d / Math.cos(pitch) + 0.03, o / 2 - 0.025), WHITE)));
  }

  // ---- slate in waves, sheet by sheet, its lower edge ragged; planks under it
  const roof: number[] = [], RUN = HX + 0.42, NX = 420, wave = (x: number) => 0.022 * Math.sin((x * 2 * Math.PI) / 0.15);
  for (const s of [1, -1]) for (let j = 0; j < 3; j++) for (let i = 0; i < NX; i++) {
    const x0 = -RUN + (2 * RUN * i) / NX, x1 = -RUN + (2 * RUN * (i + 1)) / NX, sheet = Math.floor((x0 + RUN + (j % 2) * 0.5) / 1.1), jag = j ? 0 : 0.03 * Math.sin(sheet * 5.1 + s) + (Math.sin(sheet * 9.7 + s * 2) > 0.75 ? -0.05 : 0), a = j / 3 - 0.02 - jag, b = (j + 1) / 3, lift = 0.045;
    const at = (x: number, t: number, up: number) => [x, EAVE + RISE * t + wave(x) + up, s * DEPTH * (1 - t)], p = at(x0, a, lift), q = at(x1, a, lift), r = at(x1, b, 0.02), u = at(x0, b, 0.02), p2 = at(x0, a, lift - 0.012), q2 = at(x1, a, lift - 0.012), r2 = at(x1, b, 0.008), u2 = at(x0, b, 0.008);
    const add = (...v: number[][]) => { for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) roof.push(...v[k]); };
    add(p, q, r, u); add(p2, q2, q, p); add(u2, r2, q2, p2);
  }
  const slate = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(roof), 3)); slate.computeVertexNormals();
  solid.push(paint(new THREE.CylinderGeometry(0.09, 0.09, 2 * RUN, 14, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(0, EAVE + RISE + 0.01, 0), 0x74777a));
  for (const s of [1, -1]) solid.push(paint(new THREE.BoxGeometry(2 * RUN - 0.06, 0.03, slope).rotateX(s * pitch).translate(0, EAVE + RISE / 2 - 0.03, (s * DEPTH) / 2), 0x4d443c));

  // ---- the rusty chimney with its hood, a thin vent
  solid.push(cyl(0.15, 0.15, 1.15, -0.3, 5.15, 0.5, RUST, 24), cyl(0.31, 0.31, 0.3, -0.3, 5.82, 0.5, 0x4a2c27, 32), cyl(0.31, 0.24, 0.05, -0.3, 5.995, 0.5, 0x4a2c27, 32), cyl(0.16, 0.3, 0.06, -0.3, 5.64, 0.5, 0x3d2521, 32), cyl(0.045, 0.045, 0.7, 2.55, 5.1, -0.35, DARK, 14), cyl(0.075, 0.075, 0.09, 2.55, 5.47, -0.35, DARK, 14));

  // ---- pipes along the frieze, round the corner to the box over the door, with square plates of the brackets
  const pipe = (pts: [number, number, number][], r: number, c: number) => metal.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.02), 80, r, 10), c));
  [[3.31, 0.12], [3.24, 0.16], [3.165, 0.13], [3.1, 0.17]].forEach(([y, o], i) => { const X = HX + 0.06 + o, Z = HZ + 0.06 + o; pipe([[-HX - 0.15, y, Z], [0, y - 0.01, Z], [X - 0.12, y, Z], [X, y, Z - 0.12], [X, y, 1.2], [X, y, 0.62 + i * 0.04]], 0.032, [0x6f7678, 0x7f8587, 0x666d70, 0x757b7d][i]); });
  metal.push(front.slab(-HX - 0.05, HX + 0.12, 3.35, 3.375, 0.05, 0.27, 0x474e51));
  for (const [s, tilt, c] of [[-4.15, 0, 0x586166], [-2.02, 0.75, 0x687378], [1.12, 0, 0x687378], [4.0, 0.06, DARK]]) metal.push(front.put(paint(new THREE.BoxGeometry(0.4, 0.4, 0.02).rotateZ(tilt).translate(s, 3.2, 0.285), c)), front.slab(s - 0.16, s + 0.16, 3.04, 3.36, 0.05, 0.27, DARK));
  metal.push(door.slab(-1.75, -1.3, 2.99, 3.41, 0.08, 0.3, 0x68757a), door.slab(-0.72, -0.34, 3.02, 3.38, 0.06, 0.34, 0x23282a), door.slab(-1.09, -1.0, 1.5, 3.05, 0.0, 0.045, DARK), door.slab(-1.2, -1.02, 3.42, 3.68, 0.1, 0.32, 0x20303a), door.slab(-0.92, -0.72, 2.78, 2.98, 0, 0.06, 0xa9aba6));
  // thin cables hang under the pipes, one runs down the corner
  pipe([[-HX, 2.96, HZ + 0.08], [-2, 2.95, HZ + 0.08], [1, 2.965, HZ + 0.08], [HX - 0.7, 2.94, HZ + 0.09], [HX - 0.68, 2.6, HZ + 0.09], [HX - 0.7, 0.3, HZ + 0.09]], 0.009, DARK); pipe([[1.45, 3.05, HZ + 0.1], [1.5, 2.6, HZ + 0.09], [1.51, 2.35, HZ + 0.09]], 0.012, DARK);
  // bent bracket at the corner, old floodlight
  pipe([[HX - 0.55, 3.75, HZ + 0.33], [HX - 0.72, 3.62, HZ + 0.4], [HX - 0.62, 3.2, HZ + 0.36], [HX - 0.45, 2.55, HZ + 0.33]], 0.018, 0x4a4540); pipe([[HX - 0.85, 3.66, HZ + 0.4], [HX - 0.7, 3.7, HZ + 0.4], [HX - 0.55, 3.72, HZ + 0.4]], 0.014, 0x4a4540);
  metal.push(paint(new THREE.SphereGeometry(0.24, 24, 16).scale(0.75, 1.2, 0.6).rotateZ(-0.5).rotateY(0.9).translate(HX + 0.42, 3.86, 1.32), 0x77736a), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10).rotateZ(0.9).translate(HX + 0.27, 3.58, 1.36), 0x5c5851));
  // mast with a lamp on the wall, and the tall dark pole that leans beside it
  pipe([[HX + 0.12, 3.1, 0.36], [HX + 0.25, 3.2, 0.12], [HX + 0.42, 3.42, -0.02], [HX + 0.44, 3.8, -0.03], [HX + 0.44, 5.1, -0.03], [HX + 0.44, 6.0, -0.03], [HX + 0.44, 6.06, 0.05]], 0.032, 0x3b4043); pipe([[HX, 3.52, 0.6], [HX + 0.44, 3.55, -0.02]], 0.018, 0xb9bab6);
  metal.push(cyl(0.05, 0.15, 0.12, HX + 0.44, 5.92, 0.17, 0x8f9698, 18), cyl(0.09, 0.05, 0.13, HX + 0.44, 5.8, 0.17, 0xd5d8d6, 16), cyl(0.004, 0.004, 0.6, HX + 0.44, 6.3, -0.03, DARK, 6));
  pipe([[HX + 0.66, 0, -1.95], [HX + 0.62, 3.6, -2.08], [HX + 0.58, 7.1, -2.2]], 0.045, 0x26282a); pipe([[HX + 0.58, 7.1, -2.2], [HX + 0.58, 7.17, -2.05], [HX + 0.58, 7.12, -1.92]], 0.02, 0x26282a); for (const y of [1.15, 3.12]) pipe([[HX, y, -1.95], [HX + 0.64, y + 0.03, -2.0]], 0.014, 0x26282a);

  // ---- inside: only darkness and the light of the windows opposite
  solid.push(paint(new THREE.BoxGeometry(2 * HX - 0.8, 0.02, 2 * HZ - 0.8).translate(0, 1.0, 0), 0x2a2a28), paint(new THREE.BoxGeometry(2 * HX - 0.8, 0.02, 2 * HZ - 0.8).translate(0, 3.2, 0), 0x3a3936));

  const [a, b, c] = O, x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2, L = Math.hypot(c[0] - b[0], c[1] - b[1]), yaw = Math.atan2((c[1] - b[1]) / L, -(c[0] - b[0]) / L);
  const show = (g: G, m: THREE.Material, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, 0, z); o.rotation.y = yaw; o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
  show(merge(white), whitewash()); show(merge(solid), painted(0.78)); show(merge(metal), painted(0.5, 0.35));
  const grey = painted(0.9); { const { positionGeometry: p, texture, vec2, vec3, mix, smoothstep } = T, n = texture(noiseTexture(), p.xz.mul(vec2(0.11, 0.17))), f = texture(noiseTexture(), p.xz.mul(0.6)); grey.colorNode = mix(vec3(0.75), vec3(1.15), n.r).mul(f.g.mul(0.3).add(0.85)).mul(mix(vec3(1), vec3(0.62, 0.68, 0.45), smoothstep(0.5, 0.7, n.b))); }
  show(paint(slate, 0x7d8080), grey);
  show(merge(panes), new THREE.MeshStandardNodeMaterial({ color: 0x0d1112, roughness: 0.18, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }), false);

  // the faint old warning on the frieze
  const ink = document.createElement('canvas'); ink.width = 512; ink.height = 48; const g = ink.getContext('2d')!; g.font = '700 38px Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#8b8f8c'; g.fillText('ОГНЕОПАСНО - ГАЗ', 256, 26, 490);
  const t = new THREE.CanvasTexture(ink); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const label = (f: Side, s: number) => f.put(new THREE.PlaneGeometry(1.75, 0.15).translate(s, 3.47, 0.08));
  show(merge([label(front, -0.45), label(door, 0.75)]), new THREE.MeshStandardNodeMaterial({ map: t, transparent: true, opacity: 0.5, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false);
  col.box(x, z, HX + 0.1, HZ + 0.1, yaw, 5); col.box(x + Math.cos(yaw) * (HX + 0.64) + Math.sin(yaw) * -2, z - Math.sin(yaw) * (HX + 0.64) + Math.cos(yaw) * -2, 0.06, 0.06, yaw, 7);
}
