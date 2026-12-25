import * as THREE from 'three/webgpu';
import { town, lineDist, REGION, inPlay, isCarRoad, inside, rng, type P2 } from './map';
import { skyOverhead } from './light';
import { AMOUNT, onTrunk, layer } from './textures';
import { T, noiseTexture, paint, merge, place } from './util';
import { YARD, yardTrees } from './yard';
import type { Ground } from './ground';
import type { Collision } from './collision';
import { LAYER, type View } from './view';

function leafTexture(kind: 'broad' | 'birch' | 'spruce') {
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!, r = rng(kind.length * 31);
  const count = kind === 'spruce' ? 260 : kind === 'birch' ? 170 : 74;
  for (let i = 0; i < count; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * 108, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d;
    const v = 0.62 + r() * 0.38, s = kind === 'broad' ? 15 + r() * 9 : kind === 'birch' ? 9 + r() * 5 : 13;
    g.save(); g.translate(x, y); g.rotate(r() * 6.3);
    g.fillStyle = `rgb(${v * 235 | 0},${v * 255 | 0},${v * 205 | 0})`;
    g.beginPath();
    if (kind === 'spruce') g.rect(-s, -2.6, s * 2, 5.2);
    else { g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.75, s, 0); g.quadraticCurveTo(0, s * 0.75, -s, 0); }
    g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Leaf cards scattered through ellipsoid blobs; normals point outwards so the crown shades as a volume. */
function crown(blobs: [number, number, number, number, number][], cards: number, size: number, r: () => number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], shade: number[] = [];
  const total = blobs.reduce((s, b) => s + b[3] ** 2, 0), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  const top = Math.max(...blobs.map((b) => b[1] + b[4])), low = Math.min(...blobs.map((b) => b[1] - b[4]));
  for (const [bx, by, bz, br, bh] of blobs) {
    const n = Math.max(3, Math.round((cards * br ** 2) / total));
    for (let i = 0; i < n; i++) {
      const th = r() * Math.PI * 2, cp = r() * 2 - 1, sp = Math.sqrt(1 - cp * cp), d = 0.62 + 0.38 * Math.sqrt(r());
      const dx = Math.cos(th) * sp, dy = cp, dz = Math.sin(th) * sp;
      const x = bx + dx * br * d, y = by + dy * bh * d, z = bz + dz * br * d;
      q.setFromEuler(e.set((r() - 0.5) * 1.7, r() * 6.3, (r() - 0.5) * 1.7));
      const s = size * (0.75 + r() * 0.5), ny = dy * 0.8 + 0.35, l = Math.hypot(dx, ny, dz), sh = 0.55 + 0.45 * ((y - low) / (top - low)) * (0.5 + 0.5 * d);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        v.set((a * s) / 2, (b * s) / 2, 0).applyQuaternion(q);
        pos.push(x + v.x, y + v.y, z + v.z); nor.push(dx / l, ny / l, dz / l); uv.push((a + 1) / 2, (b + 1) / 2); shade.push(sh);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  return g;
}
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 7, 1, true);
  g.translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z);
  return paint(g, 0xffffff);
}

interface Species { wood: THREE.BufferGeometry; near: THREE.BufferGeometry; far: THREE.BufferGeometry; tiny: THREE.BufferGeometry; woodMat: THREE.Material; leafMat: THREE.Material }

