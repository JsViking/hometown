// How daylight fills the yards: which part of the sky each place sees, and what the sunlit ground and walls send back.
// Worked out once from the plan of the houses and trees, on a coarse grid, and read by every material.
import * as THREE from 'three/webgpu';
import { town, inside, PLAY } from './map';
import { baseColor, heightOf } from './buildings';
import type { Ground } from './ground';
import { follow, type Plan } from './rays';
import { T } from './util';
import { SUN_DIR, type Plant } from './foliage';

const STEP = 5, RISE = 4, LOW = 1, X0 = PLAY.x0 - 30, Z0 = PLAY.z0 - 30;
const NX = Math.ceil((PLAY.x1 + 30 - X0) / STEP), NZ = Math.ceil((PLAY.z1 + 30 - Z0) / STEP), NY = 13, COUNT = NX * NY * NZ;
const half = THREE.DataUtils.toHalfFloat, ONE = half(1);

/** Light coming back is `bounce` times what one reflection gives, since it goes on from wall to wall. */
export const FILL = { sky: T.uniform(0.8), bounce: T.uniform(2.4) };
function volume(rgba: number[]) {
  const d = new Uint16Array(COUNT * 4), v = rgba.map(half);
  for (let i = 0; i < d.length; i++) d[i] = v[i & 3];
  const t = new THREE.Data3DTexture(d, NX, NY, NZ);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}
/** Until the grid is worked out: open sky everywhere, no light from the ground. `sky` holds the lean of the open part of the sky (xyz) and its size (w). */
const sky = volume([0, 0.75, 0, 0.5]), glow = volume([0, 0, 0, 1]);

/** Reads a little way out from the surface, so a wall does not take the dark from inside the house. */
const spot = (p: any, n: any) => p.add(n.mul(STEP * 0.6)).sub(T.vec3(X0, LOW, Z0)).div(T.vec3(STEP, RISE, STEP)).add(T.vec3(0.5)).div(T.vec3(NX, NY, NZ));
/** 1 under the open sky, less between houses and under trees. */
export function skyShare(p = T.positionWorld, n = T.normalWorld) {
  const v = T.texture3D(sky, spot(p, n)).level(0), up = n.y.mul(0.5).add(0.5);
  const share = v.w.add(v.xyz.dot(n).mul(2 / 3)).max(0).add(0.12).div(up.add(0.12)).min(1);
  return T.mix(T.float(1), share, FILL.sky);
}
/** The same for leaves and grass, worked out once per vertex and without a direction. */
export const skyOverhead = (p: any) => T.varying(T.mix(T.float(1), T.texture3D(sky, p.sub(T.vec3(X0, LOW, Z0)).div(T.vec3(STEP, RISE, STEP)).add(0.5).div(T.vec3(NX, NY, NZ))).level(0).w.mul(2).min(1), FILL.sky));
/** Sunlight sent back by the ground and the walls around; `more` is light from elsewhere. */
export function bounceLight(more: any) {
  const l = new THREE.AmbientLight();
  (l as any).colorNode = T.texture3D(glow, spot(T.positionWorld, T.normalWorld)).level(0).rgb.mul(FILL.bounce).add(more);
  return l;
}

