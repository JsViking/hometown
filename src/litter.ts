// Small things on the ground round the camera: fallen leaves, and dandelions and clover in the lawns. They stay where they are in the world and shrink to nothing at the edge of the circle.
import * as THREE from 'three/webgpu';
import { REGION } from './map';
import { skyOverhead } from './light';
import { SKYLIGHT } from './foliage';
import { T, noiseTexture } from './util';
import { KERB, type Ground } from './ground';
import { LAYER } from './view';

/** What both kinds share: `count` places in a square of `size` metres that moves with the camera. */
function field(ground: Ground, size: number, seed: number) {
  const { hash, instanceIndex, cameraPosition, vec2, mod, texture, smoothstep, length, max } = T;
  const h = (k: number) => hash(instanceIndex.add(seed + k * 70001)), cam = cameraPosition.xz;
  const base = mod(vec2(h(0), h(1)).mul(size).sub(cam), size).sub(size / 2).add(cam);
  const at = base.sub(vec2(REGION.x, REGION.z)).div(REGION.size), m = texture(ground.mask, at).level(0), road = ground.road(base);
  return {
    h, base, road, trod: texture(ground.trod, at).level(0).r,
    lawn: smoothstep(0.35, 0.05, max(m.r, max(m.g, m.b))).mul(smoothstep(0.42, 0.3, road)),
    fade: smoothstep(size / 2, size / 2 - 7, length(base.sub(cam))),
    noise: (k: number) => texture(noiseTexture(), base.mul(k)).level(0),
  };
}
function mesh(pos: number[], count: number, mat: THREE.Material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new THREE.Mesh(geo, mat) as THREE.Mesh & { count: number };
  m.count = count; m.frustumCulled = false; m.receiveShadow = true; m.layers.set(LAYER.detail);
  return m;
}
function lit(color: any, base: any) {
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  m.colorNode = color; m.emissiveNode = color.mul(SKYLIGHT.up).mul(skyOverhead(T.vec3(base.x, 0.5, base.y))).add(SKYLIGHT.sheen);
  m.normalNode = T.transformNormalToView(T.vec3(0, 1, 0));
  return m;
}

function leaves(ground: Ground) {
  const { positionGeometry: g, vec3, mix, step, smoothstep, sin, cos } = T, { h, base, road, lawn, fade, noise } = field(ground, 46, 900001);
  // half an outline from the stalk to the tip, mirrored: a toothed leaf folded along its middle, with its edges curling up
  const HALF = [[0.05, -1.25], [0.07, -0.85], [0.5, -0.78], [0.44, -0.5], [0.82, -0.2], [0.5, 0], [0.58, 0.38], [0.27, 0.5], [0, 1]], pos: number[] = [];
  for (const side of [1, -1]) for (let i = 0; i < HALF.length - 1; i++) {
    const [p, q] = side > 0 ? [HALF[i + 1], HALF[i]] : [HALF[i], HALF[i + 1]], at = ([x, z]: number[]) => [x * side, x * x * 0.45 + z * z * 0.12, z];
    pos.push(0, 0, 0, ...at(p), ...at(q));
  }
  // in drifts on the grass and along the kerbs, a few on the open asphalt
  const kerbside = smoothstep(0.98, 0.6, road).mul(step(0.5, road)), share = smoothstep(0.42, 0.75, noise(0.043).r).mul(0.75).add(0.25).mul(mix(kerbside.mul(0.9).add(0.12), 1, lawn));
  const size = step(h(2), share).mul(fade).mul(h(3).mul(0.024).add(0.026)), a = h(4).mul(6.28), x = g.x.mul(size), z = g.z.mul(size);
  const y = g.y.mul(size).add(mix(0.012, h(5).mul(0.06).add(0.045), lawn)).sub(step(0.5, road).mul(KERB)).add(x.mul(h(6).sub(0.5)).mul(lawn));
  const k = h(7), tone = mix(mix(vec3(0.42, 0.27, 0.05), vec3(0.24, 0.12, 0.04), smoothstep(0.35, 0.5, k)), vec3(0.2, 0.23, 0.05), step(0.78, k));
  const m = lit(tone.mul(h(8).mul(0.5).add(0.7)), base);
  m.positionNode = vec3(base.x.add(x.mul(cos(a))).sub(z.mul(sin(a))), y, base.y.add(x.mul(sin(a))).add(z.mul(cos(a))));
  return mesh(pos, 12500, m);
}

function flowers(ground: Ground) {
  const { positionGeometry: g, vec3, mix, step, smoothstep, varying, time, sin } = T, { h, base, lawn, fade, noise, trod } = field(ground, 44, 1900001);
  // a stem, then a round head; heads are drawn round (0, 10, 0), their size is set apart from the height
  const pos: number[] = [-0.12, 0, 0, 0.12, 0, 0, 0, 1, 0];
  const RINGS = [[0, -1], [0.8, -0.6], [1, 0], [0.8, 0.6], [0, 1]], N = 8;
  for (let i = 0; i < N; i++) for (let j = 0; j < RINGS.length - 1; j++) {
    const at = (k: number, [d, y]: number[]) => { const a = (k / N) * 6.2832; return [Math.cos(a) * d, 10 + y, Math.sin(a) * d]; };
    const a = at(i, RINGS[j]), b = at(i + 1, RINGS[j]), c = at(i, RINGS[j + 1]), d = at(i + 1, RINGS[j + 1]);
    if (j) pos.push(...a, ...c, ...b);
    if (j < RINGS.length - 2) pos.push(...b, ...c, ...d);
  }
  const kind = h(2), yellow = step(kind, 0.52), puff = step(0.88, kind), head = step(5, g.y);
  const meadow = smoothstep(0.5, 0.78, mix(noise(0.061).g, noise(0.083).a, step(0.52, kind)));
  const on = step(h(3), meadow.mul(0.95).add(0.03)).mul(step(0.5, lawn)).mul(step(trod, 0.35)).mul(fade);
  const tall = mix(h(4).mul(0.05).add(0.07), h(4).mul(0.07).add(0.13), puff).mul(on), wide = mix(mix(0.012, 0.021, yellow), 0.026, puff).mul(on).mul(h(5).mul(0.4).add(0.8));
  const round = g.y.sub(10).mul(wide).mul(mix(0.42, 0.95, puff)), sway = sin(time.mul(1.4).add(base.x)).mul(0.012).mul(g.y.min(1));
  const m = lit(mix(vec3(0.1, 0.17, 0.04), mix(mix(vec3(0.62, 0.63, 0.55), vec3(0.8, 0.55, 0.015), yellow), vec3(0.6, 0.6, 0.56), puff), varying(head)).mul(varying(g.y.sub(10).mul(0.2).add(0.9)).clamp(0.6, 1.1)), base);
  m.positionNode = vec3(base.x.add(g.x.mul(wide)).add(sway.mul(on)), mix(g.y.mul(tall), tall.add(round), head), base.y.add(g.z.mul(wide)));
  return mesh(pos, 9000, m);
}

export const litter = (ground: Ground) => [leaves(ground), flowers(ground)];