function broad(seed: number, height: number, spread: number, cards: number, card: number, droop: number) {
  const r = rng(seed), limbs: THREE.BufferGeometry[] = [], blobs: [number, number, number, number, number][] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  let p = v(0, -0.1, 0), rad = height * 0.021;
  for (let i = 1; i <= 5; i++) {
    const n = v((r() - 0.5) * 0.5 * i * 0.5, (height * 0.86 * i) / 5, (r() - 0.5) * 0.5 * i * 0.5), r1 = rad * 0.76;
    limbs.push(limb(p, n, rad, r1));
    if (i >= 2) for (let k = 0; k < 3; k++) {
      const a = r() * 6.3, len = spread * (1.15 - i * 0.13) * (0.7 + r() * 0.5), t = p.clone().lerp(n, r());
      const e = v(t.x + Math.cos(a) * len, t.y + len * (0.75 - droop), t.z + Math.sin(a) * len);
      limbs.push(limb(t, e, r1 * 0.5, r1 * 0.12));
      blobs.push([e.x, e.y + 0.2, e.z, spread * 0.42 * (0.8 + r() * 0.5), spread * (0.36 + droop * 0.5) * (0.8 + r() * 0.4)]);
    }
    p = n; rad = r1;
  }
  blobs.push([p.x, p.y + 0.3, p.z, spread * 0.45, spread * 0.55]);
  return { wood: merge(limbs), near: crown(blobs, cards, card, r), far: crown(blobs, cards / 4.5, card * 1.8, r), tiny: crown([[0, height * 0.66, 0, spread * 0.95, height * 0.34]], 22, card * 3.4, r) };
}
function spruce() {
  const r = rng(5), blobs: [number, number, number, number, number][] = [];
  for (let i = 0; i < 9; i++) blobs.push([0, 1.1 + i * 0.95, 0, 2.05 * (1 - i / 10), 0.55]);
  return { wood: limb(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 8.5, 0), 0.17, 0.04), near: crown(blobs, 420, 1.25, r), far: crown(blobs, 110, 2, r), tiny: crown([[0, 3, 0, 1.5, 2.6], [0, 6.6, 0, 0.7, 2.2]], 16, 3, r) };
}

/** A forest pine: a tall bare trunk with a loose flat crown of a few boughs at the top. */
function pine() {
  const r = rng(17), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), limbs = [limb(v(0, -0.1, 0), v(0.12, 7, 0.05), 0.2, 0.14), limb(v(0.12, 7, 0.05), v(-0.05, 12.6, 0.1), 0.14, 0.05)];
  const blobs: [number, number, number, number, number][] = [[-0.05, 12.9, 0.1, 1.2, 0.8]];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, y = 7.2 + i * 0.55, len = 2.5 * (1 - i / 16) * (0.75 + r() * 0.4), e = v(Math.cos(a) * len, y + 0.7, Math.sin(a) * len);
    limbs.push(limb(v(0.05, y, 0.06), e, 0.055, 0.02));
    blobs.push([e.x, e.y + 0.15, e.z, 0.95 + r() * 0.4, 0.5 + r() * 0.2]);
  }
  return { wood: merge(limbs), near: crown(blobs, 420, 1.05, r), far: crown(blobs, 110, 1.8, r), tiny: crown([[0, 10.6, 0, 2.4, 2.4]], 16, 3, r) };
}

