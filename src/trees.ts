// Shapes of trees: a trunk that tapers and leans a little, boughs that bend, twigs on them, and sprays of leaves on the twigs.
import * as THREE from 'three/webgpu';
import { rng } from './map';

export type LeafKind = 'broad' | 'birch' | 'spruce' | 'pine' | 'maple' | 'willow' | 'rowan' | 'shrub' | 'lilac' | 'spiraea' | 'ninebark' | 'thuja';
export interface Tree { wood: THREE.BufferGeometry; simple: THREE.BufferGeometry; /** For the trees next to the player: many small bent sprays. */ close?: THREE.BufferGeometry; near: THREE.BufferGeometry; far: THREE.BufferGeometry; tiny: THREE.BufferGeometry }
/** Where leaves grow: a point on a twig, the way the twig goes, the middle of its tuft. */
interface Site { p: THREE.Vector3; d: THREE.Vector3; c: THREE.Vector3 }
type Rand = () => number;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

/** `open`: a few large leaves with clear gaps, for the trees next to the player. */
/** One spray of leaves with its twigs, growing from the middle of the lower edge. The colour runs on under the clear parts, so leaves get no dark rims from afar. `userData.tilt` holds which way each leaf is turned (red, green) and how smooth it is (blue). */
export function leafTexture(kind: LeafKind, open = false) {
  const N = 512, r = rng(kind.length * 31 + 2), r2 = rng(kind.length * 57 + 5), sheet = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true })!; };
  const color = sheet(), mask = sheet(), tilt = sheet();
  tilt.fillStyle = 'rgb(128,128,0)'; tilt.fillRect(0, 0, N, N);
  color.fillStyle = 'rgb(176,192,150)'; color.fillRect(0, 0, N, N);
  mask.fillStyle = '#000'; mask.fillRect(0, 0, N, N);
  const both = (f: (g: CanvasRenderingContext2D, solid: boolean) => void) => { f(color, false); f(mask, true); };
  const twig = (x0: number, y0: number, x1: number, y1: number, w: number) => both((g, solid) => { g.strokeStyle = solid ? '#fff' : 'rgb(104,92,68)'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); });
  // rowan brings its own green, so that its berries can be red
  const G3 = kind === 'rowan' ? [0.44, 0.6, 0.27] : kind === 'spiraea' ? [0.4, 0.58, 0.25] : [1, 1, 1], LOBES = [[0, 0.09], [0.1, 0.52], [0.24, 0.3], [0.42, 0.62], [0.52, 0.3], [0.7, 0.34], [0.74, 0.17], [1, 0]];
  if (kind === 'rowan') { color.fillStyle = 'rgb(77,115,40)'; color.fillRect(0, 0, N, N); }
  if (kind === 'spiraea') { color.fillStyle = 'rgb(74,112,40)'; color.fillRect(0, 0, N, N); }
  /** A pointed leaf: two halves in slightly different light and a pale rib. */
  const leaf = (x: number, y: number, a: number, len: number, wide: number) => {
    const v = 0.68 + r() * 0.32, warm = r() * 0.16, tone = (k: number) => `rgb(${(v * k * (226 + warm * 130) * G3[0]) | 0},${Math.min(255, v * k * 250 * G3[1]) | 0},${(v * k * (200 - warm * 300) * G3[2]) | 0})`;
    both((g, solid) => {
      g.save(); g.translate(x, y); g.rotate(a);
      for (const s of [1, -1]) {
        g.fillStyle = solid ? '#fff' : tone(s > 0 ? 1 : 0.86);
        g.beginPath(); g.moveTo(0, 0); if (kind === 'maple' || kind === 'ninebark') for (const [a, b] of LOBES) g.lineTo(a * len, s * b * wide); else if (kind === 'lilac') g.bezierCurveTo(-len * 0.1, s * wide * 0.85, len * 0.5, s * wide * 0.6, len, 0); else g.bezierCurveTo(len * 0.12, s * wide * 0.75, len * 0.55, s * wide * 0.62, len, 0); g.lineTo(0, 0); g.fill();
      }
      if (!solid) { g.strokeStyle = tone(1.12); g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke(); }
      g.restore();
    });
    // every leaf hangs its own way and is folded a little along the rib
    const tx = (r2() - 0.5) * 1.5, tz = (r2() - 0.5) * 1.5, fx = -Math.sin(a) * 0.3, fz = Math.cos(a) * 0.3, g = tilt, code = (v: number) => Math.round(128 + 127 * Math.max(-1, Math.min(1, v)));
    g.save(); g.translate(x, y); g.rotate(a);
    for (const s of [1, -1]) { g.fillStyle = `rgb(${code(tx + s * fx)},${code(tz + s * fz)},${120 + r2() * 135 | 0})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.05, s * wide * 0.95, len * 0.6, s * wide * 0.85, len * 1.04, 0); g.lineTo(0, 0); g.fill(); }
    g.restore();
  };
  const needles = (x0: number, y0: number, x1: number, y1: number, len: number, step: number, lean: number) => {
    const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    for (let t = 0; t < L; t += step) for (const s of [1, -1]) {
      const x = x0 + ((x1 - x0) * t) / L, y = y0 + ((y1 - y0) * t) / L, q = a + s * (lean + (r() - 0.5) * 0.5), l = len * (0.75 + r() * 0.45) * (t > L - len ? 0.8 : 1), v = 0.6 + r() * 0.4;
      both((g, solid) => { g.strokeStyle = solid ? '#fff' : `rgb(${(v * 225) | 0},${(v * 250) | 0},${(v * 205) | 0})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); g.stroke(); });
    }
  };
  const M = N / 2;
  if (kind === 'spruce') {
    // a flat frond: side shoots on both sides, shorter towards the tip
    twig(M, 0, M, N * 0.94, 7);
    for (let i = 0; i < 15; i++) for (const s of [1, -1]) {
      const y = 14 + i * 31 + r() * 10, l = 225 * (1 - i / 17) * (0.8 + r() * 0.25) * (i < 2 ? 0.75 : 1), a = 0.75 + r() * 0.2, x1 = M + s * Math.sin(a) * l, y1 = Math.min(N - 14, y + Math.cos(a) * l);
      twig(M, y, x1, y1, 3); needles(M, y, x1, y1, 24, 5.5, 0.75);
    }
    needles(M, 0, M, N * 0.95, 26, 6, 0.7);
  } else if (kind === 'thuja') {
    // a flat fan: shoots part again and again in one plane, all covered with scales, paler at the tips
    const shoot = (x: number, y: number, a: number, len: number, w: number, level: number) => {
      const n = Math.max(2, Math.round(len / 13)), bow = (r() - 0.5) * 0.03;
      for (let i = 0; i < n; i++) {
        const k = i / n, x1 = x + (Math.sin(a) * len) / n, y1 = y + (Math.cos(a) * len) / n, v = 0.5 + 0.42 * (level / 3 + k * 0.35) * (0.8 + r() * 0.4), W = w * (1 - k * 0.4);
        if (x1 < 10 || x1 > N - 10 || y1 > N - 10) return;
        for (const s of [1, -1]) both((g, solid) => { g.save(); g.translate(x, y); g.rotate(-a); g.fillStyle = solid ? '#fff' : `rgb(${(v * (s > 0 ? 238 : 205)) | 0},${(v * (s > 0 ? 255 : 226)) | 0},${(v * 176) | 0})`; g.beginPath(); g.ellipse(s * W * 0.27, len / n / 2, W * 0.36, (len / n) * 0.78, s * 0.22, 0, 6.3); g.fill(); g.restore(); });
        if (level < 3 && i > 0 && (!level || i % 2)) { const s = (level ? i >> 1 : i) % 2 ? 1 : -1; shoot(x1, y1, a + s * (0.62 + r() * 0.22), len * [0.56, 0.4, 0.34][level] * (1 - k * 0.62) * (0.85 + r() * 0.3), w * 0.84, level + 1); }
        x = x1; y = y1; a += bow;
      }
    };
    twig(M, 0, M, N * 0.2, 15); shoot(M, 0, 0, N * 0.95, 13, 0);
  } else if (kind === 'pine') {
    // brushes of long needles at the ends of the shoots
    for (let i = 0; i < (open ? 7 : 17); i++) {
      const a = (r() - 0.5) * 2.3, l = 130 + r() * 300, x1 = Math.max(60, Math.min(N - 60, M + Math.sin(a) * l)), y1 = Math.min(N - 60, 30 + Math.cos(a) * l), k = 0.55;
      twig(M, 0, x1, y1, 4); needles(x1 + (M - x1) * k * 0.5, y1 - y1 * k * 0.5, x1, y1, open ? 84 : 58, open ? 9 : 5, 0.85);
      for (let j = 0; j < (open ? 5 : 9); j++) needles(x1, y1, x1 + Math.cos(j * 0.7) * 2, y1 + Math.sin(j * 0.7) * 2, open ? 80 : 56, 2, 0.3);
    }
  } else {
    const birch = kind === 'birch', OPEN: Record<string, number[]> = { birch: [9, 60, 45, 38], broad: [8, 80, 54, 50], maple: [7, 122, 112, 72], willow: [10, 112, 22, 40], rowan: [10, 80, 29, 29], shrub: [10, 82, 50, 42], lilac: [7, 128, 96, 68], spiraea: [12, 68, 23, 26], ninebark: [9, 104, 84, 56] };
    const [shoots, len, wide, gap] = open ? OPEN[kind] : ({ birch: [19, 29, 21, 17], maple: [13, 78, 74, 40], willow: [21, 62, 13, 19], rowan: [15, 46, 17, 16], shrub: [21, 50, 33, 21], lilac: [12, 88, 66, 42], spiraea: [23, 44, 15, 14], ninebark: [16, 64, 52, 30] } as Record<string, number[]>)[kind] ?? [15, 45, 34, 25];
    twig(M, 0, M, N * 0.55, 6);
    for (let i = 0; i < shoots; i++) {
      const y0 = (i / shoots) * N * 0.55, s = i % 2 ? 1 : -1, a = s * (0.25 + r() * 1.0) * (1 - (i / shoots) * 0.55), l = (birch ? 330 : 300) * (0.65 + r() * 0.45);
      let x = M, y = y0, q = a;
      for (let t = 0; t < l; t += gap) {
        const nx = x + Math.sin(q) * gap, ny = y + Math.cos(q) * gap;
        if (nx < 34 || nx > N - 34 || ny > N - 40 || ny < 12) break;
        twig(x, y, nx, ny, 2.4); x = nx; y = ny; q += (r() - 0.5) * 0.3;
        const side = (t / gap) % 2 ? 1 : -1, along = Math.PI / 2 - q;
        if (t > 20) leaf(x, y, along + side * (0.55 + r() * 0.7), len * (0.7 + r() * 0.5), wide * (0.75 + r() * 0.35));
        if (t > 40 && r() < 0.55) leaf(x, y, along - side * (0.4 + r() * 0.9), len * (0.65 + r() * 0.45), wide * (0.75 + r() * 0.3));
      }
      leaf(x, y, Math.PI / 2 - q, len, wide * 0.9);
    }
    // flat heads of tiny pink flowers at the ends of the shoots
    if (kind === 'spiraea') for (let i = 0; i < 5; i++) {
      const X = 80 + r() * (N - 160), Y = N * 0.58 + r() * (N * 0.32), W = 34 + r() * 22;
      for (let j = 0; j < 95; j++) { const a = r() * 6.3, d = Math.sqrt(r()) * W, x = X + Math.cos(a) * d, y = Y + Math.sin(a) * d * 0.55, v = 0.66 + r() * 0.34; both((g, solid) => { g.fillStyle = solid ? '#fff' : `rgb(${(238 * v) | 0},${((92 + 70 * r()) * v) | 0},${(150 * v) | 0})`; g.beginPath(); g.arc(x, y, 5 + r() * 2.5, 0, 6.3); g.fill(); }); }
    }
    // bunches of berries
    if (kind === 'rowan') for (let i = 0; i < 6; i++) {
      const X = 90 + r() * (N - 180), Y = 130 + r() * (N - 220);
      for (let j = 0; j < 24; j++) { const a = r() * 6.3, d = Math.sqrt(r()) * 40, x = X + Math.cos(a) * d, y = Y + Math.sin(a) * d * 0.7, v = 0.7 + r() * 0.3; both((g, solid) => { g.fillStyle = solid ? '#fff' : `rgb(${(250 * v) | 0},${(72 * v) | 0},${(22 * v) | 0})`; g.beginPath(); g.arc(x, y, 9.5, 0, 6.3); g.fill(); }); }
    }
  }
  const out = color.getImageData(0, 0, N, N), m = mask.getImageData(0, 0, N, N).data;
  for (let i = 0; i < m.length; i += 4) out.data[i + 3] = m[i];
  const t = new THREE.DataTexture(new Uint8Array(out.data.buffer), N, N);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const turn = new THREE.DataTexture(new Uint8Array(tilt.getImageData(0, 0, N, N).data.buffer), N, N);
  turn.magFilter = THREE.LinearFilter; turn.minFilter = THREE.LinearMipmapLinearFilter; turn.generateMipmaps = true; turn.anisotropy = 4; turn.needsUpdate = true; t.userData.tilt = turn;
  return t;
}

