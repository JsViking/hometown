// Traces of use. On the road they are flat pieces that only darken or lighten what lies below, so light, shadows and the grain of the asphalt stay as they are;
// walls and kerbs carry theirs in their own materials.
import * as THREE from 'three/webgpu';
import { town, isCarRoad, isStreet, inPlay, inCore, along, rng } from './map';
import { T, noiseTexture } from './util';
import { WET, damp } from './weather';

/** Turns wear up and down; 0 is a district finished yesterday, 1 is normal. */
export const WEAR = T.uniform(1);

/** Metres along an upright wall, whichever way it faces. */
export const alongWall = () => T.positionWorld.x.mul(T.normalWorldGeometry.z).sub(T.positionWorld.z.mul(T.normalWorldGeometry.x));

/** Rain and dust on something upright, as a factor for its colour. `y` is the height above the ground, `under` 0..1 is how much water runs down here. */
export function weathered(y: any, under: any) {
  const { texture, vec2, vec3, mix, smoothstep } = T, along = alongWall();
  // narrow streaks that come in groups; the two pictures repeat after different lengths, so no pattern returns along a wall
  const run = texture(noiseTexture(64), vec2(along.mul(0.083), y.mul(0.006))), group = texture(noiseTexture(), vec2(along.mul(0.037), y.mul(0.011)));
  const blot = mix(texture(noiseTexture(), vec2(along, y.mul(1.6)).mul(0.11)), texture(noiseTexture(), vec2(along.add(7), y.mul(1.4)).mul(0.047)), 0.6);
  const streaks = smoothstep(0.45, 0.8, run.g).mul(smoothstep(0.42, 0.7, group.r)).mul(under).mul(0.4);
  // mud thrown up from the ground, with an uneven upper edge
  const splash = smoothstep(1.05, 0, y.add(blot.r.sub(0.5).mul(1.5))).mul(0.42);
  return mix(vec3(1), vec3(0.42, 0.38, 0.32), streaks.add(splash).add(smoothstep(0.55, 0.85, blot.b).mul(0.1)).mul(WEAR).clamp(0, 0.7)).mul(damp(0.82));
}
/** The same for kerb stones: dark at the foot, stained in places. */
export function trodden() {
  const { texture, vec3, mix, smoothstep, positionWorld: p, positionGeometry: q } = T, n = texture(noiseTexture(), p.xz.mul(0.23)), chip = texture(noiseTexture(), p.xz.mul(1.9));
  const dirt = smoothstep(-0.02, -0.15, q.y).mul(0.5).add(smoothstep(0.45, 0.75, n.g).mul(0.38)).add(smoothstep(0.62, 0.72, chip.a).mul(0.3));
  return mix(vec3(1), vec3(0.42, 0.39, 0.34), dirt.mul(WEAR).clamp(0, 0.8)).mul(damp(0.6));
}

const PATCH = 0, OIL = 1, DUST = 2, LID = 3, LANE = 4, GRATE = 5;
export interface KerbLine { a: [number, number]; b: [number, number]; /** Towards the road at each end. */ na: [number, number]; nb: [number, number] }

