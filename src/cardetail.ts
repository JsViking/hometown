import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, merge, paint } from './util';
import { BLACK, CHROME, RED, lettering, solid } from './carkit';
import type { Shape } from './carbody';
import { XTRAIL, xtrailGeo } from './xtrail';
import { CARAVAN, caravanGeo } from './caravan';
import { CARNIVAL, carnivalGeo } from './carnival';
import { UAZ, uazGeo } from './uaz';
import { HATCH, SEDAN, SUV, VAN, hatchGeo, sedanGeo, suvGeo, vanGeo } from './everyday';
import { E34, JAZZ, PASSAT, SORENTO, e34Geo, jazzGeo, passatGeo, sorentoGeo } from './models';
/** Close-up models; the far version is swept from the same cross-sections. */
export const DETAILED = new Map([[SORENTO, sorentoGeo], [JAZZ, jazzGeo], [PASSAT, passatGeo], [E34, e34Geo], [CARAVAN, caravanGeo], [UAZ, uazGeo], [CARNIVAL, carnivalGeo], [SEDAN, sedanGeo], [HATCH, hatchGeo], [SUV, suvGeo], [VAN, vanGeo]]);
export type Rim = 'plain' | 'split' | 'turbine' | 'star' | 'six' | 'steel';
/** Rims of the real models. */
export const RIMS: Rim[] = ['plain', 'split', 'turbine', 'star', 'six', 'steel'], RIM_OF = new Map<Shape, Rim>([[XTRAIL, 'split'], [E34, 'turbine'], [PASSAT, 'star'], [SORENTO, 'split'], [JAZZ, 'steel'], [CARAVAN, 'six'], [UAZ, 'steel'], [CARNIVAL, 'split'], [SUV, 'split'], [VAN, 'steel']]);
/** Unit-radius wheel, axle along x: tyre with grooves, dished rim, brake disc and the spokes of the model. */
export function rimGeo(kind: Rim) {
  const lathe = (p: [number, number][], c: number, seg = 40) => paint(new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(Math.PI / 2), c);
  const SILVER = 0xb4b9bd, DARK = 0x1b1c1e, g: THREE.BufferGeometry[] = [];
  const half: [number, number][] = [[0.63, 0.29], [0.7, 0.325], [0.76, 0.318], [0.775, 0.332], [0.88, 0.335], [0.955, 0.3], [0.99, 0.24], [1, 0.19], [0.972, 0.185], [0.972, 0.155], [1, 0.15], [1, 0.05], [0.972, 0.045], [0.972, 0.015], [1, 0.01]];
  g.push(lathe([...half, ...half.map(([r, x]): [number, number] => [r, -x]).reverse()], 0x151516));
  g.push(lathe([[0.655, -0.31], [0.625, -0.318], [0.6, -0.27], [0.585, -0.1], [0.585, 0.1], [0.6, 0.27], [0.625, 0.318], [0.655, 0.31]], SILVER));
  /** One spoke as a tapered bar from the hub to the rim, turned by `a` and leaning by `lean`. */
  const bar = (s: number, a: number, w0: number, w1: number, lean = 0, r0 = 0.1, r1 = 0.6, c = SILVER) => {
    const b = new THREE.BoxGeometry(0.075, r1 - r0, 1), p = b.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / (r1 - r0) + 0.5, r = r0 + t * (r1 - r0); p.setXYZ(i, p.getX(i) + s * (0.2 + 0.045 * Math.sin(t * Math.PI * 0.6)), r, p.getZ(i) * (w0 + (w1 - w0) * t) + lean * t); }
    b.computeVertexNormals();
    g.push(paint(b.rotateX(a), c));
  };
  for (const s of [-1, 1]) {
    if (kind === 'steel') { // pressed steel: dished, with a ring of cooling slots and a black cap
      g.push(lathe([[0, s * 0.2], [0.13, s * 0.2], [0.17, s * 0.15], [0.33, s * 0.15], [0.4, s * 0.21], [0.52, s * 0.2], [0.585, s * 0.13]], SILVER));
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.push(cyl(0.036, 0.036, 0.012, 0, 0, 0, DARK, 10).scale(1, 1, 1.35).rotateZ(Math.PI / 2).translate(s * 0.207, 0.468, 0).rotateX(a)); }
      for (let i = 0; i < 4; i++) { const a = ((i + 0.5) * Math.PI) / 2; g.push(cyl(0.03, 0.03, 0.04, 0, 0, 0, 0x7f8487, 6).rotateZ(Math.PI / 2).translate(s * 0.165, Math.cos(a) * 0.25, Math.sin(a) * 0.25)); }
      g.push(cyl(0.11, 0.12, 0.05, 0, 0, 0, 0x2b3034, 16).rotateZ(-s * Math.PI / 2).translate(s * 0.215, 0, 0));
      continue;
    }
    g.push(lathe([[0, s * 0.05], [0.45, s * 0.05], [0.45, s * 0.02]], 0x7f8487), box(0.09, 0.2, 0.16, s * 0.06, 0.38, 0, 0x4a4e52).rotateX(1.9)); // disc and caliper
    const n = kind === 'turbine' ? 20 : kind === 'six' ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      if (kind === 'turbine') bar(s, a, 0.028, 0.036, 0.09 * s, 0.17, 0.61, 0xa9aeb2);
      else if (kind === 'star') bar(s, a, 0.21, 0.13);
      else if (kind === 'six') bar(s, a, 0.22, 0.09);
      else if (kind === 'split') for (const o of [-1, 1]) bar(s, a, 0.075, 0.055, o * 0.085, 0.12);
      else for (const o of [-0.13, 0.13]) bar(s, a + o, 0.085, 0.075);
    }
    const hub = kind === 'turbine' ? 0.19 : 0.15;
    g.push(cyl(hub, hub * 0.92, 0.06, 0, 0, 0, SILVER, 20).rotateZ(-s * Math.PI / 2).translate(s * 0.235, 0, 0), cyl(0.085, 0.08, 0.02, 0, 0, 0, kind === 'turbine' ? 0x1f6fb5 : 0x2b3034, 16).rotateZ(-s * Math.PI / 2).translate(s * 0.272, 0, 0));
    for (let i = 0; i < 5; i++) { const a = ((i + 0.5) * Math.PI * 2) / 5; g.push(cyl(0.016, 0.016, 0.03, 0, 0, 0, DARK, 6).rotateZ(Math.PI / 2).translate(s * 0.255, Math.cos(a) * 0.118, Math.sin(a) * 0.118)); }
  }
  return merge(g);
}
/** The same wheel seen from close by: tread blocks, ribbed sidewalls, spokes with slanted edges, a slotted disc, nuts and a valve. */
export function fineRim(kind: Rim) {
  const lathe = (p: [number, number][], c: number, seg = 80) => paint(new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(Math.PI / 2), c);
  const SILVER = 0xb4b9bd, SHADE = 0x7f8487, DARK = 0x1b1c1e, RUBBER = 0x151516, g: THREE.BufferGeometry[] = [];
  const half: [number, number][] = [[0.625, 0.285], [0.645, 0.305], [0.665, 0.312], [0.69, 0.322], [0.7, 0.33], [0.71, 0.324], [0.745, 0.328], [0.755, 0.336], [0.765, 0.33], [0.82, 0.338], [0.87, 0.337], [0.88, 0.341], [0.89, 0.335], [0.925, 0.322], [0.95, 0.305], [0.962, 0.285], [0.968, 0.25], [0.968, 0]];
  g.push(lathe([...half, ...half.slice(0, -1).map(([r, x]): [number, number] => [r, -x]).reverse()], RUBBER));
  const tread: number[] = [], N = 70;
  // five rows of blocks; those at the shoulders reach down the side
  for (const [x, w, skew, shift] of [[-0.236, 0.092, 0.012, 0], [-0.122, 0.098, 0.03, 0.4], [0, 0.104, 0.022, 0.1], [0.122, 0.098, -0.03, 0.4], [0.236, 0.092, -0.012, 0]]) for (let i = 0; i < N; i++) {
    const a = ((i + shift) * Math.PI * 2) / N, d = ((Math.PI * 2) / N) * 0.39, corner = (sx: number, sa: number, r: number, k = 1) => { const q = a + sa * d * k + sx * skew, X = x + sx * (w / 2) * k; return [X, r * Math.cos(q), r * Math.sin(q)]; };
    const lo = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => corner(p, q, Math.abs(x + p * w / 2) > 0.26 ? 0.95 : 0.966, 1.05)), hi = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => corner(p, q, Math.abs(x + p * w / 2) > 0.26 ? 0.988 : 1, 0.95));
    tread.push(...hi[0], ...hi[2], ...hi[1], ...hi[0], ...hi[3], ...hi[2]);
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; tread.push(...lo[e], ...hi[f], ...lo[f], ...lo[e], ...hi[e], ...hi[f]); }
  }
  g.push(paint(solid(tread, 0.4), RUBBER));
  for (const s of [-1, 1]) for (const turn of [0, Math.PI]) [...'SPORT'].forEach((c, i) => { for (const q of lettering(c, 0.062, 0x212123)) g.push(q.translate(0, 0.79, 0.339).rotateZ((2 - i) * 0.075 + turn).rotateY((s * Math.PI) / 2)); });
  g.push(lathe([[0.655, -0.3], [0.65, -0.316], [0.638, -0.322], [0.622, -0.316], [0.612, -0.285], [0.6, -0.27], [0.588, -0.2], [0.578, -0.1], [0.578, 0.1], [0.588, 0.2], [0.6, 0.27], [0.612, 0.285], [0.622, 0.316], [0.638, 0.322], [0.65, 0.316], [0.655, 0.3]], SILVER));
  /** One spoke: a curved bar with slanted edges that widens into the hub and the rim. */
  const spoke = (s: number, a: number, w0: number, w1: number, lean = 0, r0 = 0.1, r1 = 0.6, c = SILVER) => {
    const M = 12, pos: number[] = [], ring = Array.from({ length: M + 1 }, (_, i) => {
      const t = i / M, r = r0 + t * (r1 - r0), w = ((w0 + (w1 - w0) * t) / 2) * (1 + 0.5 * (1 - t) ** 7 + 0.7 * t ** 9), z = lean * t, x = 0.2 + 0.05 * Math.sin(t * Math.PI * 0.62);
      return [[-1, -0.05], [-1, 0.016], [-0.72, 0.036], [-0.3, 0.03], [0.3, 0.03], [0.72, 0.036], [1, 0.016], [1, -0.05]].map(([k, d]) => [s * (x + d), r, z + k * w]);
    });
    for (let i = 0; i < M; i++) for (let k = 0; k < 7; k++) { const p = ring[i][k], q = ring[i + 1][k], u = ring[i + 1][k + 1], v = ring[i][k + 1]; if (s > 0) pos.push(...p, ...u, ...q, ...p, ...v, ...u); else pos.push(...p, ...q, ...u, ...p, ...u, ...v); }
    g.push(paint(solid(pos, 0.45).rotateX(a), c));
  };
  const nut = (s: number, a: number, r: number, x: number, c: number) => { const y = Math.cos(a) * r, z = Math.sin(a) * r, put = (r0: number, r1: number, h: number, at: number, k: number, seg: number) => g.push(cyl(r0, r1, h, 0, 0, 0, k, seg).rotateZ(-s * Math.PI / 2).translate(s * (x + at), y, z)); put(0.027, 0.027, 0.004, 0, DARK, 18); put(0.02, 0.02, 0.026, 0.012, c, 6); put(0.018, 0.01, 0.009, 0.029, c, 12); };
  for (const s of [-1, 1]) {
    const cap = (r: number, x: number, c: number, mark: number) => { g.push(lathe([[r, s * (x - 0.03)], [r, s * (x + 0.004)], [r * 0.93, s * (x + 0.013)], [r * 0.8, s * (x + 0.012)], [r * 0.76, s * (x + 0.006)], [0.0005, s * (x + 0.008)]], c, 36), lathe([[r * 0.5, s * (x + 0.007)], [r * 0.46, s * (x + 0.013)], [r * 0.36, s * (x + 0.013)], [r * 0.33, s * (x + 0.007)]], mark, 28)); };
    g.push(cyl(0.011, 0.009, 0.07, 0, 0, 0, 0x101011, 10).rotateZ(-s * Math.PI / 2).translate(s * 0.25, 0.556, 0).rotateX(2.2), cyl(0.013, 0.013, 0.018, 0, 0, 0, CHROME, 10).rotateZ(-s * Math.PI / 2).translate(s * 0.288, 0.556, 0).rotateX(2.2));
    if (kind === 'steel') { // pressed steel: dished, with a ring of deep cooling slots and a cap
      g.push(lathe([[0.0005, s * 0.185], [0.13, s * 0.185], [0.15, s * 0.178], [0.175, s * 0.15], [0.2, s * 0.144], [0.32, s * 0.144], [0.345, s * 0.152], [0.4, s * 0.206], [0.43, s * 0.212], [0.51, s * 0.206], [0.54, s * 0.19], [0.585, s * 0.13]], SILVER));
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; for (const [r, d, c] of [[0.043, 0.006, SHADE], [0.034, 0.009, 0x0b0b0c]] as const) g.push(cyl(r, r, 0.01, 0, 0, 0, c, 20).scale(1, 1, 1.4).rotateZ(Math.PI / 2).translate(s * (0.204 + d), 0.468, 0).rotateX(a)); }
      for (let i = 0; i < 5; i++) nut(s, ((i + 0.5) * Math.PI * 2) / 5, 0.255, 0.146, SHADE);
      cap(0.115, 0.205, 0x2b3034, SHADE); continue;
    }
    // brake disc with drilled rings behind the spokes, calliper with its bolts
    g.push(lathe([[0.17, s * 0.075], [0.2, s * 0.058], [0.24, s * 0.056], [0.455, s * 0.056], [0.46, s * 0.05], [0.46, s * 0.02]], SHADE), lathe([[0.0005, s * 0.1], [0.15, s * 0.1], [0.17, s * 0.075]], 0x4a4e52, 40));
    for (let i = 0; i < 36; i++) { const a = (i * Math.PI) / 18; g.push(cyl(0.0085, 0.0085, 0.004, 0, 0, 0, DARK, 8).rotateZ(Math.PI / 2).translate(s * 0.057, [0.29, 0.345, 0.4][i % 3], 0).rotateX(a)); }
    g.push(paint(new RoundedBoxGeometry(0.1, 0.17, 0.3, 3, 0.03).translate(s * 0.07, 0.4, 0).rotateX(1.9), 0x4a4e52)); for (const z of [-0.08, 0.08]) g.push(cyl(0.018, 0.018, 0.02, 0, 0, 0, CHROME, 8).rotateZ(Math.PI / 2).translate(s * 0.125, 0.4, z).rotateX(1.9));
    const n = kind === 'turbine' ? 20 : kind === 'six' ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      if (kind === 'turbine') spoke(s, a, 0.03, 0.038, 0.09 * s, 0.17, 0.6, 0xa9aeb2);
      else if (kind === 'star') spoke(s, a, 0.2, 0.12);
      else if (kind === 'six') spoke(s, a, 0.2, 0.085);
      else if (kind === 'split') for (const o of [-1, 1]) spoke(s, a, 0.072, 0.052, o * 0.085, 0.12);
      else for (const o of [-0.13, 0.13]) spoke(s, a + o, 0.08, 0.07);
    }
    const hub = kind === 'turbine' ? 0.2 : 0.165;
    g.push(lathe([[hub * 1.02, s * 0.17], [hub, s * 0.243], [hub * 0.94, s * 0.254], [hub * 0.6, s * 0.252], [0.07, s * 0.246]], SILVER, 48));
    for (let i = 0; i < 5; i++) nut(s, ((i + 0.5) * Math.PI * 2) / 5, kind === 'turbine' ? 0.145 : 0.122, 0.25, SHADE);
    cap(0.082, 0.262, kind === 'turbine' ? 0x1f6fb5 : 0x2b3034, 0xb4b9bd);
  }
  return merge(g.map((q) => { q.deleteAttribute('uv'); return q; }));
}
/** Surface of trim parts by their colour: roughness and metalness for every vertex, so one material draws rubber, plastic, lenses and chrome. */
const FINISH = new Map<number, [number, number]>([
  ...[CHROME, 0xd5dbdf, 0xe6edf1, 0xe3eaef, 0x9fb2bf, 0xdfe6ea].map((c): [number, [number, number]] => [c, [0.14, 0.85]]), [0xb4b9bd, [0.3, 0.6]], [0xa9aeb2, [0.3, 0.6]], [0x7f8487, [0.35, 0.7]],
  ...[RED, 0xd98420, 0xb7c1c8, 0x59636b, 0xf0d8d4, 0xe9dcd8, 0x7a0a0e].map((c): [number, [number, number]] => [c, [0.12, 0]]), [BLACK, [0.5, 0]], [0x151516, [0.88, 0]]]);
