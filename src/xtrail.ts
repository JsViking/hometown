// Nissan X-Trail T31, the player's car. Body from the published dimensions (4630 x 1785 x 1685 mm, wheelbase 2630,
// overhangs 950 and 1050, clearance 200). Windows, lamps and trim are outlines projected onto that body.
import * as THREE from 'three/webgpu';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ARCH, section, smooth, type Shape } from './carbody';
import { box, cyl, merge, paint } from './util';

const H = 2.315;
export const XTRAIL: Shape = {
  name: 'Nissan X-Trail', half: H, hw: 0.8925, wheel: 0.352, axles: [-1.265, 1.365], glassFrom: -1.8, glassTo: 0.7, pillars: [-1.05, -0.26],
  stations: [
    [-H, 0.36, 0.7, 0.58, 0.62, 0.62], [-2.28, 0.28, 0.81, 0.68, 0.73, 0.72], [-2.2, 0.25, 0.86, 1.0, 1.05, 0.78], [-1.95, 0.24, 0.885, 1.15, 1.6, 0.65],
    [-1.2, 0.22, 0.8925, 1.13, 1.655, 0.65], [-0.3, 0.21, 0.8925, 1.11, 1.66, 0.65], [0.36, 0.21, 0.8925, 1.1, 1.6, 0.63], [0.9, 0.21, 0.8925, 1.12, 1.215, 0.79],
    [1.5, 0.22, 0.8925, 1.105, 1.185, 0.8], [1.96, 0.23, 0.886, 1.055, 1.125, 0.795], [2.1, 0.24, 0.865, 0.985, 1.045, 0.77], [2.19, 0.25, 0.835, 0.84, 0.89, 0.74],
    [2.265, 0.28, 0.79, 0.68, 0.73, 0.69], [H, 0.36, 0.7, 0.58, 0.62, 0.62]],
};

type P2 = [number, number];
type Face = 'front' | 'rear' | 'left' | 'right';
const at = smooth(XTRAIL.stations);
const ring = (z: number) => section(XTRAIL, at(z));
/** Half width of the body at a height, or -1 above it. */
function widthAt(z: number, y: number) {
  const r = ring(z);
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

function clip(p: P2[], k: 0 | 1, v: number, keep: number) {
  const out: P2[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], da = (a[k] - v) * keep, db = (b[k] - v) * keep;
    if (da >= 0) out.push(a);
    if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
/** Lays a flat outline on the body. End faces take (x, y), sides take (z, y). */
function decal(face: Face, outline: P2[], lift = 0.005, cell = 0.05) {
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
function solid(pos: number[], crease: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return toCreasedNormals(mergeVertices(g, 1e-4), crease);
}
/** Rounds the corners of an outline. */
function round(p: P2[], r: number): P2[] {
  return p.flatMap((c, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    const to = (q: P2): P2 => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]), t = Math.min(0.45, r / l); return [c[0] + (q[0] - c[0]) * t, c[1] + (q[1] - c[1]) * t]; };
    const s = to(a), e = to(b);
    return [0, 0.25, 0.5, 0.75, 1].map((t): P2 => [0, 1].map((k) => (1 - t) ** 2 * s[k] + 2 * t * (1 - t) * c[k] + t * t * e[k]) as P2);
  });
}
const mirror = (p: P2[]) => p.map(([x, y]): P2 => [-x, y]);
const rect = (x: number, y: number, w: number, h: number): P2[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const disc = (x: number, y: number, r: number): P2[] => Array.from({ length: 20 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 10), y + r * Math.sin((i * Math.PI) / 10)]);

const BLACK = 0x141517, GAP = 0x0b0b0c, CHROME = 0xc6cbcf, RED = 0xb00c12;