/** Collects round tapering limbs into one geometry; `girth` holds the radius, for bark that changes with it. */
class Wood {
  private pos: number[] = []; private nor: number[] = []; private girth: number[] = []; private index: number[] = [];
  limb(pts: THREE.Vector3[], radius: (t: number) => number, sides: number) {
    const base = this.pos.length / 3, n = pts.length, d = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), ref = Math.abs(pts[n - 1].clone().sub(pts[0]).normalize().y) > 0.8 ? V(1, 0, 0) : UP;
    pts.forEach((p, i) => {
      d.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.crossVectors(d, ref).normalize(); b.crossVectors(d, a);
      const R = radius(i / (n - 1));
      for (let k = 0; k <= sides; k++) {
        const q = (k / sides) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), x = a.x * c + b.x * s, y = a.y * c + b.y * s, z = a.z * c + b.z * s;
        this.pos.push(p.x + x * R, p.y + y * R, p.z + z * R); this.nor.push(x, y, z); this.girth.push(R);
        if (i && k) { const u = base + i * (sides + 1) + k, w = u - sides - 1; this.index.push(w - 1, w, u - 1, w, u, u - 1); }
      }
    });
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('girth', new THREE.Float32BufferAttribute(this.girth, 1));
    g.setIndex(this.index);
    return g;
  }
}
/** A bending branch: starts at `up` radians above level and ends at `end`. */
function bend(from: THREE.Vector3, turn: number, up: number, end: number, len: number, steps: number, r: Rand) {
  const pts = [from.clone()], p = from.clone();
  for (let i = 0; i < steps; i++) {
    const e = up + ((end - up) * i) / Math.max(1, steps - 1) + (r() - 0.5) * 0.22; turn += (r() - 0.5) * 0.35;
    p.add(V(Math.cos(turn) * Math.cos(e), Math.sin(e), Math.sin(turn) * Math.cos(e)).multiplyScalar(len / steps)); pts.push(p.clone());
  }
  return pts;
}
const on = (pts: THREE.Vector3[], t: number) => { const f = Math.min(0.9999, t) * (pts.length - 1), i = Math.floor(f); return pts[i].clone().lerp(pts[i + 1], f - i); };

