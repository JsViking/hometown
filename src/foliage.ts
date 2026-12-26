import * as THREE from 'three/webgpu';
import { town, lineDist, REGION, OLD_REGION, inPlay, inCore, isCarRoad, inside, rng, type P2 } from './map';
import { skyOverhead } from './light';
import { AMOUNT, onTrunk, layer } from './textures';
import { T, noiseTexture, place } from './util';
import { openHere } from './sportsground';
import { leafTexture, leafy, pine, shrub, spruce, thuja, type LeafKind, type Tree } from './trees';
import { LeafMaterial } from './leaflight';
import { EVENING, SUN } from './hour';
import { SHOP_GROUND } from './frontshops';
import { byGasHouse } from './gashouse';
import { HEDGE_7, TREE_7, onTerrace } from './house7';
import { YARD, yardTrees, front12, TREES_121, TREES_122 } from './yard';
import { FORECOURTS } from './places';
import { SCHOOL_HEDGE } from './school';
import { litter } from './litter';
import type { Ground } from './ground';
import type { Collision } from './collision';
import { LAYER, type View } from './view';

interface Species extends Tree { woodMat: THREE.Material; leafMat: THREE.Material; closeMat?: THREE.Material }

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
    // white bark with short dark dashes and a few larger scars, black and cracked at the foot; boughs and twigs are brown
    const y = T.positionGeometry.y, n = (u: number, v: number) => texture(noiseTexture(), vec2(around.mul(u), p.y.mul(v))), thin = smoothstep(0.075, 0.03, T.attribute('girth', 'float'));
    const dashes = smoothstep(0.64, 0.7, n(1.6, 5).r).mul(0.55), scars = smoothstep(0.7, 0.74, n(0.8, 1.7).g), foot = smoothstep(1.5, 0.15, y.add(n(1.7, 0.5).r.sub(0.5).mul(1.6)));
    const marks = dashes.max(scars).max(foot.mul(0.9));
    m.colorNode = mix(mix(vec3(0.66, 0.64, 0.6), vec3(0.05, 0.046, 0.042), marks), vec3(0.075, 0.048, 0.036), thin).mul(mix(vec3(1), bark.ratio, k.mul(0.4)));
    m.normalNode = bark.normal(k.mul(marks.mul(0.5).add(0.25)));
  } else {
    m.colorNode = mix(vec3(0.06, 0.045, 0.034), vec3(0.17, 0.135, 0.105), texture(noiseTexture(), vec2(around.mul(1.3), p.y.mul(0.16))).g).mul(mix(vec3(1), bark.ratio, k));
    m.normalNode = bark.normal(k);
  }
  return m;
}
/** Sky light on matt foliage as two colours, from above and from below, plus a faint sheen: a lookup in the sky map for every leaf costs far more and looks the same. */
export const SKYLIGHT = { up: T.uniform(EVENING ? new THREE.Color(0.44, 0.5, 0.6) : new THREE.Color(0.46, 0.67, 0.85)), down: T.uniform(EVENING ? new THREE.Color(0.52, 0.55, 0.42) : new THREE.Color(0.47, 0.77, 0.67)), sheen: T.uniform(new THREE.Color(0.007, 0.003, 0.0135)) };
function leafMaterial(tex: THREE.Texture, a: number, b: number, sway: number, thin = 1) {
  const { texture, uv, attribute, mix, positionLocal, time, sin, vec3, vec4, normalView, cameraViewMatrix, uniform } = T;
  const m = new LeafMaterial(), tilt = texture(tex.userData.tilt, uv());
  m.thin = T.float(thin); m.gloss = tilt.b.mul(0.055);
  const t = texture(tex, uv()), tint = texture(noiseTexture(), positionLocal.xz.mul(0.021)).g;
  const c = mix(uniform(new THREE.Color(a)), uniform(new THREE.Color(b)), tint).mul(t.rgb).mul(attribute('shade', 'float'));
  m.colorNode = vec4(c, 1);
  m.opacityNode = t.a.mul(T.positionView.z.negate().mul(0.013).add(1).min(3)).clamp(0, 1); // mipmaps thin leaves out with distance
  m.alphaTest = 0.42; m.alphaToCoverage = true;
  const skylight = mix(SKYLIGHT.down, SKYLIGHT.up, attribute('normal', 'vec3').y.mul(0.5).add(0.5));
  m.emissiveNode = c.mul(skylight.mul(skyOverhead(T.positionWorld).mul(0.55).add(0.6))).add(SKYLIGHT.sheen);
  // cards share the crown's outward normal on both faces; each leaf in the picture leans its own way from it
  const turn = tilt.rg.mul(2).sub(1.004);
  m.normalNode = normalView.mul(T.frontFacing.select(1, -1)).add(cameraViewMatrix.mul(vec4(turn.x, turn.x.mul(turn.y).mul(0.6), turn.y, 0)).xyz.mul(0.95)).normalize();
  const p = positionLocal, ph = p.x.mul(0.31).add(p.z.mul(0.27));
  m.positionNode = p.add(vec3(sin(time.mul(1.3).add(ph)), sin(time.mul(2.1).add(ph.mul(3))).mul(0.4), sin(time.mul(1.1).add(ph.mul(1.7)))).mul(p.y.mul(0.006).min(0.08)).mul(uniform(sway)))
    // sprays tremble on their own, the tips more than the stalks
    .add(vec3(sin(time.mul(4.3).add(attribute('shade', 'float').mul(97))), sin(time.mul(5.1).add(attribute('shade', 'float').mul(61))), sin(time.mul(3.7).add(attribute('shade', 'float').mul(43)))).mul(uv().y.mul(0.009)).mul(uniform(sway)));
  return m;
}
export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - SUN.up), THREE.MathUtils.degToRad(SUN.turn));

