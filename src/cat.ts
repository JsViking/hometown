// A ginger cat that sits by entrance 4 of 2 к2: a smooth body drawn out of soft balls and rods, fur made of thin shells, eyes with slit pupils.
// It breathes, blinks, flicks its tail, watches whoever comes near and purrs when stroked.
import * as THREE from 'three/webgpu';
import { T, merge, noiseTexture, paint } from './util';
import { LAYER } from './view';
import { damp } from './weather';
import { relief } from './relief';
import type { Collision } from './collision';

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
const NECK: V = [0, 0.312, 0.05], HEAD = 1.2;
const body: Shape = (X, y, z) => {
  const x = abs(X);
  let d = join(egg(x, y, z, [0, 0.088, -0.07], [0.082, 0.082, 0.096]), rod(x, y, z, [0, 0.12, -0.055], [0, 0.232, 0.028], 0.076, 0.055), 0.05);
  d = join(d, egg(x, y, z, [0, 0.185, 0.036], [0.05, 0.062, 0.042]), 0.04);
  d = join(d, rod(x, y, z, [0, 0.23, 0.026], [0, 0.312, 0.04], 0.05, 0.036), 0.03);
  d = join(d, egg(x, y, z, [0.066, 0.07, -0.03], [0.034, 0.064, 0.076]), 0.018); // thighs
  d = join(d, join(rod(x, y, z, [0.034, 0.185, 0.05], [0.031, 0.09, 0.072], 0.026, 0.0165), rod(x, y, z, [0.031, 0.09, 0.072], [0.029, 0.018, 0.074], 0.0165, 0.0135), 0.008), 0.02); // front legs
  d = join(d, egg(x, y, z, [0.029, 0.0125, 0.088], [0.0165, 0.013, 0.023]), 0.008);
  d = join(d, rod(x, y, z, [0.077, 0.013, -0.03], [0.071, 0.012, 0.052], 0.013, 0.0125), 0.01); // hind paws
  // toes
  for (const [px, pz] of [[0.029, 0.108], [0.071, 0.062]]) d = max(d, 0.0022 - hypot(abs(x - px) - 0.0052, z - pz - 0.004)); 
  return d;
};
const EYE: V = [0.0212, 0.0345, 0.0465], EYE_R = 0.0112;
const head: Shape = (X, y, z) => {
  const x = abs(X);
  let d = egg(x, y, z, [0, 0.034, 0.01], [0.0445, 0.0455, 0.046]);
  d = join(d, egg(x, y, z, [0.024, 0.016, 0.028], [0.025, 0.021, 0.024]), 0.014);
  d = join(d, rod(x, y, z, [0, 0.043, 0.046], [0, 0.0235, 0.063], 0.0125, 0.0082), 0.014);
  d = join(d, egg(x, y, z, [0.0095, 0.0115, 0.0575], [0.0135, 0.0105, 0.0125]), 0.006);
  d = join(d, egg(x, y, z, [0, 0.0015, 0.05], [0.0125, 0.0085, 0.0125]), 0.006);
  // ears, hollow in front
  const u = (z + 0.002 - (y - 0.06) * -0.12) * 1.9, ear = rod(x, y, u, [0.0265, 0.058, 0], [0.041, 0.107, 0], 0.0215, 0.0028), cup = rod(x, y, u, [0.0265, 0.062, 0.017], [0.0403, 0.103, 0.0075], 0.0172, 0.0018);
  d = join(d, max(ear, -cup) * 0.75, 0.008);
  const o = 0.0014 - (hypot(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R); // room for the eyes
  return max(d, o);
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
const TAIL: V[] = [[0, 0.05, -0.13], [0.035, 0.026, -0.172], [0.095, 0.021, -0.168], [0.137, 0.02, -0.105], [0.143, 0.02, -0.025], [0.122, 0.02, 0.05], [0.082, 0.021, 0.106], [0.03, 0.022, 0.13]];
/** The tail lies round the body; `uv.x` runs from its root to its tip. */
function tail() {
  const curve = new THREE.CatmullRomCurve3(TAIL.map((p) => new THREE.Vector3(...p))), N = 64, M = 14, pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [], p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N, r = 0.0135 * sqrt(max(0, 1 - max(0, (u - 0.93) / 0.07) ** 2)) * (1 - u * 0.12); curve.getPointAt(u, p); curve.getTangentAt(u, t); a.crossVectors(up, t).normalize(); b.crossVectors(t, a);
    for (let j = 0; j <= M; j++) { const q = (j / M) * 2 * Math.PI, c = Math.cos(q), s = Math.sin(q); nor.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); pos.push(p.x + (a.x * c + b.x * s) * r, p.y + (a.y * c + b.y * s) * r, p.z + (a.z * c + b.z * s) * r); uv.push(u, j / M); }
    if (i < N) for (let j = 0; j < M; j++) { const o = i * (M + 1) + j; index.push(o, o + 1, o + M + 2, o, o + M + 2, o + M + 1); }
  }
  const g = new THREE.BufferGeometry(); for (const [n, v, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); g.setIndex(index); return g;
}

const BREATH = T.uniform(0), FLICK = T.uniform(0), OPEN = T.uniform(1), PUPIL = T.uniform(0.3), LOOK = T.uniform(new THREE.Vector2());
const SHELLS = 26;
/** Fur: the skin drawn many times, each time a little further out, with ever fewer hairs left. */
function fur(part: 'body' | 'head' | 'tail') {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, alphaTest: 0.5 }), { positionGeometry: p, normalGeometry: n, varying, float, vec3, mix, smoothstep, step, abs, sin, fract, floor, dot, texture, uv, instanceIndex, min, max } = T;
  const h = varying(float(instanceIndex).div(SHELLS - 1)), tuft = texture(noiseTexture(), p.xz.add(p.yy.mul(0.7)).mul(3.1)).level(0);
  const ear = part === 'head' ? smoothstep(0.074, 0.084, p.y) : float(0), face = part === 'head' ? smoothstep(0.03, 0.058, p.z) : float(0);
  const long = part === 'tail' ? float(0.0125) : part === 'head' ? mix(mix(float(0.0068), float(0.0022), face), float(0.0018), ear) : mix(float(0.003), float(0.0105), smoothstep(0.02, 0.1, p.y)).add(smoothstep(0.02, 0.06, p.z).mul(smoothstep(0.13, 0.2, p.y)).mul(0.003)).mul(smoothstep(0.35, 0.27, p.y).mul(0.55).add(0.45));
  // hair lies down the back, and away from the nose on the head
  const lie = part === 'head' ? vec3(p.x.mul(6), -0.25, -0.9) : part === 'tail' ? vec3(p.z.negate(), 0, p.x).normalize() : vec3(0, -0.85, -0.25), comb = lie.sub(n.mul(dot(lie, n))).add(tuft.rgb.sub(0.5).mul(0.9));
  let at = p.add(n.add(comb.mul(h).mul(0.85)).mul(h).mul(long));
  if (part === 'body') at = at.add(vec3(n.x, 0, n.z).mul(BREATH).mul(smoothstep(0.05, 0.13, p.y)).mul(smoothstep(0.27, 0.2, p.y)).mul(0.0022));
  if (part === 'tail') { const t = smoothstep(0.62, 1, uv().x); at = at.add(vec3(FLICK.mul(-0.3), abs(FLICK), FLICK.mul(0.35)).mul(t.mul(t)).mul(0.055)); }
  m.positionNode = at;
  // every hair stands in a small cell of its own
  const grid = varying(p).div(part === 'head' ? 0.00068 : 0.00115), cell = floor(grid), thin = step(fract(grid).sub(0.5).length(), mix(float(0.86), float(0.5), h)), hair = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)), q = varying(p), N = varying(n);
  m.opacityNode = step(h.mul(0.96), hair.mul(0.88).add(0.12)).mul(thin).max(step(h, 0.001));
  // ginger with darker bands, white on the chest, the muzzle and the paws
  const w = texture(noiseTexture(), q.xy.add(q.zz.mul(0.6)).mul(2.3)), v = w.r.sub(0.5), LIGHT = vec3(0.6, 0.27, 0.085), BAND = vec3(0.3, 0.095, 0.022), SNOW = vec3(0.78, 0.74, 0.67);
  let band, white;
  if (part === 'body') {
    band = sin(q.y.mul(0.55).sub(q.z).mul(205).add(v.mul(9)).add(abs(q.x).mul(28))); band = smoothstep(0.05, 0.75, band).mul(smoothstep(0.045, 0.02, q.z)).max(smoothstep(0.014, 0.005, abs(q.x)).mul(smoothstep(0, -0.4, N.z)));
    const leg = sin(q.y.mul(300).add(v.mul(6))); band = band.max(smoothstep(0.3, 0.9, leg).mul(step(0.04, q.z)).mul(smoothstep(0.17, 0.13, q.y)).mul(0.6));
    white = smoothstep(0.036, 0.024, abs(q.x).add(v.mul(0.03))).mul(smoothstep(0.035, 0.05, q.z)).mul(smoothstep(0.1, 0.125, q.y)).max(smoothstep(0.042, 0.032, q.y.add(v.mul(0.02))).mul(smoothstep(-0.03, 0.0, q.z)));
  } else if (part === 'head') {
    const top = smoothstep(0.045, 0.056, q.y).mul(smoothstep(0.088, 0.076, q.y)), side = smoothstep(0.028, 0.036, abs(q.x)).mul(smoothstep(0.045, 0.035, q.y));
    band = smoothstep(0.2, 0.8, sin(abs(q.x).mul(560).add(1.5).add(v.mul(3)))).mul(top).max(smoothstep(0.2, 0.85, sin(q.y.mul(470).add(q.z.mul(120)).add(v.mul(3)))).mul(side)).max(smoothstep(0.2, 0.8, sin(q.z.mul(260).add(v.mul(5)))).mul(smoothstep(0.0, -0.012, q.z)));
    const u = q.sub(vec3(0, 0.004, 0.06)); white = smoothstep(0.027, 0.0215, u.mul(vec3(0.95, 1.1, 0.9)).length().add(v.mul(0.006))).max(smoothstep(0.004, -0.004, q.y).mul(smoothstep(0, 0.02, q.z)));
    // pale rims round the eyes
    const e = vec3(abs(q.x), q.y, q.z).sub(vec3(...EYE)).length(); white = white.max(smoothstep(0.0165, 0.0135, e).mul(0.55));
  } else { band = smoothstep(-0.1, 0.6, sin(uv().x.mul(62).add(v.mul(3)))).max(smoothstep(0.93, 0.97, uv().x)); white = float(0); }
  let c = mix(mix(LIGHT, BAND, band.mul(0.85)), SNOW, white);
  if (part === 'head') {
    const inner = ear.mul(smoothstep(0.15, 0.6, N.z)); c = mix(c, vec3(0.62, 0.3, 0.24), inner.mul(0.75));
    const e = vec3(abs(q.x), q.y, q.z).sub(vec3(...EYE)).length(); c = mix(c, vec3(0.05, 0.022, 0.014), smoothstep(EYE_R + 0.0022, EYE_R + 0.001, e)); // dark lids
    const front = step(0.055, q.z), line = smoothstep(0.0011, 0.0004, abs(q.x)).mul(step(q.y, 0.0205)).mul(step(0.007, q.y)), mouth = smoothstep(0.0011, 0.0004, abs(q.y.sub(0.0062).sub(sin(abs(q.x).mul(170)).abs().mul(-0.002)))).mul(step(abs(q.x), 0.0165)); c = mix(c, vec3(0.13, 0.05, 0.04), line.max(mouth).mul(front).mul(0.8));
  }
  // darker between the hairs, each hair a little different
  c = c.mul(mix(float(0.36), float(1.08), h.pow(0.75))).mul(hair.mul(0.3).add(0.85)).mul(w.g.mul(0.24).add(0.88));
  // light shines through the tips at the rim
  const rim = T.normalView.dot(T.positionViewDirection).abs().oneMinus().pow(3); c = c.mul(rim.mul(h).mul(0.5).add(1));
  if (part === 'body') c = c.mul(smoothstep(-0.01, 0.05, q.y).mul(0.35).add(0.65)); void min; void max;
  m.colorNode = c.mul(damp(0.9)); return m;
}
/** An amber eye: rings of colour, a slit that narrows in the light, and the lids that close over it. */
function eyeball() {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }), { positionGeometry: p, vec2, vec3, mix, smoothstep, step, abs, texture, atan } = T;
  const e = p.div(EYE_R), q = e.xy.sub(LOOK), r = q.length(), a = atan(q.y, q.x), fibre = texture(noiseTexture(), vec2(a.mul(0.9), r.mul(0.25)));
  const slit = vec2(q.x.div(PUPIL), q.y.div(0.66)).length(), iris = mix(vec3(0.95, 0.62, 0.08), vec3(0.55, 0.62, 0.13), smoothstep(0.3, 0.75, r)).mul(fibre.r.mul(0.7).add(0.62));
  let c = mix(iris, vec3(0.004), smoothstep(1.06, 0.94, slit)); c = mix(c, vec3(0.02, 0.012, 0.008), smoothstep(0.86, 0.97, r));
  const bend = e.x.mul(e.x), lid = step(OPEN.mul(0.98).mul(bend.mul(0.55).oneMinus()), e.y.add(0.03)).max(step(OPEN.mul(0.8).mul(bend.mul(0.5).oneMinus()), e.y.negate().sub(0.03)));
  m.colorNode = mix(c, vec3(0.42, 0.19, 0.07), lid); m.roughnessNode = mix(T.float(0.06), T.float(0.9), lid); m.clearcoatNode = lid.oneMinus(); void abs; return m;
}