/** Pine bark is grey-brown below and orange above. */
function pineMaterial() {
  const { texture, positionWorld, vec2, vec3, mix, smoothstep } = T, m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 }), p = positionWorld;
  const n = texture(noiseTexture(), vec2(p.x.add(p.z).mul(0.9), p.y.mul(0.35))).g, bark = onTrunk(layer('bark'), 1.1);
  m.colorNode = mix(mix(vec3(0.07, 0.05, 0.038), vec3(0.2, 0.13, 0.09), n), mix(vec3(0.27, 0.11, 0.045), vec3(0.5, 0.24, 0.11), n), smoothstep(1.5, 5, p.y)).mul(mix(vec3(1), bark.ratio, AMOUNT));
  m.normalNode = bark.normal(AMOUNT);
  return m;
}
function woodMaterial(birch: boolean) {
  const { texture, positionWorld, vec2, vec3, mix, smoothstep } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  const p = positionWorld, around = p.x.add(p.z), bark = onTrunk(layer('bark'), 1.1), k = AMOUNT;
  if (birch) {
    const marks = smoothstep(0.6, 0.68, texture(noiseTexture(), vec2(around.mul(0.25), p.y.mul(1.4))).r);
    m.colorNode = mix(vec3(0.62, 0.6, 0.56), vec3(0.04), marks.max(smoothstep(0.9, 0.1, p.y).mul(0.75))).mul(mix(vec3(1), bark.ratio, k.mul(0.4)));
    m.normalNode = bark.normal(k.mul(marks.mul(0.5).add(0.25)));
  } else {
    m.colorNode = mix(vec3(0.06, 0.045, 0.034), vec3(0.17, 0.135, 0.105), texture(noiseTexture(), vec2(around.mul(1.3), p.y.mul(0.16))).g).mul(mix(vec3(1), bark.ratio, k));
    m.normalNode = bark.normal(k);
  }
  return m;
}
/** Sky light on matt foliage as two colours, from above and from below, plus a faint sheen: a lookup in the sky map for every leaf costs far more and looks the same. */
export const SKYLIGHT = { up: T.uniform(new THREE.Color(0.46, 0.67, 0.85)), down: T.uniform(new THREE.Color(0.47, 0.77, 0.67)), sheen: T.uniform(new THREE.Color(0.007, 0.003, 0.0135)) };
function leafMaterial(tex: THREE.Texture, a: number, b: number, sway: number) {
  const { texture, uv, attribute, mix, positionLocal, time, sin, vec3, vec4, float, normalView, positionViewDirection, cameraViewMatrix, uniform } = T;
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const t = texture(tex, uv()), tint = texture(noiseTexture(), positionLocal.xz.mul(0.021)).g;
  const c = mix(uniform(new THREE.Color(a)), uniform(new THREE.Color(b)), tint).mul(t.rgb).mul(attribute('shade', 'float'));
  m.colorNode = vec4(c, 1);
  m.opacityNode = t.a.mul(T.positionView.z.negate().mul(0.011).add(1).min(3)).clamp(0, 1); // mipmaps thin leaves out with distance
  m.alphaTest = 0.42; m.alphaToCoverage = true;
  // light shining through the crown when looking towards the sun
  const sunView = cameraViewMatrix.mul(vec4(uniform(SUN_DIR), 0)).xyz;
  const through = positionViewDirection.negate().dot(sunView).clamp(0, 1).pow(4).mul(0.9).add(0.1);
  const skylight = mix(SKYLIGHT.down, SKYLIGHT.up, attribute('normal', 'vec3').y.mul(0.5).add(0.5));
  m.emissiveNode = c.mul(vec3(1.0, 1.05, 0.35).mul(through).mul(float(0.55)).add(skylight.mul(skyOverhead(T.positionWorld).mul(0.5).add(0.62)))).add(SKYLIGHT.sheen);
  m.normalNode = normalView.mul(T.frontFacing.select(1, -1)); // cards share the crown's outward normal on both faces
  const p = positionLocal, ph = p.x.mul(0.31).add(p.z.mul(0.27));
  m.positionNode = p.add(vec3(sin(time.mul(1.3).add(ph)), sin(time.mul(2.1).add(ph.mul(3))).mul(0.4), sin(time.mul(1.1).add(ph.mul(1.7)))).mul(p.y.mul(0.006).min(0.08)).mul(uniform(sway)));
  return m;
}
export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 43), THREE.MathUtils.degToRad(-52));

export interface Plant { s: number; m: THREE.Matrix4; x: number; z: number; h: number; d: number }
interface Meshes { wood: THREE.InstancedMesh; near: THREE.InstancedMesh; far: THREE.InstancedMesh; tiny: THREE.InstancedMesh; woodShadow: THREE.InstancedMesh; leafShadow: THREE.InstancedMesh }
/** Plant heights by species, for deciding what is in the picture. */
const HEIGHT = [12, 15, 11, 14, 9, 1.6, 13.8];
/** Where the tip of a one-metre shadow falls. */
const CAST = { x: -SUN_DIR.x / SUN_DIR.y, z: -SUN_DIR.z / SUN_DIR.y };

export class Foliage {
  private species: Species[] = [];
  readonly lists: Plant[][] = [];
  private meshes: Meshes[] = [];

