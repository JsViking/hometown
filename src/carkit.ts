// Tools for recognisable cars: a body swept from cross-sections, and flat outlines (windows, lamps, trim) projected onto it.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, profile, section, smooth, type Shape } from './carbody';
import { box, merge, paint } from './util';

export type P2 = [number, number];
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
function solid(pos: number[], crease: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return toCreasedNormals(mergeVertices(g, 1e-4), crease);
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
export const mirror = (p: P2[]) => p.map(([x, y]): P2 => [-x, y]);
export const rect = (x: number, y: number, w: number, h: number): P2[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
export const disc = (x: number, y: number, r: number): P2[] => Array.from({ length: 20 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 10), y + r * Math.sin((i * Math.PI) / 10)]);

export const BLACK = 0x141517, GAP = 0x0b0b0c, CHROME = 0xc6cbcf, RED = 0xb00c12;
export interface Wipers { roots: [number, number]; z: number; reach: number; topAt(x: number, z: number): number; parked: THREE.BufferGeometry }
/** Wipers of the detailed models: a part of their own, so that they can move in the rain. */
export const WIPERS = new Map<Shape, Wipers>();
/** The driver's place: height of the eyes, foot of the windscreen along the car, the inner mirror (y, z). Every model has the wheel on the left, at x 0.36. */
export interface Seat { y: number; foot: number; mirror: [number, number] }
export const SEAT = new Map<Shape, Seat>();
/** Glass of the two outer mirrors. */
export const MIRRORS = new Map<Shape, { x: number; y: number; z: number; w: number; h: number }[]>();
/** Window glass and the clear covers of lamps; the glass material tells them apart by brightness. */
export const PANE = 0x1c2528, TINTED = 0x050607, COVER = 0xe8eef0;

/** Convex hull, counter-clockwise. */
function hull(p: P2[]) {
  const q = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = (l: P2[]) => { const o: P2[] = []; for (const c of l) { while (o.length > 1 && turn(o[o.length - 2], o[o.length - 1], c) <= 0) o.pop(); o.push(c); } o.pop(); return o; };
  return [...half(q), ...half(q.reverse())];
}
/** Removes from a triangle list everything that lies inside a convex outline when seen from one face of the car. */
function cut(pos: number[], face: Face, hole: P2[]) {
  const side = face === 'left' ? 1 : face === 'right' ? -1 : 0, end = face === 'front' ? 1 : -1, out: number[] = [];
  const us = hole.map((p) => p[0]), ys = hole.map((p) => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), y0 = Math.min(...ys), y1 = Math.max(...ys), k = side ? 2 : 0;
  for (let i = 0; i < pos.length; i += 9) {
    let rest = [pos.slice(i, i + 3), pos.slice(i + 3, i + 6), pos.slice(i + 6, i + 9)];
    const miss = rest.every((p) => p[k] <= u0) || rest.every((p) => p[k] >= u1) || rest.every((p) => p[1] <= y0) || rest.every((p) => p[1] >= y1) || rest.some((p) => (side ? p[0] * side : p[2] * end) <= 0);
    if (miss) { out.push(...rest.flat()); continue; }
    for (let e = 0; e < hole.length && rest.length > 2; e++) {
      const a = hole[e], b = hole[(e + 1) % hole.length], d = (p: number[]) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[k] - a[0]);
      const [off, on] = [-1, 1].map((keep) => {
        const o: number[][] = [];
        rest.forEach((p, j) => { const q = rest[(j + 1) % rest.length], dp = d(p) * keep, dq = d(q) * keep; if (dp >= 0) o.push(p); if (dp * dq < 0) o.push(p.map((v, n) => v + ((q[n] - v) * dp) / (dp - dq))); });
        return o;
      });
      for (let j = 1; j + 1 < off.length; j++) out.push(...off[0], ...off[j], ...off[j + 1]);
      rest = on;
    }
  }
  return out;
}