const eased = (t: number) => t * t * (3 - 2 * t);
export class Cat {
  private group = new THREE.Group(); private neck = new THREE.Group(); private shells: THREE.InstancedMesh[] = []; private v = new THREE.Vector3(); private q = new THREE.Vector3(); private eye = new THREE.Vector3();
  private time = 0; private blink = 2; private shut = 0; private glance = 0; private want = [0, 0]; private yaw = 0; private pitch = 0; private flick = 3; private beat = 0; private joy = 0; private meowed = -99;
  private up = 0; readonly x: number; readonly z: number;
  constructor(scene: THREE.Scene, col: Collision, at: THREE.Matrix4, spot: V, turn: number) {
    const g = this.group; this.v.set(...spot).applyMatrix4(at); this.x = this.v.x; this.z = this.v.z;
    g.position.copy(this.v); g.rotation.y = Math.atan2(at.elements[8], at.elements[10]) + turn; g.add(this.neck); this.neck.position.set(...NECK); this.neck.rotation.order = 'YXZ'; this.neck.scale.setScalar(HEAD); scene.add(g);
    const shell = (geo: THREE.BufferGeometry, part: 'body' | 'head' | 'tail', to: THREE.Object3D) => {
      const m = new THREE.InstancedMesh(geo, fur(part), SHELLS), one = new THREE.Matrix4(); for (let i = 0; i < SHELLS; i++) m.setMatrixAt(i, one);
      m.frustumCulled = false; m.receiveShadow = true; m.layers.set(LAYER.detail); to.add(m); this.shells.push(m);
      // a plain copy a little fuller than the skin throws the shadow
      const s = new THREE.Mesh(geo, new THREE.MeshStandardNodeMaterial()); s.castShadow = true; s.layers.set(LAYER.shadow); to.add(s);
    };
    shell(skin(body, [-0.125, -0.006, -0.19], [0.125, 0.35, 0.13], 0.0048), 'body', g); shell(skin(head, [-0.062, -0.024, -0.05], [0.062, 0.118, 0.082], 0.0021), 'head', this.neck); shell(tail(), 'tail', g);
    const eye = eyeball(), ball = new THREE.SphereGeometry(EYE_R, 40, 28);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(ball, eye); m.position.set(s * EYE[0], EYE[1], EYE[2]); m.rotation.y = s * 0.2; this.neck.add(m); }
    const nose = paint(new THREE.SphereGeometry(1, 24, 16).scale(0.0048, 0.0034, 0.0032).translate(0, 0.0228, 0.0712), 0xc9786c), nm = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.42 }); this.neck.add(new THREE.Mesh(nose, nm));
    // whiskers droop towards their ends
    const hairs: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const row = i % 3, k = (i / 3) | 0, L = 0.05 + ((i * 7) % 5) * 0.004, y = 0.0155 - row * 0.0034, a = new THREE.Vector3(s * (0.014 + k * 0.003), y, 0.0655 - k * 0.003), up = 0.13 - row * 0.16;
      const c = new THREE.QuadraticBezierCurve3(a, a.clone().add(new THREE.Vector3(s * L * 0.55, L * (up + 0.1), L * 0.12)), a.clone().add(new THREE.Vector3(s * L, L * (up - 0.12), -L * (0.12 + k * 0.1)))), t = new THREE.TubeGeometry(c, 10, 0.00034, 4), p = t.attributes.position;
      for (let j = 0; j < p.count; j++) { const u = Math.floor(j / 5) / 10, o = c.getPoint(u), f = 1 - u * 0.75; p.setXYZ(j, o.x + (p.getX(j) - o.x) * f, o.y + (p.getY(j) - o.y) * f, o.z + (p.getZ(j) - o.z) * f); }
      hairs.push(paint(t, 0xf4f1ea));
    }
    // the shade right under it
    const gloom = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000 }); gloom.opacityNode = T.smoothstep(0.5, 0.12, T.uv().sub(0.5).length()).mul(0.62);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.46).rotateX(-Math.PI / 2).translate(0.015, 0.003, -0.02), gloom); shade.layers.set(LAYER.detail); g.add(shade);
    const w = new THREE.Mesh(merge(hairs), nm); w.layers.set(LAYER.detail); this.neck.add(w);
    col.disc(this.x, this.z, 0.13);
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
    this.shut = max(0, this.shut - dt); OPEN.value = min(1 - Math.sin((this.shut / 0.32) * Math.PI), 1 - glad * 0.93) * 0.86;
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
export const pupils = (k: number) => { PUPIL.value = 0.12 + k * 0.32; };