export function finish(g: THREE.BufferGeometry) {
  const c = g.attributes.color, out = new Float32Array(c.count * 2), col = new THREE.Color();
  for (let i = 0; i < c.count; i++) out.set(FINISH.get(col.fromBufferAttribute(c, i).getHex()) ?? [0.5, 0], i * 2);
  g.setAttribute('finish', new THREE.BufferAttribute(out, 2));
  return g;
}
/** Joins vertices that are the same in every respect: a quarter of the memory, and the graphics card works on each only once. */
export function weld(g: THREE.BufferGeometry) {
  const names = Object.keys(g.attributes), src = names.map((n) => g.attributes[n].array as Float32Array), sizes = names.map((n) => g.attributes[n].itemSize), bits = src.map((a) => new Uint32Array(a.buffer, a.byteOffset, a.length));
  const n = g.attributes.position.count, size = 2 ** Math.ceil(Math.log2(n * 1.6)), table = new Int32Array(size).fill(-1), first = new Uint32Array(n), index = new Uint32Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    for (let a = 0; a < bits.length; a++) for (let c = 0; c < sizes[a]; c++) h = Math.imul(h ^ bits[a][i * sizes[a] + c], 16777619) ^ (h >>> 15);
    let slot = (h >>> 0) & (size - 1);
    for (;;) {
      const k = table[slot];
      if (k < 0) { table[slot] = kept; first[kept] = i; index[i] = kept++; break; }
      const o = first[k];
      if (bits.every((b, a) => { for (let c = 0; c < sizes[a]; c++) if (b[o * sizes[a] + c] !== b[i * sizes[a] + c]) return false; return true; })) { index[i] = k; break; }
      slot = (slot + 1) & (size - 1);
    }
  }
  const out = new THREE.BufferGeometry();
  names.forEach((name, a) => { const to = new Float32Array(kept * sizes[a]); for (let k = 0; k < kept; k++) for (let c = 0; c < sizes[a]; c++) to[k * sizes[a] + c] = src[a][first[k] * sizes[a] + c]; out.setAttribute(name, new THREE.BufferAttribute(to, sizes[a])); });
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}