const FLAT = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]];
const BENT = [0, 0.5].flatMap((y) => [-0.5, 0].flatMap((x) => [[x, y], [x + 0.5, y], [x + 0.5, y + 0.5], [x, y], [x + 0.5, y + 0.5], [x, y + 0.5]]));
/** Leaf cards on the twigs. Normals point out of the tuft and out of the crown, so both show as volumes. `depth` tells how far out a point is, 0..1. */
function sprays(sites: Site[], cards: number, size: number, o: { back: number; loose: number; droop: number; mid: THREE.Vector3; depth: (p: THREE.Vector3) => number; /** How far the tips hang down, as a share of the size; bent cards take twice the triangles. */ bent?: number }, r: Rand) {
  const hang0 = o.bent ?? 0, pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [], jump = sites.length / cards;
  const d = V(0, 0, 0), side = V(0, 0, 0), at = V(0, 0, 0), n = V(0, 0, 0), m = V(0, 0, 0);
  for (let i = 0; i < cards; i++) {
    const q = sites[Math.floor(i * jump + r() * Math.max(1, jump)) % sites.length], s = size * (0.75 + r() * 0.5);
    d.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(o.loose * 2).add(q.d); d.y -= o.droop; d.normalize();
    side.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize();
    at.copy(q.p).addScaledVector(d, -s * o.back); m.copy(at).addScaledVector(d, s * 0.5);
    n.copy(m).sub(o.mid); n.y = n.y * 0.7 + 1; n.normalize(); n.addScaledVector(m.clone().sub(q.c).normalize(), 1.05).normalize();
    const sh = (0.46 + 0.54 * o.depth(m)) * (0.9 + r() * 0.22 + (hang0 ? (r() - 0.5) * 0.34 : 0)) * (0.84 + 0.3 * Math.max(0, Math.min(1, 0.5 + (m.y - q.c.y) * 0.8)));
    // the underside of each tuft lies in the shade of its top
    for (const [a, b] of hang0 ? BENT : FLAT) {
      pos.push(at.x + (side.x * a + d.x * b) * s, at.y + (side.y * a + d.y * b - hang0 * (b * b + a * a)) * s, at.z + (side.z * a + d.z * b) * s); nor.push(n.x, n.y, n.z); uv.push(a + 0.5, b); shade.push(sh);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  return g;
}

export interface Habit { seed: number; height: number; spread: number; foot: number; boughs: number; up: number; end: number; twigs: number; cards: number; card: number; droop: number; lean: number; /** Where the crown is widest, 0.3 of its height if not given. */ wide?: number; /** Shoots hang down from the boughs. */ weep?: boolean }
/** A leafy tree. The crown closes towards the top. */
export function leafy(o: Habit): Tree {
  const r = rng(o.seed), H = o.height, wood = new Wood(), simple = new Wood(), sites: Site[] = [], low = H * o.foot, W = o.wide ?? 0.3;
  const reach = (y: number) => { const t = (y - low) / (H - low); return o.spread * 1.12 * (t < W ? 0.72 + (t * 0.279) / W : Math.sqrt(Math.max(0.04, 1 - ((t - W) / (1.04 - W)) ** 2))); };
  // the trunk leans and bends a little above the first metre
  const a0 = r() * 6.3, trunk = Array.from({ length: 11 }, (_, i) => { const t = i / 10, w = o.lean * t * t; return V(Math.cos(a0) * w + Math.sin(t * 7 + a0) * 0.09 * t, -0.15 + H * 0.93 * t, Math.sin(a0) * w + Math.cos(t * 6 + a0) * 0.09 * t); });
  const R = H * 0.0165, girth = (t: number) => R * ((1 - t) ** 0.85 * 0.94 + 0.06) + R * 0.55 * Math.exp(-t * H * 2.6);
  wood.limb(trunk, girth, 10); simple.limb(trunk.filter((_, i) => i % 2 === 0), girth, 6);
  const tip = trunk[10];
  for (let i = 0; i < o.boughs; i++) {
    const t = o.foot + (0.9 - o.foot) * ((i + r() * 0.6) / o.boughs), start = on(trunk, t), k = (i / o.boughs), turn = i * 2.4 + (r() - 0.5) * 0.7;
    const up = o.up + k * 0.35, len = reach(start.y + reach(start.y) * 0.4) * (0.82 + r() * 0.34) * (1 + 0.12 * Math.sin(up));
    const main = bend(start, turn, up, o.end + k * 0.5, len, 6, r), r0 = Math.min(girth(t) * 0.52, 0.011 * len + 0.018);
    wood.limb(main, (q) => r0 * (1 - q * 0.86), 6); simple.limb([main[0], main[2], main[4], main[6]], (q) => r0 * (1 - q * 0.86), 4);
    const end = main[6], grow = (p: THREE.Vector3, d: THREE.Vector3, c: THREE.Vector3) => sites.push({ p, d: d.normalize(), c });
    grow(end.clone(), end.clone().sub(main[5]), on(main, 0.8));
    // side branches on the outer part, each with its own twigs
    for (let j = 0; j < o.twigs; j++) {
      const q = 0.24 + (0.72 * (j + r() * 0.8)) / o.twigs, from = on(main, q), s = j % 2 ? 1 : -1, l = len * (0.5 - q * 0.26) * (0.7 + r() * 0.5);
      const side = bend(from, turn + s * (0.55 + r() * 0.6), up * 0.55 + (r() - 0.3) * 0.7, o.end - 0.1, l, 3, r), r1 = Math.max(0.006, r0 * (1 - q * 0.86) * 0.5), c = on(side, 0.7);
      wood.limb(side, (z) => r1 * (1 - z * 0.75), 4);
      for (const z of [0.45, 0.75, 1]) grow(on(side, z), side[3].clone().sub(side[1]), c);
      for (let m = 0; m < 2; m++) { const f = on(side, 0.35 + m * 0.35), w = bend(f, turn + s * (r() * 2.2 - 0.4), 0.3 + r() * 0.5, o.end - 0.25, l * 0.45, 2, r); wood.limb(w, (z) => r1 * 0.5 * (1 - z * 0.6), 3); grow(w[2].clone(), w[2].clone().sub(w[1]), c); }
    }
  }
  for (let i = 0; i < 5; i++) { const w = bend(on(trunk, 0.86 + i * 0.028), i * 2.4, 1.1, 0.7, o.spread * 0.28, 2, r); wood.limb(w, (z) => 0.014 * (1 - z * 0.6), 3); sites.push({ p: w[2], d: w[2].clone().sub(w[1]).normalize(), c: tip.clone() }); }
  const mid = V(0, low + (H - low) * 0.42, 0), depth = (p: THREE.Vector3) => Math.min(1, Math.max(0, (Math.hypot(p.x, p.z) / reach(p.y)) * 0.75 + Math.max(0, (p.y - low) / (H - low)) * 0.42 - 0.12));
  if (o.weep) for (const s of [...sites]) for (let k = 1; k < 5; k++) { const y = s.p.y - k * 0.62; if (y < 1.3 + r() * 1.2) break; sites.push({ p: V(s.p.x * (1 + k * 0.012), y, s.p.z * (1 + k * 0.012)), d: V((r() - 0.5) * 0.12, -1, (r() - 0.5) * 0.12), c: s.c }); }
  // shuffled, so that the simple versions take leaves from all over the crown
  for (let i = sites.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sites[i], sites[j]] = [sites[j], sites[i]]; }
  const look = { loose: o.weep ? 0.16 : 0.55, droop: o.droop, mid, depth };
  return { wood: wood.done(), simple: simple.done(), close: sprays(sites, Math.round(o.cards * 2.15), o.card * 0.6, { ...look, back: 0.15, loose: o.weep ? 0.22 : 0.8, bent: 0.22 }, rng(o.seed + 500)), near: sprays(sites, o.cards, o.card, { ...look, back: 0.2 }, r), far: sprays(sites, Math.round(o.cards / 3.4), o.card * 1.5, { ...look, back: 0.45, loose: o.weep ? 0.3 : 0.9 }, r), tiny: sprays(sites, 34, o.card * 3.2, { ...look, back: 0.5 }, r) };
}

/** Whorls of fronds, long and hanging at the foot, short and raised at the top. */
export function spruce(): Tree {
  const r = rng(5), wood = new Wood(), H = 9, trunk = [V(0, -0.1, 0), V(0.03, 3, 0), V(0, 6, 0.03), V(0, H - 0.1, 0)], mid = V(0, 3.4, 0);
  wood.limb(trunk, (t) => 0.16 * (1 - t) + 0.012, 7);
  const reach = (y: number) => 2.15 * (1 - y / H) ** 0.85 + 0.1, depth = (p: THREE.Vector3) => Math.min(1, Math.hypot(p.x, p.z) / reach(Math.max(0, Math.min(8.9, p.y))) + 0.05);
  const build = (whorls: number, around: number, scale: number) => {
    const sites: [Site, number][] = [];
    for (let i = 0; i < whorls; i++) {
      const y = 0.55 + (H - 0.85) * (i / whorls) ** 0.94, R = reach(y), n = Math.max(4, Math.round(around * (0.45 + 0.55 * (R / 2.2))));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283 + i * 1.3 + (r() - 0.5) * 0.4, e = -0.42 + 0.95 * (y / H) + (r() - 0.5) * 0.2, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
        sites.push([{ p: V(Math.cos(a) * 0.04, y, Math.sin(a) * 0.04), d, c: V(0, y - 0.3, 0) }, R * (0.85 + r() * 0.3) * scale]);
      }
    }
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [], side = V(0, 0, 0), up = V(0, 0, 0), n = V(0, 0, 0), q = V(0, 0, 0);
    for (const [s, len] of sites) {
      const w = Math.max(0.5, len * 0.85), roll = (r() - 0.5) * 1.5;
      side.crossVectors(s.d, UP).normalize(); up.crossVectors(side, s.d); side.multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll));
      // two halves, so that the frond hangs at its tip
      const row = [0, 0.55, 1].map((b) => [-0.5, 0.5].map((a) => q.copy(s.p).addScaledVector(s.d, b * len).addScaledVector(side, a * w).add(V(0, -b * b * len * 0.16, 0)).clone()));
      for (let h = 0; h < 2; h++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const p = row[h + b][a]; n.copy(p).sub(mid); n.y = n.y * 0.25 + 0.5; n.normalize();
        pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(a, [0, 0.55, 1][h + b]); shade.push(0.32 + 0.68 * depth(p));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
    return g;
  };
  const w = wood.done();
  return { wood: w, simple: w, near: build(21, 15, 1), far: build(16, 10, 1.05), tiny: build(10, 6, 1.15) };
}