export interface Plant { s: number; m: THREE.Matrix4; x: number; z: number; h: number; d: number }
interface Meshes { wood: THREE.InstancedMesh; simple: THREE.InstancedMesh; close: THREE.InstancedMesh | null; closeShadow: THREE.InstancedMesh | null; near: THREE.InstancedMesh; far: THREE.InstancedMesh; tiny: THREE.InstancedMesh; woodShadow: THREE.InstancedMesh; leafShadow: THREE.InstancedMesh }
/** Plant heights by species, for deciding what is in the picture. */
const HEIGHT = [12, 15, 11, 14, 9, 1.6, 13.8, 16, 12, 6.6, 1.95, 1.7, 1.1, 1.6];
const BUSH = 5, MAPLE = 7, WILLOW = 8, ROWAN = 9, THUJA = 10, LILAC = 11, SPIRAEA = 12, NINEBARK = 13;
/** Bushes and thujas: too low to matter for the light under the trees and hidden far away. */
export const isLow = (s: number) => s === BUSH || s >= THUJA;
/** Where the tip of a one-metre shadow falls. */
const CAST = { x: -SUN_DIR.x / SUN_DIR.y, z: -SUN_DIR.z / SUN_DIR.y }, WIDE = Math.max(0.95, 0.35 + Math.hypot(CAST.x, CAST.z) * 0.5);

/** The first share of the leaves, so that spots of sun reach the ground. */
function part(g: THREE.BufferGeometry, share: number) { const c = g.clone(); c.setDrawRange(0, Math.floor((g.attributes.position.count * share) / 6) * 6); return c; }

export class Foliage {
  private species: Species[] = [];
  readonly lists: Plant[][] = [];
  /** The thick grass at the feet. */
  private turf!: THREE.Mesh & { count: number };
  private meshes: Meshes[] = [];
  /** Bushes set by hand keep their kind. */
  private own = new Set<Plant>();