/** Glyphs five wide and seven high, a base-32 digit for every row from the top. */
const GLYPHS: Record<string, string> = {
  '0': 'ehhhhhe', '2': 'eh1248v', '5': 'vgu11he', '7': 'v124444', A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', G: 'ehgnhhe', H: 'hhhvhhh', J: '1111hhe', Z: 'v1248gv', E: 'vgguggv', I: 'e44444e', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe',
  У: 'hhhf1he', З: 'eh161he', P: 'uhhuggg', R: 'uhhukih', S: 'fgge11u', T: 'v444444', V: 'hhhhha4', X: 'hha4ahh', i: '40c444e', '-': '000v000',
};
/** Raised characters facing +z, centred on the origin. */
export function lettering(text: string, h: number, color: number) {
  const u = h / 7, g: THREE.BufferGeometry[] = [], w = (text.length * 6 - 1) * u;
  [...text].forEach((c, i) => [...(GLYPHS[c] ?? '')].forEach((digit, row) => {
    const bits = parseInt(digit, 32);
    for (let b = 0; b < 5; b++) {
      if (!(bits & (16 >> b))) continue;
      let n = 1; while (b + n < 5 && bits & (16 >> (b + n))) n++;
      g.push(paint(new THREE.PlaneGeometry(u * n * 1.02, u * 1.04).translate(-w / 2 + (i * 6 + b + n / 2) * u, h / 2 - (row + 0.5) * u, 0.002), color)); b += n;
    }
  }));
  return g;
}
/** Russian number plate facing +z. The digits 000 are never issued, so it cannot be anyone's. */
export function numberPlate(letters: string) {
  const [a, b] = letters.split(' ');
  return [box(0.535, 0.127, 0.012, 0, 0, 0, 0x17181a), box(0.52, 0.112, 0.012, 0, 0, 0.003, 0xeceae4), box(0.003, 0.106, 0.002, 0.132, 0, 0.01, 0x17181a),
    ...lettering(a + '000' + b, 0.062, 0x17181a).map((g) => g.translate(-0.062, -0.003, 0.01)), ...lettering('77', 0.042, 0x17181a).map((g) => g.translate(0.195, 0.014, 0.01)),
    box(0.03, 0.006, 0.002, 0.215, -0.03, 0.01, 0xf6f6f6), box(0.03, 0.006, 0.002, 0.215, -0.036, 0.01, 0x2a52a8), box(0.03, 0.006, 0.002, 0.215, -0.042, 0.01, 0xc02a2a)];
}


