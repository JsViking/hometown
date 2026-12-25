// Shapes of trees: a trunk that tapers and leans a little, boughs that bend, twigs on them, and sprays of leaves on the twigs.
import * as THREE from 'three/webgpu';
import { rng } from './map';

export type LeafKind = 'broad' | 'birch' | 'spruce' | 'pine' | 'maple' | 'willow' | 'rowan';
export interface Tree { wood: THREE.BufferGeometry; simple: THREE.BufferGeometry; near: THREE.BufferGeometry; far: THREE.BufferGeometry; tiny: THREE.BufferGeometry }
/** Where leaves grow: a point on a twig, the way the twig goes, the middle of its tuft. */
interface Site { p: THREE.Vector3; d: THREE.Vector3; c: THREE.Vector3 }
type Rand = () => number;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

/** One spray of leaves with its twigs, growing from the middle of the lower edge. The colour runs on under the clear parts, so leaves get no dark rims from afar. */
export function leafTexture(kind: LeafKind) {
  const N = 512, r = rng(kind.length * 31 + 2), sheet = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true })!; };
  const color = sheet(), mask = sheet();
  color.fillStyle = 'rgb(176,192,150)'; color.fillRect(0, 0, N, N);
  mask.fillStyle = '#000'; mask.fillRect(0, 0, N, N);
  const both = (f: (g: CanvasRenderingContext2D, solid: boolean) => void) => { f(color, false); f(mask, true); };
  const twig = (x0: number, y0: number, x1: number, y1: number, w: number) => both((g, solid) => { g.strokeStyle = solid ? '#fff' : 'rgb(104,92,68)'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); });
  // rowan brings its own green, so that its berries can be red
  const G3 = kind === 'rowan' ? [0.44, 0.6, 0.27] : [1, 1, 1], LOBES = [[0, 0.09], [0.1, 0.52], [0.24, 0.3], [0.42, 0.62], [0.52, 0.3], [0.7, 0.34], [0.74, 0.17], [1, 0]];
  if (kind === 'rowan') { color.fillStyle = 'rgb(77,115,40)'; color.fillRect(0, 0, N, N); }
  /** A pointed leaf: two halves in slightly different light and a pale rib. */
  const leaf = (x: number, y: number, a: number, len: number, wide: number) => {
    const v = 0.68 + r() * 0.32, warm = r() * 0.16, tone = (k: number) => `rgb(${(v * k * (226 + warm * 130) * G3[0]) | 0},${Math.min(255, v * k * 250 * G3[1]) | 0},${(v * k * (200 - warm * 300) * G3[2]) | 0})`;
    both((g, solid) => {
      g.save(); g.translate(x, y); g.rotate(a);
      for (const s of [1, -1]) {
        g.fillStyle = solid ? '#fff' : tone(s > 0 ? 1 : 0.86);
        g.beginPath(); g.moveTo(0, 0); if (kind === 'maple') for (const [a, b] of LOBES) g.lineTo(a * len, s * b * wide); else g.bezierCurveTo(len * 0.12, s * wide * 0.75, len * 0.55, s * wide * 0.62, len, 0); g.lineTo(0, 0); g.fill();
      }
      if (!solid) { g.strokeStyle = tone(1.12); g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke(); }
      g.restore();
    });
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
  } else if (kind === 'pine') {
    // brushes of long needles at the ends of the shoots
    for (let i = 0; i < 17; i++) {
      const a = (r() - 0.5) * 2.3, l = 130 + r() * 300, x1 = Math.max(60, Math.min(N - 60, M + Math.sin(a) * l)), y1 = Math.min(N - 60, 30 + Math.cos(a) * l), k = 0.55;
      twig(M, 0, x1, y1, 4); needles(x1 + (M - x1) * k * 0.5, y1 - y1 * k * 0.5, x1, y1, 58, 5, 0.85);
      for (let j = 0; j < 9; j++) needles(x1, y1, x1 + Math.cos(j * 0.7) * 2, y1 + Math.sin(j * 0.7) * 2, 56, 2, 0.3);
    }
  } else {
    const birch = kind === 'birch', [shoots, len, wide, gap] = ({ birch: [19, 29, 21, 17], maple: [13, 78, 74, 40], willow: [21, 62, 13, 19], rowan: [15, 46, 17, 16] } as Record<string, number[]>)[kind] ?? [15, 45, 34, 25];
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

/** Leaf cards on the twigs. Normals point out of the tuft and out of the crown, so both show as volumes. `depth` tells how far out a point is, 0..1. */
function sprays(sites: Site[], cards: number, size: number, o: { back: number; loose: number; droop: number; mid: THREE.Vector3; depth: (p: THREE.Vector3) => number }, r: Rand) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [], jump = sites.length / cards;
  const d = V(0, 0, 0), side = V(0, 0, 0), at = V(0, 0, 0), n = V(0, 0, 0), m = V(0, 0, 0);
  for (let i = 0; i < cards; i++) {
    const q = sites[Math.floor(i * jump + r() * Math.max(1, jump)) % sites.length], s = size * (0.75 + r() * 0.5);
    d.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(o.loose * 2).add(q.d); d.y -= o.droop; d.normalize();
    side.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize();
    at.copy(q.p).addScaledVector(d, -s * o.back); m.copy(at).addScaledVector(d, s * 0.5);
    n.copy(m).sub(o.mid); n.y = n.y * 0.7 + 1; n.normalize(); n.addScaledVector(m.clone().sub(q.c).normalize(), 0.55).normalize();
    const sh = (0.46 + 0.54 * o.depth(m)) * (0.9 + r() * 0.22);
    for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]]) {
      pos.push(at.x + (side.x * a + d.x * b) * s, at.y + (side.y * a + d.y * b) * s, at.z + (side.z * a + d.z * b) * s); nor.push(n.x, n.y, n.z); uv.push(a + 0.5, b); shade.push(sh);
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
  return { wood: wood.done(), simple: simple.done(), near: sprays(sites, o.cards, o.card, { ...look, back: 0.2 }, r), far: sprays(sites, Math.round(o.cards / 3.4), o.card * 1.5, { ...look, back: 0.45, loose: o.weep ? 0.3 : 0.9 }, r), tiny: sprays(sites, 34, o.card * 3.2, { ...look, back: 0.5 }, r) };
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
  return { wood: wood.done(), simple: simple.done(), near: sprays(sites, 400, 0.95, { ...look, back: 0.3 }, r), far: sprays(sites, 105, 1.6, { ...look, back: 0.4 }, r), tiny: sprays(sites, 20, 2.7, { ...look, back: 0.5 }, r) };
}

/** A bush: many stems from one foot, leaves almost down to the ground. */
export function bush(): Tree {
  const r = rng(3), wood = new Wood(), sites: Site[] = [], mid = V(0, 0.45, 0);
  for (let i = 0; i < 16; i++) {
    const s = bend(V(Math.cos(i) * 0.12, 0, Math.sin(i) * 0.12), i * 2.4, 0.75 + r() * 0.75, 0.6, 0.95 + r() * 0.5, 3, r);
    wood.limb(s, (z) => 0.014 * (1 - z * 0.7), 3);
    for (const z of [0.35, 0.6, 0.8, 1]) sites.push({ p: on(s, z), d: s[3].clone().sub(s[1]).normalize(), c: on(s, 0.6) });
  }
  const look = { loose: 0.7, droop: 0, mid, depth: (p: THREE.Vector3) => Math.min(1, Math.hypot(p.x, (p.y - 0.4) * 1.1, p.z) * 0.95), back: 0.35 }, w = wood.done();
  return { wood: w, simple: w, near: sprays(sites, 150, 0.55, look, r), far: sprays(sites, 26, 1.1, look, r), tiny: sprays(sites, 5, 1.7, look, r) };
}