export function xtrailGeo() {
  // ---- painted shell
  const zs = [-H, H];
  for (let z = -H; z < H; z += Math.abs(z) > 1.8 ? 0.02 : 0.07) zs.push(z);
  for (const a of XTRAIL.axles) {
    const R = XTRAIL.wheel + ARCH;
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
  const upper: number[] = [], plastic: number[] = [], [ra, fa] = XTRAIL.axles, R = XTRAIL.wheel + ARCH;
  for (let i = 0; i < shell.length; i += 9) {
    const t = [0, 3, 6].map((k) => shell.slice(i + k, i + k + 3)), z = (t[0][2] + t[1][2] + t[2][2]) / 3;
    const cut = z > fa + R ? 0.41 : z < ra - R ? 0.55 : z > ra + R && z < fa - R ? 0.36 : 0;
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
  const put = (face: Face, p: P2[], color: number, lift = 0.005, cell = 0.05) => trim.push(paint(decal(face, p, lift, cell), color));
  const plain = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); o.deleteAttribute('color'); return o; };

  // ---- screens
  put('front', round([[-0.73, 1.225], [0.73, 1.225], [0.585, 1.575], [-0.585, 1.575]], 0.05), GAP, 0.004);
  glass.push(decal('front', round([[-0.7, 1.245], [0.7, 1.245], [0.565, 1.56], [-0.565, 1.56]], 0.05), 0.009));
  glass.push(decal('rear', round([[-0.6, 1.12], [0.6, 1.12], [0.53, 1.56], [-0.53, 1.56]], 0.05), 0.008));
  put('rear', [[-0.02, 1.135], [0.02, 1.135], [0.33, 1.2], [0.33, 1.212]], GAP, 0.018);

  // ---- both sides
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, round([[0.8, 1.105], [0.26, 1.57], [-0.3, 1.598], [-1.5, 1.575], [-1.64, 1.53], [-1.87, 1.17], [-1.8, 1.145]], 0.03), GAP, 0.004);
    for (const w of [
      [[0.71, 1.125], [0.22, 1.548], [-0.2, 1.575], [-0.21, 1.125]],
      [[-0.31, 1.125], [-0.3, 1.578], [-0.99, 1.565], [-1.01, 1.14]],
      [[-1.09, 1.145], [-1.07, 1.562], [-1.48, 1.548], [-1.6, 1.51], [-1.8, 1.185], [-1.76, 1.165]]] as P2[][]) glass.push(decal(side, round(w, 0.035), 0.009));
    // door gaps and the pressed line along the doors
    const gap = (pts: P2[]) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * 0.004, ny = ((b[0] - a[0]) / l) * 0.004; put(side, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], GAP, 0.004, 0.09); } };
    gap([[0.8, 1.1], [0.86, 0.95], [0.86, 0.37]]); gap([[-0.255, 1.12], [-0.27, 0.37]]); gap([[-1.05, 1.14], [-1.07, 0.92], [-0.86, 0.62], [-0.8, 0.38]]);
    gap([[0.84, 0.6], [-0.26, 0.61]]); gap([[-0.28, 0.61], [-0.84, 0.62]]);
    // handles, mirror and side repeater
    for (const [z, y] of [[-0.12, 0.965], [-0.9, 0.985]]) { const x = widthAt(z, y); put(side, round(rect(z, y, 0.2, 0.05), 0.02), GAP, 0.004); body.push(plain(new THREE.CapsuleGeometry(0.014, 0.15, 3, 8).rotateX(Math.PI / 2).translate(s * (x + 0.024), y, z))); }
    const cap = new RoundedBoxGeometry(0.23, 0.155, 0.12, 4, 0.045).translate(s * 1.0, 1.19, 0.62);
    body.push(plain(cap)); trim.push(box(0.185, 0.115, 0.008, s * 1.0, 1.19, 0.559, 0x9fb2bf), box(0.12, 0.05, 0.06, s * 0.88, 1.13, 0.64, BLACK));
    // roof rail on three feet
    const rail = [-1.75, -1.2, -0.5, 0.05].map((z) => new THREE.Vector3(s * 0.6, at(z)[4] + 0.05, z));
    rail.unshift(new THREE.Vector3(s * 0.6, at(-1.9)[4] + 0.0, -1.92)); rail.push(new THREE.Vector3(s * 0.59, at(0.28)[4], 0.3));
    trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 40, 0.026, 8), CHROME));
    for (const z of [-1.7, -0.75, 0.05]) trim.push(box(0.045, 0.06, 0.2, s * 0.6, at(z)[4] + 0.015, z, CHROME));

    // ---- lamps
    put('front', m(round([[0.46, 0.845], [0.72, 0.815], [0.835, 0.87], [0.862, 1.005], [0.74, 1.03], [0.49, 0.99]], 0.03)), 0xb7c1c8, 0.005, 0.03);
    put('front', m(round([[0.475, 0.86], [0.715, 0.832], [0.79, 0.875], [0.8, 0.985], [0.73, 1.01], [0.5, 0.975]], 0.03)), 0x87929a, 0.008, 0.03);
    put('front', m(disc(0.7, 0.915, 0.07)), 0x2b3136, 0.011, 0.03); put('front', m(disc(0.7, 0.915, 0.056)), 0xe3eaef, 0.014, 0.03);
    put('front', m(disc(0.56, 0.918, 0.054)), CHROME, 0.011, 0.03); put('front', m(disc(0.56, 0.918, 0.024)), 0xf2f6f8, 0.014, 0.03);
    put('front', m(round([[0.785, 0.91], [0.828, 0.92], [0.832, 0.965], [0.785, 0.97]], 0.01)), 0xd98420, 0.009, 0.03);
    put('front', m(disc(0.62, 0.575, 0.078)), BLACK, 0.006, 0.03); put('front', m(disc(0.62, 0.575, 0.052)), CHROME, 0.01, 0.03); put('front', m(disc(0.62, 0.575, 0.04)), 0xf2ead2, 0.013, 0.03);
    // tall tail lamp: one half on the pillar, the other on the tailgate side, meeting along the body corner
    const corner = Array.from({ length: 12 }, (_, i) => { const st = at(-2.195 + (i / 11) * 0.215); return { z: st[0], x: st[5], y: st[4] - 0.052 }; });
    const foot = corner[0].y;
    put(side, [...corner.map((c): P2 => [c.z, c.y]), [-1.965, 1.54], [-1.965, 1.3], [-1.99, 1.12], [-2.02, foot]], RED, 0.006, 0.03);
    put('rear', m([[0.64, foot], ...corner.map((c): P2 => [c.x - 0.002, c.y]), [0.6, 1.53], [0.615, 1.3], [0.62, 1.12]]), RED, 0.006, 0.03);
    trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corner.map((c) => new THREE.Vector3(s * c.x, c.y, c.z))), 24, 0.014, 8), RED), paint(new THREE.SphereGeometry(1, 14, 10).scale(0.026, 0.03, 0.045).translate(s * (corner[0].x + 0.004), foot + 0.022, corner[0].z + 0.03), RED));
    put('rear', m([[0.67, 1.1], [0.72, 1.1], [0.7, 1.24], [0.645, 1.24]]), 0xf0d8d4, 0.01, 0.03);
    put('rear', m(disc(0.63, 0.5, 0.045)), RED, 0.012, 0.03);
    trim.push(cyl(0.028, 0.028, 0.12, 0, 0, 0, 0x8b8f92).rotateX(Math.PI / 2).translate(-0.5, 0.29, -H + 0.09));
  }

  // ---- nose
  put('front', round([[-0.42, 0.86], [0.42, 0.86], [0.445, 1.0], [-0.445, 1.0]], 0.03), CHROME, 0.006, 0.03);
  for (const s of [1, -1]) put('front', [[0.175, 0.88], [0.395, 0.88], [0.415, 0.98], [0.225, 0.98]].map(([x, y]): P2 => [x * s, y]), BLACK, 0.011, 0.03);
  put('front', [[-0.095, 0.88], [0.095, 0.88], [0.15, 0.98], [-0.15, 0.98]], BLACK, 0.011, 0.03);
  put('front', disc(0, 0.93, 0.058), CHROME, 0.02, 0.03); put('front', disc(0, 0.93, 0.044), 0x33383d, 0.023, 0.03); put('front', rect(0, 0.93, 0.15, 0.022), CHROME, 0.026, 0.03);
  put('front', round(rect(0, 0.79, 0.76, 0.045), 0.02), BLACK, 0.006, 0.03);
  put('front', round([[-0.4, 0.44], [0.4, 0.44], [0.47, 0.6], [-0.47, 0.6]], 0.03), BLACK, 0.006, 0.03);
  for (const y of [0.47, 0.51]) put('front', rect(0, y, 0.76, 0.01), 0x53585d, 0.01, 0.05);
  trim.push(box(0.53, 0.12, 0.014, 0, 0.635, H + 0.012, 0xeceae4), box(0.5, 0.004, 0.016, 0, 0.69, H + 0.012, GAP), box(0.5, 0.004, 0.016, 0, 0.58, H + 0.012, GAP));
  // bonnet gap
  put('front', [[-0.74, 1.045], [0.74, 1.045], [0.74, 1.052], [-0.74, 1.052]], GAP, 0.003, 0.03);
  trim.push(cyl(0.004, 0.002, 0.3, 0, 0, 0, GAP, 5).rotateX(-0.6).translate(0, at(0.2)[4] + 0.13, 0.12));

  // ---- tail
  for (const s of [1, -1]) put('rear', rect(s * 0.17, 0.42, 0.12, 0.03), s > 0 ? 0xdadfe2 : RED, 0.012, 0.03);
  put('rear', round(rect(0, 0.965, 0.66, 0.05), 0.015), CHROME, 0.022, 0.03);
  put('rear', rect(0, 0.87, 0.53, 0.115), 0xeceae4, 0.016, 0.05);
  put('rear', disc(0, 1.04, 0.042), CHROME, 0.012, 0.02); put('rear', disc(0, 1.04, 0.031), 0x6b7175, 0.015, 0.02); put('rear', rect(0, 1.04, 0.105, 0.014), CHROME, 0.018, 0.03);
  put('rear', [[-0.8, 0.7], [0.8, 0.7], [0.8, 0.708], [-0.8, 0.708]], GAP, 0.004, 0.03);
  trim.push(box(1.0, 0.026, 0.16, 0, at(-1.95)[4] + 0.012, -1.99, 0x8d9296), box(0.3, 0.014, 0.012, 0, at(-1.95)[4] + 0.01, -2.068, RED));
  // inner structure hides daylight between the wheel arches
  trim.push(box(1.2, 0.46, H * 2 - 0.5, 0, 0.48, 0, GAP));
  return { body: merge(body), glass: merge(glass), trim: merge(trim) };
}