  constructor(scene: THREE.Scene, ground: Ground, col: Collision) {
    const spruceT = leafTexture('spruce');
    const bark = woodMaterial(false), birchBark = woodMaterial(true);
    const foliage = (kind: LeafKind, a: number, b: number, sway: number, thin = 1) => ({ leafMat: leafMaterial(leafTexture(kind), a, b, sway, thin), closeMat: leafMaterial(leafTexture(kind, true), a, b, sway, thin) });
    const green = foliage('broad', 0x587f30, 0x92ad45, 1), birchLeaf = foliage('birch', 0x739840, 0xaec25a, 1.6), needles = leafMaterial(spruceT, 0x2a4a33, 0x3f6242, 0.3, 0.35);
    this.species = [
      { ...leafy({ seed: 11, height: 12, spread: 3.3, foot: 0.24, boughs: 19, up: 0.95, end: 0.05, twigs: 5, cards: 1250, card: 0.85, droop: 0.35, lean: 0.3 }), woodMat: birchBark, ...birchLeaf },
      { ...leafy({ seed: 23, height: 15, spread: 3.7, foot: 0.26, boughs: 22, up: 0.9, end: -0.45, twigs: 5, cards: 1450, card: 0.88, droop: 0.75, lean: 0.5 }), woodMat: birchBark, ...birchLeaf },
      { ...leafy({ seed: 37, height: 11, spread: 4.3, foot: 0.22, boughs: 17, up: 0.75, end: 0.3, twigs: 6, cards: 1400, card: 0.95, droop: 0.05, lean: 0.35 }), woodMat: bark, ...green },
      { ...leafy({ seed: 41, height: 14, spread: 5, foot: 0.22, boughs: 20, up: 0.8, end: 0.25, twigs: 6, cards: 1700, card: 1, droop: 0.05, lean: 0.4 }), woodMat: bark, ...green },
      { ...spruce(), woodMat: bark, leafMat: needles },
      { ...shrub({ seed: 3, stems: 20, low: 0.55, high: 1.4, end: 0.35, len: 1.45, cards: 470, card: 0.37, loose: 0.6, droop: 0 }), woodMat: bark, ...foliage('shrub', 0x466f2c, 0x7a9c3e, 0.6) },
      { ...pine(), woodMat: pineMaterial(), ...foliage('pine', 0x4c6d42, 0x7c9654, 0.6, 0.8) },
      // an old maple with a round dense dome, a willow with hanging shoots, a small rowan full of berries
      { ...leafy({ seed: 53, height: 16, spread: 5.7, foot: 0.17, boughs: 25, up: 0.78, end: 0.32, twigs: 7, cards: 2300, card: 1.08, droop: 0.18, lean: 0.45, wide: 0.42 }), woodMat: bark, ...foliage('maple', 0x4a7428, 0x86a03a, 0.9) },
      { ...leafy({ seed: 67, height: 12, spread: 5.2, foot: 0.2, boughs: 21, up: 1, end: -0.55, twigs: 6, cards: 2300, card: 1.02, droop: 0.9, lean: 0.8, wide: 0.45, weep: true }), woodMat: bark, ...foliage('willow', 0x6f8f4a, 0xa3b566, 2) },
      { ...leafy({ seed: 71, height: 6.6, spread: 2.2, foot: 0.2, boughs: 15, up: 0.95, end: 0.2, twigs: 5, cards: 640, card: 0.72, droop: 0.25, lean: 0.25, wide: 0.5 }), woodMat: bark, ...foliage('rowan', 0xdcdcd0, 0xf6f2dc, 1) },
      { ...thuja(), woodMat: bark, leafMat: leafMaterial(leafTexture('thuja'), 0x476b36, 0x7d9a4c, 0.25, 0.4) },
      // tall lilac with broad dark leaves, low spiraea with pink heads, ninebark with leaves of dark red
      { ...shrub({ seed: 31, stems: 15, low: 0.85, high: 1.45, end: 0.7, len: 1.62, cards: 360, card: 0.42, loose: 0.6, droop: 0.15 }), woodMat: bark, ...foliage('lilac', 0x3f6e30, 0x6d9440, 0.8) },
      { ...shrub({ seed: 47, stems: 24, low: 0.5, high: 1.35, end: 0.15, len: 1.05, cards: 420, card: 0.3, loose: 0.5, droop: -0.35 }), woodMat: bark, ...foliage('spiraea', 0xd8d8cc, 0xf4f0dc, 0.6) },
      { ...shrub({ seed: 59, stems: 19, low: 0.6, high: 1.4, end: -0.1, len: 1.6, cards: 430, card: 0.38, loose: 0.55, droop: 0.05 }), woodMat: bark, ...foliage('ninebark', 0x4a2226, 0x6c342f, 0.8) },
    ];
    this.lists.push(...this.species.map((): Plant[] => []));
    this.scatter(ground, col); this.vary(ground);
    ground.tread(this.lists.flatMap((l, s) => (isLow(s) ? [] : l.map((p): [number, number, number] => [p.x, p.z, 0.75 + (Math.abs(p.x * 7.3 + p.z * 3.1) % 1) * 0.8]))));
    this.species.forEach((s, i) => {
      const n = Math.max(1, this.lists[i].length);
      const mk = (g: THREE.BufferGeometry, m: THREE.Material, layer: number) => {
        const im = new THREE.InstancedMesh(g, m, n);
        im.castShadow = layer === LAYER.shadow; im.receiveShadow = true; im.frustumCulled = false;
        im.layers.set(layer);
        scene.add(im);
        return im;
      };
      const set: Meshes = { wood: mk(s.wood, s.woodMat, 0), simple: mk(s.simple, s.woodMat, 0), close: s.close ? mk(s.close, s.closeMat ?? s.leafMat, 0) : null, closeShadow: s.closeMat ? mk(part(s.near, 0.75), s.closeMat, LAYER.shadow) : null, near: mk(s.near, s.leafMat, 0), far: mk(s.far, s.leafMat, LAYER.detail), tiny: mk(s.tiny, s.leafMat, LAYER.detail), woodShadow: mk(s.simple, s.woodMat, LAYER.shadow), leafShadow: mk(s.far, s.leafMat, LAYER.shadow) };
      // crowns go last and from near to far, so most hidden leaves fail the depth test before they are shaded
      if (set.close) set.close.renderOrder = 0.5; set.near.renderOrder = 1; set.far.renderOrder = 2; set.tiny.renderOrder = 3;
      this.meshes.push(set);
    });
    this.turf = grass(ground, true); scene.add(grass(ground, false), this.turf, ...litter(ground));
  }