/** Builds the painted shell. Below `cuts` it is unpainted plastic; `coarse` above 1 saves triangles on cars that stand in numbers. */
export function carKit(sh: Shape, cuts: { front: number; rear: number; sill: number }, coarse = 1) {
  const H = sh.half;
  const at = smooth(sh.stations);
  const ring = (z: number) => section(sh, at(z));
  const known = new Map<number, [number, number][]>();
  /** Half width of the body at a height, or -1 above it. */
  function widthAt(z: number, y: number) {
    let r = known.get(z);
    if (!r) known.set(z, r = profile(sh, at(z)));
    if (y <= r[0][1]) return r[0][0];
    for (let i = 0; i < 10; i++) if (y <= r[i + 1][1]) { const a = r[i], b = r[i + 1]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1); }
    return -1;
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
  function wrap(dir: number, outline: P2[], lift: number) {
    const cell = 0.035, pos: number[] = [], us = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const lay = ([u, y]: P2) => { const { p, n } = around(dir, u, y); return { p: [p[0] + n[0] * lift, y, p[2] + n[2] * lift], n }; };
    for (let i = Math.floor(Math.min(...us) / cell); i * cell < Math.max(...us); i++) {
      const col = clip(clip(outline, 0, i * cell, 1), 0, (i + 1) * cell, -1);
      for (let j = Math.floor(Math.min(...ys) / cell); j * cell < Math.max(...ys) && col.length > 2; j++) {
        const p = clip(clip(col, 1, j * cell, 1), 1, (j + 1) * cell, -1).map(lay);
        for (let k = 1; k + 1 < p.length; k++) push3(pos, p[0].p, p[k].p, p[k + 1].p, p[0].n);
      }
    }
    return solid(pos, 0.6);
  }
  /** A proud moulding with soft edges, swept along `us`. */
  function sweep(us: number[], y0: number, y1: number, d: number, lay: (u: number, y: number) => { p: number[]; n: number[] }) {
    const h = y1 - y0, rows = [[0, -0.01], [0.06, d * 0.72], [0.22, d], [0.78, d], [0.94, d * 0.72], [1, -0.01]], pos: number[] = [];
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
      const pos: number[] = [], R = sh.wheel + ARCH, rows = [[0.002, -0.03], [0.002, d], [w * 0.7, d], [w, -0.002]];
      const ring = Array.from({ length: 25 }, (_, i) => rows.map(([o, l]) => { const t = (i / 24) * Math.PI, z = a + (R + o) * Math.cos(t), y = sh.wheel + (R + o) * Math.sin(t); return [s * (widthAt(z, Math.max(y, at(z)[1] + 0.06)) + l), y, z]; }));
      for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k + 1 < rows.length; k++) { push3(pos, ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], [s, 0, 0]); push3(pos, ring[i][k], ring[i + 1][k + 1], ring[i][k + 1], [s, 0, 0]); }
      g.push(solid(pos, 0.6));
    }
    return g;
  }
  /** Height of the top surface, for lines on the bonnet and the roof. */
  function topAt(x: number, z: number) {
    const r = profile(sh, at(z)), a = Math.abs(x);
    for (let i = 10; i > 4; i--) if (a <= r[i - 1][0] && a >= r[i][0]) return r[i][1] + ((r[i - 1][1] - r[i][1]) * (a - r[i][0])) / (r[i - 1][0] - r[i][0] || 1);
    return r[4][1];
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
  const holes: [Face, P2[]][] = [];
  /** A window: glass on the body and a hole in the metal behind it. */
  const decal = (face: Face, outline: P2[], lift = 0.005, cell = 0.05 * coarse, color = PANE) => { holes.push([face, hull(outline)]); return paint(solid(laid(face, outline, lift, cell), 0.6), color); };
  // ---- painted shell
  const zs = [-H, H];
  for (let z = -H; z < H; z += Math.abs(z) > H - 0.515 ? 0.02 * coarse : 0.07 * coarse) zs.push(z);
  for (const a of sh.axles) {
    const R = sh.wheel + ARCH;
    for (let i = 0; i <= 18; i++) zs.push(a - R * Math.cos((i / 18) * Math.PI));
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
    for (let k = 1; k + 1 < M; k++) shell.push(...(flip ? [...r[0], ...r[k + 1], ...r[k]] : [...r[0], ...r[k], ...r[k + 1]]));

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

  const body: THREE.BufferGeometry[] = [], rims: [Face, number[]][] = [], glass: THREE.BufferGeometry[] = [], trim = [paint(solid(under, 0.6), GAP), paint(solid(plastic, 0.5), BLACK)];
  const put = (face: Face, p: P2[], color: number, lift = 0.005, cell = 0.05 * coarse) => {
    const pos = laid(face, p, lift, cell);
    if (color === GAP && lift === 0.004) rims.push([face, pos]); else trim.push(paint(solid(pos, 0.6), color)); // frames of windows are cut open together with the body
  };
  const plain = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); o.deleteAttribute('color'); return o; };

  /** A side window between two points along the car: flat sill, top edge following the roof. */
  const pane = (z0: number, z1: number, low: number | ((z: number) => number), margin: number): P2[] => {
    const sill = typeof low === 'number' ? () => low : low, zs = Array.from({ length: 13 }, (_, i) => z0 + ((z1 - z0) * i) / 12);
    const top = zs.map((z): P2 => [z, at(z)[4] - 0.05 - margin]).filter(([z, y]) => y > sill(z) + 0.01);
    return [...top, ...top.map(([z]): P2 => [z, sill(z)]).reverse()];
  };
  /** A thin dark line across a side: door gaps. */
  const gap = (side: Face, pts: P2[], w = 0.004, color = GAP, lift = 0.004) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * w, ny = ((b[0] - a[0]) / l) * w;
      put(side, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], color, lift, 0.09 * coarse);
    }
  };
  /** Seats, dashboard, door cards and headlining, seen through the glass. Positions are along the car: windscreen foot, front and rear backrests, tailgate or parcel shelf. */
  function cabin(o: { foot: number; front: number; rear: number; back: number; cloth: number; panel: number; roof: number }) {
    const inner = (z: number) => at(z)[2] * 0.955 - 0.045, belt = (z: number) => at(z)[3], sheet = (a: number[][], n: number[], c: number) => { const p: number[] = []; push3(p, a[0], a[1], a[2], n); push3(p, a[0], a[2], a[3], n); trim.push(paint(solid(p, 0.5), c)); };
    const block = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, tilt = 0, r = 0.05) => trim.push(paint(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, h * 0.45, d * 0.45)).rotateX(tilt).translate(x, y, z), c));
    const eye = Math.min(roof - 0.3, belt(o.foot) + 0.27), my = Math.min(roof - 0.12, at(o.foot - 0.66)[4] - 0.12);
    SEAT.set(sh, { y: eye, foot: o.foot, mirror: [my, o.foot - 0.66] });
    const N = 14, zs = Array.from({ length: N + 1 }, (_, i) => o.foot + ((o.back - o.foot) * i) / N);
    for (let i = 0; i < N; i++) {
      const [a, b] = [zs[i], zs[i + 1]];
      for (const s of [1, -1]) {
        sheet([[s * inner(a), 0.6, a], [s * inner(b), 0.6, b], [s * inner(b), belt(b), b], [s * inner(a), belt(a), a]], [-s, 0, 0], o.panel);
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
    if (o.rear - 0.12 > o.back) sheet([[-inner(o.rear), belt(o.rear) - 0.05, o.rear - 0.1], [inner(o.rear), belt(o.rear) - 0.05, o.rear - 0.1], [inner(o.back), belt(o.back) - 0.05, o.back], [-inner(o.back), belt(o.back) - 0.05, o.back]], [0, 1, 0], 0x1d1f21);
    block(0.24, 0.074, 0.03, 0, my, o.foot - 0.66, BLACK, 0, 0.012); block(0.02, 0.07, 0.02, 0, my + 0.05, o.foot - 0.64, BLACK, 0, 0.005);
  }
  const roof = Math.max(...sh.stations.map((q) => q[4]));
  const done = () => {
    const open = (face: Face | null, pos: number[]) => holes.reduce((p, [f, h]) => (face && f !== face ? p : cut(p, f, h)), pos);
    for (const [f, pos] of rims) trim.push(paint(solid(open(f, pos), 0.6), GAP));
    return { body: merge([solid(open(null, upper), 0.5), ...body.map(plain)]), glass: merge(glass), trim: merge(trim) };
  };
  /** Wiper arms and blades at the foot of the windscreen, the blades lying towards the right side of the car. */
  const wipers = (z: number, w: number) => {
    const g = [[w, 0.03], [-0.03, -w]].flatMap(([a, b]) => [paint(crest([[a, z], [b, z - 0.05]], 0.008, 0.024), BLACK), paint(crest([[a, z + 0.01], [(a + b) / 2, z]], 0.006, 0.032), BLACK)]);
    WIPERS.set(sh, { roots: [w - 0.02, -0.03], z, reach: w - 0.05, topAt, parked: merge(g) });
  };
  /** Notes where the glass of an outer mirror is. */
  const reflects = (x: number, y: number, z: number, w: number, h: number) => MIRRORS.set(sh, [...(MIRRORS.get(sh) ?? []), { x, y, z, w, h }].slice(-2));
  return { reflects, wipers, H, at, widthAt, endAt, around, decal, body, glass, trim, put, plain, pane, gap, wrap, band, strake, strakeFront, lips, crest, topAt, cabin, done };
}
