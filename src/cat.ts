// A ginger cat on the bench by entrance 4 of 2 к2: a smooth body drawn out of soft balls and rods, fur made of thin shells, eyes with slit pupils.
// It breathes, blinks, flicks its tail, watches whoever comes near and purrs when stroked.
import * as THREE from 'three/webgpu';
import { T, merge, noiseTexture, paint } from './util';
import { LAYER } from './view';
import { damp } from './weather';
import { relief } from './relief';

type V = [number, number, number];
type Shape = (x: number, y: number, z: number) => number;
const { hypot, sqrt, min, max, abs } = Math;
/** Joins two shapes with a soft crease, k metres wide. */
const join = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
/** Not an exact distance, but its zero is where it should be. */
const egg = (x: number, y: number, z: number, [cx, cy, cz]: V, [rx, ry, rz]: V) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = hypot(a, b, c); return ((k - 1) * k) / (hypot(a / rx, b / ry, c / rz) || 1e-6); };
const rod = (x: number, y: number, z: number, a: V, b: V, r0: number, r1: number) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = max(0, min(1, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)));
  return hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - r0 - (r1 - r0) * t;
};

/** Own axes: y up from the ground, z where the chest looks. The head has its own, from the neck. */
const NECK: V = [0, 0.3, 0.028], HEAD = 1.06;
const body: Shape = (X, y, z) => {
  const x = abs(X);
  let d = join(egg(x, y, z, [0, 0.083, -0.085], [0.06, 0.077, 0.08]), rod(x, y, z, [0, 0.135, -0.062], [0, 0.222, 0.004], 0.059, 0.045), 0.06);
  d = join(d, egg(x, y, z, [0, 0.182, 0.02], [0.038, 0.058, 0.036]), 0.04); // breast
  d = join(d, egg(x, y, z, [0.034, 0.186, 0.012], [0.019, 0.046, 0.03]), 0.025); // shoulders
  d = join(d, rod(x, y, z, [0, 0.232, 0.008], [0, 0.312, 0.022], 0.041, 0.031), 0.035);
  d = join(d, egg(x, y, z, [0.05, 0.062, -0.048], [0.028, 0.056, 0.068]), 0.016); // thighs
  d = join(d, join(rod(x, y, z, [0.03, 0.175, 0.024], [0.025, 0.098, 0.04], 0.0205, 0.0125), rod(x, y, z, [0.025, 0.098, 0.04], [0.022, 0.018, 0.043], 0.0125, 0.0098), 0.01), 0.018); // front legs
  d = join(d, egg(x, y, z, [0.022, 0.0105, 0.055], [0.0128, 0.0105, 0.0185]), 0.008);
  d = join(d, rod(x, y, z, [0.056, 0.0105, -0.05], [0.053, 0.0095, 0.028], 0.0105, 0.0098), 0.012); // hind paws
  for (const [px, pz] of [[0.022, 0.071], [0.053, 0.036]]) d = max(d, 0.0016 - hypot(abs(abs(x - px) - 0.0032), z - pz - 0.003)); // toes
  return d;
};
/** The eye looks a little outwards; the slit between the lids is an almond whose outer corner is higher. */
const EYE: V = [0.0182, 0.0375, 0.0345], EYE_R = 0.0104, OUT = 0.32, SLANT = 0.3, SLIT: V = [0.0098, 0.0061, 0.0056];
const cs = Math.cos(OUT), sn = Math.sin(OUT), ct = Math.cos(SLANT), st = Math.sin(SLANT);
const almond = (x: number, y: number, z: number) => { const a = x - EYE[0], b = y - EYE[1], c = z - EYE[2], u0 = a * cs - c * sn, u = u0 * ct + b * st, v = b * ct - u0 * st, w = 1 - (u / SLIT[0]) ** 2; return max((v > 0 ? v - SLIT[1] * w : -v - SLIT[2] * w) * 0.7, 0.002 - a * sn - c * cs); };
const head: Shape = (X, y, z) => {
  const x = abs(X);
  let d = egg(x, y, z, [0, 0.041, -0.006], [0.0375, 0.0335, 0.043]); // skull
  d = join(d, rod(x, y, z, [0, 0.054, 0.018], [0, 0.0315, 0.0545], 0.0185, 0.0068), 0.022); // brow and bridge of the nose
  d = join(d, egg(x, y, z, [0.0225, 0.0265, 0.014], [0.0185, 0.0165, 0.025]), 0.016); // cheekbones
  d = join(d, egg(x, y, z, [0.0165, 0.0125, 0.006], [0.019, 0.017, 0.027]), 0.016);
  d = join(d, rod(x, y, z, [0, 0.0095, 0.043], [0, 0.008, 0.0], 0.0088, 0.018), 0.01); // jaw
  d = join(d, egg(x, y, z, [0.0082, 0.0186, 0.0495], [0.0112, 0.0088, 0.0125]), 0.004); // whisker pads
  d = join(d, hypot(x, y - 0.0275, z - 0.0585) - 0.0044, 0.006);
  // ears turned a little outwards, hollow in front
  const ex = x - 0.024, ez = z + 0.008, eu = ex * 0.93 - ez * 0.36, ew = (ex * 0.36 + ez * 0.93) * 2.1, ear = rod(eu, y, ew, [0, 0.061, 0], [0.0085, 0.1055, 0], 0.0205, 0.002), cup = rod(eu, y, ew, [0, 0.065, 0.0165], [0.008, 0.102, 0.007], 0.0175, 0.0013);
  d = join(d, max(ear, -cup) * 0.7, 0.008);
  // lids over the eyeball
  d = join(d, hypot(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R - 0.0011, 0.004);
  return max(d, -almond(x, y, z));
};
/** Turns a shape into triangles: one corner in every cell that its surface crosses, pulled onto the surface. */
function skin(f: Shape, lo: V, hi: V, s: number) {
  const n = lo.map((a, i) => Math.ceil((hi[i] - a) / s) + 1), [nx, ny, nz] = n, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i, v = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const id = new Int32Array(v.length).fill(-1), pos: number[] = [], nor: number[] = [], index: number[] = [], e = s * 0.4;
  const slope = (x: number, y: number, z: number): V => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, m = 0;
    const edge = (a: V, b: V) => { const p = v[at(i + a[0], j + a[1], k + a[2])], q = v[at(i + b[0], j + b[1], k + b[2])]; if (p < 0 === q < 0) return; const t = p / (p - q); x += a[0] + (b[0] - a[0]) * t; y += a[1] + (b[1] - a[1]) * t; z += a[2] + (b[2] - a[2]) * t; m++; };
    for (const a of [0, 1]) for (const b of [0, 1]) { edge([0, a, b], [1, a, b]); edge([a, 0, b], [a, 1, b]); edge([a, b, 0], [a, b, 1]); }
    if (!m) continue;
    const p: V = [lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s];
    id[at(i, j, k)] = pos.length / 3; pos.push(...p); nor.push(...slope(...p));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[at(i, j, k)] < 0, q = (b: boolean, c0: number, c1: number, c2: number, c3: number) => { if (a === b) return; const c = a ? [c0, c1, c2, c3] : [c3, c2, c1, c0], r = c.map((o) => id[o]); index.push(r[0], r[1], r[2], r[0], r[2], r[3]); };
    q(v[at(i + 1, j, k)] < 0, at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
    q(v[at(i, j + 1, k)] < 0, at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1));
    q(v[at(i, j, k + 1)] < 0, at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(index); return g;
}
const TAIL: V[] = [[0, 0.05, -0.145], [0.035, 0.026, -0.178], [0.088, 0.021, -0.16], [0.113, 0.02, -0.1], [0.109, 0.02, -0.03], [0.09, 0.02, 0.036], [0.055, 0.021, 0.08], [0.008, 0.022, 0.094]];
/** The tail lies round the body; `uv.x` runs from its root to its tip. */
function tail() {
  const curve = new THREE.CatmullRomCurve3(TAIL.map((p) => new THREE.Vector3(...p))), N = 64, M = 14, pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [], p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N, r = 0.0112 * sqrt(max(0, 1 - max(0, (u - 0.93) / 0.07) ** 2)) * (1 - u * 0.12); curve.getPointAt(u, p); curve.getTangentAt(u, t); a.crossVectors(up, t).normalize(); b.crossVectors(t, a);
    for (let j = 0; j <= M; j++) { const q = (j / M) * 2 * Math.PI, c = Math.cos(q), s = Math.sin(q); nor.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); pos.push(p.x + (a.x * c + b.x * s) * r, p.y + (a.y * c + b.y * s) * r, p.z + (a.z * c + b.z * s) * r); uv.push(u, j / M); }
    if (i < N) for (let j = 0; j < M; j++) { const o = i * (M + 1) + j; index.push(o, o + 1, o + M + 2, o, o + M + 2, o + M + 1); }
  }
  const g = new THREE.BufferGeometry(); for (const [n, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); g.setIndex(index); return g;
}

const BREATH = T.uniform(0), FLICK = T.uniform(0), OPEN = T.uniform(1), PUPIL = T.uniform(0.3), LOOK = T.uniform(new THREE.Vector2());
const SHELLS = 40;
/** Fur: the skin drawn many times, each time a little further out, with ever fewer hairs left. */
function fur(part: 'body' | 'head' | 'tail') {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, alphaTest: 0.5 }), { positionGeometry: p, normalGeometry: n, varying, float, vec3, mix, smoothstep, step, abs, sin, fract, floor, dot, texture, uv, instanceIndex, min, max } = T;
  const h = varying(float(instanceIndex).div(SHELLS - 1)), tuft = texture(noiseTexture(), p.xz.add(p.yy.mul(0.7)).mul(3.1)).level(0), lock = texture(noiseTexture(), p.xy.add(p.zz.mul(0.8)).mul(9)).level(0);
  const side = abs(p.x), ear = part === 'head' ? smoothstep(0.07, 0.079, p.y) : float(0), nose = vec3(p.x, p.y.sub(0.028), p.z.sub(0.058)).length(), eyeAt = vec3(side, p.y, p.z).sub(vec3(...EYE)).length();
  // short on the face, long on the cheeks, the breast and the tail
  const long = part === 'tail' ? float(0.014) : part === 'head'
    ? mix(mix(float(0.0009), float(0.0062), smoothstep(0.014, 0.062, nose)).add(smoothstep(0.026, 0.036, side).mul(smoothstep(0.036, 0.018, p.y)).mul(0.005)).mul(smoothstep(EYE_R, EYE_R + 0.011, eyeAt).mul(0.85).add(0.15)), float(0.002), ear)
    : mix(float(0.0022), float(0.0095), smoothstep(0.02, 0.1, p.y)).add(smoothstep(0, 0.035, p.z).mul(smoothstep(0.14, 0.2, p.y)).mul(0.006));
  // hair lies down the back, and away from the nose on the head; it gathers in locks
  const lie = part === 'head' ? vec3(p.x.mul(9), p.y.sub(0.028).mul(7), -0.9) : part === 'tail' ? vec3(p.z.negate(), 0, p.x).normalize() : vec3(0, -0.9, -0.3), comb = lie.sub(n.mul(dot(lie, n))).add(tuft.rgb.sub(0.5).mul(0.9)).add(lock.rgb.sub(0.5).mul(1.1).mul(h));
  let at = p.add(n.mul(h.mul(-0.32).add(1)).add(comb.mul(h).mul(1.05)).mul(h).mul(long).mul(lock.a.mul(0.5).add(0.75)));
  if (part === 'body') at = at.add(vec3(n.x, 0, n.z).mul(BREATH).mul(smoothstep(0.05, 0.13, p.y)).mul(smoothstep(0.27, 0.2, p.y)).mul(0.0018));
  if (part === 'tail') { const t = smoothstep(0.62, 1, uv().x); at = at.add(vec3(FLICK.mul(-0.3), abs(FLICK), FLICK.mul(0.35)).mul(t.mul(t)).mul(0.05)); }
  m.positionNode = at;
  // every hair stands in a small cell of its own and gets thinner towards its end
  const grid = varying(p).div(part === 'head' ? 0.00056 : 0.00082), cell = floor(grid), thin = step(fract(grid).sub(0.5).length(), mix(float(0.87), float(0.42), h)), hair = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)), kind = fract(hair.mul(91.7)), q = varying(p), N = varying(n), X = abs(q.x);
  m.opacityNode = step(h.mul(0.97), hair.mul(0.8).add(0.2)).mul(thin).max(step(h, 0.001));
  // a red tabby: sandy hair, broken rusty bands, cream below, white bib and socks with ragged edges
  const w = texture(noiseTexture(), q.xy.add(q.zz.mul(0.6)).mul(2.3)), w2 = texture(noiseTexture(), q.zy.add(q.xx.mul(0.7)).mul(6)), v = w.r.sub(0.5), rag = w2.r.sub(0.5), SAND = vec3(0.47, 0.245, 0.105), RUST = vec3(0.265, 0.098, 0.034), CREAM = vec3(0.6, 0.42, 0.25), SNOW = vec3(0.7, 0.66, 0.59);
  let band, white, pale = float(0);
  if (part === 'body') {
    band = smoothstep(0.1, 0.9, sin(q.y.mul(0.5).sub(q.z).mul(250).add(v.mul(15)).add(X.mul(30)))).mul(smoothstep(0.02, -0.005, q.z)).mul(smoothstep(0.3, 0.55, w2.g).mul(0.7).add(0.3)); band = band.max(smoothstep(0.016, 0.004, X.add(rag.mul(0.008))).mul(smoothstep(0, -0.4, N.z)));
    band = band.max(smoothstep(0.35, 0.95, sin(q.y.mul(330).add(v.mul(10)))).mul(step(0.01, q.z)).mul(smoothstep(0.16, 0.12, q.y)).mul(0.5));
    pale = smoothstep(0.03, 0.055, q.z.add(rag.mul(0.02))).max(smoothstep(0.06, 0.03, q.y)).mul(0.8);
    white = smoothstep(0.03, 0.016, X.add(rag.mul(0.035)).add(v.mul(0.02))).mul(smoothstep(0.02, 0.035, q.z)).mul(smoothstep(0.12, 0.16, q.y)).max(smoothstep(0.034, 0.024, q.y.add(rag.mul(0.02))).mul(smoothstep(-0.03, 0, q.z)));
  } else if (part === 'head') {
    const top = smoothstep(0.05, 0.057, q.y).mul(ear.oneMinus()), cheek = smoothstep(0.023, 0.03, X).mul(smoothstep(0.05, 0.04, q.y)).mul(smoothstep(0.03, 0.018, q.z));
    // the M on the brow, lines from the corners of the eyes, rings on the nape
    band = smoothstep(0.25, 0.9, sin(X.sub(q.y.mul(0.16)).mul(760).add(2.6).add(v.mul(4)))).mul(top).mul(0.85).max(smoothstep(0.25, 0.9, sin(q.y.mul(560).add(q.z.mul(260)).add(v.mul(5)))).mul(cheek).mul(0.85)).max(smoothstep(0.2, 0.9, sin(q.z.mul(300).add(v.mul(7)))).mul(smoothstep(-0.008, -0.02, q.z)).mul(0.7));
    const u = q.sub(vec3(0, 0.0135, 0.05)); white = smoothstep(0.0215, 0.0145, u.mul(vec3(0.95, 1.12, 0.8)).length().add(rag.mul(0.009))).max(smoothstep(0.007, -0.002, q.y.add(rag.mul(0.01))).mul(smoothstep(-0.005, 0.015, q.z)));
    pale = smoothstep(0.02, 0.0125, vec3(X, q.y.sub(0.004), q.z).sub(vec3(...EYE)).length()).mul(0.75).max(smoothstep(0.03, 0.02, u.length()).mul(0.8));
  } else { band = smoothstep(0, 0.8, sin(uv().x.mul(70).add(v.mul(5)))).mul(0.85).max(smoothstep(0.92, 0.97, uv().x)); white = float(0); }
  // single hairs differ: some light to the tip, some dark
  let c = mix(mix(mix(SAND, CREAM, pale), RUST, band.mul(0.82)), SNOW, white); c = mix(c, c.mul(vec3(0.62, 0.54, 0.46)), step(0.8, kind).mul(white.mul(0.8).oneMinus()).mul(0.7)); c = mix(c, CREAM.mul(1.15), step(kind, 0.14).mul(h).mul(0.5));
  if (part === 'head') {
    c = mix(c, vec3(0.66, 0.41, 0.33), ear.mul(smoothstep(0.1, 0.5, N.z)).mul(0.75));
    // dark skin along the lids, the line under the nose and the lips
    const a = X.sub(EYE[0]), b = q.y.sub(EYE[1]), d = q.z.sub(EYE[2]), u0 = a.mul(cs).sub(d.mul(sn)), eu = u0.mul(ct).add(b.mul(st)), ev = b.mul(ct).sub(u0.mul(st)), W = eu.div(SLIT[0] * 1.09).pow2().oneMinus(), gap = max(ev.sub(W.mul(SLIT[1])), ev.negate().sub(W.mul(SLIT[2])));
    c = mix(c, vec3(0.035, 0.018, 0.012), smoothstep(0.0012, 0.0004, gap).mul(step(eyeAt2(q, X), EYE_R + 0.004)));
    const front = step(0.045, q.z), line = smoothstep(0.0009, 0.0003, X).mul(step(q.y, 0.0245)).mul(step(0.0145, q.y)), lip = smoothstep(0.001, 0.0002, abs(q.y.sub(0.0128).add(sin(X.mul(290)).mul(0.0013)))).mul(step(X, 0.0115)); c = mix(c, vec3(0.1, 0.05, 0.04), line.max(lip).mul(front).mul(0.75));
  }
  c = c.mul(mix(mix(float(part === 'head' ? 0.5 : 0.3), float(0.68), white.max(ear)), float(1.12), h.pow(0.7))).mul(hair.mul(0.34).add(0.8)).mul(w.g.mul(0.3).add(0.84));
  // light shines through the tips at the rim
  const rim = T.normalView.dot(T.positionViewDirection).abs().oneMinus().pow(3); c = c.mul(rim.mul(h).mul(0.45).add(1));
  if (part === 'body') c = c.mul(smoothstep(-0.01, 0.06, q.y).mul(0.4).add(0.6)).mul(smoothstep(0.335, 0.27, q.y).mul(0.35).add(0.65)); void min;
  m.colorNode = c.mul(damp(0.8)); return m;
}
const eyeAt2 = (q: any, X: any) => T.vec3(X, q.y, q.z).sub(T.vec3(...EYE)).length();
/** An amber eye: rings of colour, a slit that narrows in the light, and the lids that close over it. */
function eyeball() {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }), { positionGeometry: p, vec2, vec3, mix, smoothstep, step, abs, texture, atan } = T;
  const e = p.div(EYE_R), q = e.xy.sub(LOOK), r = q.length(), a = atan(q.y, q.x), fibre = texture(noiseTexture(), vec2(a.mul(1.3), r.mul(0.2)));
  // yellow-green round the pupil, amber outside, in the shade of the upper lid
  const slit = vec2(q.x.div(PUPIL), q.y.div(0.6)).length(), iris = mix(vec3(0.34, 0.37, 0.085), vec3(0.42, 0.26, 0.045), smoothstep(0.3, 0.72, r)).mul(fibre.r.mul(1.1).add(0.4));
  let c = mix(iris, vec3(0.003), smoothstep(1.07, 0.93, slit)); c = mix(c, vec3(0.015, 0.01, 0.007), smoothstep(0.74, 0.86, r)).mul(smoothstep(0.68, 0.1, e.y).mul(0.62).add(0.38));
  const hi = OPEN.mul(0.86), lo = OPEN.mul(0.76), lid = step(hi, e.y).max(step(lo, e.y.negate())), rim = smoothstep(0.13, 0.05, e.y.sub(hi).abs().min(e.y.add(lo).abs()));
  m.colorNode = mix(c, mix(vec3(0.42, 0.25, 0.13), vec3(0.03, 0.016, 0.01), rim), lid); m.roughnessNode = mix(T.float(0.06), T.float(0.9), lid); m.clearcoatNode = lid.oneMinus(); void abs; return m;
}

