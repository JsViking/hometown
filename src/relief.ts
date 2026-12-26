// The lie of the land. Everything is built, driven and walked on a flat plan; the height is added while drawing,
// to every vertex of the scene and to the camera, so houses, trees, cars and people all follow the same ground.
import * as THREE from 'three/webgpu';
import { town, REGION, lineDist, segDist, inside, type P2 } from './map';
import { T } from './util';

/** Distance between the known heights, metres. */
export const CELL = 4.5;
const N = REGION.size / CELL + 1;
const grid = new Float32Array(N * N);

/** Long gentle rises, about three metres between the lowest and the highest place. No survey stands behind them: only the look of the panoramas. */
const swell = (x: number, z: number) => 1.15 * Math.sin((x * 0.62 + z * 0.78) * 0.0105 + 0.6) + 0.4 * Math.sin((x * 0.8 - z * 0.6) * 0.0196 + 1.9);
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Height of the land at this point of the plan. */
export function relief(x: number, z: number) {
  const u = Math.max(0, Math.min(N - 1.001, (x - REGION.x) / CELL)), v = Math.max(0, Math.min(N - 1.001, (z - REGION.z) / CELL)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
  return (grid[k] * (1 - a) + grid[k + 1] * a) * (1 - b) + (grid[k + N] * (1 - a) + grid[k + N + 1] * a) * b;
}

/** A house stands on an even slope, so its long walls stay straight; `NEAR` metres around it belong to that slope, `FAR` metres out it no longer matters. */
const NEAR = 6.5, FAR = 24;
interface Pad { rings: P2[][]; x0: number; x1: number; z0: number; z1: number; h: number; gx: number; gz: number; cx: number; cz: number }
function pads() {
  const list: Pad[] = [];
  for (const b of town.buildings) {
    const ring: P2[] = [...b.outer, b.outer[0]], xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    const p: Pad = { rings: [ring], x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), h: 0, gx: 0, gz: 0, cx: 0, cz: 0 };
    // houses that nearly touch share one slope
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i];
      if (q.x0 - p.x1 > 11 || p.x0 - q.x1 > 11 || q.z0 - p.z1 > 11 || p.z0 - q.z1 > 11) continue;
      if (!q.rings.some((r) => p.rings.some((s) => r.some((c) => lineDist(c[0], c[1], s) < 11) || s.some((c) => lineDist(c[0], c[1], r) < 11)))) continue;
      p.rings.push(...q.rings); p.x0 = Math.min(p.x0, q.x0); p.x1 = Math.max(p.x1, q.x1); p.z0 = Math.min(p.z0, q.z0); p.z1 = Math.max(p.z1, q.z1);
      list.splice(i, 1);
    }
    list.push(p);
  }
  for (const p of list) {
    p.cx = (p.x0 + p.x1) / 2; p.cz = (p.z0 + p.z1) / 2;
    const a = Math.max(8, (p.x1 - p.x0) / 2) * 0.7, c = Math.max(8, (p.z1 - p.z0) / 2) * 0.7, s = (i: number, j: number) => swell(p.cx + i * a, p.cz + j * c);
    p.h = (s(1, 1) + s(1, -1) + s(-1, 1) + s(-1, -1)) / 4;
    p.gx = (s(1, 1) + s(1, -1) - s(-1, 1) - s(-1, -1)) / 4 / a; p.gz = (s(1, 1) + s(-1, 1) - s(1, -1) - s(-1, -1)) / 4 / c;
  }
  return list;
}

/** Height of the land at a place of the plan, for shaders. */
export let landAt: (xz: any) => any = () => T.float(0);

/** Works out the heights and makes every material drawn in `scene` follow them. Call before anything is compiled. */
export function buildRelief(scene: THREE.Scene) {
  const all = pads(), BANK = 10.5;
  // pieces of track with the space around them, to pass over the far ones quickly
  const track = town.rails.flatMap((r) => r.slice(1).map((b, i) => ({ a: r[i], b, x0: Math.min(r[i][0], b[0]) - BANK, x1: Math.max(r[i][0], b[0]) + BANK, z0: Math.min(r[i][1], b[1]) - BANK, z1: Math.max(r[i][1], b[1]) + BANK })));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = REGION.x + i * CELL, z = REGION.z + j * CELL;
    let sum = swell(x, z), w = 1, best = NEAR, own: Pad | null = null;
    for (const p of all) {
      if (x < p.x0 - FAR || x > p.x1 + FAR || z < p.z0 - FAR || z > p.z1 + FAR) continue;
      let d = FAR;
      for (const r of p.rings) d = Math.min(d, inside(x, z, r) ? 0 : lineDist(x, z, r));
      if (d < best) { best = d; own = p; }
      if (d >= FAR) continue;
      const k = ((FAR - d) / Math.max(0.01, d - NEAR)) ** 2 * 0.6;
      sum += k * (p.h + (x - p.cx) * p.gx + (z - p.cz) * p.gz); w += k;
    }
    let y = own ? own.h + (x - own.cx) * own.gx + (z - own.cz) * own.gz : sum / w;
    // the railway runs along a bank
    let rail = BANK;
    for (const t of track) if (x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1) rail = Math.min(rail, segDist(x, z, t.a, t.b));
    y += 1.15 * (1 - ease(3.4, BANK, rail));
    // flat again before the edge of the mapped square
    const edge = Math.min(i, j, N - 1 - i, N - 1 - j) * CELL;
    grid[j * N + i] = y * ease(4, 90, edge);
  }

  const tex = new THREE.DataTexture(Uint16Array.from(grid, (y) => THREE.DataUtils.toHalfFloat(y)), N, N, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  landAt = (xz) => T.texture(tex, xz.sub(T.vec2(REGION.x, REGION.z)).div(CELL).add(0.5).div(N)).level(0).r;
  scene.userData.relief = true;
  const proto = THREE.NodeMaterial.prototype as any, plain = proto.setupPosition;
  proto.setupPosition = function (builder: any) {
    const out = plain.call(this, builder), { object } = builder;
    // full-screen passes and the sky stay where they are
    if (builder.scene?.userData.relief && !object.isQuadMesh && !object.userData.still) {
      T.positionLocal.addAssign(T.vec3(0, landAt(T.modelWorldMatrix.mul(T.positionLocal).xz), 0));
    }
    return out;
  };
}

