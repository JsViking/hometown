import * as THREE from 'three/webgpu';
import { town, REGION, PLAY, isCarRoad, isStreet, along, inside, segDist, type P2 } from './map';
import { AMOUNT, nearby, asphaltAt, surfaceAt, groundNormal, onBox, layer } from './textures';
import { T, noiseTexture, paint, painted } from './util';
import { YARD } from './yard';
import { CELL, relief } from './relief';
import { WEAR, trodden, type KerbLine } from './wear';

/** How far the road lies below the lawns, the pavements and the top of the kerb. */
export const KERB = 0.14;

const N = 4096, S = N / REGION.size;
const px = (p: P2): P2 => [(p[0] - REGION.x) * S, (p[1] - REGION.z) * S];

function trace(g: CanvasRenderingContext2D, pts: P2[], close = false) {
  g.beginPath();
  pts.forEach((p, i) => { const [x, y] = px(p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  if (close) g.closePath();
}

export interface Ground {
  mask: THREE.CanvasTexture;
  /** The kerb stones, for the dust in front of them. */
  kerbs: KerbLine[];
  /** For shaders: 0 to 1 at a point of the plan, over a half inside the kerbs of a road. */
  road(w: any): any;
  /** red = asphalt, green = paving, blue = sport and play surfaces; 0..255 */
  sample(x: number, z: number, channel: 0 | 1 | 2): number;
  /** Height of the surface over the land: 0 on lawns and pavements, less on the road and where a path comes down to it. */
  level(x: number, z: number): number;
}

/** Paints roads, paths and yards into one mask, then builds the ground plane, kerbs and markings from it. */
export function buildGround(scene: THREE.Scene): Ground {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#00f';
  for (const a of town.areas) if (['playground', 'pitch', 'track', 'fitness_station'].includes(a.kind)) { trace(g, a.pts, true); g.fill(); }
  g.strokeStyle = '#0ff';
  for (const r of town.rails) { trace(g, r); g.lineWidth = 4.2 * S; g.stroke(); }
  for (const r of town.roads) if (!isCarRoad(r) && !r.tunnel) { g.strokeStyle = r.asphalt ? '#ff0' : '#0f0'; trace(g, r.pts); g.lineWidth = r.width * S; g.stroke(); }
  // pavements beside the streets
  g.strokeStyle = '#0f0';
  for (const r of town.roads) if (isStreet(r) && r.kind !== 'residential' && !r.verge) { trace(g, r.pts); g.lineWidth = (r.width + 4.4) * S; g.stroke(); }
  g.fillStyle = '#000';
  for (const p of YARD.lawns) { trace(g, p, true); g.fill(); }
  g.strokeStyle = g.fillStyle = '#f00';
  for (const a of town.areas) if (a.kind === 'parking') { trace(g, a.pts, true); g.fill(); }
  for (const p of YARD.asphalt) { trace(g, p, true); g.fill(); }
  for (const r of town.roads) if (isCarRoad(r)) { trace(g, r.pts); g.lineWidth = r.width * S; g.stroke(); }
  // asphalt pavements, up behind the kerb; red + green reads as a lighter asphalt
  g.fillStyle = '#ff0';
  for (const p of YARD.walks) { trace(g, p, true); g.fill(); }
  // paved places at the bus stops on the grass strip
  for (const r of town.roads) if (r.verge) for (const [x, z] of town.stops) for (let i = 0; i + 1 < r.pts.length; i++) {
    const [a, b] = [r.pts[i], r.pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, t = (x - a[0]) * dx + (z - a[1]) * dz, o = (z - a[1]) * dx - (x - a[0]) * dz, k = Math.sign(o);
    if (t < 0 || t > L || Math.abs(o) > 25) continue;
    trace(g, [[-6, 4.4], [6, 4.4], [6, 9.9], [-6, 9.9]].map(([u, v]): P2 => [a[0] + dx * (t + u) - dz * v * k, a[1] + dz * (t + u) + dx * v * k]), true); g.fill();
  }
  // a paved apron under and around every building
  g.fillStyle = g.strokeStyle = '#0f0'; g.lineJoin = 'miter';
  g.globalCompositeOperation = 'lighten';
  for (const b of town.buildings) { trace(g, b.outer, true); g.fill(); g.lineWidth = 1.8 * S; g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  const img = g.getImageData(0, 0, N, N).data;
  const road = roadShape(img);
  const lines: KerbLine[] = [];
  scene.add(kerbs(road, lines));

  const mask = new THREE.CanvasTexture(c);
  mask.flipY = false; mask.anisotropy = 8; mask.generateMipmaps = true; mask.minFilter = THREE.LinearMipmapLinearFilter;
  mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping;

  const { texture, positionWorld, vec2, vec3, float, mix, smoothstep, fract, abs, min, max } = T;
  const mat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.95, specularIntensity: 0.15 });
  const w = positionWorld.xz;
  const at = w.sub(vec2(REGION.x, REGION.z)).div(REGION.size), off = abs(at.sub(0.5));
  // nothing but grass beyond the mapped square
  const m = texture(mask, at).mul(T.step(max(off.x, off.y), 0.498));
  const n = (s: number) => texture(noiseTexture(), w.mul(s));
  const big = n(0.011), mid = n(0.07), fine = n(0.55);
  const asphaltK = smoothstep(0.35, 0.65, m.r), pave = smoothstep(0.35, 0.65, m.g), blue = smoothstep(0.35, 0.65, m.b);
  let grass = mix(vec3(0.055, 0.115, 0.022), vec3(0.125, 0.2, 0.04), mid.r.mul(0.6).add(big.g.mul(0.5)).clamp(0, 1));
  grass = mix(grass, vec3(0.2, 0.155, 0.095), smoothstep(0.62, 0.82, mid.b.mul(0.7).add(big.r.mul(0.42)))).mul(fine.r.mul(0.7).add(0.62));
  let asphalt = mix(vec3(0.128, 0.12, 0.11), vec3(0.212, 0.2, 0.184), mid.g.mul(0.22).add(big.b.mul(0.45)).add(0.15));
  const crack = smoothstep(0.02, 0.0, abs(n(0.035).a.sub(0.5))).mul(0.3).mul(smoothstep(0.45, 0.6, big.a));
  asphalt = asphalt.mul(texture(noiseTexture(64), w.mul(0.31)).g.mul(0.36).add(0.82)).mul(float(1).sub(crack));
  // photographed surfaces
  const one = vec3(1), tar = asphaltAt(w, smoothstep(0.42, 0.58, n(0.05).b));
  // old and newer patches: in some places the cracks nearly vanish
  const worn = mix(float(0.55), float(1), smoothstep(0.46, 0.66, n(0.017).r)).mul(AMOUNT), plainTar = asphalt;
  asphalt = plainTar.mul(mix(one, tar.ratio, worn));
  const path = mix(asphalt, asphalt.mul(1.3).add(vec3(0.012, 0.01, 0.006)), pave);
  const ballast = mix(vec3(0.16, 0.145, 0.13), vec3(0.34, 0.31, 0.28), n(1.3).r);
  const rubber = mix(vec3(0.3, 0.095, 0.06), vec3(0.36, 0.13, 0.08), mid.r).mul(fine.r.mul(0.3).add(0.85));
  const bare = T.step(0.72, mid.b.mul(0.7).add(big.r.mul(0.42))), paved = T.step(0.5, pave);
  const near = surfaceAt(mix(mix(float(layer('grass')), float(layer('soil')), bare), float(layer('tile')), paved).add(0.5).floor(), w.div(mix(float(2.4), float(1.6), paved)));
  const close = AMOUNT.mul(nearby(40, 0));
  grass = grass.mul(mix(one, near.ratio, close));
  let col = mix(grass, rubber, blue);
  col = mix(col, mix(vec3(0.25, 0.245, 0.235), vec3(0.33, 0.32, 0.305), mid.a).mul(smoothstep(0.5, 0.8, mid.r.mul(0.55).add(fine.g.mul(0.45))).mul(0.45).mul(WEAR).oneMinus()).mul(mix(one, near.ratio, AMOUNT)), pave);
  col = mix(col, ballast, min(pave, blue));
  col = mix(col, path, asphaltK);
  mat.colorNode = col;
  mat.roughnessNode = mix(near.rough, tar.rough, asphaltK);
  mat.normalNode = groundNormal(mix(near.slope.mul(blue.oneMinus()).mul(mix(close, float(1), pave)), tar.slope, asphaltK), AMOUNT);
  // lawns and pavements are cut out where the road lies; the road shows below them
  const upper = mat.clone() as THREE.MeshPhysicalNodeMaterial;
  upper.colorNode = mat.colorNode; upper.roughnessNode = mat.roughnessNode; upper.normalNode = mat.normalNode;
  const spotOf = (p: any) => p.sub(vec2(REGION.x, REGION.z)).mul(S).sub(vec2(road.i0, road.j0)).div(vec2(road.W, road.H)), spot = spotOf(w), out = abs(spot.sub(0.5));
  // nothing but road lies below; the streets are smoother than the yards, with fainter cracks
  const smooth = T.attribute('street', 'float').mul(0.6).oneMinus();
  mat.colorNode = plainTar.mul(mix(one, tar.ratio, worn.mul(smooth)));
  mat.roughnessNode = tar.rough; mat.normalNode = groundNormal(tar.slope, smooth.mul(AMOUNT));
  upper.maskNode = texture(road.map, spot).r.lessThan(0.5).or(max(out.x, out.y).greaterThan(0.499));
  for (const [geo, m] of [[sheet(road, true), upper], [sheet(road, false), mat]] as const) {
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true; mesh.userData.ground = true;
    scene.add(mesh);
  }
  scene.add(markings());

  return {
    mask, kerbs: lines, level: road.level, road: (p) => texture(road.map, spotOf(p)).level(0).r,
    sample(x, z, ch) {
      const i = Math.floor((x - REGION.x) * S), j = Math.floor((z - REGION.z) * S);
      return i < 0 || j < 0 || i >= N || j >= N ? 0 : img[(j * N + i) * 4 + ch];
    },
  };
}

interface RoadShape { i0: number; j0: number; W: number; H: number; src: Int32Array; map: THREE.DataTexture; on(x: number, z: number): boolean; drop(x: number, z: number): number; ramp(x: number, z: number): number; level(x: number, z: number): number }
const FULL = 255 * 625;

/** Smooths the outline of the roads and finds where paths come down to them. */
function roadShape(img: Uint8ClampedArray): RoadShape {
  const i0 = Math.floor((PLAY.x0 - 20 - REGION.x) * S), i1 = Math.floor((PLAY.x1 + 20 - REGION.x) * S);
  const j0 = Math.floor((PLAY.z0 - 20 - REGION.z) * S), j1 = Math.floor((PLAY.z1 + 20 - REGION.z) * S);
  // blur the coverage first so slanted edges come out straight instead of stepped
  // (two 5-pixel box sums each way with running totals; whole numbers, so nothing drifts)
  const W = i1 - i0 + 3, H = j1 - j0 + 3, R = 2;
  let src = new Int32Array(W * H), dst = new Int32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0, p = ((j + j0) * N + i0) * 4, q = j * W; i < W; i++, p += 4, q++) src[q] = (img[p] * (255 - img[p + 1])) / 255;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < H; j++) {
      const o = j * W;
      let v = src[o] + src[o + 1] + src[o + 2] + src[o + 3];
      for (let i = R; i < W - R; i++) { v += src[o + i + R]; dst[o + i] = v; v -= src[o + i - R]; }
    }
    [src, dst] = [dst, src];
  }
  for (let pass = 0; pass < 2; pass++) {
    const sum = new Int32Array(W);
    for (let j = 0; j < 2 * R; j++) for (let i = 0; i < W; i++) sum[i] += src[j * W + i];
    for (let j = R; j < H - R; j++) {
      const add = (j + R) * W, sub = (j - R) * W, o = j * W;
      for (let i = 0; i < W; i++) { const v = sum[i] + src[add + i]; dst[o + i] = v; sum[i] = v - src[sub + i]; }
    }
    [src, dst] = [dst, src];
  }
  const bytes = new Uint8Array(W * H);
  for (let i = 0; i < bytes.length; i++) bytes[i] = src[i] / 625 + 0.5;
  const map = new THREE.DataTexture(bytes, W, H, THREE.RedFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true;
  const on = (x: number, z: number) => {
    const i = Math.floor((x - REGION.x) * S) - i0, j = Math.floor((z - REGION.z) * S) - j0;
    return i >= 0 && j >= 0 && i < W && j < H && src[j * W + i] > FULL / 2;
  };
  // beyond the playable part the road comes up to the lawns and the two sheets become one
  const x0 = i0 / S + REGION.x, z0 = j0 / S + REGION.z, x1 = x0 + W / S, z1 = z0 + H / S;
  const drop = (x: number, z: number) => KERB * Math.max(0, Math.min(1, (Math.min(x - x0, x1 - x, z - z0, z1 - z) - 5) / 8));

  // 1 where the pavement is brought down to the road, on a half-metre grid
  const RW = Math.ceil((x1 - x0) / FINE) + 1, RH = Math.ceil((z1 - z0) / FINE) + 1, low = new Float32Array(RW * RH), EASE = 1.4;
  const lower = (ax: number, az: number, bx: number, bz: number, dist: (x: number, z: number) => number) => {
    const n = (v: number, o: number, m: number) => Math.max(0, Math.min(m - 1, Math.round((v - o) / FINE)));
    for (let j = n(az - EASE, z0, RH); j <= n(bz + EASE, z0, RH); j++) for (let i = n(ax - EASE, x0, RW); i <= n(bx + EASE, x0, RW); i++) {
      const t = Math.max(0, 1 - dist(x0 + i * FINE, z0 + j * FINE) / EASE), k = j * RW + i;
      low[k] = Math.max(low[k], t * t * (3 - 2 * t));
    }
  };
  for (const p of YARD.flush) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    lower(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z) => (inside(x, z, p) ? 0 : Math.min(...p.map((a, i) => segDist(x, z, a, p[(i + 1) % p.length])))));
  }
  for (const f of town.roads) {
    if (isCarRoad(f) || f.tunnel) continue;
    let was: boolean | null = null;
    along(f.pts, 0.25, 0, (x, z) => {
      const now = on(x, z), r = f.width / 2 + 0.25;
      if (was !== null && now !== was) lower(x - r, z - r, x + r, z + r, (a, b) => Math.max(0, Math.hypot(a - x, b - z) - r));
      was = now;
    });
  }
  const ramp = (x: number, z: number) => {
    const u = (x - x0) / FINE, v = (z - z0) / FINE, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * RW + i;
    if (i < 0 || j < 0 || i >= RW - 1 || j >= RH - 1) return 0;
    return (low[k] * (1 - a) + low[k + 1] * a) * (1 - b) + (low[k + RW] * (1 - a) + low[k + RW + 1] * a) * b;
  };
  return { i0, j0, W, H, src, map, on, drop, ramp, level: (x, z) => -drop(x, z) * (on(x, z) ? 1 : ramp(x, z)) };
}