  get count() { return this.lists.reduce((s, l) => s + l.length, 0); }

  private scatter(ground: Ground, col: Collision) {
    // one pixel per metre: anything painted is too close to a road or a house for a tree
    const N = REGION.size, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const path = (pts: P2[], close: boolean) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] - REGION.x, p[1] - REGION.z) : g.moveTo(p[0] - REGION.x, p[1] - REGION.z))); if (close) g.closePath(); };
    g.strokeStyle = g.fillStyle = '#f00';
    /** Paints what trees keep away from: first the map as it was, then with the north. Returns the ways alone and everything. */
    const paintMap = (north: boolean) => {
    const mine = (o: { north?: boolean }) => north || !o.north;
    for (const r of town.roads) if (!r.tunnel && mine(r)) { path(north ? r.pts : r.was ?? r.pts, false); g.lineWidth = r.width + (isCarRoad(r) ? 2.6 : 1.6); g.stroke(); }
    for (const r of town.rails) { path(r, false); g.lineWidth = 9; g.stroke(); }
    for (const a of town.areas) if (a.kind !== 'wood' && mine(a)) { path(a.pts, true); g.fill(); g.lineWidth = 2; g.stroke(); }
    for (const b of town.barriers) if (mine(b)) { path(b.pts, false); g.lineWidth = 2; g.stroke(); }
    const ways = g.getImageData(0, 0, N, N).data.slice();
    for (const b of town.buildings) if (mine(b)) { path(b.outer, true); g.fill(); g.lineWidth = b.levels > 3 ? 9 : 6; g.stroke(); }
    for (const p of YARD.noTrees) { path(p, true); g.fill(); }
    return { ways, all: g.getImageData(0, 0, N, N).data };
    };
    const old = paintMap(false);
    g.clearRect(0, 0, N, N);
    const now = paintMap(true);
    const busy = (d: Uint8ClampedArray, x: number, z: number) => { const i = Math.round(x - REGION.x), j = Math.round(z - REGION.z); return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 || d[(j * N + i) * 4] > 60; };
    let r = rng(99);
    const woods = town.areas.filter((a) => a.kind === 'wood' && !a.north);
    const add = (s: number, x: number, z: number, k: number, own = false) => {
      if (!own && ((s !== 5 && (byGasHouse(x, z) || openHere(x, z) || front12.open(x, z))) || FORECOURTS.clear.some((p) => inside(x, z, p)))) { r(); r(); r(); return; }
      this.lists[s].push({ s, x, z, h: HEIGHT[s] * k, d: 0, m: place(x, 0, z, r() * 6.3, k * (0.9 + r() * 0.2), k, k * (0.9 + r() * 0.2)) });
      if (s !== 5 && inPlay(x, z, 60)) col.disc(x, z, 0.24 * k);
    };
    const pick = () => { const t = r(); return t < 0.2 ? 0 : t < 0.38 ? 1 : t < 0.68 ? 2 : t < 0.94 ? 3 : 4; };
    for (const [x, z] of town.trees) if (ground.sample(x, z, 0) < 60) { const s = pick(), k = 0.9 + r() * 0.3; if (ground.sample(x, z, 1) < 60) add(s, x, z, k); else { r(); r(); r(); } }
    for (const [x, z, s, k] of yardTrees()) add(s, x, z, k);
    for (const p of this.lists[BUSH]) this.own.add(p);
    const step = 6.2, { x: ox, z: oz, size: on } = OLD_REGION;
    for (let x = ox + 4; x < ox + on - 4; x += step) for (let z = oz + 4; z < oz + on - 4; z += step) {
      const X = x + (r() - 0.5) * step * 0.9, Z = z + (r() - 0.5) * step * 0.9;
      // the park lies south-east of Зональная, a tree belt runs between it and the houses
      const park = (1.52 * X + Z > 192 && Z > 52 + 0.71 * (X - 92)) || woods.some((a) => inside(X, Z, a.pts));
      const industrial = Z > -20 + 0.91 * (X + 400);
      const belt = X > 28 && X < 95 && Z < 60;
      const byRails = inCore(X, Z) && Math.min(...town.rails.map((l) => lineDist(X, Z, l))) < 17;
      const p = byRails ? 0.75 : park ? 0.62 : industrial ? 0.06 : belt ? 0.55 : inCore(X, Z) ? 0.4 : 0.22;
      if (r() > p || busy(old.all, X, Z)) continue;
      const s = pick(), k = 0.75 + r() * 0.5;
      if (ground.sample(X, Z, 1) < 60 && !busy(now.all, X, Z)) add(s, X, Z, k); else { r(); r(); r(); } // the same draws either way, so the other trees stay where they are
    }
    // bushes under the windows
    const bushes = (ways: Uint8ClampedArray, here: (x: number, z: number) => boolean) => { for (const b of town.buildings) {
      const [bx, bz] = b.outer[0];
      if (!here(bx, bz) || b.levels < 2) continue;
      b.outer.forEach((p, i) => {
        const q = b.outer[(i + 1) % b.outer.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 6) return;
        const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
        for (let t = 1.5; t < L - 1; t += 1.5 + r() * 1.3) {
          if (r() < 0.38) continue;
          const o = 2.7 + r() * 1.5, X = p[0] + dx * t + dz * o, Z = p[1] + dz * t - dx * o;
          if (SHOP_GROUND.clear(X, Z) || front12.door(X, Z)) { r(); r(); r(); r(); continue; } // the same draws, so the other bushes stay where they are
          if (!YARD.porch(X, Z) && !busy(ways, X, Z) && ground.sample(X, Z, 0) < 30 && ground.sample(X, Z, 1) < 30) if (onTerrace(X, Z, 1)) { r(); r(); r(); r(); } else add(5, X, Z, 0.8 + r() * 0.6);
        }
      });
    } };
    bushes(old.ways, (x, z) => inCore(x, z, 20));
    // the rest of the square: the strips north and east of the first one
    r = rng(100);
    for (let x = REGION.x + 4; x < REGION.x + N - 4; x += step) for (let z = REGION.z + 4; z < REGION.z + N - 4; z += step) {
      const X = x + (r() - 0.5) * step * 0.9, Z = z + (r() - 0.5) * step * 0.9, wood = town.areas.some((a) => a.kind === 'wood' && inside(X, Z, a.pts));
      if (Z > oz + 2 && X < ox + on - 2) continue;
      if (r() > (wood ? 0.62 : inPlay(X, Z) ? 0.36 : 0.2) || busy(now.all, X, Z)) continue;
      if (front12.walk(X, Z)) { r(); r(); r(); r(); r(); continue; } // as below, without planting
      if (ground.sample(X, Z, 1) >= 60 || ground.sample(X, Z, 0) >= 60) continue;
      add(pick(), X, Z, 0.75 + r() * 0.5);
    }
    bushes(now.ways, (x, z) => inPlay(x, z, 20) && !inCore(x, z, 20));
    for (const [x, z, s, k] of FORECOURTS.trees) add(s, x, z, k, true);
    for (const [x, z, s, k] of [...TREES_121, ...TREES_122]) add(s, x, z, k, true);
    // on the terrace of 7 к1
    for (const { x, y, z, k } of HEDGE_7) { const p: Plant = { s: BUSH, x, z, h: HEIGHT[BUSH] * k, d: 0, m: place(x, y, z, x * 5.1 + z, k * 1.15, k, k * 1.15) }; this.own.add(p); this.lists[BUSH].push(p); col.disc(x, z, 0.3); }
    { const { x, y, z } = TREE_7, k = 0.62; this.lists[WILLOW].push({ s: WILLOW, x, z, h: HEIGHT[WILLOW] * k, d: 0, m: place(x, y, z, 1.3, k) }); col.disc(x, z, 0.16); }
    for (const [x, z, k] of SCHOOL_HEDGE) { this.lists[THUJA].push({ s: THUJA, x, z, h: HEIGHT[THUJA] * k * 1.1, d: 0, m: place(x, 0, z, x * 7.3 + z, k, k * 1.1, k) }); col.disc(x, z, 0.2 * k); }
  }

  /** Gives the planted trees their kinds and statures from where they stand, so nothing else moves; then tall shrubs beside some of them. */
  private vary(ground: Ground) {
    const chance = (x: number, z: number, k: number) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
    const room = (x: number, z: number, d: number) => !town.buildings.some((b) => Math.abs(b.outer[0][0] - x) < 170 && Math.abs(b.outer[0][1] - z) < 170 && lineDist(x, z, [...b.outer, b.outer[0]]) < d);
    const all = this.lists.flat(), shrubs: Plant[] = [];
    this.lists.forEach((l) => (l.length = 0));
    for (const p of all) {
      const c = chance(p.x, p.z, 1), t = chance(p.x, p.z, 2);
      let up = 1, out = 1;
      if (p.s < 4) {
        up = 1.08 + t * 0.34; out = 1 + t * 0.14;
        const small = p.h < HEIGHT[p.s] * 0.62; // young trees planted by the shops stay as they are
        if (!small && p.s === 3 && c < 0.55) { p.s = MAPLE; up = 0.92 + t * 0.26; }
        else if (!small && p.s === 2 && c < 0.2) { p.s = ROWAN; up = 0.9 + t * 0.35; out = 1; }
        else if (!small && p.s === 2 && c < 0.42 && room(p.x, p.z, 9)) { p.s = WILLOW; up = 0.9 + t * 0.3; }
        const k = p.m.getMaxScaleOnAxis(); p.h = HEIGHT[p.s] * k * up;
        p.m.scale(new THREE.Vector3(out, up, out));
      }
      // the same kind for a few metres along a wall, as they are planted
      if (p.s === BUSH && !this.own.has(p)) { const v = chance(Math.floor(p.x / 11), Math.floor(p.z / 11), 4); p.s = v < 0.36 ? BUSH : v < 0.62 ? SPIRAEA : v < 0.87 ? LILAC : NINEBARK; p.h = HEIGHT[p.s] * p.m.getMaxScaleOnAxis(); }
      this.lists[p.s].push(p);
      if (isLow(p.s) || c > 0.86 || c < 0.68 || !inPlay(p.x, p.z)) continue;
      const a = t * 6.28, d = 1.6 + t * 1.6, X = p.x + Math.cos(a) * d, Z = p.z + Math.sin(a) * d, k = 1.35 + chance(p.x, p.z, 3) * 0.5;
      if ([[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([x, z]) => [0, 1, 2].some((i) => ground.sample(X + x, Z + z, i as 0) > 40)) || YARD.porch(X, Z) || front12.door(X, Z) || SHOP_GROUND.clear(X, Z) || FORECOURTS.clear.some((q) => inside(X, Z, q)) || !room(X, Z, 2.2)) continue;
      shrubs.push({ s: t < 0.45 ? LILAC : t < 0.6 ? NINEBARK : BUSH, x: X, z: Z, h: 1.7 * k, d: 0, m: place(X, 0, Z, a, k * 0.9, k, k * 0.9) });
    }
    for (const p of shrubs) this.lists[p.s].push(p);
  }

  /** Sorts the plants in the picture into detailed and simple versions, nearest first so hidden leaves are skipped cheaply. */
  update(view: View, nearRadius: number) {
    const { x, z } = view.at;
    this.turf.visible = nearRadius > 40; this.turf.count = nearRadius > 80 ? 80000 : 48000;
    this.lists.forEach((list, i) => {
      const m = this.meshes[i], shown: Plant[] = [];
      let ls = 0, ws = 0, cs = 0;
      for (const p of list) {
        p.d = Math.hypot(p.x - x, p.z - z);
        if (isLow(p.s) && p.d > 150) continue;
        if (view.sees(p.x, p.h * 0.55, p.z, p.h * 0.6)) shown.push(p);
        // a tree outside the picture can still throw its shadow into it
        if (p.d < nearRadius + 75 && view.sees(p.x + CAST.x * p.h * 0.5, p.h * 0.4, p.z + CAST.z * p.h * 0.5, p.h * WIDE)) {
          if (m.closeShadow && nearRadius > 40 && p.d < nearRadius * 0.4) m.closeShadow.setMatrixAt(cs++, p.m); else m.leafShadow.setMatrixAt(ls++, p.m);
          if (!isLow(p.s)) m.woodShadow.setMatrixAt(ws++, p.m);
        }
      }
      shown.sort((a, b) => a.d - b.d);
      let e = 0, n = 0, f = 0, w = 0, b = 0, t = 0;
      for (const p of shown) {
        if (m.close && nearRadius > 40 && p.d < nearRadius * 0.4) m.close.setMatrixAt(e++, p.m); else if (p.d < nearRadius) m.near.setMatrixAt(n++, p.m); else if (p.d < nearRadius + 75) m.far.setMatrixAt(f++, p.m); else m.tiny.setMatrixAt(t++, p.m);
        if (p.d < Math.min(45, nearRadius)) m.wood.setMatrixAt(w++, p.m); else if (p.d < 170) m.simple.setMatrixAt(b++, p.m); // twigs show only close by
      }
      if (m.close) { m.close.count = e; m.close.visible = e > 0; m.close.instanceMatrix.needsUpdate = true; }
      if (m.closeShadow) { m.closeShadow.count = cs; m.closeShadow.visible = cs > 0; m.closeShadow.instanceMatrix.needsUpdate = true; }
      for (const [k, count] of [[m.near, n], [m.far, f], [m.wood, w], [m.simple, b], [m.tiny, t], [m.leafShadow, ls], [m.woodShadow, ws]] as const) {
        k.count = count; k.visible = count > 0; k.instanceMatrix.needsUpdate = true;
      }
    });
  }
}

