// What lies beyond the mapped square: woods, blocks of flats in the haze, the power station with its chimneys, the television tower. Nobody gets there, so it is all coarse, casts no shadows and is only seen from afar.
import * as THREE from 'three/webgpu';
import { REGION, rng } from './map';
import { relief } from './relief';
import { EVENING } from './hour';
import { T, cyl, merge, noiseTexture, paint } from './util';
import { hazeFactor } from './air';
import { OVERCAST } from './weather';
import { LAYER } from './view';

const MX = REGION.x + REGION.size / 2, MZ = REGION.z + REGION.size / 2, HALF = REGION.size / 2;
/** How far a place lies outside the mapped square. */
const beyond = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x - MX) - HALF), Math.max(0, Math.abs(z - MZ) - HALF));
const hash = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

interface House { x: number; z: number; w: number; d: number; h: number; yaw: number; tint: number; accent: number }
/** Blocks of flats in groups that share a direction, a height and a colour; to the north mostly woods. */
function houses(): House[] {
  const r = rng(2024), all: House[] = [], TINT = [0xdedcd4, 0xd2d3d0, 0xe4dfcf, 0xcfc6b4, 0xb9663c, 0xc9cdd0, 0xe6e4de], ACCENT = [0x4f86a8, 0x8fa9b5, 0xb98a4a, 0xa8a59c, 0xe0d9c4, 0x5d8f86, 0xc0703c];
  // a few high groups close by, where the streets leave a gap: these are what a driver sees over the roofs and trees
  for (const [x, z, n, floors, k, yaw] of [[-625, 60, 3, 25, 0, 0.5], [-655, 215, 3, 22, 4, 0.2], [-640, -95, 2, 22, 5, 0.9], [-650, -330, 3, 25, 2, 0.4], [-300, 590, 3, 22, 1, 1.3], [40, 600, 3, 25, 6, 1.7], [655, 40, 3, 22, 3, 0.3], [650, 330, 2, 25, 0, 0.6], [-120, -720, 2, 22, 4, 1.4]])
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 54, h = (floors - (i % 2) * 3) * 2.85 + 1.5; all.push({ x: x + Math.sin(yaw) * o, z: z + Math.cos(yaw) * o, w: 27, d: 24, h, yaw, tint: TINT[k], accent: ACCENT[k] }); }
  for (let n = 0; n < 250; n++) {
    const a = r() * Math.PI * 2, far = 70 + Math.pow(r(), 0.8) * 760, c = Math.cos(a), s = Math.sin(a), edge = HALF / Math.max(Math.abs(c), Math.abs(s));
    const X = MX + c * (edge + far), Z = MZ + s * (edge + far), yaw = 0.72 + Math.round(r() * 3) * (Math.PI / 2) + (r() - 0.5) * 0.3, kind = r(), k = (r() * TINT.length) | 0, count = 1 + ((r() * 4) | 0), skip = r();
    if (Z < REGION.z - 40 && skip < 0.72) continue;
    const [w, d, floors, step] = kind < 0.42 ? [70 + r() * 60, 12.5, [9, 12, 17, 17][(r() * 4) | 0], 46] : kind < 0.72 ? [25, 23, [17, 22, 25, 30][(r() * 4) | 0], 52] : kind < 0.86 ? [58 + r() * 20, 12, 5, 34] : [60 + r() * 50, 38, 3, 70];
    for (let i = 0; i < count; i++) {
      const o = (i - (count - 1) / 2) * step, x = X + Math.sin(yaw) * o + (r() - 0.5) * 8, z = Z + Math.cos(yaw) * o + (r() - 0.5) * 8;
      if (beyond(x, z) < 45 + w * 0.4 || all.some((q) => Math.hypot(q.x - x, q.z - z) < (q.w + w) * 0.42)) continue;
      all.push({ x, z, w, d, h: floors * 2.85 + 1.5, yaw, tint: TINT[k], accent: ACCENT[k] });
    }
  }
  return all;
}

