// Tools for recognisable cars: a body swept from cross-sections, and flat outlines (windows, lamps, trim) projected onto it.
import * as THREE from 'three/webgpu';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, profile, section, smooth, type Shape } from './carbody';
import { merge, paint } from './util';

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
  function endAt(x: number, y: number, dir: number) {
    let a = dir > 0 ? 0 : -1, b = dir * H;
    if (widthAt(b, y) >= Math.abs(x)) return b;
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (widthAt(m, y) >= Math.abs(x)) a = m; else b = m; }
    return a;
  }

  /** Lays a flat outline on the body. End faces take (x, y), sides take (z, y). */
  function decal(face: Face, outline: P2[], lift = 0.005, cell = 0.05 * coarse) {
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
    return solid(pos, 0.6);
  }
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

  const body = [solid(upper, 0.5)], glass: THREE.BufferGeometry[] = [], trim = [paint(solid(under, 0.6), GAP), paint(solid(plastic, 0.5), BLACK)];
  const put = (face: Face, p: P2[], color: number, lift = 0.005, cell = 0.05 * coarse) => trim.push(paint(decal(face, p, lift, cell), color));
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
  const done = () => ({ body: merge(body), glass: merge(glass), trim: merge(trim) });
  return { H, at, widthAt, endAt, decal, body, glass, trim, put, plain, pane, gap, done };
}
