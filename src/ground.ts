import * as THREE from 'three/webgpu';
import { town, REGION, PLAY, isCarRoad, isStreet, along, inside, segDist, type P2 } from './map';
import { T, noiseTexture, paint, painted } from './util';
import { YARD } from './yard';

const N = 4096, S = N / REGION.size;
const px = (p: P2): P2 => [(p[0] - REGION.x) * S, (p[1] - REGION.z) * S];

function trace(g: CanvasRenderingContext2D, pts: P2[], close = false) {
  g.beginPath();
  pts.forEach((p, i) => { const [x, y] = px(p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  if (close) g.closePath();
}

export interface Ground {
  mask: THREE.CanvasTexture;
  /** red = asphalt, green = paving, blue = sport and play surfaces; 0..255 */
  sample(x: number, z: number, channel: 0 | 1 | 2): number;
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
  g.strokeStyle = '#0f0';
  for (const r of town.roads) if (!isCarRoad(r) && !r.tunnel) { trace(g, r.pts); g.lineWidth = r.width * S; g.stroke(); }
  // pavements beside the streets
  for (const r of town.roads) if (isStreet(r) && r.kind !== 'residential') { trace(g, r.pts); g.lineWidth = (r.width + 4.4) * S; g.stroke(); }
  g.fillStyle = '#000';
  for (const p of YARD.lawns) { trace(g, p, true); g.fill(); }
  g.strokeStyle = g.fillStyle = '#f00';
  for (const a of town.areas) if (a.kind === 'parking') { trace(g, a.pts, true); g.fill(); }
  for (const p of YARD.asphalt) { trace(g, p, true); g.fill(); }
  for (const r of town.roads) if (isCarRoad(r)) { trace(g, r.pts); g.lineWidth = r.width * S; g.stroke(); }
  const before = g.getImageData(0, 0, N, N).data;
  scene.add(kerbs(before));
  // asphalt pavements: painted after the kerbs, so they stay behind one; red + green reads as a lighter asphalt
  g.fillStyle = '#ff0';
  for (const p of YARD.walks) { trace(g, p, true); g.fill(); }
  // a paved apron under and around every building
  g.fillStyle = g.strokeStyle = '#0f0'; g.lineJoin = 'miter';
  g.globalCompositeOperation = 'lighten';
  for (const b of town.buildings) { trace(g, b.outer, true); g.fill(); g.lineWidth = 1.8 * S; g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  const img = g.getImageData(0, 0, N, N).data;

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
  asphalt = mix(asphalt, asphalt.mul(1.3).add(vec3(0.012, 0.01, 0.006)), pave);
  const tile = fract(w.mul(2.5)), joint = min(min(tile.x, tile.y), min(tile.x.oneMinus(), tile.y.oneMinus()));
  const paving = mix(vec3(0.27, 0.265, 0.255), vec3(0.36, 0.35, 0.335), mid.a).mul(smoothstep(0.0, 0.05, joint).mul(0.22).add(0.78)).mul(fine.b.mul(0.3).add(0.85));
  const ballast = mix(vec3(0.16, 0.145, 0.13), vec3(0.34, 0.31, 0.28), n(1.3).r);
  const rubber = mix(vec3(0.3, 0.095, 0.06), vec3(0.36, 0.13, 0.08), mid.r).mul(fine.r.mul(0.3).add(0.85));
  let col = mix(grass, rubber, blue);
  col = mix(col, paving, pave);
  col = mix(col, ballast, min(pave, blue));
  col = mix(col, asphalt, asphaltK);
  mat.colorNode = col;
  mat.roughnessNode = max(float(0.82), fine.r.mul(0.2).add(0.8));
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), mat);
  plane.receiveShadow = true;
  scene.add(plane);
  scene.add(markings());

  return {
    mask,
    sample(x, z, ch) {
      const i = Math.floor((x - REGION.x) * S), j = Math.floor((z - REGION.z) * S);
      return i < 0 || j < 0 || i >= N || j >= N ? 0 : img[(j * N + i) * 4 + ch];
    },
  };
}

/** Traces the asphalt outline (marching squares) and raises a stone kerb along it. */
function kerbs(img: Uint8ClampedArray) {
  const pos: number[] = [], nor: number[] = [];
  const wx = (i: number) => i / S + REGION.x, wz = (j: number) => j / S + REGION.z;
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let k = 0; k < 6; k++) nor.push(...n);
  };
  const edge = (ax: number, az: number, bx: number, bz: number, gx: number, gz: number) => {
    // (gx, gz) points towards the asphalt
    if (YARD.flush.some((p) => inside((ax + bx) / 2, (az + bz) / 2, p))) return;
    const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
    const X = Math.round(((ax + bx) / 2 - gx * 0.7 - REGION.x) * S), Z = Math.round(((az + bz) / 2 - gz * 0.7 - REGION.z) * S);
    const h = img[(Z * N + X) * 4 + 1] > 128 ? 0.045 : 0.13, t = 0.08;
    // keep the winding consistent: walking a->b, asphalt is on a fixed side
    if ((bx - ax) * gz - (bz - az) * gx < 0) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
    const p = (x: number, z: number, s: number, y: number) => [x + gx * t * s, y, z + gz * t * s];
    quad(p(ax, az, 1, 0), p(bx, bz, 1, 0), p(bx, bz, 1, h), p(ax, az, 1, h), [gx, 0, gz]);
    quad(p(ax, az, 1, h), p(bx, bz, 1, h), p(bx, bz, -1, h), p(ax, az, -1, h), [0, 1, 0]);
    quad(p(bx, bz, -1, 0), p(ax, az, -1, 0), p(ax, az, -1, h), p(bx, bz, -1, h), [-gx, 0, -gz]);
  };
  const i0 = Math.floor((PLAY.x0 - 20 - REGION.x) * S), i1 = Math.floor((PLAY.x1 + 20 - REGION.x) * S);
  const j0 = Math.floor((PLAY.z0 - 20 - REGION.z) * S), j1 = Math.floor((PLAY.z1 + 20 - REGION.z) * S);
  // blur the coverage first so slanted edges come out straight instead of stepped
  // (two 5-pixel box sums each way with running totals; whole numbers, so nothing drifts)
  const W = i1 - i0 + 3, H = j1 - j0 + 3, R = 2;
  let src = new Int32Array(W * H), dst = new Int32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0, p = ((j + j0) * N + i0) * 4, q = j * W; i < W; i++, p += 4, q++) src[q] = img[p];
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
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const mesh = new THREE.Mesh(paint(geo, 0x9b9890), painted(0.9, 0, THREE.DoubleSide));
  mesh.receiveShadow = true;
  return mesh;
}

function markings() {
  const pos: number[] = [];
  const strip = (x: number, z: number, dx: number, dz: number, len: number, wid: number) => {
    const nx = -dz * wid / 2, nz = dx * wid / 2, ex = dx * len / 2, ez = dz * len / 2, y = 0.022;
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
  mat.colorNode = T.vec3(0.62).mul(T.texture(noiseTexture(), T.positionWorld.xz.mul(0.4)).r.mul(0.5).add(0.6));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