  constructor(scene: THREE.Scene, ground: Ground, col: Collision) {
    const broadT = leafTexture('broad'), birchT = leafTexture('birch'), spruceT = leafTexture('spruce');
    const bark = woodMaterial(false), birchBark = woodMaterial(true);
    const green = leafMaterial(broadT, 0x587f30, 0x92ad45, 1), birchLeaf = leafMaterial(birchT, 0x6c9139, 0xa5bb52, 1.6), needles = leafMaterial(spruceT, 0x2a4a33, 0x3f6242, 0.3), bushLeaf = leafMaterial(broadT, 0x4c7630, 0x7fa040, 0.6);
    this.species = [
      { ...broad(11, 12, 3.6, 620, 1.15, 0.05), woodMat: birchBark, leafMat: birchLeaf },
      { ...broad(23, 15, 3.9, 700, 1.15, 0.2), woodMat: birchBark, leafMat: birchLeaf },
      { ...broad(37, 11, 4.6, 680, 1.35, 0), woodMat: bark, leafMat: green },
      { ...broad(41, 14, 5.2, 760, 1.4, 0), woodMat: bark, leafMat: green },
      { ...spruce(), woodMat: bark, leafMat: needles },
      { wood: limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.8, 0), 0.05, 0.02), near: crown([[0, 0.85, 0, 0.85, 0.75], [0.6, 0.7, 0.3, 0.6, 0.6], [-0.5, 0.65, -0.3, 0.65, 0.6]], 90, 0.75, rng(3)), far: crown([[0, 0.8, 0, 1.1, 0.75]], 20, 1.25, rng(4)), tiny: crown([[0, 0.8, 0, 1, 0.7]], 4, 2, rng(6)), woodMat: bark, leafMat: bushLeaf },
      { ...pine(), woodMat: pineMaterial(), leafMat: leafMaterial(spruceT, 0x3f5f38, 0x6b8548, 0.6) },
    ];
    this.lists.push(...this.species.map((): Plant[] => []));
    this.scatter(ground, col);
    this.species.forEach((s, i) => {
      const n = Math.max(1, this.lists[i].length);
      const mk = (g: THREE.BufferGeometry, m: THREE.Material, layer: number) => {
        const im = new THREE.InstancedMesh(g, m, n);
        im.castShadow = layer === LAYER.shadow; im.receiveShadow = true; im.frustumCulled = false;
        im.layers.set(layer);
        scene.add(im);
        return im;
      };
      const set: Meshes = { wood: mk(s.wood, s.woodMat, 0), near: mk(s.near, s.leafMat, 0), far: mk(s.far, s.leafMat, LAYER.detail), tiny: mk(s.tiny, s.leafMat, LAYER.detail), woodShadow: mk(s.wood, s.woodMat, LAYER.shadow), leafShadow: mk(s.far, s.leafMat, LAYER.shadow) };
      // crowns go last and from near to far, so most hidden leaves fail the depth test before they are shaded
      set.near.renderOrder = 1; set.far.renderOrder = 2; set.tiny.renderOrder = 3;
      this.meshes.push(set);
    });
    scene.add(grass(ground));
  }

  get count() { return this.lists.reduce((s, l) => s + l.length, 0); }

  private scatter(ground: Ground, col: Collision) {
    // one pixel per metre: anything painted is too close to a road or a house for a tree
    const N = REGION.size, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const path = (pts: P2[], close: boolean) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] - REGION.x, p[1] - REGION.z) : g.moveTo(p[0] - REGION.x, p[1] - REGION.z))); if (close) g.closePath(); };
    g.strokeStyle = g.fillStyle = '#f00';
    for (const r of town.roads) if (!r.tunnel) { path(r.pts, false); g.lineWidth = r.width + (isCarRoad(r) ? 2.6 : 1.6); g.stroke(); }
    for (const r of town.rails) { path(r, false); g.lineWidth = 9; g.stroke(); }
    for (const a of town.areas) if (a.kind !== 'wood') { path(a.pts, true); g.fill(); g.lineWidth = 2; g.stroke(); }
    for (const b of town.barriers) { path(b.pts, false); g.lineWidth = 2; g.stroke(); }
    const ways = g.getImageData(0, 0, N, N).data.slice();
    for (const b of town.buildings) { path(b.outer, true); g.fill(); g.lineWidth = b.levels > 3 ? 9 : 6; g.stroke(); }
    for (const p of YARD.noTrees) { path(p, true); g.fill(); }
    const all = g.getImageData(0, 0, N, N).data;
    const busy = (d: Uint8ClampedArray, x: number, z: number) => { const i = Math.round(x - REGION.x), j = Math.round(z - REGION.z); return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 || d[(j * N + i) * 4] > 60; };
    const r = rng(99), woods = town.areas.filter((a) => a.kind === 'wood');
    const add = (s: number, x: number, z: number, k: number) => {
      this.lists[s].push({ s, x, z, h: HEIGHT[s] * k, d: 0, m: place(x, 0, z, r() * 6.3, k * (0.9 + r() * 0.2), k, k * (0.9 + r() * 0.2)) });
      if (s !== 5 && inPlay(x, z, 60)) col.disc(x, z, 0.24 * k);
    };
    const pick = () => { const t = r(); return t < 0.2 ? 0 : t < 0.38 ? 1 : t < 0.68 ? 2 : t < 0.94 ? 3 : 4; };
    for (const [x, z] of town.trees) if (ground.sample(x, z, 0) < 60) { const s = pick(), k = 0.9 + r() * 0.3; if (ground.sample(x, z, 1) < 60) add(s, x, z, k); else { r(); r(); r(); } }
    for (const [x, z, s, k] of yardTrees()) add(s, x, z, k);
    const step = 6.2;
    for (let x = REGION.x + 4; x < REGION.x + N - 4; x += step) for (let z = REGION.z + 4; z < REGION.z + N - 4; z += step) {
      const X = x + (r() - 0.5) * step * 0.9, Z = z + (r() - 0.5) * step * 0.9;
      // the park lies south-east of Зональная, a tree belt runs between it and the houses
      const park = (1.52 * X + Z > 192 && Z > 52 + 0.71 * (X - 92)) || woods.some((a) => inside(X, Z, a.pts));
      const industrial = Z > -20 + 0.91 * (X + 400);
      const belt = X > 28 && X < 95 && Z < 60;
      const byRails = inPlay(X, Z) && Math.min(...town.rails.map((l) => lineDist(X, Z, l))) < 17;
      const p = byRails ? 0.75 : park ? 0.62 : industrial ? 0.06 : belt ? 0.55 : inPlay(X, Z) ? 0.4 : 0.22;
      if (r() > p || busy(all, X, Z)) continue;
      const s = pick(), k = 0.75 + r() * 0.5;
      if (ground.sample(X, Z, 1) < 60) add(s, X, Z, k); else { r(); r(); r(); } // the same draws either way, so the other trees stay where they are
    }
    // bushes under the windows
    for (const b of town.buildings) {
      const [bx, bz] = b.outer[0];
      if (!inPlay(bx, bz, 20) || b.levels < 2) continue;
      b.outer.forEach((p, i) => {
        const q = b.outer[(i + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 6) return;
        const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
        for (let t = 1.5; t < L - 1; t += 1.5 + r() * 1.3) {
          if (r() < 0.38) continue;
          const o = 2.7 + r() * 1.5, X = p[0] + dx * t + dz * o, Z = p[1] + dz * t - dx * o;
          if (!YARD.porch(X, Z) && !busy(ways, X, Z) && ground.sample(X, Z, 0) < 30 && ground.sample(X, Z, 1) < 30) add(5, X, Z, 0.8 + r() * 0.6);
        }
      });
    }
  }

  /** Sorts the plants in the picture into detailed and simple versions, nearest first so hidden leaves are skipped cheaply. */
  update(view: View, nearRadius: number) {
    const { x, z } = view.at;
    this.lists.forEach((list, i) => {
      const m = this.meshes[i], shown: Plant[] = [];
      let ls = 0, ws = 0;
      for (const p of list) {
        p.d = Math.hypot(p.x - x, p.z - z);
        if (p.s === 5 && p.d > 110) continue;
        if (view.sees(p.x, p.h * 0.55, p.z, p.h * 0.6)) shown.push(p);
        // a tree outside the picture can still throw its shadow into it
        if (p.d < nearRadius + 75 && view.sees(p.x + CAST.x * p.h * 0.5, p.h * 0.4, p.z + CAST.z * p.h * 0.5, p.h * 0.95)) {
          m.leafShadow.setMatrixAt(ls++, p.m);
          if (p.s !== 5) m.woodShadow.setMatrixAt(ws++, p.m);
        }
      }
      shown.sort((a, b) => a.d - b.d);
      let n = 0, f = 0, w = 0, t = 0;
      for (const p of shown) {
        if (p.d < nearRadius) m.near.setMatrixAt(n++, p.m); else if (p.d < nearRadius + 75) m.far.setMatrixAt(f++, p.m); else m.tiny.setMatrixAt(t++, p.m);
        if (p.d < 170) m.wood.setMatrixAt(w++, p.m);
      }
      for (const [k, count] of [[m.near, n], [m.far, f], [m.wood, w], [m.tiny, t], [m.leafShadow, ls], [m.woodShadow, ws]] as const) {
        k.count = count; k.visible = count > 0; k.instanceMatrix.needsUpdate = true;
      }
    });
  }
}

