import * as THREE from 'three/webgpu';
import * as TSLns from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './map';

// TSL's published types fight with chained node maths, so shader code is untyped.
export const T = TSLns as any;

/** Paints a geometry one flat colour and strips it to position/normal/colour so parts can be merged. */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color), n = out.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(a, 3));
  out.deleteAttribute('uv');
  return out;
}
export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, color: THREE.ColorRepresentation = 0xffffff) {
  return paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
}
export function cyl(r0: number, r1: number, h: number, x = 0, y = 0, z = 0, color: THREE.ColorRepresentation = 0xffffff, seg = 10) {
  return paint(new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y, z), color);
}
export const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

const cache = new Map<number, THREE.DataTexture>();
/** Tileable fractal noise, four independent channels. A high `from` leaves only fine grain, so tiling does not show. */
export function noiseTexture(from = 4) {
  const known = cache.get(from);
  if (known) return known;
  const N = 512, d = new Uint8Array(N * N * 4), r = rng(7);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(N * N);
    let amp = 1, sum = 0;
    for (let f = from; f <= 256; f *= 2) {
      const lat = Float32Array.from({ length: f * f }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, i = u | 0, j = v | 0;
        let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const i1 = (i + 1) % f, j1 = (j + 1) % f;
        acc[y * N + x] += amp * ((lat[j * f + i] * (1 - a) + lat[j * f + i1] * a) * (1 - b) + (lat[j1 * f + i] * (1 - a) + lat[j1 * f + i1] * a) * b);
      }
      sum += amp; amp *= 0.62;
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = Math.max(0, Math.min(255, ((acc[i] / sum - 0.5) * 1.9 + 0.5) * 255));
  }
  const noiseTex = new THREE.DataTexture(d, N, N);
  cache.set(from, noiseTex);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = 8; noiseTex.needsUpdate = true;
  return noiseTex;
}

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], cast = true, colors?: THREE.Color[]) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, matrices.length));
  matrices.forEach((x, i) => m.setMatrixAt(i, x));
  colors?.forEach((c, i) => m.setColorAt(i, c));
  m.count = matrices.length;
  m.castShadow = cast; m.receiveShadow = true;
  if (matrices.length) m.computeBoundingSphere();
  return m;
}
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
export function place(x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, yaw), _s.set(sx, sy, sz));
}
export const painted = () => new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75 });

/** Text on a flat board. */
export function sign(text: string, w: number, h: number, bg: string, fg: string) {
  const c = document.createElement('canvas');
  c.height = 128; c.width = Math.round((128 * w) / h);
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 88;
  if (text) do g.font = `700 ${size}px Arial, sans-serif`; while (g.measureText(text).width > c.width * 0.9 && --size > 12);
  g.fillText(text, c.width / 2, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.5 }));
}