/** Fills the grid. `sun` is the strength of the sunlight. */
export function spreadLight(ground: Ground, trees: Plant[], sun: THREE.Color) {
  const roof = new Float32Array(NX * NZ), wall = new Float32Array(NX * NZ * 3), crown = new Float32Array(NX * NZ), top = new Float32Array(NX * NZ), floor = new Float32Array(NX * NZ * 3);
  const cx = (i: number) => X0 + (i + 0.5) * STEP, cz = (k: number) => Z0 + (k + 0.5) * STEP;
  for (const b of town.buildings) {
    const h = heightOf(b), c = baseColor(b), xs = b.outer.map((p) => p[0]), zs = b.outer.map((p) => p[1]);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - X0) / STEP)), i1 = Math.min(NX - 1, Math.floor((Math.max(...xs) - X0) / STEP)), k0 = Math.max(0, Math.floor((Math.min(...zs) - Z0) / STEP)), k1 = Math.min(NZ - 1, Math.floor((Math.max(...zs) - Z0) / STEP));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (!inside(cx(i), cz(k), b.outer) || b.holes.some((q) => inside(cx(i), cz(k), q))) continue;
      const q = k * NX + i;
      if (h > roof[q]) { roof[q] = h; wall.set([c.r, c.g, c.b], q * 3); }
    }
  }
  for (const t of trees) {
    const r = t.h * 0.3, i0 = Math.max(0, Math.floor((t.x - r - X0) / STEP)), i1 = Math.min(NX - 1, Math.floor((t.x + r - X0) / STEP)), k0 = Math.max(0, Math.floor((t.z - r - Z0) / STEP)), k1 = Math.min(NZ - 1, Math.floor((t.z + r - Z0) / STEP));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      // how much of the cell the crown covers, roughly
      const w = Math.min(1, Math.max(0, (r + STEP / 2 - Math.max(Math.abs(cx(i) - t.x), Math.abs(cz(k) - t.z))) / STEP)), q = k * NX + i;
      crown[q] = Math.min(0.85, crown[q] + w * w * 0.6); top[q] = Math.max(top[q], t.h);
    }
  }
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = cx(i), z = cz(k), tar = ground.sample(x, z, 0) > 128, pave = ground.sample(x, z, 1) > 128, play = ground.sample(x, z, 2) > 128;
    floor.set(tar ? (pave ? [0.24, 0.22, 0.2] : [0.17, 0.16, 0.145]) : pave ? [0.29, 0.28, 0.27] : play ? [0.3, 0.11, 0.07] : [0.09, 0.15, 0.03], (k * NX + i) * 3);
  }
  const plan: Plan = { NX, NY, NZ, STEP, RISE, LOW, roof, wall, crown, top, floor, dir: { x: SUN_DIR.x, y: SUN_DIR.y, z: SUN_DIR.z }, sun: sun.toArray() };
  const sums = follow(plan);
  const S = sky.image.data as unknown as Uint16Array, G = glow.image.data as unknown as Uint16Array;
  for (let q = 0; q < COUNT; q++) {
    for (let c = 0; c < 4; c++) S[q * 4 + c] = half(sums[q * 7 + c]);
    for (let c = 0; c < 3; c++) G[q * 4 + c] = half(sums[q * 7 + 4 + c]);
    G[q * 4 + 3] = ONE;
  }
  sky.needsUpdate = glow.needsUpdate = true;
}

/** How much the edge of a shadow widens for each metre between the thing that casts it and the ground. The sun itself gives 0.0047; twice as much looks right without the glare of a real day. */
export const EDGE = T.uniform(0.0095);
const DEPTH = 699; // metres between the near and the far side of a shadow map
/** Shadows that are sharp where they start and soften with distance: first looks how far the things in the way are, then blurs by as much. */
export function softShadow(cascade: (shadow: THREE.LightShadow) => number) {
  // the axes of the shadow maps; the sun stands still
  const zAxis = SUN_DIR.clone(), xAxis = new THREE.Vector3(0, 1, 0).cross(zAxis).normalize(), yAxis = zAxis.clone().cross(xAxis);
  return ({ depthTexture, shadowCoord, shadow }: any) => T.Fn((...given: any[]) => {
    // leaves and grass are too fine for the difference to show
    const plain = given.some((b) => b?.material?.isMeshLambertNodeMaterial);
    const { float, vec2, ivec2, texture, normalWorldGeometry: n, interleavedGradientNoise, vogelDiskSample, screenCoordinate, uniform } = T;
    const far = plain || cascade(shadow) === 2, looks = far ? 0 : 6, taps = far ? 5 : cascade(shadow) === 1 ? 7 : 11;
    const width = uniform(1).onRenderUpdate(() => shadow.camera.right - shadow.camera.left), size = shadow.mapSize.x;
    const phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318530718).toVar();
    // the surface itself leans away from the light, so the depth to compare with changes across the blur
    const lean = vec2(n.dot(uniform(xAxis)), n.dot(uniform(yAxis)).negate()).div(n.dot(uniform(zAxis)).max(0.3)).mul(width.div(DEPTH)).toVar();
    const at = shadowCoord.toVar(), radius = float(1.2 / size).toVar(), out = float(1).toVar();
    const blur = () => {
      const sum = float(0).toVar();
      for (let i = 0; i < taps; i++) { const o = vogelDiskSample(i, taps, phi).mul(radius); sum.addAssign(texture(depthTexture, at.xy.add(o)).compare(at.z.add(o.dot(lean).min(0)))); }
      out.assign(sum.div(taps));
    };
    if (far) { blur(); return out; }
    const reach = EDGE.mul(45).div(width).toVar(), hits = float(0).toVar(), gap = float(0).toVar();
    for (let i = 0; i < looks; i++) {
      const o = vogelDiskSample(i, looks, phi).mul(reach), d = texture(depthTexture).load(ivec2(at.xy.add(o).mul(size).clamp(0, size - 1))).r;
      const between = at.z.add(o.dot(lean)).sub(d), hit = T.step(0.00005, between);
      hits.addAssign(hit); gap.addAssign(between.mul(hit));
    }
    T.If(hits.greaterThan(0), () => {
      radius.assign(gap.div(hits).mul(DEPTH).mul(EDGE).div(width).clamp(1.2 / size, reach));
      blur();
    });
    return out;
  })();
}