/** Grass blades that follow the camera; a blade shrinks to nothing where the mask says road or paving. `fine`: thick turf of thin bent blades close by, otherwise coarse tufts further out. */
function grass(ground: Ground, fine: boolean) {
  const { hash, instanceIndex, positionGeometry, cameraPosition, vec2, vec3, float, mod, texture, smoothstep, time, sin, cos, mix, length, max, varying } = T;
  const COUNT = fine ? 80000 : 60000, SIZE = fine ? 17 : 56, pos: number[] = [], lean: number[] = [], r = rng(fine ? 9 : 8), seed = fine ? 500009 : 0;
  for (let i = 0; i < (fine ? 7 : 6); i++) {
    const a = r() * 6.3, wide = fine ? 0.13 : 0.24, x = (r() - 0.5) * wide, z = (r() - 0.5) * wide, h = 0.5 + r() * 0.6, w = fine ? 0.0027 + r() * 0.0016 : 0.013, c = Math.cos(a), s = Math.sin(a), l = fine ? 0.2 + r() * 0.75 : (r() - 0.5) * 0.12;
    if (!fine) { pos.push(x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x + l, h, z + l); lean.push(...Array(3).fill([-s * 0.3, c * 0.3]).flat()); continue; }
    // three pieces that bow over to one side; the lean is a share of the height
    const at = (t: number, e: number) => { const k = w * (1 - t * 0.55) * e, o = l * t * t * 0.09; return [x + c * k - s * o, h * (t - 0.18 * l * t * t), z + s * k + c * o]; };
    const put = (t: number, e: number) => { pos.push(...at(t, e)); lean.push(-s * (0.25 - l * t), c * (0.25 - l * t)); };
    for (const [t, u] of [[0, 0.42], [0.42, 0.76]]) for (const [q, e] of [[t, -1], [t, 1], [u, 1], [t, -1], [u, 1], [u, -1]]) put(q, e);
    put(0.76, -1); put(0.76, 1); put(1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('lean', new THREE.Float32BufferAttribute(lean, 2));
  const mat = new LeafMaterial();
  const h1 = hash(instanceIndex.add(seed)), h2 = hash(instanceIndex.add(70001 + seed)), h3 = hash(instanceIndex.add(140003 + seed));
  const cam = cameraPosition.xz, home = vec2(h1, h2).mul(SIZE);
  const base = mod(home.sub(cam), SIZE).sub(SIZE / 2).add(cam);
  const m = texture(ground.mask, base.sub(vec2(REGION.x, REGION.z)).div(REGION.size)).level(0);
  const free = smoothstep(0.35, 0.05, max(m.r, max(m.g, m.b))).mul(smoothstep(0.42, 0.3, ground.road(base)));
  const fade = smoothstep(SIZE / 2, SIZE / 2 - (fine ? 3.5 : 9), length(base.sub(cam)));
  const patch = texture(noiseTexture(), base.mul(0.07)).level(0);
  // thin on trodden soil, uncut along the kerb and in clumps
  const trod = texture(ground.trod, base.sub(vec2(REGION.x, REGION.z)).div(REGION.size)).level(0).r, clump = smoothstep(0.62, 0.8, texture(noiseTexture(), base.mul(0.31)).level(0).a);
  const tall = fine ? h3.mul(0.06).add(0.06) : h3.mul(0.12).add(0.07);
  const H = free.mul(fade).mul(tall).mul(patch.r.mul(0.9).add(0.45)).mul(smoothstep(0.7, 0.2, trod)).mul(clump.mul(0.7).add(smoothstep(0.02, 0.2, ground.road(base)).mul(0.5)).add(1));
  const g = positionGeometry, a = h3.mul(628.3), ca = cos(a), sa = sin(a), bend = sin(time.mul(1.7).add(base.x.mul(0.5)).add(base.y.mul(0.35))).mul(0.18).mul(g.y);
  // without height a blade has no width either
  const there = smoothstep(0, 0.012, H);
  mat.positionNode = vec3(base.x.add(g.x.mul(ca).sub(g.z.mul(sa)).mul(there)).add(bend.mul(H)), g.y.mul(H).sub(0.005), base.y.add(g.x.mul(sa).add(g.z.mul(ca)).mul(there)));
  const old = smoothstep(0.86, 0.95, h2).mul(fine ? 1 : 0.5), up = varying(g.y);
  const blade = mix(vec3(0.045, 0.085, 0.018), mix(mix(vec3(0.14, 0.25, 0.045), vec3(0.27, 0.34, 0.09), h1.mul(0.6).add(patch.g.mul(0.4))), vec3(0.4, 0.34, 0.16), old), up.clamp(0, 1));
  mat.colorNode = blade; mat.emissiveNode = blade.mul(SKYLIGHT.up).mul(skyOverhead(vec3(base.x, 0.5, base.y))).add(SKYLIGHT.sheen);
  const q = T.attribute('lean', 'vec2');
  mat.thin = float(fine ? 0.8 : 0.5).mul(up.clamp(0, 1)); mat.gloss = float(fine ? 0.02 : 0);
  mat.normalNode = T.transformNormalToView(varying(vec3(q.x.mul(ca).sub(q.y.mul(sa)), 1, q.x.mul(sa).add(q.y.mul(ca)))).normalize());
  const mesh = new THREE.Mesh(geo, mat) as THREE.Mesh & { count: number };
  mesh.count = COUNT;
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.layers.set(LAYER.detail);
  return mesh;
}
