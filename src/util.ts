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
// Materials that differ only in numbers get those numbers as uniforms or vertex colours: then they share one shader, and compiling shaders is most of a first visit's wait.
export const painted = (roughness = 0.75, metalness = 0, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness, metalness, side });
const paintOf = (hex: number, k = 1) => T.uniform(new THREE.Color(hex).multiplyScalar(k));
/** Square tiles on a wall whose uv is in metres; `joint` scales the colour of the seams, which fade out between e0 and e1 of a tile. */
export function tiled(hex: number, size: number, joint: number, e0: number, e1: number, roughness: number) {
  const { uv, fract, min, smoothstep, mix, uniform } = T, m = new THREE.MeshStandardNodeMaterial({ roughness });
  const t = fract(uv().div(uniform(size))), e = min(min(t.x, t.y), min(t.x.oneMinus(), t.y.oneMinus()));
  m.colorNode = mix(paintOf(hex, joint), paintOf(hex), smoothstep(uniform(e0), uniform(e1), e));
  return m;
}
/** Sand, turf and the like: two colours in soft patches with a finer grain over them. */
export function patchy(a: THREE.Color, b: THREE.Color, grain: number, amount: number, base: number, roughness = 0.96) {
  const { texture, positionWorld, mix, uniform } = T, m = new THREE.MeshStandardNodeMaterial({ roughness }), n = (k: number) => texture(noiseTexture(), positionWorld.xz.mul(uniform(k)));
  m.colorNode = mix(uniform(a), uniform(b), n(0.09).g).mul(n(grain).r.mul(uniform(amount)).add(uniform(base)));
  return m;
}

interface Board { text: string; w: number; h: number; bg: string; fg: string; twoSided: boolean; matt?: boolean }
const HIGH = 128, EDGE = 8; // pixels of a board's height in the shared picture, and of spare background around it
const blank = new THREE.MeshBasicNodeMaterial();
/** Text on a flat board. Only a placeholder: `mergeSigns` draws all of them as one object. */
export function sign(text: string, w: number, h: number, bg: string, fg: string, twoSided = false) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), blank);
  m.userData.board = { text, w, h, bg, fg, twoSided } satisfies Board;
  return m;
}
/** Replaces every board in the scene by one mesh with one picture: hundreds of draws a frame become two. */
export function mergeSigns(scene: THREE.Scene) {
  const boards: THREE.Mesh[] = [], cells = new Map<string, { b: Board; x: number; y: number; w: number }>();
  scene.updateMatrixWorld();
  scene.traverse((o) => { if (o.userData.board) boards.push(o as THREE.Mesh); });
  if (!boards.length) return;
  const key = (b: Board) => [b.text, b.w / b.h, b.bg, b.fg].join('|'), W = 4096;
  let x = 0, y = 0;
  for (const { userData: { board: b } } of boards as unknown as { userData: { board: Board } }[]) {
    if (cells.has(key(b))) continue;
    const w = Math.min(W - 2 * EDGE, Math.round((HIGH * b.w) / b.h));
    if (x + w + 2 * EDGE > W) { x = 0; y += HIGH + 2 * EDGE; }
    cells.set(key(b), { b, x: x + EDGE, y: y + EDGE, w });
    x += w + 2 * EDGE;
  }
  const c = document.createElement('canvas'), H = (c.height = y + HIGH + 2 * EDGE);
  c.width = W;
  const g = c.getContext('2d')!;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const { b, x, y, w } of cells.values()) {
    g.fillStyle = b.bg; g.fillRect(x - EDGE, y - EDGE, w + 2 * EDGE, HIGH + 2 * EDGE);
    g.fillStyle = b.fg;
    let size = 88;
    if (b.text) do g.font = `700 ${size}px Arial, sans-serif`; while (g.measureText(b.text).width > w * 0.9 && --size > 12);
    g.fillText(b.text, x + w / 2, y + 68);
  }
  const parts: THREE.BufferGeometry[][] = [[], []]; // glossy, matt
  for (const m of boards) {
    const b: Board = m.userData.board, q = cells.get(key(b))!, geo = (m.geometry as THREE.BufferGeometry).applyMatrix4(m.matrixWorld), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (q.x + uv.getX(i) * q.w) / W, 1 - (q.y + (1 - uv.getY(i)) * HIGH) / H);
    m.removeFromParent();
    const list = parts[b.matt ? 1 : 0];
    list.push(geo);
    if (!b.twoSided) continue;
    const back = geo.clone();
    back.setIndex([...back.index!.array].reverse());
    for (let i = 0; i < uv.count; i++) back.attributes.normal.setXYZ(i, -geo.attributes.normal.getX(i), -geo.attributes.normal.getY(i), -geo.attributes.normal.getZ(i));
    list.push(back);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  parts.forEach((g, matt) => {
    if (!g.length) return;
    const m = new THREE.Mesh(mergeGeometries(g), new THREE.MeshStandardNodeMaterial({ map: t, roughness: matt ? 0.75 : 0.5 }));
    m.receiveShadow = true;
    scene.add(m);
  });
}