/** A forest pine: a tall bare trunk with a loose flat crown of a few boughs at the top. */
export function pine(): Tree {
  const r = rng(17), wood = new Wood(), simple = new Wood(), sites: Site[] = [], trunk = [V(0, -0.1, 0), V(0.05, 3.5, 0.03), V(0.14, 7, 0.05), V(0.02, 10, 0.1), V(-0.05, 12.9, 0.1)];
  const girth = (t: number) => 0.2 - t * 0.155 + 0.08 * Math.exp(-t * 34);
  wood.limb([trunk[0], V(0, 0.4, 0), ...trunk.slice(1)], girth, 9); simple.limb(trunk, girth, 6);
  for (let i = 0; i < 15; i++) {
    const k = i / 15, from = on(trunk, 0.55 + k * 0.42), len = 2.9 * (1 - k * 0.62) * (0.7 + r() * 0.5), main = bend(from, i * 2.4, 0.15 + k * 0.6, 0.45, len, 5, r), r0 = 0.05 * (1 - k * 0.5), c = on(main, 0.8);
    wood.limb(main, (z) => r0 * (1 - z * 0.75), 5); simple.limb([main[0], main[2], main[5]], (z) => r0 * (1 - z * 0.75), 4);
    sites.push({ p: main[5], d: main[5].clone().sub(main[4]).normalize(), c });
    for (let j = 0; j < 7; j++) { const w = bend(on(main, 0.35 + j * 0.09), i * 2.4 + (j % 2 ? 1 : -1) * (0.6 + r() * 0.6), 0.2, 0.7, len * 0.32, 2, r); wood.limb(w, (z) => 0.014 * (1 - z * 0.6), 3); sites.push({ p: w[2], d: w[2].clone().sub(w[1]).normalize(), c }); }
  }
  const mid = V(0, 9.6, 0), look = { loose: 0.4, droop: -0.2, mid, depth: (p: THREE.Vector3) => Math.min(1, 0.35 + Math.hypot(p.x, p.z) * 0.22 + Math.max(0, p.y - 9) * 0.07) };
  return { wood: wood.done(), simple: simple.done(), close: sprays(sites, 1150, 0.58, { ...look, back: 0.25, loose: 0.6, bent: 0.12 }, rng(517)), near: sprays(sites, 400, 0.95, { ...look, back: 0.3 }, r), far: sprays(sites, 105, 1.6, { ...look, back: 0.4 }, r), tiny: sprays(sites, 20, 2.7, { ...look, back: 0.5 }, r) };
}