const FINE = 0.5;
/** 1 on the streets, 0 in the yards, soft in between. */
function streetMap() {
  const M = 1024, k = M / N, c = document.createElement('canvas');
  c.width = c.height = M;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.scale(k, k); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  for (const r of town.roads) if (isStreet(r)) { trace(g, r.pts); g.lineWidth = (r.width + 4) * S; g.stroke(); }
  const d = g.getImageData(0, 0, M, M).data;
  return (x: number, z: number) => {
    const i = Math.floor((x - REGION.x) * S * k), j = Math.floor((z - REGION.z) * S * k);
    return i < 0 || j < 0 || i >= M || j >= M ? 0 : d[(j * M + i) * 4 + 3] / 255;
  };
}
/** The ground as a mesh that bends with the land: the upper sheet of lawns and pavements, or the road below it. */
function sheet(road: RoadShape, upper: boolean) {
  const pos: number[] = [], nor: number[] = [], street: number[] = [], n = REGION.size / CELL, { i0, j0, W, H, src } = road, streets = upper ? undefined : streetMap();
  const vert = (x: number, z: number) => {
    pos.push(x, upper ? -road.drop(x, z) * road.ramp(x, z) : -road.drop(x, z), z);
    const gx = (relief(x + 2, z) - relief(x - 2, z)) / 4, gz = (relief(x, z + 2) - relief(x, z - 2)) / 4, l = Math.hypot(gx, 1, gz);
    nor.push(-gx / l, 1 / l, -gz / l);
    if (streets) street.push(streets(x, z));
  };
  const cell = (x: number, z: number, w: number, d: number) => { for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) vert(x + a * w, z + b * d); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = REGION.x + i * CELL, z = REGION.z + j * CELL, a = Math.floor(i * CELL * S) - i0 - 1, b = Math.floor(j * CELL * S) - j0 - 1, m = Math.ceil(CELL * S) + 3;
    let some = false, all = a >= 0 && b >= 0 && a + m < W && b + m < H;
    for (let q = Math.max(0, b); q <= Math.min(H - 1, b + m); q++) for (let p = Math.max(0, a); p <= Math.min(W - 1, a + m); p++) if (src[q * W + p] > FULL * 0.3) some = true; else if (src[q * W + p] < FULL * 0.7) all = false;
    if (upper ? all : !some) continue;
    let slope = false;
    if (upper) for (let v = 0; v <= CELL; v += FINE) for (let u = 0; u <= CELL; u += FINE) if (road.ramp(x + u, z + v) > 0) slope = true;
    if (!slope) cell(x, z, CELL, CELL);
    else for (let v = 0; v < CELL; v += FINE) for (let u = 0; u < CELL; u += FINE) cell(x + u, z + v, FINE, FINE);
  }
  if (upper) { const { x, z, size } = REGION, f = 1600; cell(x - f, z - f, size + 2 * f, f); cell(x - f, z + size, size + 2 * f, f); cell(x - f, z, f, size); cell(x + size, z, f, size); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (streets) geo.setAttribute('street', new THREE.Float32BufferAttribute(street, 1));
  return geo;
}