/** Grass blades that follow the camera; a blade shrinks to nothing where the mask says road or paving. */
function grass(ground: Ground) {
  const { hash, instanceIndex, positionGeometry, cameraPosition, vec2, vec3, float, mod, texture, smoothstep, time, sin, cos, mix, length, max } = T;
  const COUNT = 60000, SIZE = 56, pos: number[] = [], r = rng(8);
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.3, x = (r() - 0.5) * 0.24, z = (r() - 0.5) * 0.24, h = 0.6 + r() * 0.5, w = 0.013, c = Math.cos(a), s = Math.sin(a), l = (r() - 0.5) * 0.12;
    pos.push(x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x + l, h, z + l);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const h1 = hash(instanceIndex), h2 = hash(instanceIndex.add(70001)), h3 = hash(instanceIndex.add(140003));
  const cam = cameraPosition.xz, home = vec2(h1, h2).mul(SIZE);
  const base = mod(home.sub(cam), SIZE).sub(SIZE / 2).add(cam);
  const m = texture(ground.mask, base.sub(vec2(REGION.x, REGION.z)).div(REGION.size)).level(0);
  const free = smoothstep(0.35, 0.05, max(m.r, max(m.g, m.b))).mul(smoothstep(0.42, 0.3, ground.road(base)));
  const fade = smoothstep(SIZE / 2, SIZE / 2 - 9, length(base.sub(cam)));
  const patch = texture(noiseTexture(), base.mul(0.07)).level(0);
  const H = free.mul(fade).mul(h3.mul(0.12).add(0.07)).mul(patch.r.mul(0.9).add(0.45));
  const g = positionGeometry, a = h3.mul(6.28), bend = sin(time.mul(1.7).add(base.x.mul(0.5)).add(base.y.mul(0.35))).mul(0.18).mul(g.y);
  mat.positionNode = vec3(base.x.add(g.x.mul(cos(a)).sub(g.z.mul(sin(a))).mul(free)).add(bend.mul(H)), g.y.mul(H).sub(0.005), base.y.add(g.x.mul(sin(a)).add(g.z.mul(cos(a))).mul(free)));
  const blade = mix(vec3(0.05, 0.1, 0.02), mix(vec3(0.13, 0.22, 0.045), vec3(0.22, 0.28, 0.08), h1), T.varying(g.y));
  mat.colorNode = blade; mat.emissiveNode = blade.mul(SKYLIGHT.up).mul(skyOverhead(vec3(base.x, 0.5, base.y))).add(SKYLIGHT.sheen);
  mat.normalNode = T.transformNormalToView(vec3(0, 1, 0));
  const mesh = new THREE.Mesh(geo, mat) as THREE.Mesh & { count: number };
  mesh.count = COUNT;
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.layers.set(LAYER.detail);
  return mesh;
}