export interface Shrub { seed: number; stems: number; /** How flat the outer stems lie and how upright the inner ones stand, radians above level. */ low: number; high: number; /** Where a stem ends up: below zero it hangs over. */ end: number; len: number; cards: number; card: number; loose: number; droop: number }
/** A bush: many stems from one foot, the outer ones leaning out, with side twigs and leaves almost down to the ground. */
export function shrub(o: Shrub): Tree {
  const r = rng(o.seed), wood = new Wood(), simple = new Wood(), sites: Site[] = [];
  for (let i = 0; i < o.stems; i++) {
    const k = Math.sqrt((i + 0.5) / o.stems), turn = i * 2.4 + (r() - 0.5) * 0.5, len = o.len * (0.78 + r() * 0.42) * (1.04 - k * 0.16), up = o.high + (o.low - o.high) * k + (r() - 0.5) * 0.15;
    const s = bend(V(Math.cos(turn) * 0.16 * k, -0.03, Math.sin(turn) * 0.16 * k), turn, up, Math.min(up, o.end + (1 - k) * 0.9), len, 5, r), R = 0.011 + r() * 0.006, c = on(s, 0.65);
    wood.limb(s, (z) => R * (1 - z * 0.75), 5); if (i % 2 === 0) simple.limb([s[0], s[3], s[5]], (z) => R * 1.2 * (1 - z * 0.7), 3);
    for (const z of [0.5, 0.72, 0.9, 1]) sites.push({ p: on(s, z), d: on(s, Math.min(1, z + 0.1)).sub(on(s, z - 0.15)).normalize(), c });
    for (let j = 0; j < 6; j++) {
      const q = 0.16 + j * 0.135, w = bend(on(s, q), turn + (j % 2 ? 1 : -1) * (0.6 + r() * 0.9), 0.35 + r() * 0.5, o.end * 0.5 + 0.2, len * (0.34 - q * 0.14) * (0.8 + r() * 0.5), 2, r);
      wood.limb(w, (z) => 0.005 * (1 - z * 0.6), 3);
      for (const z of [0.55, 1]) sites.push({ p: on(w, z), d: w[2].clone().sub(w[1]).normalize(), c });
    }
  }
  let wide = 0, tall = 0; for (const s of sites) { wide = Math.max(wide, Math.hypot(s.p.x, s.p.z)); tall = Math.max(tall, s.p.y); }
  for (let i = sites.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sites[i], sites[j]] = [sites[j], sites[i]]; }
  const mid = V(0, tall * 0.3, 0), depth = (p: THREE.Vector3) => Math.min(1, Math.max(0, Math.hypot(p.x / wide, Math.max(0, p.y - tall * 0.15) / tall / 0.9) * 1.15 - 0.12)), look = { loose: o.loose, droop: o.droop, mid, depth };
  return { wood: wood.done(), simple: simple.done(), close: sprays(sites, Math.round(o.cards * 1.8), o.card * 0.66, { ...look, back: 0.25, bent: 0.2 }, rng(o.seed + 500)), near: sprays(sites, o.cards, o.card, { ...look, back: 0.3 }, r), far: sprays(sites, Math.round(o.cards / 5), o.card * 2, { ...look, back: 0.45 }, r), tiny: sprays(sites, 12, o.card * 3.6, { ...look, back: 0.5 }, r) };
}