/** Traces the outline of the road (marching squares) with a stone kerb; its top is level with the lawn or pavement behind it. */
function kerbs(road: RoadShape, lines: KerbLine[]) {
  const pos: number[] = [], nor: number[] = [], { i0, j0, W, H, src } = road, i1 = i0 + W - 3, j1 = j0 + H - 3, t = 0.08;
  const wx = (i: number) => i / S + REGION.x, wz = (j: number) => j / S + REGION.z;
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let k = 0; k < 6; k++) nor.push(...n);
  };
  // stones meet in the middle of the corner between them, so curves have no gaps
  const stones: number[][] = [], joints = new Map<number, P2>(), key = (x: number, z: number) => Math.round((x - REGION.x) * 200) * 262144 + Math.round((z - REGION.z) * 200);
  const edge = (ax: number, az: number, bx: number, bz: number, gx: number, gz: number) => {
    // (gx, gz) points towards the asphalt
    const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
    // keep the winding consistent: walking a->b, asphalt is on a fixed side
    if ((bx - ax) * gz - (bz - az) * gx < 0) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
    // straight across the stone, on the side of the asphalt
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-4) return;
    let nx = -(bz - az) / L, nz = (bx - ax) / L;
    if (nx * gx + nz * gz < 0) { nx = -nx; nz = -nz; }
    stones.push([ax, az, bx, bz, nx, nz]);
    for (const k of [key(ax, az), key(bx, bz)]) { const j = joints.get(k); if (j) { j[0] += nx; j[1] += nz; } else joints.set(k, [nx, nz]); }
  };
  const at = (i: number, j: number) => src[(j - j0) * W + i - i0];
  const T0 = 127.5 * 625, Q = 2;
  for (let j = j0 + 4; j < j1 - 4; j += Q) for (let i = i0 + 4; i < i1 - 4; i += Q) {
    const a = at(i, j), b = at(i + Q, j), c = at(i + Q, j + Q), d = at(i, j + Q);
    const k = (a > T0 ? 1 : 0) | (b > T0 ? 2 : 0) | (c > T0 ? 4 : 0) | (d > T0 ? 8 : 0);
    if (k === 0 || k === 15) continue;
    const f = (p: number, q: number) => (T0 - p) / (q - p);
    const hits: P2[] = [];
    if ((a > T0) !== (b > T0)) hits.push([i + f(a, b) * Q, j]);
    if ((b > T0) !== (c > T0)) hits.push([i + Q, j + f(b, c) * Q]);
    if ((c > T0) !== (d > T0)) hits.push([i + f(d, c) * Q, j + Q]);
    if ((d > T0) !== (a > T0)) hits.push([i, j + f(a, d) * Q]);
    const gx = b + c - a - d, gz = c + d - a - b;
    for (let h = 0; h + 1 < hits.length; h += 2) edge(wx(hits[h][0] + 0.5), wz(hits[h][1] + 0.5), wx(hits[h + 1][0] + 0.5), wz(hits[h + 1][1] + 0.5), gx, gz);
  }
  const top = (x: number, z: number) => 0.016 - road.drop(x, z) * road.ramp(x, z), foot = -KERB - 0.03;
  for (const [ax, az, bx, bz, nx, nz] of stones) {
    const across = (x: number, z: number): P2 => { const [u, v] = joints.get(key(x, z))!, l = Math.hypot(u, v) || 1, k = t / Math.max(0.6, (u * nx + v * nz) / l); return [(u / l) * k, (v / l) * k]; };
    const a = across(ax, az), b = across(bx, bz), unit = ([u, v]: P2): P2 => { const l = Math.hypot(u, v); return [u / l, v / l]; };
    lines.push({ a: [ax, az], b: [bx, bz], na: unit(a), nb: unit(b) });
    const A = top(ax, az), B = top(bx, bz);
    const p = (s: number, y: number) => [ax + a[0] * s, y, az + a[1] * s], q = (s: number, y: number) => [bx + b[0] * s, y, bz + b[1] * s];
    quad(p(1, foot), q(1, foot), q(1, B), p(1, A), [nx, 0, nz]);
    quad(p(1, A), q(1, B), q(-1, B), p(-1, A), [0, 1, 0]);
    quad(q(-1, foot), p(-1, foot), p(-1, A), q(-1, B), [-nx, 0, -nz]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const mat = painted(0.9, 0, THREE.DoubleSide), stone = onBox(layer('concrete'), 1.6);
  mat.colorNode = T.mix(T.vec3(1), stone.ratio, AMOUNT).mul(trodden()); // times the colour of the vertices
  mat.normalNode = stone.normal(AMOUNT);
  const mesh = new THREE.Mesh(paint(geo, 0x9b9890), mat);
  mesh.receiveShadow = true; mesh.userData.ground = true;
  return mesh;
}

function markings() {
  const pos: number[] = [];
  const strip = (x: number, z: number, dx: number, dz: number, len: number, wid: number) => {
    const nx = -dz * wid / 2, nz = dx * wid / 2, ex = dx * len / 2, ez = dz * len / 2, y = 0.022 - KERB;
    const a = [x - ex - nx, y, z - ez - nz], b = [x + ex - nx, y, z + ez - nz], c = [x + ex + nx, y, z + ez + nz], d = [x - ex + nx, y, z - ez + nz];
    pos.push(...a, ...d, ...c, ...a, ...c, ...b);
  };
  const streets = town.roads.filter((r) => isStreet(r) && r.width >= 9);
  const zebras: P2[] = [];
  for (const f of town.roads) {
    if (isCarRoad(f) || f.tunnel) continue;
    for (let i = 0; i + 1 < f.pts.length; i++) for (const s of streets) for (let j = 0; j + 1 < s.pts.length; j++) {
      const [ax, az] = f.pts[i], [bx, bz] = f.pts[i + 1], [cx, cz] = s.pts[j], [dx, dz] = s.pts[j + 1];
      const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx, L = Math.hypot(sx, sz), R = Math.hypot(rx, rz);
      if (Math.abs(den) < 0.5 * L * R) continue;
      const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = ax + rx * t, z = az + rz * t;
      if (zebras.some((q) => Math.hypot(q[0] - x, q[1] - z) < 12)) continue;
      zebras.push([x, z]);
      const ux = sx / L, uz = sz / L;
      for (let o = -s.width / 2 + 0.6; o < s.width / 2 - 0.3; o += 1) strip(x - uz * o, z + ux * o, ux, uz, 3.6, 0.48);
    }
  }
  for (const s of streets) {
    along(s.pts, 5, 1, (x, z, dx, dz) => {
      if (zebras.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6)) return;
      if (town.roads.some((r) => r !== s && r.name !== s.name && isStreet(r) && r.pts.some((p, i) => i + 1 < r.pts.length && segDist(x, z, p, r.pts[i + 1]) < 7))) return;
      strip(x, z, dx, dz, 2.6, 0.13);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  // paint worn through to the asphalt
  const at = T.positionWorld.xz, chips = T.smoothstep(0.5, 0.62, T.texture(noiseTexture(), at.mul(0.9)).g.mul(0.6).add(T.texture(noiseTexture(), at.mul(0.13)).b.mul(0.4)));
  mat.colorNode = T.mix(T.vec3(0.62).mul(T.texture(noiseTexture(), at.mul(0.4)).r.mul(0.5).add(0.6)), T.vec3(0.17, 0.16, 0.148), chips.mul(0.85).mul(WEAR));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