const eased = (t: number) => t * t * (3 - 2 * t);
export class Cat {
  private group = new THREE.Group(); private neck = new THREE.Group(); private shells: THREE.InstancedMesh[] = []; private v = new THREE.Vector3(); private q = new THREE.Vector3(); private eye = new THREE.Vector3();
  private time = 0; private blink = 2; private shut = 0; private glance = 0; private want = [0, 0]; private yaw = 0; private pitch = 0; private flick = 3; private beat = 0; private joy = 0; private meowed = -99;
  private up = 0; readonly x: number; readonly z: number;
  constructor(scene: THREE.Scene, at: THREE.Matrix4, spot: V, turn: number, lean = 0) {
    const g = this.group; this.v.set(...spot).applyMatrix4(at); this.x = this.v.x; this.z = this.v.z;
    g.position.copy(this.v); g.rotation.y = Math.atan2(at.elements[8], at.elements[10]) + turn; g.rotation.order = 'YXZ'; g.rotation.x = -lean; g.scale.setScalar(1.12); g.add(this.neck); this.neck.position.set(...NECK); this.neck.rotation.order = 'YXZ'; this.neck.scale.setScalar(HEAD); scene.add(g);
    const shell = (geo: THREE.BufferGeometry, part: 'body' | 'head' | 'tail', to: THREE.Object3D) => {
      const coat = fur(part), m = new THREE.InstancedMesh(geo, coat, SHELLS), one = new THREE.Matrix4(); for (let i = 0; i < SHELLS; i++) m.setMatrixAt(i, one);
      m.frustumCulled = false; m.receiveShadow = true; m.layers.set(LAYER.detail); to.add(m); this.shells.push(m);
      // the bare skin throws the shadow and stands in for the cat where the shade in corners is worked out
      const s = new THREE.InstancedMesh(geo, coat, 1); s.setMatrixAt(0, one); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; to.add(s);
    };
    shell(skin(body, [-0.095, -0.006, -0.18], [0.095, 0.352, 0.09], 0.0036), 'body', g); shell(skin(head, [-0.05, -0.016, -0.055], [0.05, 0.113, 0.07], 0.00125), 'head', this.neck); shell(tail(), 'tail', g);
    const eye = eyeball(), ball = new THREE.SphereGeometry(EYE_R, 40, 28);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(ball, eye); m.position.set(s * EYE[0], EYE[1], EYE[2]); m.rotation.y = s * 0.2; m.castShadow = false; this.neck.add(m); }
    // the nose: a soft triangle with two nostrils
    const leather = new THREE.SphereGeometry(1, 28, 20), np = leather.attributes.position; for (let i = 0; i < np.count; i++) { const y = np.getY(i); np.setXYZ(i, np.getX(i) * 0.0043 * (0.72 + 0.34 * y), y * 0.0031, np.getZ(i) * 0.0026); } leather.computeVertexNormals(); leather.translate(0, 0.0279, 0.0628);
    const nose = merge([paint(leather, 0xa9675c), ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(1, 12, 8).scale(0.0009, 0.0007, 0.0008).translate(s * 0.0021, 0.0274, 0.0648), 0x2a1210))]), nm = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.5 }); this.neck.add(new THREE.Mesh(nose, nm));
    // whiskers droop towards their ends
    const hairs: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const row = i % 3, k = (i / 3) | 0, L = 0.05 + ((i * 7) % 5) * 0.004, y = 0.0215 - row * 0.0026, a = new THREE.Vector3(s * (0.0105 + k * 0.0026), y, 0.0585 - k * 0.0034), up = 0.13 - row * 0.16;
      const c = new THREE.QuadraticBezierCurve3(a, a.clone().add(new THREE.Vector3(s * L * 0.55, L * (up + 0.1), L * 0.12)), a.clone().add(new THREE.Vector3(s * L, L * (up - 0.12), -L * (0.12 + k * 0.1)))), t = new THREE.TubeGeometry(c, 10, 0.00022, 4), p = t.attributes.position;
      for (let j = 0; j < p.count; j++) { const u = Math.floor(j / 5) / 10, o = c.getPoint(u), f = 1 - u * 0.75; p.setXYZ(j, o.x + (p.getX(j) - o.x) * f, o.y + (p.getY(j) - o.y) * f, o.z + (p.getZ(j) - o.z) * f); }
      hairs.push(paint(t, 0xf4f1ea));
    }
    // the shade right under it
    const gloom = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000 }); gloom.opacityNode = T.smoothstep(0.5, 0.12, T.uv().sub(0.5).length()).mul(0.62);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.4).rotateX(-Math.PI / 2).translate(0.015, 0.003, -0.02), gloom); shade.layers.set(LAYER.detail); g.add(shade);
    const w = new THREE.Mesh(merge(hairs), nm); w.layers.set(LAYER.detail); this.neck.add(w);
    // the materials would raise a tilted head along its own axis, so the whole cat is set on the land here
    this.up = relief(this.x, this.z); g.position.y += this.up; g.traverse((o) => { o.userData.still = true; });
  }
  away(x: number, z: number) { return hypot(x - this.x, z - this.z); }
  near(x: number, z: number, y: number) { return this.away(x, z) < 1.35 && y < 1; }
  stroke() { this.joy = 6; }
  /** `from` is where the viewer looks from. Returns true when the cat greets somebody who has just come up. */
  update(dt: number, from: THREE.Vector3, onFoot: boolean) {
    const eye = this.eye.copy(from); eye.y += this.up;
    const far = eye.distanceTo(this.group.position); this.group.visible = far < 90; if (!this.group.visible) return false;
    // fewer shells from afar, where single hairs cannot be told apart
    for (const m of this.shells) m.count = far < 7 ? SHELLS : far < 16 ? 14 : 8;
    this.time += dt; this.joy = max(0, this.joy - dt); const glad = eased(min(1, this.joy, (6 - this.joy) * 2.5));
    BREATH.value = Math.sin(this.time * (glad > 0.1 ? 3.4 : 2.1)) + (glad ? Math.sin(this.time * 150) * 0.12 * glad : 0);
    if ((this.blink -= dt) < 0) { this.blink = 2.5 + Math.random() * 5; this.shut = 0.32; }
    this.shut = max(0, this.shut - dt); OPEN.value = min(1 - Math.sin((this.shut / 0.32) * Math.PI), 1 - glad * 0.96) * (0.9 - 0.12 * Math.sin(this.time * 0.13) ** 2);
    // the tip of the tail twitches now and then
    if ((this.flick -= dt) < 0) { this.flick = 2 + Math.random() * 6; this.beat = 1.6; }
    this.beat = max(0, this.beat - dt); FLICK.value = Math.sin(((1.6 - this.beat) / 1.6) * Math.PI * 3) * Math.sin((this.beat / 1.6) * Math.PI);
    const p = this.group.worldToLocal(this.q.copy(eye)).sub(this.neck.position), yaw = Math.atan2(p.x, p.z), seen = onFoot && far < 7 && abs(yaw) < 1.9;
    if (seen) this.want = [max(-1.15, min(1.15, yaw)), max(-0.65, min(0.3, -Math.atan2(p.y - 0.03, hypot(p.x, p.z))))];
    else if ((this.glance -= dt) < 0) { this.glance = 2 + Math.random() * 5; this.want = [(Math.random() - 0.5) * 1.7, (Math.random() - 0.6) * 0.35]; }
    const k = 1 - Math.exp(-dt * 4.5), y0 = this.yaw; this.yaw += (this.want[0] - this.yaw) * k; this.pitch += (this.want[1] - this.pitch) * k;
    this.neck.rotation.set(this.pitch - glad * 0.22, this.yaw + Math.sin(this.time * 2.1) * 0.13 * glad, Math.sin(this.time * 2.1 + 0.8) * 0.24 * glad + (this.yaw - y0) * 0.6);
    // the eyes get there before the head does
    LOOK.value.set(max(-0.3, min(0.3, (this.want[0] - this.yaw) * 0.6)), max(-0.2, min(0.2, -(this.want[1] - this.pitch) * 0.6)));
    if (seen && far < 3.2 && this.time - this.meowed > 45) { this.meowed = this.time; return true; }
    return false;
  }
}
/** How wide the pupils are, 0 in the sun, 1 in the dark. */
export const pupils = (k: number) => { PUPIL.value = 0.15 + k * 0.32; };