/** A garden thuja, two metres high: a slim cone of upright fans of scaly shoots round a dark core. */
export function thuja(): Tree {
  const r = rng(29), H = 1.9, wood = new Wood();
  wood.limb([V(0, -0.05, 0), V(0, 0.3, 0)], () => 0.035, 6);
  // rounded at the foot, widest at a quarter of the height, a soft point at the top
  const reach = (y: number) => { const t = Math.max(0, Math.min(1, y / H)); return 0.43 * (t < 0.25 ? 0.7 + 0.3 * Math.sin((t / 0.25) * 1.5708) : Math.max(0, 1 - ((t - 0.25) / 0.77) ** 1.7)); };
  const build = (fans: number, size: number, core: number) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [];
    const put = (p: THREE.Vector3, a: number, u: number, v: number, sh: number, tip: number) => { pos.push(p.x, p.y, p.z); const l = Math.hypot(1, tip); nor.push(Math.cos(a) / l, tip / l, Math.sin(a) / l); uv.push(u, v); shade.push(sh); };
    // the core takes its colour from the foot of the twig in the picture, where nothing is clear
    const N = 9, M = 7;
    for (let i = 0; i < M; i++) for (let k = 0; k < N; k++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
      const e = (i + b) / M, y = 0.06 + H * 0.84 * e, q = ((k + a) / N) * Math.PI * 2, R = reach(y) * core * (1 - e ** 3); put(V(Math.cos(q) * R, y, Math.sin(q) * R), q, 0.5, 0.03, 0.34, 0.3);
    }
    const d = V(0, 0, 0), side = V(0, 0, 0), at = V(0, 0, 0), p = V(0, 0, 0);
    for (let i = 0; i < fans; i++) {
      // evenly over the surface, a little clumped, so that the outline is alive
      const t = (i + r()) / fans, y = H * 0.93 * (1 - Math.sqrt(1 - t * 0.985)), a = i * 2.39996 + (r() - 0.5) * 0.5, lump = 1 + 0.1 * Math.sin(a * 3 + y * 5) + 0.06 * Math.sin(a * 5 - y * 9), out = 0.6 + r() * 0.34;
      const s = size * (0.75 + r() * 0.5) * (1 - 0.35 * (y / H)), R = reach(y + s * 0.4) * lump * out, lean = 0.22 + r() * 0.3 * (1 - y / H), c = Math.cos(a), q = Math.sin(a), turn = a + (r() - 0.5) * 2.5 + 1.57;
      d.set(c * lean, 1, q * lean).normalize(); side.set(Math.cos(turn), 0, Math.sin(turn)); side.addScaledVector(d, -side.dot(d)).normalize(); at.set(c * R * 0.86, Math.max(0.01, y - s * 0.12), q * R * 0.86);
      const deep = 0.3 + 0.7 * Math.min(1, Math.max(0, (out - 0.55) / 0.36)), bright = 0.72 + r() * 0.5;
      for (const [u, v] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]]) {
        p.copy(at).addScaledVector(side, u * s * 0.8).addScaledVector(d, v * s);
        put(p, a + u * 0.5, u + 0.5, v, bright * deep * (0.5 + 0.5 * v), 0.35 + 0.3 * v + 0.5 * (y / H) ** 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
    return g;
  };
  const w = wood.done();
  return { wood: w, simple: w, near: build(820, 0.225, 0.6), far: build(210, 0.4, 0.62), tiny: build(50, 0.68, 0.62) };
}