export function buildWear(scene: THREE.Scene, cars: { x: number; z: number; yaw: number }[], kerbs: KerbLine[], road: (x: number, z: number) => boolean, level: (x: number, z: number) => number) {
  const pos: number[] = [], spot: number[] = [], sort: number[] = [];
  let r = rng(311);
  const vert = (x: number, z: number, u: number, v: number, hu: number, hv: number, kind: number, seed: number) => { pos.push(x, level(x, z) + 0.008, z); spot.push(u, v, hu, hv); sort.push(kind, seed); };
  /** A piece `2 hu` wide and `2 hv` long, lengthwise along (dx, dz), cut small enough to follow the land. */
  const lay = (kind: number, x: number, z: number, dx: number, dz: number, hu: number, hv: number, whole = true) => {
    const at = (u: number, v: number): [number, number] => [x - dz * u + dx * v, z + dx * u + dz * v];
    if (whole && [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].some(([u, v]) => !road(...at(u * hu, v * hv)))) return false;
    const m = Math.ceil(hu / 1), n = Math.ceil(hv / 1), seed = r();
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) {
      const u = ((i + a) / m * 2 - 1) * hu, v = ((j + b) / n * 2 - 1) * hv;
      vert(...at(u, v), u, v, hu, hv, kind, seed);
    }
    return true;
  };
  const roads = (here: (x: number, z: number) => boolean, first: boolean) => { for (const way of town.roads) {
    if (!isCarRoad(way) || way.tunnel || (first && way.north)) continue;
    const street = isStreet(way), W = way.width;
    // a few repairs
    along(way.pts, 24, 5, (x, z, dx, dz) => {
      if (!here(x, z)) return;
      const t = r(), o = (r() - 0.5) * (W - 2.2);
      if (t < 0.45) lay(PATCH, x - dz * o, z + dx * o, dx, dz, 0.45 + r() * 0.75, 0.6 + r() * r() * 3.4);
    });
    along(way.pts, 41, 13, (x, z, dx, dz) => {
      const o = (r() < 0.5 ? -1 : 1) * W * (0.12 + r() * 0.16);
      if (here(x, z) && r() < 0.8) lay(LID, x - dz * o, z + dx * o, dx, dz, 0.62, 0.62);
    });
    // paths of the wheels
    if (street && W >= 6) along(way.pts, 4, 2, (x, z, dx, dz) => {
      if (here(x, z)) for (const o of [-W / 4 - 0.8, -W / 4 + 0.8, W / 4 - 0.8, W / 4 + 0.8]) lay(LANE, x - dz * o, z + dx * o, dx, dz, 0.42, 2);
    });
  } };
  roads((x, z) => inCore(x, z, 20), true);
  // oil under the engines of those who always stand in the same place
  for (const c of cars) {
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = 0.7 + r() * 0.9, o = (r() - 0.5) * 0.5, size = 0.28 + r() * 0.5;
    if (r() < 0.75) lay(OIL, c.x + s * f + k * o, c.z + k * f - s * o, s, k, size, size * (0.8 + r() * 0.7));
  }
  r = rng(312);
  roads((x, z) => inPlay(x, z, 20) && !inCore(x, z, 20), false);
  // storm drains by the kerb
  r = rng(313);
  for (const way of town.roads) if (isCarRoad(way) && !way.tunnel && way.width >= 5.5) along(way.pts, 46, 21, (x, z, dx, dz) => {
    const o = (r() < 0.5 ? -1 : 1) * (way.width / 2 - 0.42);
    if (inPlay(x, z, 20)) lay(GRATE, x - dz * o, z + dx * o, dx, dz, 0.3, 0.52);
  });
  // sand and dust that gather along the kerb
  const WIDE = 0.75;
  for (const { a, b, na, nb } of kerbs) {
    if (!inPlay(a[0], a[1], 15)) continue;
    const p = ([x, z]: [number, number], [nx, nz]: [number, number], u: number) => { const X = x + nx * (0.07 + u), Z = z + nz * (0.07 + u); pos.push(X, level(x + nx * 0.4, z + nz * 0.4) + 0.006, Z); spot.push(u, 0, WIDE, 1); sort.push(DUST, 0); };
    p(a, na, 0); p(b, nb, WIDE); p(b, nb, 0); p(a, na, 0); p(a, na, WIDE); p(b, nb, WIDE);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('spot', new THREE.Float32BufferAttribute(spot, 4));
  geo.setAttribute('sort', new THREE.Float32BufferAttribute(sort, 2));
  const { attribute, texture, vec2, vec3, float, mix, smoothstep, step, abs, min, max, fract, positionWorld } = T;
  const s = attribute('spot', 'vec4'), kind = attribute('sort', 'vec2').x, seed = attribute('sort', 'vec2').y, w = positionWorld.xz;
  const soft = texture(noiseTexture(), w.mul(0.21)), fine = texture(noiseTexture(), w.mul(1.15)), is = (k: number) => step(abs(kind.sub(k)), 0.5);
  const inner = min(s.z.sub(abs(s.x)), s.w.sub(abs(s.y))), len = s.xy.length();
  // a repair: another shade of asphalt, a tarred seam around it
  const edge = inner.add(fine.r.sub(0.5).mul(0.07)), cut = smoothstep(0.02, 0.05, edge), seam = smoothstep(0.1, 0.05, edge).mul(cut);
  const shade = mix(float(0.78), float(1.12), step(0.62, seed)).add(soft.g.sub(0.5).mul(0.22));
  const patch = mix(vec3(1), vec3(shade).mul(seam.mul(0.18).oneMinus()), cut);
  const blob = smoothstep(1, 0.25, s.xy.div(s.zw).length().add(fine.g.sub(0.5).mul(0.9)).add(soft.b.sub(0.5).mul(0.5))), rim = smoothstep(1, 0.86, s.xy.div(s.zw).length());
  const oil = mix(vec3(1), vec3(0.36, 0.35, 0.36), blob.mul(rim).mul(seed.mul(0.4).add(0.6)));
  const dust = mix(vec3(1), vec3(1.58, 1.45, 1.2), smoothstep(1, 0.05, s.x.div(s.z).add(soft.r.sub(0.4).mul(0.9)).add(fine.b.sub(0.5).mul(0.7))).mul(smoothstep(1, 0.8, s.x.div(s.z))).mul(WET.mul(0.8).oneMinus()).mul(0.9)); // rain washes it away
  // a cast lid with raised squares in a collar of newer asphalt
  const sq = abs(fract(s.xy.div(0.075)).sub(0.5)), fan = smoothstep(0.32, 0.22, abs(fract(T.atan(s.y, s.x).mul(20 / 6.2832)).sub(0.5))).mul(step(len, 0.27)).mul(step(0.09, len)), stud = mix(smoothstep(0.36, 0.28, max(sq.x, sq.y)).mul(step(len, 0.27)), fan, step(0.5, seed)), iron = smoothstep(0.335, 0.325, len), gap = smoothstep(0.022, 0.012, abs(len.sub(0.315)));
  const collar = smoothstep(0, 0.04, inner.add(fine.r.sub(0.5).mul(0.05)));
  const lid = mix(mix(vec3(1), vec3(0.7), collar), vec3(0.5, 0.44, 0.39).mul(stud.mul(0.45).add(0.8)).mul(gap.mul(0.7).oneMinus()), iron);
  const lane = vec3(smoothstep(1, 0, abs(s.x).div(s.z)).mul(0.16).mul(soft.a.mul(0.8).add(0.5)).oneMinus());
  // a cast grate: dark slots between bars in a frame, sand round it
  const rim2 = min(s.z.sub(abs(s.x)), s.w.sub(abs(s.y))), slot = smoothstep(0.2, 0.28, abs(fract(s.y.div(0.105)).sub(0.5))).oneMinus().mul(smoothstep(0.075, 0.09, rim2)).mul(smoothstep(0.012, 0.022, abs(s.x)));
  const grate = mix(vec3(0.85), mix(vec3(0.56, 0.5, 0.45), vec3(0.09), slot), smoothstep(0.03, 0.036, rim2));
  let k = mix(vec3(1), patch, is(PATCH));
  for (const [i, c] of [[OIL, oil], [DUST, dust], [LID, lid], [LANE, lane], [GRATE, grate]] as const) k = mix(k, c, is(i));
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  // what is already on the screen, times this colour
  mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.DstColorFactor; mat.blendDst = THREE.ZeroFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
  mat.colorNode = mix(vec3(1), k, WEAR.mul(smoothstep(230, 90, positionWorld.distance(T.cameraPosition))));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.ground = true; mesh.renderOrder = -1;
  scene.add(mesh);
  return pos.length / 9;
}
