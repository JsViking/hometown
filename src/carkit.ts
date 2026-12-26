// Tools for recognisable cars: a body swept from cross-sections, and flat outlines (windows, lamps, trim) projected onto it.
import * as THREE from 'three/webgpu';
import { suspension } from './underbody';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ARCH, WAIST, bend, outlinePoints, smooth, softProfile, type Shape } from './carbody';
import { box, cyl, merge, paint } from './util';

export type P2 = [number, number];
/** The cars next to the player are built with `fine` on, those a little further away with it off. */
export const MODEL = { fine: true };
export type Face = 'front' | 'rear' | 'left' | 'right';
function clip(p: P2[], k: 0 | 1, v: number, keep: number) {
  const out: P2[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], da = (a[k] - v) * keep, db = (b[k] - v) * keep;
    if (da >= 0) out.push(a);
    if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
/** Smooth normals across every edge flatter than `crease`, large faces weighing more. */
export function solid(pos: number[], crease: number) {
  const n = pos.length / 9, f = new Float32Array(n * 6), at = new Map<number, number[]>(), keys = new Float64Array(n * 3), out = new Float32Array(pos.length), limit = Math.cos(crease);
  for (let i = 0; i < n; i++) {
    const o = i * 9, ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2], bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    f.set([x, y, z, x / l, y / l, z / l], i * 6);
    for (let k = 0; k < 3; k++) {
      const v = o + k * 3, key = ((Math.round(pos[v] * 1e4) + 5e4) * 1e5 + Math.round(pos[v + 1] * 1e4) + 5e4) * 1e5 + Math.round(pos[v + 2] * 1e4) + 5e4;
      keys[i * 3 + k] = key; const l2 = at.get(key); if (l2) l2.push(i); else at.set(key, [i]);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    let x = 0, y = 0, z = 0; const a = i * 6;
    for (const j of at.get(keys[i * 3 + k])!) { const b = j * 6; if (f[a + 3] * f[b + 3] + f[a + 4] * f[b + 4] + f[a + 5] * f[b + 5] > limit) { x += f[b]; y += f[b + 1]; z += f[b + 2]; } }
    const l = Math.hypot(x, y, z), o = i * 9 + k * 3;
    if (l > 0) { out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l; } else { out[o] = f[a + 3]; out[o + 1] = f[a + 4]; out[o + 2] = f[a + 5]; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}
/** Rounds the corners of an outline. */
export function round(p: P2[], r: number): P2[] {
  return p.flatMap((c, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    const to = (q: P2): P2 => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]), t = Math.min(0.45, r / l); return [c[0] + (q[0] - c[0]) * t, c[1] + (q[1] - c[1]) * t]; };
    const s = to(a), e = to(b);
    return [0, 0.25, 0.5, 0.75, 1].map((t): P2 => [0, 1].map((k) => (1 - t) ** 2 * s[k] + 2 * t * (1 - t) * c[k] + t * t * e[k]) as P2);
  });
}
/** End of an exhaust pipe, open to the rear. */
export const pipe = (r: number, l: number) => merge([paint(new THREE.LatheGeometry([[r * 0.98, l / 2], [r, -l / 2 + 0.004], [r * 0.96, -l / 2], [r * 0.86, -l / 2 + 0.003]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateX(Math.PI / 2), 0x7f8487), paint(new THREE.LatheGeometry([[r * 0.86, -l / 2 + 0.003], [r * 0.84, l / 2 - 0.01], [0.0005, l / 2 - 0.01]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateX(Math.PI / 2), 0x0b0b0c)]);
export const mirror = (p: P2[]) => p.map(([x, y]): P2 => [-x, y]);
export const rect = (x: number, y: number, w: number, h: number): P2[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
export const disc = (x: number, y: number, r: number): P2[] => Array.from({ length: 20 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 10), y + r * Math.sin((i * Math.PI) / 10)]);

export const BLACK = 0x141517, GAP = 0x0b0b0c, CHROME = 0xc6cbcf, RED = 0xb00c12;
export interface Wipers { roots: [number, number]; z: number; reach: number; topAt(x: number, z: number): number; parked: THREE.BufferGeometry }
/** Wipers of the detailed models: a part of their own, so that they can move in the rain. */
export const WIPERS = new Map<Shape, Wipers>();
/** The driver's place: height of the eyes, foot of the windscreen along the car, the inner mirror (y, z). Every model has the wheel on the left, at x 0.36. */
export interface Seat { y: number; foot: number; mirror: [number, number]; /** Eyes along the car, where not 0.92 behind the foot of the screen. */ eye?: number }
export const SEAT = new Map<Shape, Seat>();
/** Glass of the two outer mirrors; `skew` is how far it runs along the car for every metre across. */
export interface Mirror { x: number; y: number; z: number; w: number; h: number; skew?: number }
export const MIRRORS = new Map<Shape, Mirror[]>();
/** Window glass and the clear covers of lamps; the glass material tells them apart by brightness. */
export const PANE = 0x1c2528, TINTED = 0x050607, COVER = 0xe8eef0;

/** Convex hull, counter-clockwise. */
function hull(p: P2[]) {
  const q = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = (l: P2[]) => { const o: P2[] = []; for (const c of l) { while (o.length > 1 && turn(o[o.length - 2], o[o.length - 1], c) <= 0) o.pop(); o.push(c); } o.pop(); return o; };
  return [...half(q), ...half(q.reverse())];
}
interface Hole { face: Face; p: P2[]; u0: number; u1: number; y0: number; y1: number }
const holeOf = (face: Face, outline: P2[]): Hole => { const p = hull(outline), us = p.map((q) => q[0]), ys = p.map((q) => q[1]); return { face, p, u0: Math.min(...us), u1: Math.max(...us), y0: Math.min(...ys), y1: Math.max(...ys) }; };
/** Removes from a surface everything that lies inside the holes when seen from their faces of the car; its normals stay as they were. */
function cut(g: THREE.BufferGeometry, holes: Hole[]) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, pos: number[] = [], nor: number[] = [];
  const emit = (v: number[]) => { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); };
  for (let i = 0; i < P.length; i += 9) {
    let parts: number[][][] | undefined;
    const y0 = Math.min(P[i + 1], P[i + 4], P[i + 7]), y1 = Math.max(P[i + 1], P[i + 4], P[i + 7]);
    for (const h of holes) {
      if (y0 >= h.y1 || y1 <= h.y0) continue;
      const side = h.face === 'left' ? 1 : h.face === 'right' ? -1 : 0, end = h.face === 'front' ? 1 : -1, k = side ? 2 : 0, a = P[i + k], b = P[i + 3 + k], c = P[i + 6 + k];
      if ((a <= h.u0 && b <= h.u0 && c <= h.u0) || (a >= h.u1 && b >= h.u1 && c >= h.u1)) continue;
      if (side ? P[i] * side <= 0 || P[i + 3] * side <= 0 || P[i + 6] * side <= 0 : P[i + 2] * end <= 0 || P[i + 5] * end <= 0 || P[i + 8] * end <= 0) continue;
      parts ??= [[0, 3, 6].map((o) => [P[i + o], P[i + o + 1], P[i + o + 2], N[i + o], N[i + o + 1], N[i + o + 2]])];
      const next: number[][][] = [];
      for (let rest of parts) for (let e = 0; e < h.p.length && rest.length > 2; e++) {
        const p = h.p[e], q = h.p[(e + 1) % h.p.length], d = rest.map((v) => (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[k] - p[0])), off: number[][] = [], on: number[][] = [];
        rest.forEach((v, j) => {
          const w = rest[(j + 1) % rest.length], dv = d[j], dw = d[(j + 1) % rest.length];
          if (dv <= 0) off.push(v); if (dv >= 0) on.push(v);
          if (dv * dw < 0) { const t = dv / (dv - dw), m = v.map((x, n) => x + (w[n] - x) * t); off.push(m); on.push(m); }
        });
        if (off.length > 2) next.push(off);
        rest = on;
      }
      parts = next;
    }
    if (!parts) { for (let q = 0; q < 9; q++) { pos.push(P[i + q]); nor.push(N[i + q]); } continue; }
    for (const f of parts) for (let j = 1; j + 1 < f.length; j++) { emit(f[0]); emit(f[j]); emit(f[j + 1]); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/** Strokes of the letters, in a box four wide and six high. */
const GLYPHS: Record<string, P2[][]> = (() => {
  const L = 0.45, R = 3.55, B = 0.45, T = 5.55, arc = (x: number, y: number, a: number, b: number, from: number, to: number): P2[] => { const n = Math.ceil(Math.abs(to - from) / 22); return Array.from({ length: n + 1 }, (_, i) => { const q = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [x + a * Math.cos(q), y + b * Math.sin(q)]; }); };
  const O = [[...arc(2, 4.1, 1.55, 1.45, 180, 0), ...arc(2, 1.9, 1.55, 1.45, 0, -180), [L, 4.1] as P2]], three = [arc(1.9, 4.3, 1.4, 1.25, 145, -90), arc(1.9, 1.75, 1.6, 1.3, 90, -145)];
  return {
    '0': O, O, З: three, '-': [[[0.9, 3], [3.1, 3]]], I: [[[2, B - 0.45], [2, T + 0.45]]], i: [[[2, 0], [2, 3.9]], [[2, 4.9], [2, 5.8]]],
    '2': [[...arc(2, 4.1, 1.5, 1.45, 165, -38), [L + 0.1, B]], [[0.1, B], [R + 0.3, B]]], '5': [[[3.4, T], [0.75, T]], [[0.85, T], [0.65, 2.9]], arc(1.95, 2.1, 1.6, 1.65, 145, -145)], '7': [[[0.1, T], [R + 0.2, T]], [[R, T], [1.5, 0]]],
    A: [[[0.25, 0], [2, 5.9]], [[2, 5.9], [3.75, 0]], [[0.95, 1.9], [3.05, 1.9]]], B: [[[0.6, 0], [0.6, 6]], [[0.6, T], [2.1, T], ...arc(2.1, 4.35, 1.2, 1.2, 80, -80), [0.6, 3.15]], [[0.6, 3.15], [2.2, 3.15], ...arc(2.2, 1.8, 1.35, 1.35, 80, -80), [0.6, B]]],
    C: [arc(2.1, 3, 1.65, 2.55, 48, 312)], D: [[[0.6, 0], [0.6, 6]], [[0.6, T], [1.6, T], ...arc(1.6, 3, 1.9, 2.55, 80, -80), [0.6, B]]], G: [arc(2.1, 3, 1.65, 2.55, 48, 325), [[2.2, 2.7], [3.9, 2.7]], [[3.45, 2.7], [3.45, 1]]],
    E: [[[0.6, 0], [0.6, 6]], [[0.6, T], [3.5, T]], [[0.6, 3], [3.1, 3]], [[0.6, B], [3.6, B]]], H: [[[0.6, 0], [0.6, 6]], [[3.4, 0], [3.4, 6]], [[0.6, 3], [3.4, 3]]], J: [[[2.9, 6], [2.9, 1.9], ...arc(1.7, 1.75, 1.2, 1.3, -20, -165)]],
    K: [[[0.6, 0], [0.6, 6]], [[3.5, 6], [0.7, 2.6]], [[1.6, 3.6], [3.7, 0]]], L: [[[0.6, 0], [0.6, 6]], [[0.6, B], [3.5, B]]], M: [[[0.5, 0], [0.5, 6]], [[3.5, 0], [3.5, 6]], [[0.6, 5.8], [2, 2]], [[2, 2], [3.4, 5.8]]], N: [[[0.55, 0], [0.55, 6]], [[3.45, 0], [3.45, 6]], [[0.6, 5.7], [3.4, 0.3]]],
    P: [[[0.6, 0], [0.6, 6]], [[0.6, T], [2.1, T], ...arc(2.1, 4.1, 1.35, 1.45, 80, -80), [0.6, 2.65]]], R: [[[0.6, 0], [0.6, 6]], [[0.6, T], [2.1, T], ...arc(2.1, 4.1, 1.35, 1.45, 80, -80), [0.6, 2.65]], [[1.9, 2.65], [3.6, 0]]],
    S: [[...arc(2, 4.25, 1.45, 1.3, 30, 250), ...arc(2, 1.75, 1.55, 1.3, 75, -150)]], T: [[[2, 0], [2, 6]], [[0.2, T], [3.8, T]]], V: [[[0.25, 6], [2, 0.1]], [[2, 0.1], [3.75, 6]]], X: [[[0.3, 0], [3.7, 6]], [[0.3, 6], [3.7, 0]]], Z: [[[0.3, T], [3.7, T]], [[3.5, T], [0.5, B]], [[0.3, B], [3.7, B]]], У: [[[0.35, 6], [2.05, 2.3]], [[3.7, 6], [1.75, 1.2], [1.2, 0.5], [0.4, 0.45]]],
  };
})();
/** Characters facing +z, centred on the origin: with slanted edges when they are bright metal, flat when printed. */
export function lettering(text: string, h: number, color: number) {
  const u = h / 7, w = (text.length * 6 - 1) * u, pos: number[] = [], t = u * 0.62, rows = color === CHROME && MODEL.fine ? [[-1, 0], [-0.55, u * 0.5], [0.55, u * 0.5], [1, 0]] : [[-1, 0.0005], [1, 0.0005]];
  [...text].forEach((c, i) => (GLYPHS[c] ?? []).forEach((line) => {
    const p = line.map(([x, y]): P2 => [-w / 2 + (i * 6 + x * 1.25) * u, -h / 2 + (y * h) / 6]);
    const side = p.map((q, j) => { const a = p[Math.max(0, j - 1)], b = p[Math.min(p.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    for (let j = 0; j + 1 < p.length; j++) for (let r = 0; r + 1 < rows.length; r++) {
      const v = (q: number, k: number) => [p[q][0] + side[q][0] * rows[k][0] * t, p[q][1] + side[q][1] * rows[k][0] * t, 0.0015 + rows[k][1]], a = v(j, r), b = v(j + 1, r), d = v(j + 1, r + 1), e = v(j, r + 1);
      pos.push(...a, ...b, ...d, ...a, ...d, ...e);
    }
  }));
  return pos.length ? [paint(solid(pos, 0.4), color)] : [];
}
/** Russian number plate facing +z. The digits 000 are never issued, so it cannot be anyone's. */
export function numberPlate(letters: string) {
  const [a, b] = letters.split(' ');
  return [box(0.535, 0.127, 0.012, 0, 0, 0, 0x17181a), box(0.52, 0.112, 0.012, 0, 0, 0.003, 0xeceae4), box(0.003, 0.106, 0.002, 0.132, 0, 0.01, 0x17181a),
    ...lettering(a + '000' + b, 0.062, 0x17181a).map((g) => g.translate(-0.062, -0.003, 0.01)), ...lettering('77', 0.042, 0x17181a).map((g) => g.translate(0.195, 0.014, 0.01)),
    box(0.03, 0.006, 0.002, 0.215, -0.03, 0.01, 0xf6f6f6), box(0.03, 0.006, 0.002, 0.215, -0.036, 0.01, 0x2a52a8), box(0.03, 0.006, 0.002, 0.215, -0.042, 0.01, 0xc02a2a)];
}

/** Bends the finished parts of a car together, turning their normals along. */
export function bow(sh: Shape, g: THREE.BufferGeometry) {
  const bent = bend(sh);
  const P = g.attributes.position, N = g.attributes.normal, e = 1e-3;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), [w, q] = bent(x, y, z), [wx, qx] = bent(x + e, y, z), [wy, qy] = bent(x, y + e, z), [wz, qz] = bent(x, y, z + e);
    // rows of the slope: how the new place moves with each of the old directions
    const a = (wx - w) / e, b = (qx - q) / e, c = (wy - w) / e, d = (qy - q) / e, f = (wz - w) / e, h = (qz - q) / e, D = a * h - b * f || 1, X = N.getX(i), Y = N.getY(i), Z = N.getZ(i);
    const nx = (h * X - b * Z) / D, nz = (a * Z - f * X) / D, ny = Y - c * nx - d * nz, l = Math.hypot(nx, ny, nz) || 1;
    P.setXYZ(i, w, y, q); N.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return g;
}

/** Builds the painted shell. Below `cuts` it is unpainted plastic; `coarse` above 1 saves triangles on cars that stand in numbers. */
export function carKit(sh: Shape, cuts: { front: number; rear: number; sill: number }, coarse = 1) {
  const H = sh.half, FINE = MODEL.fine, ROUND = FINE ? 6 : 3, D = FINE ? 0.62 : 1; // points in a rounded corner, size of the pieces laid on the body
  if (FINE) coarse = 1;
  const at = smooth(sh.stations);
  const ring = (z: number) => { const p = softProfile(sh, at(z), ROUND), n = p.length / 2; return Array.from({ length: 2 * n - 1 }, (_, i) => (i < n ? [p[i * 2], p[i * 2 + 1], z] : [-p[(2 * n - 2 - i) * 2], p[(2 * n - 2 - i) * 2 + 1], z])); };
  // outlines every two millimetres, with straight lines between them
  const GRID = 0.002, rows = new Map<number, Float64Array>(), POINTS = outlinePoints(ROUND), SHOULDER = 1 + WAIST * ROUND;
  const row = (i: number) => { let r = rows.get(i); if (!r) rows.set(i, r = softProfile(sh, at(Math.max(-H, Math.min(H, i * GRID))), ROUND)); return r; };
  /** Half width of the body at a height, or -1 above it. */
  function widthAt(z: number, y: number) {
    const i = Math.floor(z / GRID), t = z / GRID - i, a = row(i), b = row(i + 1), Y = (k: number) => a[k * 2 + 1] + (b[k * 2 + 1] - a[k * 2 + 1]) * t, X = (k: number) => a[k * 2] + (b[k * 2] - a[k * 2]) * t;
    if (y <= Y(0)) return X(0);
    let lo = 0, hi = POINTS - 1;
    if (y > Y(hi)) return -1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Y(m) >= y) hi = m; else lo = m; }
    const p = Y(lo), q = Y(hi);
    return X(lo) + ((X(hi) - X(lo)) * (y - p)) / (q - p || 1);
  }
  /** Where a line along the car first meets the body, coming from the front or the rear. */
  function endAt(x: number, y: number, dir: number, from = dir > 0 ? 0 : -1) {
    let a = from, b = dir * H;
    if (widthAt(b, y) >= Math.abs(x)) return b;
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (widthAt(m, y) >= Math.abs(x)) a = m; else b = m; }
    return a;
  }

  /** The outline of the body around one end at a height: points from the middle round the corner, with the way outwards and the distance along it. */
  const hoops = new Map<number, number[][]>();
  function hoop(dir: number, y: number) {
    const id = Math.round(y * 400) * 2 + (dir > 0 ? 1 : 0), q = Math.round(y * 400) / 400;
    const known = hoops.get(id);
    if (known) return known;
    // measured clear of the wheel arch, where the section is cut away
    const clear = Math.abs(sh.axles[dir > 0 ? 1 : 0]) + sh.wheel + ARCH + 0.005, p: number[][] = [], full = widthAt(dir * Math.max(H - 0.55, clear), q) * 0.985;
    for (let i = 0; i <= 44; i++) { const x = full * Math.sin((i / 44) * Math.PI * 0.5) ** 0.8; p.push([x, endAt(x, q, dir, dir * Math.max(H - 0.55, clear))]); }
    for (let z = Math.abs(p[44][1]) - 0.03; z > H - 1.15; z -= 0.03) p.push([Math.max(widthAt(dir * z, q), p[p.length - 1][0] - 0.01), dir * z]);
    let u = 0;
    const out = p.map((c, i) => {
      const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (i) u += Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]);
      return [c[0], c[1], i ? Math.abs(b[1] - a[1]) / l : 0, i ? (dir * Math.abs(b[0] - a[0])) / l : dir, u];
    });
    hoops.set(id, out);
    return out;
  }
  /** A point on that outline: position and outward direction, `u` metres from the middle of the car. */
  function around(dir: number, u: number, y: number) {
    const p = hoop(dir, y), a = Math.abs(u), s = u < 0 ? -1 : 1;
    let i = 1; while (i < p.length - 1 && p[i][4] < a) i++;
    const [m, n] = [p[i - 1], p[i]], t = Math.max(0, Math.min(1, (a - m[4]) / (n[4] - m[4] || 1))), f = (k: number) => m[k] + (n[k] - m[k]) * t;
    return { p: [s * f(0), y, f(1)], n: [s * f(2), 0, f(3)] };
  }
  /** How far round the corner a point of the side lies. */
  const uAt = (dir: number, y: number, z: number) => { const p = hoop(dir, y); return (p.find((c) => Math.abs(c[1]) <= Math.abs(z)) ?? p[p.length - 1])[4]; };
  const push3 = (o: number[], a: number[], b: number[], c: number[], n: number[]) => {
    const e = [0, 1, 2].map((q) => b[q] - a[q]), f = [0, 1, 2].map((q) => c[q] - a[q]);
    const d = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    o.push(...a, ...(d >= 0 ? [...b, ...c] : [...c, ...b]));
  };
  /** Lays an outline of (distance round the corner, height) on an end of the car: lamps that wrap onto the side. */
  function wrap(dir: number, outline: P2[], lift: number | ((nz: number) => number)) {
    let facing = 0; const cell = FINE ? 0.022 : 0.035, pos: number[] = [], us = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const lay = ([u, y]: P2) => { const { p, n } = around(dir, u, y); const l = typeof lift === 'number' ? lift : lift(n[2] * dir); return { p: [p[0] + n[0] * l, y, p[2] + n[2] * l], n }; };
    for (let i = Math.floor(Math.min(...us) / cell); i * cell < Math.max(...us); i++) {
      const col = clip(clip(outline, 0, i * cell, 1), 0, (i + 1) * cell, -1);
      for (let j = Math.floor(Math.min(...ys) / cell); j * cell < Math.max(...ys) && col.length > 2; j++) {
        const p = clip(clip(col, 1, j * cell, 1), 1, (j + 1) * cell, -1).map(lay);
        for (let k = 1; k + 1 < p.length; k++) {
          const [a, b, c] = [p[0].p, p[k].p, p[k + 1].p], n = p[0].n, e = [0, 1, 2].map((q) => b[q] - a[q]), f = [0, 1, 2].map((q) => c[q] - a[q]);
          facing += (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; pos.push(...a, ...b, ...c);
        }
      }
    }
    // the pieces all turn the same way: one decision for the whole, or steep ones would come out inside out
    if (facing < 0) for (let i = 0; i < pos.length; i += 9) for (let q = 3; q < 6; q++) { const t = pos[i + q]; pos[i + q] = pos[i + q + 3]; pos[i + q + 3] = t; }
    return solid(pos, 0.6);
  }
  /** A proud moulding with soft edges, swept along `us`. */
  function sweep(us: number[], y0: number, y1: number, d: number, lay: (u: number, y: number) => { p: number[]; n: number[] }) {
    const h = y1 - y0, rows = FINE ? [[0, -0.01], [0.02, d * 0.45], [0.06, d * 0.75], [0.13, d * 0.93], [0.24, d], [0.5, d * 1.03], [0.76, d], [0.87, d * 0.93], [0.94, d * 0.75], [0.98, d * 0.45], [1, -0.01]] : [[0, -0.01], [0.06, d * 0.72], [0.22, d], [0.78, d], [0.94, d * 0.72], [1, -0.01]], pos: number[] = [];
    const ring = us.map((u, i) => rows.map(([t, l]) => { const y = y0 + h * t, { p, n } = lay(u, y), k = i === 0 || i === us.length - 1 ? -0.01 : l; return { p: [p[0] + n[0] * k, y, p[2] + n[2] * k], n }; }));
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k + 1 < rows.length; k++) {
      const a = ring[i][k], b = ring[i + 1][k], c = ring[i + 1][k + 1], e = ring[i][k + 1], n = [a.n[0], k === 0 ? -0.8 : k === rows.length - 2 ? 0.8 : 0, a.n[2]];
      push3(pos, a.p, b.p, c.p, n); push3(pos, a.p, c.p, e.p, n);
    }
    return solid(pos, 0.75);
  }
  const steps = (a: number, b: number, d: number) => { const n = Math.ceil(Math.abs(b - a) / d); return [a, a + (b - a) * 0.004, ...Array.from({ length: n - 1 }, (_, i) => a + ((b - a) * (i + 1)) / n), b - (b - a) * 0.004, b]; };
  /** Bumper or strip round an end of the car, back to `z` on both sides; `from` leaves the middle out. */
  const band = (dir: number, y0: number, y1: number, d: number, z: number, from = 0) => {
    const u = uAt(dir, (y0 + y1) / 2, z), lay = (q: number, y: number) => around(dir, q, y);
    return from ? [1, -1].map((s) => sweep(steps(s * from, s * u, 0.045), y0, y1, d, lay)) : [sweep(steps(-u, u, 0.045), y0, y1, d, lay)];
  };
  /** Strip along a side. */
  const strake = (s: number, z0: number, z1: number, y0: number, y1: number, d: number) => sweep(steps(z0, z1, 0.09), y0, y1, d, (z, y) => ({ p: [s * widthAt(z, y), y, z], n: [s, 0, 0] }));
  /** Slat across an end, bent with the body. */
  const strakeFront = (u0: number, u1: number, y0: number, y1: number, d: number) => sweep(steps(u0, u1, 0.06), y0, y1, d, (u, y) => around(1, u, y));
  /** Raised edge of the wheel arches. */
  function lips(w = 0.04, d = 0.012) {
    const g: THREE.BufferGeometry[] = [];
    for (const a of sh.axles) for (const s of [1, -1]) {
      const pos: number[] = [], R = sh.wheel + ARCH, rows = FINE ? [[0.002, -0.05], [0.002, d * 0.6], [w * 0.1, d * 0.92], [w * 0.3, d], [w * 0.62, d * 0.92], [w * 0.85, d * 0.5], [w, -0.002]] : [[0.002, -0.03], [0.002, d], [w * 0.7, d], [w, -0.002]], ARCS = FINE ? 48 : 24;
      const ring = Array.from({ length: ARCS + 1 }, (_, i) => rows.map(([o, l]) => { const t = (i / ARCS) * Math.PI, z = a + (R + o) * Math.cos(t), y = sh.wheel + (R + o) * Math.sin(t); return [s * (widthAt(z, Math.max(y, at(z)[1] + 0.06)) + l), y, z]; }));
      for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k + 1 < rows.length; k++) { push3(pos, ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], [s, 0, 0]); push3(pos, ring[i][k], ring[i + 1][k + 1], ring[i][k + 1], [s, 0, 0]); }
      g.push(solid(pos, 0.6));
    }
    return g;
  }
  /** Height of the top surface, for lines on the bonnet and the roof. */
  function topAt(x: number, z: number) {
    const i = Math.floor(z / GRID), t = z / GRID - i, a = row(i), b = row(i + 1), v = (k: number, c: number) => a[k * 2 + c] + (b[k * 2 + c] - a[k * 2 + c]) * t, w = Math.abs(x);
    for (let k = POINTS - 1; k > SHOULDER; k--) { const x0 = v(k - 1, 0), x1 = v(k, 0); if (w <= x0 && w >= x1) return v(k, 1) + ((v(k - 1, 1) - v(k, 1)) * (w - x1)) / (x0 - x1 || 1); }
    return v(SHOULDER, 1);
  }
  /** A thin line on the bonnet or the roof through points (x, z). */
  function crest(pts: P2[], w: number, lift = 0.004) {
    const pos: number[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * w, nz = ((b[0] - a[0]) / l) * w, n = Math.ceil(l / 0.06);
      const row = Array.from({ length: n + 1 }, (_, j) => { const x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n; return [[x + nx, z + nz], [x - nx, z - nz]].map(([p, q]) => [p, topAt(p, q) + lift, q]); });
      for (let j = 0; j < n; j++) { push3(pos, row[j][0], row[j + 1][0], row[j + 1][1], [0, 1, 0]); push3(pos, row[j][0], row[j + 1][1], row[j][1], [0, 1, 0]); }
    }
    return solid(pos, 0.6);
  }

  /** Lays a flat outline on the body. End faces take (x, y), sides take (z, y). */
  function laid(face: Face, outline: P2[], lift = 0.005, cell = 0.05 * coarse) {
    cell *= D;
    const pos: number[] = [], end = face === 'front' ? 1 : face === 'rear' ? -1 : 0, s = face === 'left' ? 1 : -1;
    const lay = ([u, y]: P2) => {
      if (!end) return [s * (Math.max(0, widthAt(u, y)) + lift), y, u];
      return [u + Math.sign(u) * lift * Math.min(1, Math.abs(u) / 0.6), y + (y > 1.05 ? lift : 0), endAt(u, y, end) + end * lift];
    };
    const us = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    for (let i = Math.floor(Math.min(...us) / cell); i * cell < Math.max(...us); i++) {
      const col = clip(clip(outline, 0, i * cell, 1), 0, (i + 1) * cell, -1);
      for (let j = Math.floor(Math.min(...ys) / cell); j * cell < Math.max(...ys) && col.length > 2; j++) {
        const p = clip(clip(col, 1, j * cell, 1), 1, (j + 1) * cell, -1).map(lay);
        for (let k = 1; k + 1 < p.length; k++) {
          const [a, b, c] = [p[0], p[k], p[k + 1]], e = [0, 1, 2].map((q) => b[q] - a[q]), f = [0, 1, 2].map((q) => c[q] - a[q]);
          const out = end ? (e[0] * f[1] - e[1] * f[0]) * end : (e[1] * f[2] - e[2] * f[1]) * s;
          pos.push(...a, ...(out >= 0 ? [...b, ...c] : [...c, ...b]));
        }
      }
    }
    return pos;
  }
  const holes: Hole[] = [];
  /** A soft raised edge along a closed outline: rubber round windows and lamps. `lay` turns a point of the outline and a height above the body into a place. */
  function bead(outline: P2[], w: number, h: number, lay: (p: P2, lift: number) => number[]) {
    const line = outline.flatMap((a, i) => { const b = outline[(i + 1) % outline.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)); return Array.from({ length: n }, (_, j): P2 => [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }).filter((p, i, all) => Math.hypot(p[0] - all[(i + 1) % all.length][0], p[1] - all[(i + 1) % all.length][1]) > 1e-4);
    const pos: number[] = [], M = line.length, ring = line.map((p, i) => {
      const a = line[(i + M - 1) % M], b = line[(i + 1) % M], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l;
      return [[-1, 0], [-0.6, 0.8], [0, 1], [0.6, 0.8], [1, 0]].map(([o, k]) => lay([p[0] + x * o * w, p[1] + y * o * w], h * k));
    });
    for (let i = 0; i < M; i++) for (let k = 0; k < 4; k++) { const a = ring[i], b = ring[(i + 1) % M]; pos.push(...a[k], ...b[k], ...b[k + 1], ...a[k], ...b[k + 1], ...a[k + 1]); }
    // the winding follows the outline: turn it outwards
    const g = solid(pos, 0.9), P = g.attributes.position, N = g.attributes.normal, e = [P.getX(0) + P.getX(7), 0, P.getZ(0) + P.getZ(7)], out = N.getX(1) * e[0] + N.getZ(1) * e[2];
    if (out < 0) for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    return g;
  }
  const onFace = (face: Face) => { const end = face === 'front' ? 1 : face === 'rear' ? -1 : 0, s = face === 'left' ? 1 : -1; return ([u, y]: P2, lift: number) => (end ? [u, y + (y > 1.05 ? lift : 0), endAt(u, y, end) + end * lift] : [s * (Math.max(0, widthAt(u, y)) + lift), y, u]); };
  const onCorner = (dir: number) => ([u, y]: P2, lift: number) => { const { p, n } = around(dir, u, y); return [p[0] + n[0] * lift, y, p[2] + n[2] * lift]; };
  /** Rubber or a bright frame round a lamp on an end of the car. */
  const seal = (dir: number, outline: P2[], c = GAP, w = 0.004, h = 0.014) => { if (FINE) trim.push(paint(bead(outline, w, h, onCorner(dir)), c)); };
  /** How deep the inside of a lamp lies: it rises to the surface where the lamp turns onto the side. */
  const sunk = (nz: number) => { const t = Math.max(0, Math.min(1, (nz - 0.52) / 0.3)); return 0.004 - 0.104 * t * t * (3 - 2 * t); };
  /** A lamp sunk into the body: opening, walls and a floor of the colour `c`. Things inside are laid with `inside`. */
  function socket(dir: number, outline: P2[], c: number) {
    if (!FINE) { trim.push(paint(wrap(dir, outline, 0.004), c)); return; }
    seal(dir, outline, GAP, 0.004, 0.026);
    const s = Math.sign(outline.reduce((a, p) => a + p[0], 0)) || 1, own = outline.map(([u, y]): P2 => [u * s, y]);
    // only as far round the corner as the opening can be seen from the front
    const reach = (y: number) => { const h = hoop(dir, y); let u = 0; for (const q of h) { if (q[3] * dir < 0.52) break; u = q[4]; } return u; }, ys = own.map((p) => p[1]), edge = Math.min(reach(Math.min(...ys)), reach(Math.max(...ys)), reach((Math.min(...ys) + Math.max(...ys)) / 2));
    const part = clip(own, 0, edge, -1);
    if (part.length > 2) {
      const flat = part.map(([u, y]) => { const { p } = around(dir, u, y); return new THREE.Vector2(p[0], y); }), face: Face = dir > 0 ? 'front' : 'rear';
      for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) holes.push(holeOf(face, t.map((i): P2 => [flat[i].x * s, flat[i].y])));
    }
    trim.push(paint(wrap(dir, outline, sunk), c));
    const pos: number[] = [];
    own.forEach((a, i) => {
      const b = own[(i + 1) % own.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
      for (let j = 0; j < n; j++) {
        const [p, q] = [j, j + 1].map((k) => { const u = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n, r = around(dir, u * s, y), at = (l: number) => [r.p[0] + r.n[0] * l, y, r.p[2] + r.n[2] * l]; return [at(0.006), at(sunk(r.n[2] * dir))]; });
        pos.push(...p[0], ...q[0], ...q[1], ...p[0], ...q[1], ...p[1]);
      }
    });
    trim.push(paint(solid(pos, 0.6), c));
  }
  /** Laid on the floor of a sunk lamp, `lift` above it. */
  const inside = (dir: number, p: P2[], c: number, lift: number) => trim.push(paint(wrap(dir, p, FINE ? (nz) => sunk(nz) + lift : 0.004 + lift), c));
  /** A round reflector with its bulb, or with a thick lens in front (`lens`), looking out of a sunk lamp. */
  function bowl(dir: number, u: number, y: number, r: number, lens = false) { const { p, n } = around(dir, u, y), yaw = Math.atan2(n[0], n[2] * dir) * 0.55, sx = Math.sin(yaw), cz = Math.cos(yaw);
    // set back until no part of its ring stands out of the body, which curves away
    let out = 0;
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, X = p[0] + Math.cos(a) * r * 1.14 * cz, Y = y + Math.sin(a) * r * 1.14, Z = p[2] - dir * Math.cos(a) * r * 1.14 * sx; out = Math.max(out, dir * Z - Math.abs(endAt(X, Y, dir))); }
    if (FINE) out = Math.min(out, 0.055); else out = 0;
    dish(dir, [p[0] - sx * out, y, p[2] - dir * cz * out], yaw, y, r, lens); }
  /** The same at a place of its own. */
  function dish(dir: number, p: number[], yaw: number, y: number, r: number, lens = false) {
    const seg = FINE ? 32 : 16;
    const put = (line: P2[], c: number) => { const g = new THREE.LatheGeometry(line.map(([a, z]) => new THREE.Vector2(a, z)), seg).rotateX(Math.PI / 2); if (dir < 0) g.rotateY(Math.PI); trim.push(paint(g.rotateY(yaw * dir).translate(p[0], y, p[2]), c)); };
    const front = FINE ? -0.012 : 0.012, deep = FINE ? 0.05 : 0.006;
    put([[r * 1.14, front - 0.02], [r * 1.14, front], [r * 1.09, front + 0.004], [r * 1.02, front + 0.003], [r, front - 0.003]], 0x7f8487);
    put([0.99, 0.88, 0.74, 0.58, 0.4, 0.22].map((t): P2 => [r * t, front - 0.003 - deep * (1 - t * t)]), CHROME);
    if (lens) { put([[r * 0.7, front - deep * 0.6], [r * 0.7, front - deep * 0.2], [r * 0.62, front - deep * 0.12]], 0x33383d); put([1, 0.94, 0.8, 0.6, 0.35, 0.001].map((t): P2 => [r * 0.62 * t, front - deep * 0.12 + r * 0.24 * Math.sqrt(1 - t * t)]), 0xe6edf1); }
    else { put([[r * 0.24, front - deep], [r * 0.24, front - deep * 0.7], [r * 0.15, front - deep * 0.66]], 0x59636b); put([[r * 0.15, front - deep * 0.66], [r * 0.16, front - deep * 0.4], [r * 0.11, front - deep * 0.27], [0.0005, front - deep * 0.22]], 0xf8fbfc); }
  }
  /** A window: glass on the body and a hole in the metal behind it. */
  const decal = (face: Face, outline: P2[], lift = 0.005, cell = 0.05 * coarse, color = PANE) => {
    const xs = outline.map((p) => p[0]), hs = outline.map((p) => p[1]), low = Math.min(...hs), high = Math.max(...hs), wide = Math.max(...xs) - Math.min(...xs);
    /** Half width of a symmetrical window at a height. */
    const half = (y: number) => outline.reduce((m, a, i) => { const b = outline[(i + 1) % outline.length]; return (a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1] ? Math.max(m, Math.abs(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]))) : m; }, 0);
    // heater wires over the rear window, a black patch behind the inner mirror at the top of the windscreen
    if (FINE && face === 'rear' && wide > 0.85) {
      const ys = Array.from({ length: Math.floor((high - low - 0.08) / 0.03) }, (_, i) => low + 0.055 + i * 0.03);
      for (const y of ys) { const w = half(y) - 0.045; trim.push(paint(solid(laid(face, rect(0, y, w * 2, 0.0016), lift + 0.002, 0.12), 0.6), 0x3b2a20)); }
      for (const s of [1, -1]) { const a = ys[0] - 0.006, b = ys[ys.length - 1] + 0.006, p = half(a) - 0.045, q = half(b) - 0.045; trim.push(paint(solid(laid(face, [[s * p, a], [s * (p + 0.008), a], [s * (q + 0.008), b], [s * q, b]], lift + 0.002), 0.6), 0x3b2a20)); }
    }
    if (FINE && face === 'front' && wide > 0.85) trim.push(paint(solid(laid(face, round([[-0.04, high - 0.045], [0.04, high - 0.045], [0.06, high - 0.004], [-0.06, high - 0.004]], 0.012), lift + 0.002), 0.6), BLACK));
    holes.push(holeOf(face, outline)); if (FINE) trim.push(paint(bead(outline, 0.0065, lift + 0.004, onFace(face)), BLACK)); return paint(solid(laid(face, outline, lift, cell), 0.6), color); };
  // ---- painted shell
  const zs = [-H, H];
  for (let z = -H; z < H; z += (Math.abs(z) > H - 0.515 ? 0.02 : 0.07) * coarse * (FINE ? 0.8 : 1)) zs.push(z);
  for (const a of sh.axles) {
    const R = sh.wheel + ARCH;
    for (let i = 0, n = FINE ? 34 : 18; i <= n; i++) zs.push(a - R * Math.cos((i / n) * Math.PI));
    zs.push(a - R - 0.004, a + R + 0.004);
  }
  const rings = zs.sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1] > 0.0015).map(ring), M = rings[0].length;
  const shell: number[] = [], under: number[] = [];
  const quad = (o: number[], a: number[], b: number[], c: number[], d: number[]) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < M; k++) {
    const n = (k + 1) % M;
    quad(k === M - 1 ? under : shell, rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k]);
  }
  for (const [r, flip] of [[rings[0], true], [rings.at(-1)!, false]] as const)
    // rows from side to side, in pieces small enough to follow the bow of the nose and the tail
    for (let k = 0; k + 1 < POINTS; k++) for (let j = 0; j < 14; j++) {
      const [a, b] = [r[k], r[k + 1]], at2 = (p: number[], t: number) => [p[0] * (1 - t / 7), p[1], p[2]], v = [at2(a, j), at2(b, j), at2(b, j + 1), at2(a, j + 1)];
      if (Math.abs(b[1] - a[1]) > 1e-6) { if (flip) quad(shell, v[3], v[2], v[1], v[0]); else quad(shell, v[0], v[1], v[2], v[3]); }
    }

  // unpainted plastic along the bottom: bumpers and sills are cut out of the shell, so there is no seam
  const upper: number[] = [], plastic: number[] = [], [ra, fa] = sh.axles, R = sh.wheel + ARCH;
  for (let i = 0; i < shell.length; i += 9) {
    const t = [0, 3, 6].map((k) => shell.slice(i + k, i + k + 3)), z = (t[0][2] + t[1][2] + t[2][2]) / 3;
    const cut = z > fa + R ? cuts.front : z < ra - R ? cuts.rear : z > ra + R && z < fa - R ? cuts.sill : 0;
    for (const [out, keep] of [[upper, 1], [plastic, -1]] as const) {
      const p: number[][] = [];
      t.forEach((a, k) => {
        const b = t[(k + 1) % 3], da = (a[1] - cut) * keep, db = (b[1] - cut) * keep;
        if (da >= 0) p.push(a);
        if (da * db < 0) p.push(a.map((v, q) => v + ((b[q] - v) * da) / (da - db)));
      });
      for (let k = 1; k + 1 < p.length; k++) out.push(...p[0], ...p[k], ...p[k + 1]);
    }
  }

  const body: THREE.BufferGeometry[] = [], rims: [Face, THREE.BufferGeometry][] = [], glass: THREE.BufferGeometry[] = [], trim = [paint(solid(under, 0.6), GAP), paint(solid(plastic, 0.5), BLACK)];
  const put = (face: Face, p: P2[], color: number, lift = 0.005, cell = 0.05 * coarse) => {
    const pos = laid(face, p, lift, cell);
    if (color === GAP && lift === 0.004) rims.push([face, solid(pos, 0.6)]); else trim.push(paint(solid(pos, 0.6), color)); // frames of windows are cut open together with the body
  };
  /** An opening in the body, for parts that reach inside. */
  const open = (face: Face, outline: P2[]) => { if (FINE) holes.push(holeOf(face, outline)); };
  /** Tail lamps: a clear lens over the coloured parts, sealed to the body. */
  const lens = (p: P2[]) => { if (!FINE) return; glass.push(paint(wrap(-1, p, 0.026), COVER)); seal(-1, p, GAP, 0.0045, 0.028); };
  const plain = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); o.deleteAttribute('color'); return o; };

  /** A side window between two points along the car: flat sill, top edge following the roof. */
  const pane = (z0: number, z1: number, low: number | ((z: number) => number), margin: number): P2[] => {
    const sill = typeof low === 'number' ? () => low : low, zs = Array.from({ length: 13 }, (_, i) => z0 + ((z1 - z0) * i) / 12);
    const top = zs.map((z): P2 => [z, at(z)[4] - 0.05 - margin]).filter(([z, y]) => y > sill(z) + 0.01);
    return [...top, ...top.map(([z]): P2 => [z, sill(z)]).reverse()];
  };
  /** A thin dark line across a side: door gaps. */
  const gap = (side: Face, pts: P2[], w = 0.004, color = GAP, lift = 0.004) => {
    // next to the player a real slot between two panels, with darkness below it
    const slot = FINE && color === GAP && lift < 0.0055;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
      if (slot) {
        const quad = (v: number, e: number): P2[] => [[a[0] - ux * e - uy * v, a[1] - uy * e + ux * v], [b[0] + ux * e - uy * v, b[1] + uy * e + ux * v], [b[0] + ux * e + uy * v, b[1] + uy * e - ux * v], [a[0] - ux * e + uy * v, a[1] - uy * e - ux * v]];
        holes.push(holeOf(side, quad(w * 0.8, w * 0.8))); trim.push(paint(solid(laid(side, quad(w + 0.012, 0.012), -0.012, 0.09), 0.6), GAP)); continue;
      }
      const nx = -uy * w, ny = ux * w;
      put(side, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], color, lift, 0.09 * coarse);
    }
  };
  /** Seats, dashboard, door cards and headlining, seen through the glass. Positions are along the car: windscreen foot, front and rear backrests, tailgate or parcel shelf. */
  function cabin(o: { foot: number; front: number; rear: number; back: number; cloth: number; panel: number; roof: number }) {
    const inner = (z: number) => at(z)[2] * 0.94 - 0.045, belt = (z: number) => at(z)[3], sheet = (a: number[][], n: number[], c: number) => { const p: number[] = []; push3(p, a[0], a[1], a[2], n); push3(p, a[0], a[2], a[3], n); trim.push(paint(solid(p, 0.5), c)); };
    const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, tilt = 0, r = 0.05) => trim.push(paint(new RoundedBoxGeometry(w, h, d, FINE ? 4 : 2, Math.min(r, h * 0.45, d * 0.45, w * 0.45)).rotateX(tilt).translate(x, y, z), c));
    const eye = Math.min(roof - 0.3, belt(o.foot) + 0.27), my = Math.min(roof - 0.12, at(o.foot - 0.66)[4] - 0.12);
    SEAT.set(sh, { y: eye, foot: o.foot, mirror: [my, o.foot - 0.66] });
    const N = 14, zs = Array.from({ length: N + 1 }, (_, i) => o.foot + ((o.back - o.foot) * i) / N);
    for (let i = 0; i < N; i++) {
      const [a, b] = [zs[i], zs[i + 1]];
      // the door cards end above the wheel arches
      const foot = Math.max(0.6, ...Array.from({ length: 9 }, (_, j) => Math.max(...sh.axles.map((q) => { const R = sh.wheel + ARCH, d = a + ((b - a) * j) / 8 - q; return Math.abs(d) < R ? sh.wheel + Math.sqrt(R * R - d * d) + 0.012 : 0; }))));
      for (const s of [1, -1]) {
        sheet([[s * inner(a), foot, a], [s * inner(b), foot, b], [s * inner(b), belt(b), b], [s * inner(a), belt(a), a]], [-s, 0, 0], o.panel);
        sheet([[s * inner(a), belt(a), a], [s * inner(b), belt(b), b], [s * (inner(b) + 0.04), belt(b), b], [s * (inner(a) + 0.04), belt(a), a]], [0, 1, 0], o.panel);
      }
      const ra = at(a)[4], rb = at(b)[4], high = roof - 0.13;
      if (ra > high && rb > high) sheet([[-at(a)[5] + 0.02, ra - 0.056, a], [at(a)[5] - 0.02, ra - 0.056, a], [at(b)[5] - 0.02, rb - 0.056, b], [-at(b)[5] + 0.02, rb - 0.056, b]], [0, -1, 0], o.roof);
    }
    const top = (z: number) => at(z)[4] - 0.27, W = inner(o.foot) * 2 - 0.02;
    // the wall towards the engine, up to the bonnet: without it the street shows through the empty nose of the car
    const zw = o.foot + 0.04, half = widthAt(zw, belt(o.foot) - 0.1) - 0.03, up = (x: number) => topAt(x, zw) - 0.012;
    for (let i = 0; i < 12; i++) { const a = -half + (half * i) / 6, b = -half + (half * (i + 1)) / 6; sheet([[a, 0.45, zw], [b, 0.45, zw], [b, up(b), zw], [a, up(a), zw]], [0, 0, -1], BLACK); }
    block(W, 0.26, 0.5, 0, belt(o.foot) - 0.125, o.foot - 0.27, o.panel);
    // a hood over the instruments, the dials themselves and the wheel are in cockpit.ts; then vents, radio and knobs in the middle
    const dy = eye - 0.195, f = o.foot, face = f - 0.525, low = belt(f);
    block(0.4, 0.024, 0.2, 0.36, dy + 0.088, f - 0.47, BLACK, 0.12, 0.01); for (const x of [0.17, 0.55]) block(0.022, 0.17, 0.17, x, dy, f - 0.46, BLACK, 0.12, 0.008); block(0.38, 0.17, 0.02, 0.36, dy, f - 0.4, BLACK, 0.45, 0.006); block(0.4, 0.05, 0.16, 0.36, dy - 0.085, f - 0.47, o.panel, 0, 0.015);
    for (const x of [-0.075, 0.075, -0.62, 0.66]) { block(0.12, 0.06, 0.02, x, low - 0.05, face, BLACK, 0, 0.008); for (const y of [-0.035, -0.05, -0.065]) block(0.1, 0.004, 0.02, x, low + y, face - 0.006, 0x4a4d50, 0, 0.001); }
    block(0.3, 0.3, 0.06, 0, low - 0.24, face + 0.02, 0x1b1c1e, 0, 0.012); block(0.19, 0.055, 0.012, 0, low - 0.135, face - 0.014, 0x090a0b, 0, 0.004); block(0.09, 0.02, 0.004, 0, low - 0.13, face - 0.021, 0x5c7f8c, 0, 0.001);
    for (const x of [-0.085, 0, 0.085]) trim.push(paint(new THREE.CylinderGeometry(0.02, 0.023, 0.024, 16).rotateX(Math.PI / 2).translate(x, low - 0.225, face - 0.022), 0x34373a));
    block(0.42, 0.012, 0.012, -0.42, low - 0.12, face, 0x0c0d0e, 0, 0.003);
    for (const x of [0.36, -0.36]) { block(0.5, 0.64, 0.14, x, top(o.front) - 0.42, o.front + 0.05, o.cloth, -0.2); block(0.26, 0.17, 0.09, x, top(o.front), o.front - 0.04, o.cloth, -0.12); }
    block(1.22, 0.6, 0.14, 0, top(o.rear) - 0.42, o.rear + 0.05, o.cloth, -0.22); for (const x of [0.38, -0.38]) block(0.26, 0.13, 0.08, x, top(o.rear) - 0.04, o.rear - 0.04, o.cloth, -0.12);
    if (FINE) {
      const dim = new THREE.Color(o.cloth).multiplyScalar(0.72).getHex(), rod = (x: number, y0: number, y1: number, z: number, r: number, c: number) => trim.push(cyl(r, r, y1 - y0, x, (y0 + y1) / 2, z, c, 8));
      for (const x of [0.36, -0.36]) {
        const t = top(o.front), z = o.front;
        // side bolsters and seams of the backrest, posts of the headrest, the seat itself with its base
        for (const s of [1, -1]) { block(0.085, 0.5, 0.2, x + s * 0.215, t - 0.46, z + 0.075, dim, -0.2, 0.04); block(0.09, 0.13, 0.46, x + s * 0.215, t - 0.7, z + 0.3, dim, -0.06, 0.04); rod(x + s * 0.07, t - 0.16, t - 0.04, z - 0.03, 0.006, CHROME); }
        for (const y of [0.3, 0.42, 0.54]) block(0.33, 0.006, 0.012, x, t - y, z + 0.118 - (0.42 - y) * 0.2, dim, -0.2, 0.002);
        block(0.36, 0.14, 0.5, x, t - 0.71, z + 0.3, o.cloth, -0.06, 0.05); block(0.44, 0.12, 0.44, x, t - 0.83, z + 0.26, BLACK, 0, 0.02);
        // belt over the pillar, its buckle by the tunnel
        const s = Math.sign(x), post = sh.pillars.reduce((a, b) => (Math.abs(b - z + 0.12) < Math.abs(a - z + 0.12) ? b : a), sh.pillars[0] ?? z - 0.12), wall = (y: number) => s * (Math.min(inner(post), widthAt(post, y)) - 0.045);
        // it follows the wall, which leans inwards towards the roof
        const path = Array.from({ length: 7 }, (_, i) => { const y = t - 0.46 + i * 0.08; return new THREE.Vector3(wall(y), y, post); });
        trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 14, 0.011, 8), 0x2a2c2e)); block(0.024, 0.05, 0.034, wall(t + 0.02), t + 0.02, post, BLACK, 0, 0.008); block(0.025, 0.12, 0.03, s * 0.1, t - 0.62, z + 0.08, BLACK, 0.2, 0.008); block(0.02, 0.022, 0.026, s * 0.1, t - 0.555, z + 0.094, 0xb00c12, 0.2, 0.004);
      }
      // rear bench: cushion and the seams that divide it
      block(1.2, 0.14, 0.48, 0, top(o.rear) - 0.73, o.rear + 0.3, o.cloth, -0.05, 0.05); for (const x of [-0.2, 0.2]) block(0.012, 0.52, 0.012, x, top(o.rear) - 0.42, o.rear + 0.121, dim, -0.22, 0.004);
      // tunnel with the gear lever, handbrake, cup holders
      const cz = (o.front + o.foot) / 2 - 0.02, cy = low - 0.47; block(0.17, 0.16, o.foot - o.front - 0.5, 0, cy, cz, o.panel, 0, 0.03); block(0.13, 0.012, 0.17, 0, cy + 0.083, cz + 0.1, 0x101112, 0, 0.004);
      trim.push(paint(new THREE.CylinderGeometry(0.018, 0.05, 0.08, 18).translate(0, cy + 0.12, cz + 0.1), 0x17181a), cyl(0.007, 0.007, 0.13, 0, cy + 0.18, cz + 0.1, CHROME, 8), paint(new THREE.SphereGeometry(0.026, 18, 12).scale(1, 1.25, 1).translate(0, cy + 0.255, cz + 0.1), BLACK));
      block(0.035, 0.03, 0.2, 0.04, cy + 0.12, cz - 0.14, BLACK, -0.22, 0.012); for (const d of [0.27, 0.36]) trim.push(paint(new THREE.TorusGeometry(0.036, 0.005, 6, 20).rotateX(Math.PI / 2).translate(0, cy + 0.083, cz - d + 0.42), 0x3a3e41));
      // doors: armrest, pull, opener, loudspeaker, map pocket
      for (const s of [1, -1]) for (const [z, l] of [[(o.front + o.foot) / 2 - 0.08, 0.5], [o.rear + 0.42, 0.42]]) {
        const x = s * (inner(z) - 0.028), y = belt(z);
        block(0.07, 0.05, l, x, y - 0.24, z, dim, 0, 0.02); block(0.03, 0.03, 0.16, x - s * 0.02, y - 0.2, z + 0.06, BLACK, 0, 0.012); block(0.018, 0.028, 0.09, x + s * 0.012, y - 0.12, z + l * 0.36, CHROME, 0, 0.008); block(0.02, 0.09, l * 0.8, x + s * 0.01, y - 0.46, z, BLACK, 0, 0.01);
        for (const r of [0.075, 0.055, 0.035, 0.015]) trim.push(paint(new THREE.TorusGeometry(r, 0.004, 5, 26).rotateY(Math.PI / 2).translate(x + s * 0.018, y - 0.42, z + l * 0.38), 0x33383d));
        block(0.012, 0.012, l + 0.14, x + s * 0.02, y - 0.05, z, dim, 0, 0.004);
      }
      // sun visors, grab handles, a lamp in the roof
      const hy = at(o.foot - 0.72)[4] - 0.085; for (const x of [0.33, -0.33]) block(0.38, 0.016, 0.15, x, hy, o.foot - 0.78, o.roof, 0.16, 0.007);
      for (const z of [o.front + 0.3, o.rear + 0.35]) for (const s of [1, -1]) block(0.018, 0.022, 0.18, s * (at(z)[5] - 0.045), at(z)[4] - 0.1, z, o.roof, 0, 0.008);
      block(0.12, 0.02, 0.09, 0, at(o.front + 0.4)[4] - 0.066, o.front + 0.4, 0xd8d8d2, 0, 0.008);
      // buttons round the radio, pedals
      for (let i = 0; i < 6; i++) { block(0.022, 0.012, 0.01, -0.075 + i * 0.03, low - 0.178, face - 0.013, 0x34373a, 0, 0.003); block(0.022, 0.012, 0.01, -0.075 + i * 0.03, low - 0.275, face - 0.013, 0x34373a, 0, 0.003); }
      for (const [x, w] of [[0.24, 0.045], [0.35, 0.07], [0.46, 0.06]]) block(w, 0.07, 0.014, x, low - 0.55, f - 0.18, 0x26282a, 0.6, 0.005);
    }
    if (o.rear - 0.12 > o.back) sheet([[-inner(o.rear), belt(o.rear) - 0.05, o.rear - 0.1], [inner(o.rear), belt(o.rear) - 0.05, o.rear - 0.1], [inner(o.back), belt(o.back) - 0.05, o.back], [-inner(o.back), belt(o.back) - 0.05, o.back]], [0, 1, 0], 0x1d1f21);
    block(0.24, 0.074, 0.03, 0, my, o.foot - 0.66, BLACK, 0, 0.012); block(0.02, 0.07, 0.02, 0, my + 0.05, o.foot - 0.64, BLACK, 0, 0.005);
  }
  const roof = Math.max(...sh.stations.map((q) => q[4]));
  const curve = (g: THREE.BufferGeometry) => bow(sh, g);
  const done = () => {
    for (const [f, g] of rims) trim.push(paint(cut(g, holes.filter((h) => h.face === f)), GAP));
    // dark lining of the wheel arches: a curved roof and the wall behind the wheel
    for (const a of sh.axles) for (const s of [1, -1]) {
      const pos: number[] = [], N = FINE ? 28 : 12, X = s * (sh.hw - 0.36), at2 = (i: number) => { const t = -0.12 + (i / N) * (Math.PI + 0.24), z = a + (R - 0.004) * Math.cos(t), y = sh.wheel + (R - 0.004) * Math.sin(t); return [z, y, s * (widthAt(z, Math.max(y, at(z)[1] + 0.06)) - 0.012)]; };
      for (let i = 0; i < N; i++) { const [z0, y0, x0] = at2(i), [z1, y1, x1] = at2(i + 1); for (const q of [[x0, y0, z0, x1, y1, z1, X, y1, z1], [x0, y0, z0, X, y1, z1, X, y0, z0], [X, y0, z0, X, y1, z1, X, sh.wheel, a]]) pos.push(...q, ...q.slice(0, 3), ...q.slice(6, 9), ...q.slice(3, 6)); }
      trim.push(paint(solid(pos, 0.6), 0x0d0e0f));
    }
    if (FINE && sh.stations[2][1] < 0.45) trim.push(...suspension(sh));
    return { body: curve(merge([cut(solid(upper, 0.5), holes), ...body.map(plain)])), glass: curve(merge(glass)), trim: curve(merge(trim)) };
  };
  /** Wiper arms and blades at the foot of the windscreen, the blades lying towards the right side of the car. */
  const wipers = (z: number, w: number) => {
    const g = [[w, 0.03], [-0.03, -w]].flatMap(([a, b]) => [paint(crest([[a, z], [b, z - 0.05]], 0.008, 0.024), BLACK), paint(crest([[a, z + 0.01], [(a + b) / 2, z]], 0.006, 0.032), BLACK)]);
    if (FINE) {
      g.length = 0;
      const rod = (a: P2, b: P2, r: number, l0: number, l1: number) => g.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => { const t = i / 6, x = a[0] + (b[0] - a[0]) * t, q = a[1] + (b[1] - a[1]) * t; return new THREE.Vector3(x, topAt(x, q) + l0 + (l1 - l0) * t, q); })), 12, r, 6), BLACK));
      for (const [a, b] of [[w, 0.03], [-0.03, -w]]) { rod([a, z - 0.008], [b, z - 0.05], 0.005, 0.017, 0.017); rod([a, z - 0.008], [b, z - 0.05], 0.0035, 0.024, 0.024); rod([a - 0.02, z + 0.015], [(a + b) / 2, z - 0.026], 0.0065, 0.03, 0.03); g.push(cyl(0.014, 0.011, 0.024, a - 0.02, topAt(a - 0.02, z + 0.015) + 0.022, z + 0.015, BLACK, 14)); }
    }
    WIPERS.set(sh, { roots: [w - 0.02, -0.03], z, reach: w - 0.05, topAt, parked: merge(g) });
  };
  /** Lock of a door behind its handle. */
  const lock = (s: number, z: number, y: number) => { if (!FINE) return; const x = s * widthAt(z, y); trim.push(cyl(0.0125, 0.014, 0.008, 0, 0, 0, CHROME, 20).rotateZ((-s * Math.PI) / 2).translate(x, y, z), box(0.002, 0.011, 0.0025, x + s * 0.0045, y, z, GAP)); };
  /** Parking sensors in a bumper: flat buttons in thin rings, `u` metres round from the middle. */
  const sensors = (dir: number, y: number, us: number[], lift: number) => { if (FINE) for (const u of us) for (const s of [1, -1]) { trim.push(paint(wrap(dir, disc(s * u, y, 0.0145), lift), 0x7f8487), paint(wrap(dir, disc(s * u, y, 0.0115), lift + 0.0015), 0x26282a)); } };
  /** Black frame round the glass of an outer mirror. */
  const bezel = (x: number, y: number, z: number, w: number, h: number) => trim.push(paint(new RoundedBoxGeometry(w, h, 0.014, FINE ? 5 : 1, 0.006).translate(x, y, z), BLACK));
  /** Notes where the glass of an outer mirror is. */
  const reflects = (x: number, y: number, z: number, w: number, h: number) => MIRRORS.set(sh, [...(MIRRORS.get(sh) ?? []), { x, y, z, w, h }].slice(-2));
  return { lock, sensors, bezel, open, lens, dish, seal, socket, inside, bowl, FINE, reflects, wipers, H, at, widthAt, endAt, around, decal, body, glass, trim, put, plain, pane, gap, wrap, band, strake, strakeFront, lips, crest, topAt, cabin, done };
}