/** Cuts long triangles until the land under every side is straight to within a few millimetres. */
export function drape(scene: THREE.Scene) {
  scene.updateMatrixWorld();
  const v = new THREE.Vector3();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as any).isInstancedMesh || m.userData.still) return;
    const place = m.matrixWorld;
    const split = (g: THREE.BufferGeometry) => {
      const names = Object.keys(g.attributes), sizes = names.map((n) => g.attributes[n].itemSize), at = names.indexOf('position');
      type V = number[][];
      const extra: V[] = [], keep: number[] = [], n = g.attributes.position.count;
      const far = (a: V, b: V) => (a[at][0] - b[at][0]) ** 2 + (a[at][2] - b[at][2]) ** 2;
      const bends = (a: V, b: V) => {
        const p = a[at], q = b[at];
        if (far(a, b) < 9) return false;
        const A = v.fromArray(p).applyMatrix4(place), ax = A.x, az = A.z, B = v.fromArray(q).applyMatrix4(place), bx = B.x, bz = B.z, y0 = relief(ax, az), y1 = relief(bx, bz);
        let e = 0;
        for (const t of [0.25, 0.5, 0.75]) e = Math.max(e, Math.abs(relief(ax + (bx - ax) * t, az + (bz - az) * t) - y0 - (y1 - y0) * t));
        return e > 0.006;
      };
      const mid = (a: V, b: V): V => a.map((c, i) => c.map((x, k) => (x + b[i][k]) / 2));
      const cut = (a: V, b: V, c: V, whole: number) => {
        if (!bends(a, b) && !bends(b, c) && !bends(c, a)) { if (whole >= 0) keep.push(whole); else extra.push(a, b, c); return; }
        // always the longest side: cutting another one can go on for ever in a thin triangle
        const l = [far(a, b), far(b, c), far(c, a)], k = l.indexOf(Math.max(...l));
        const [p, q, r] = k === 0 ? [a, b, c] : k === 1 ? [b, c, a] : [c, a, b], e = mid(p, q);
        cut(p, e, r, -1); cut(e, q, r, -1);
      };
      const read = (i: number): V => names.map((name, k) => Array.from({ length: sizes[k] }, (_, c) => g.attributes[name].getComponent(i, c)));
      const pos = g.attributes.position;
      for (let i = 0; i < n; i += 3) {
        const small = (a: number, b: number) => (pos.getX(a) - pos.getX(b)) ** 2 + (pos.getZ(a) - pos.getZ(b)) ** 2 < 9;
        if (small(i, i + 1) && small(i + 1, i + 2) && small(i + 2, i)) keep.push(i); else cut(read(i), read(i + 1), read(i + 2), i);
      }
      if (!extra.length) return null;
      const out = new THREE.BufferGeometry();
      names.forEach((name, k) => {
        const s = sizes[k], src = g.attributes[name], a = new Float32Array((keep.length * 3 + extra.length) * s);
        let w = 0;
        for (const i of keep) for (let t = 0; t < 3; t++) for (let c = 0; c < s; c++) a[w++] = src.getComponent(i + t, c);
        for (const e of extra) for (let c = 0; c < s; c++) a[w++] = e[k][c];
        out.setAttribute(name, new THREE.BufferAttribute(a, s));
      });
      return out;
    };
    const g = m.geometry;
    g.computeBoundingBox();
    const b = g.boundingBox!;
    if (Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) < 3 || g.groups.length) return;
    const out = split(g.index ? g.toNonIndexed() : g);
    if (out) m.geometry = out;
  });
}

/** Sets down whatever was built standing on the road: the road lies lower than the lawns and pavements the plan is drawn at. */
export function settle(scene: THREE.Scene, level: (x: number, z: number) => number) {
  const v = new THREE.Vector3(), a = new THREE.Matrix4();
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh || m.userData.still || m.userData.ground) return;
    if (m.isInstancedMesh) {
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, a); v.setFromMatrixPosition(a).applyMatrix4(m.matrixWorld);
        if (v.y < -0.03 || v.y > 0.08) continue;
        const d = level(v.x, v.z);
        if (d < -0.001) { a.elements[13] += d; m.setMatrixAt(i, a); m.instanceMatrix.needsUpdate = true; }
      }
      return;
    }
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (v.y < -0.03 || v.y > 0.08) continue;
      const d = level(v.x, v.z);
      if (d < -0.001) { p.setY(i, p.getY(i) + d); p.needsUpdate = true; }
    }
  });
}