export function buildHorizon(scene: THREE.Scene, air: { color: any; amount: any }) {
  const { attribute, vertexColor, positionWorld, texture, vec2, vec3, vec4, float, mix, step, smoothstep, abs, fract, floor, fwidth, output, time, uv } = T;
  /** Tall things rise out of the low haze, so the air in front of all this is a little clearer than the common haze. */
  const distant = (m: any, clear = 0.8) => { m.fog = false; m.outputNode = vec4(mix(output.rgb, air.color, hazeFactor(air.amount.mul(mix(float(clear), float(1), OVERCAST))).min(mix(float(0.93), float(0.975), OVERCAST))), output.a); return m; };
  const put = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.userData.still = true; mesh.layers.set(LAYER.detail); scene.add(mesh); return mesh; };
  const built = houses();

  // ---- houses: walls with rows of windows that melt into an even tone where they get too small
  {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], wall: number[] = [], c = new THREE.Color(), e = new THREE.Color();
    built.forEach((b, n) => {
      const s = Math.sin(b.yaw), k = Math.cos(b.yaw), y0 = relief(b.x, b.z) - 3, y1 = y0 + 3 + b.h, at = (u: number, v: number): [number, number] => [b.x + k * u + s * v, b.z - s * u + k * v];
      c.setHex(b.tint); e.setHex(b.accent);
      const quad = (p: number[][], nx: number, ny: number, nz: number, uvs: number[][], q: THREE.Color) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(nx, ny, nz); col.push(q.r, q.g, q.b); wall.push(uvs[i][0], uvs[i][1], n, uvs[i][2]); } };
      const W = b.w / 2, D = b.d / 2;
      for (const [u0, v0, u1, v1, nu, nv, L] of [[-W, D, W, D, 0, 1, b.w], [W, D, W, -D, 1, 0, b.d], [W, -D, -W, -D, 0, -1, b.w], [-W, -D, -W, D, -1, 0, b.d]]) {
        const [ax, az] = at(u0, v0), [bx, bz] = at(u1, v1), cells = Math.max(1, Math.round(L / 3.1)), blank = L < 14 && b.w > 40 ? 0 : 1; // the narrow ends of long houses have no windows
        quad([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], k * nu + s * nv, 0, -s * nu + k * nv, [[0, -3, blank], [cells, -3, blank], [cells, b.h, blank], [0, b.h, blank]], c);
      }
      const roof = (w: number, d: number, y: number) => { const p = [[-w, d], [w, d], [w, -d], [-w, -d]].map(([u, v]) => { const [x, z] = at(u, v); return [x, y, z]; }); quad(p, 0, 1, 0, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], new THREE.Color(0x6b6a66)); };
      roof(W, D, y1);
      // lift houses on the roof
      for (let i = 0; i < Math.max(1, Math.round(b.w / 40)); i++) {
        const o = b.w < 40 ? 0 : -W + (b.w * (i + 0.5)) / Math.round(b.w / 40), w = 3.4, d = Math.min(3, D - 1), y2 = y1 + 3;
        if (b.h < 20) break;
        for (const [u0, v0, u1, v1, nu, nv] of [[-w, d, w, d, 0, 1], [w, d, w, -d, 1, 0], [w, -d, -w, -d, 0, -1], [-w, -d, -w, d, -1, 0]]) { const [ax, az] = at(o + u0, v0), [bx, bz] = at(o + u1, v1); quad([[ax, y1, az], [bx, y1, bz], [bx, y2, bz], [ax, y2, az]], k * nu + s * nv, 0, -s * nu + k * nv, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], c); }
        const p = [[-w, d], [w, d], [w, -d], [-w, -d]].map(([u, v]) => { const [x, z] = at(o + u, v); return [x, y2, z]; }); quad(p, 0, 1, 0, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], new THREE.Color(0x6b6a66));
      }
    });
    const g = new THREE.BufferGeometry();
    for (const [name, v, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['wall', wall, 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, size));
    const m = distant(new THREE.MeshLambertNodeMaterial()), w = attribute('wall', 'vec4'), u = w.x, v = w.y.sub(1.2).div(2.85), column = floor(u), cell = vec2(fract(u), fract(v)), n = T.hash(column.add(w.z.mul(57)).add(1000)), one = T.hash(column.add(floor(v).mul(131)).add(w.z.mul(977)).add(5000));
    const size = fwidth(u).max(fwidth(v)), fine = smoothstep(0.9, 0.3, size), wide = mix(float(0.24), float(0.42), step(0.7, n)), on = step(0, v).mul(w.w);
    const pane = mix(wide.mul(1.1), step(abs(cell.x.sub(0.5)), wide).mul(step(abs(cell.y.sub(0.52)), 0.27)), fine).mul(on);
    // some columns are loggias, some panels are painted
    const band = step(0.7, n).mul(on), base = vertexColor().rgb, painted = mix(base, base.mul(vec3(0.72, 0.86, 0.96)), step(0.4, n).mul(step(n, 0.7)).mul(step(0.45, fract(w.z.mul(0.37)))).mul(on)).mul(band.mul(0.13).oneMinus());
    const glass = mix(vec3(0.1, 0.13, 0.17), vec3(0.34, 0.36, 0.37), one.mul(one));
    m.colorNode = mix(painted.mul(texture(noiseTexture(), positionWorld.xz.add(positionWorld.y).mul(0.013)).r.mul(0.24).add(0.84)), glass, pane);
    // the light of the open sky, which the lamps of the scene leave out so far away
    const shade = mix(EVENING ? vec3(0.3, 0.29, 0.33) : vec3(0.34, 0.4, 0.47), vec3(0.2, 0.21, 0.22), OVERCAST);
    const lit = mix(float(0.2), step(0.8, one), fine).mul(pane);
    m.emissiveNode = vec3(1, 0.68, 0.36).mul(lit).mul(EVENING ? 0.5 : 0.03).add(m.colorNode.mul(shade));
    put(g, m);
  }

  // ---- woods: one bumpy roof of leaves in rings around the square, cut out where houses stand
  {
    const R = 150, A = 1500, SECTORS = 10, step1 = (i: number) => 14 + i * 3.4 + i * i * 0.026;
    const near = new Map<string, House[]>(), key = (x: number, z: number) => `${Math.floor(x / 80)} ${Math.floor(z / 80)}`;
    for (const b of built) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = key(b.x + i * 80, b.z + j * 80); near.set(q, [...(near.get(q) ?? []), b]); }
    const P = new Float32Array((R + 1) * (A + 1) * 3), C = new Float32Array(P.length), full = new Uint8Array((R + 1) * (A + 1));
    for (let j = 0; j <= A; j++) for (let i = 0; i <= R; i++) {
      const k = (j * (R + 1) + i) * 3, jj = j % A, h1 = hash(i, jj), h2 = hash(jj + 7, i + 3), a = ((jj + (h1 - 0.5) * 0.7) / A) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), out = step1(i) + (h2 - 0.5) * 3 * (1 + i / 90), d = HALF / Math.max(Math.abs(c), Math.abs(s)) + out;
      const x = MX + c * d, z = MZ + s * d, north = Math.max(0, Math.min(1, (REGION.z - z) / 160));
      let wood = noise(x / 135 + 9, z / 135 + 4) * 0.65 + noise(x / 38, z / 38) * 0.35 + north * 0.28 + Math.max(0, i - 105) * 0.006;
      for (const b of near.get(key(x, z)) ?? []) { const dx = x - b.x, dz = z - b.z, sy = Math.sin(b.yaw), ky = Math.cos(b.yaw), u = Math.abs(dx * ky - dz * sy) - b.w / 2, v = Math.abs(dx * sy + dz * ky) - b.d / 2; if (Math.max(u, v) < 9) wood = 0; }
      const is = wood > 0.47, spruce = noise(x / 60 + 40, z / 60) > 0.66, tall = 9.5 + noise(x / 70, z / 70) * 6 + (h1 - 0.5) * (spruce ? 9 : 5.5);
      full[k / 3] = is ? 1 : 0;
      P[k] = x; P[k + 1] = relief(x, z) + (is ? tall : -2.5); P[k + 2] = z;
      const t = noise(x / 22 + 3, z / 22) * 0.6 + h2 * 0.4, q = (is ? 0.72 + h1 * 0.5 : 0.32);
      C[k] = (spruce ? 0.035 : 0.075 + t * 0.075) * q; C[k + 1] = (spruce ? 0.085 : 0.145 + t * 0.085) * q; C[k + 2] = (spruce ? 0.035 : 0.03 + t * 0.012) * q;
    }
    const leaves = distant(new THREE.MeshLambertNodeMaterial());
    leaves.colorNode = attribute('color', 'vec3').mul(texture(noiseTexture(), vec2(positionWorld.x.add(positionWorld.y.mul(0.7)), positionWorld.z.sub(positionWorld.y)).mul(0.06)).g.mul(1.1).add(0.5));
    const position = new THREE.BufferAttribute(P, 3), color = new THREE.BufferAttribute(C, 3), index: number[][] = Array.from({ length: SECTORS }, () => []);
    for (let j = 0; j < A; j++) for (let i = 0; i < R; i++) {
      const a = j * (R + 1) + i, b = a + 1, c = a + R + 1, d = c + 1;
      if (full[a] + full[b] + full[c] + full[d]) index[Math.floor((j * SECTORS) / A)].push(a, c, b, b, c, d);
    }
    const whole = new THREE.BufferGeometry(); whole.setAttribute('position', position); whole.setIndex(index.flat()); whole.computeVertexNormals();
    // leaves scatter the light, so the slopes are softened
    const N = whole.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < N.count; i++) { const x = N.getX(i) * 0.75, y = Math.abs(N.getY(i)) + 0.35, z = N.getZ(i) * 0.75, l = Math.hypot(x, y, z); N.setXYZ(i, x / l, y / l, z / l); }
    for (const list of index) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', position); g.setAttribute('normal', N); g.setAttribute('color', color); g.setIndex(list);
      // the buffers are shared, so the bounds are measured over this sector's own corners
      const box = new THREE.Box3(), p = new THREE.Vector3(); for (const i of list) box.expandByPoint(p.fromBufferAttribute(position, i)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      put(g, leaves);
    }
  }

  // ---- landmarks, brought closer and made smaller by the same measure, so they look as high as they do from here
  {
    const g: THREE.BufferGeometry[] = [], tower = (x: number, z: number, parts: THREE.BufferGeometry[]) => { const y = relief(x, z) - 4; for (const p of parts) g.push(p.translate(x, y, z)); };
    const RED = 0xb8432f, WHITE = 0xe6e4df, GREY = 0xa9a8a3, stack = (h: number, r: number) => Array.from({ length: 10 }, (_, i) => { const a = i / 10, b = (i + 1) / 10, wide = (t: number) => r * (1 - t * 0.5); return cyl(wide(a), wide(b), h / 10, 0, h * (a + 0.05), 0, i < 4 ? GREY : i % 2 ? RED : WHITE, 14); });
    const TX = MX - 1190, TZ = MZ + 780, cool = () => { const pts = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector2(9.5 + 7.5 * Math.pow(Math.abs(t - 0.72) / 0.72, 1.7), t * 38); }), l = new THREE.LatheGeometry(pts, 26); return [paint(l, 0xb7b5ae)]; };
    for (const [x, z, h] of [[0, 0, 100], [34, -46, 100], [70, -90, 74], [-26, 44, 70]]) tower(TX + x, TZ + z, stack(h, 4));
    const towers = [[-70, -50], [-36, -96], [8, -138], [-104, -8]]; for (const [x, z] of towers) tower(TX + x, TZ + z, cool());
    tower(TX + 24, TZ + 6, [paint(new THREE.BoxGeometry(120, 26, 34).rotateY(0.95).translate(0, 13, 0), 0xb4b2ab), paint(new THREE.BoxGeometry(120, 16, 22).rotateY(0.95).translate(-24, 8, 16), 0x9d9b95)]);
    // the television tower: a cone, a slim shaft, the round decks, the mast
    tower(MX + 480, MZ + 1390, [cyl(5, 1.7, 11, 0, 5.5, 0, 0xc9c8c4, 16), cyl(1.6, 1.1, 53, 0, 37, 0, 0xc9c8c4, 12), cyl(1.6, 2.2, 5, 0, 57.5, 0, 0x8e9499, 14), cyl(1, 0.7, 9, 0, 64, 0, 0xc9c8c4), cyl(0.5, 0.2, 24, 0, 80, 0, 0xc4574a, 8)]);
    const m = distant(new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.62);
    put(merge(g), m);
    // steam over the cooling towers, slowly drifting
    towers.forEach(([x, z], n) => {
      const s = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false }), p = uv(), drift = time.mul(0.012).add(n * 0.31), a = texture(noiseTexture(), vec2(p.x.mul(0.35).sub(drift.mul(0.4)).add(n * 0.17), p.y.mul(0.3).sub(drift))).r, b = texture(noiseTexture(), vec2(p.x.mul(0.8).add(n * 0.4), p.y.mul(0.7).sub(drift.mul(2)))).g;
      const mid = float(0.24).add(p.y.mul(p.y).mul(0.42)), half = float(0.09).add(p.y.mul(0.24)), body = smoothstep(1, 0.15, abs(p.x.sub(mid).add(a.sub(0.5).mul(p.y).mul(0.35))).div(half));
      s.colorNode = mix(EVENING ? vec3(1.15, 0.86, 0.66) : vec3(1.3, 1.32, 1.34), vec3(0.86, 0.88, 0.9), OVERCAST);
      s.opacityNode = body.mul(smoothstep(0.25, 0.62, a.mul(0.55).add(b.mul(0.45)).add(p.y.oneMinus().mul(0.28)))).mul(smoothstep(1, 0.45, p.y)).mul(smoothstep(0, 0.05, p.y)).mul(0.62);
      const o = new THREE.Sprite(s as any); o.scale.set(110, 120, 1); o.center.set(0.24, 0); o.position.set(TX + x, relief(TX + x, TZ + z) + 32, TZ + z); o.userData.still = true; o.layers.set(LAYER.detail); o.renderOrder = 5; scene.add(o);
    });
  }
}
