// Photographed surfaces from Poly Haven (CC0). They only add detail to the colours chosen by hand:
// a picture holds how much lighter or darker each point is than the average, so until it has arrived everything has its plain colour.
import * as THREE from 'three/webgpu';
import { T, noiseTexture, painted } from './util';
import { weathered } from './wear';
import { damp } from './weather';

const LAYERS = ['tile', 'grass', 'soil', 'concrete', 'plaster', 'bark'] as const;
export type Layer = (typeof LAYERS)[number];
export const layer = (name: Layer) => LAYERS.indexOf(name);

/** `color`: square root of a quarter of the brightness relative to the average. `shape`: slope to the right, slope up, roughness. */
const PLAIN = { color: [128, 128, 128, 255], shape: [128, 128, 230, 255] };
type Kind = keyof typeof PLAIN;
const BIG = 2048, SMALL = 1024;
function blank(kind: Kind, size: number, depth: number) {
  const data = new Uint8Array(size * size * 4 * depth), [r, g, b, a] = PLAIN[kind];
  new Uint32Array(data.buffer).fill(((a << 24) | (b << 16) | (g << 8) | r) >>> 0);
  const t = depth > 1 ? new THREE.DataArrayTexture(data, size, size, depth) : new THREE.DataTexture(data, size, size);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const asphalt = { color: blank('color', BIG, 1), shape: blank('shape', BIG, 1) };
const others = { color: blank('color', SMALL, LAYERS.length), shape: blank('shape', SMALL, LAYERS.length) };

const FILES = import.meta.glob<string>('./textures/*.webp', { eager: true, query: '?url', import: 'default' });
/** Fetches the pictures while the district is being built. Without them the scene keeps its plain colours. */
export async function loadTextures() {
  const read = async (name: string, size: number, into: Uint8Array, at: number) => {
    const res = await fetch(FILES[`./textures/${name}.webp`]);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const img = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const g = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, size, size); img.close();
    into.set(g.getImageData(0, 0, size, size).data, at);
  };
  await Promise.all((['color', 'shape'] as const).flatMap((kind) => [
    read(`asphalt-${kind}`, BIG, asphalt[kind].image.data as Uint8Array, 0).then(() => { asphalt[kind].needsUpdate = true; }),
    Promise.all(LAYERS.map((name, i) => read(`${name}-${kind}`, SMALL, others[kind].image.data as Uint8Array, i * SMALL * SMALL * 4))).then(() => { others[kind].needsUpdate = true; }),
  ]));
}

/** Turns the photographed surfaces up and down; 1 is normal. */
export const AMOUNT = T.uniform(1);
/** 1 close by, `least` from `end` metres on: from afar the repeats of a picture would line up into a grid. */
export const nearby = (end: number, least: number) => T.mix(T.float(least), T.float(1), T.smoothstep(end, end * 0.2, T.positionWorld.distance(T.cameraPosition)));

/** `ratio` multiplies a colour; `slope` is how the surface leans along the picture's right and up. */
export interface Look { ratio: any; slope: any; rough: any }
const look = (c: any, s: any): Look => ({ ratio: c.rgb.mul(c.rgb).mul(4), slope: s.rg.mul(2).sub(1.004), rough: s.b });
/** One of the small surfaces; `which` may be a number or a node. */
export const surfaceAt = (which: any, uv: any): Look => look(T.texture(others.color, uv).depth(which), T.texture(others.shape, uv).depth(which));

/** Asphalt lying flat. Two copies turned against each other take turns, so the same spot does not come back every three metres. */
export function asphaltAt(w: any, turn: any): Look {
  const { texture, vec2, mix } = T, a = w.div(3), b = vec2(w.y, w.x.negate()).div(3.4).add(0.37);
  const A = look(texture(asphalt.color, a), texture(asphalt.shape, a)), B = look(texture(asphalt.color, b), texture(asphalt.shape, b));
  // given as slopes towards east and north
  return { ratio: mix(A.ratio, B.ratio, turn), slope: mix(A.slope, B.slope.yx.mul(vec2(1, -1)), turn), rough: mix(A.rough, B.rough, turn) };
}

/** A world-space normal for `normalNode`. */
export const toView = (n: any) => T.cameraViewMatrix.mul(T.vec4(n.normalize(), 0)).xyz.normalize();
/** The ground's normal from slopes towards east and north. */
export const groundNormal = (slope: any, k: any) => toView(T.vec3(slope.x.mul(k), 1, slope.y.mul(k).negate()));

/** Lays a surface over walls, tops and steps by their place in the world: `size` metres for one picture. */
export function onBox(which: any, size: number) {
  const { positionWorld: p, normalWorldGeometry: n, vec2, vec3, mix, step, abs } = T;
  const flat = step(0.6, abs(n.y)), right = vec3(n.z, 0, n.x.negate());
  const l = surfaceAt(which, mix(vec2(p.dot(right), p.y.negate()), p.xz, flat).div(size));
  const normal = (k: any) => toView(n.add(mix(right, vec3(1, 0, 0), flat).mul(l.slope.x.mul(k))).add(mix(vec3(0, 1, 0), vec3(0, 0, -1), flat).mul(l.slope.y.mul(k))));
  return { ...l, normal };
}
/** Round trunks: the picture comes from two sides and is blended between them. */
export function onTrunk(which: any, size: number) {
  const { positionWorld: p, normalWorldGeometry: n, vec2, vec3, mix, smoothstep, abs } = T;
  const side = smoothstep(0.35, 0.65, abs(n.x).div(abs(n.x).add(abs(n.z)).add(0.001)));
  const a = surfaceAt(which, vec2(p.x, p.y.negate()).div(size)), b = surfaceAt(which, vec2(p.z, p.y.negate()).div(size));
  const slope = mix(vec3(a.slope.x, a.slope.y, 0), vec3(0, b.slope.y, b.slope.x), side);
  return { ratio: mix(a.ratio, b.ratio, side), normal: (k: any) => toView(n.add(slope.mul(k))) };
}

/** Painted walls and porches: plaster on what stands upright, concrete on what is walked on. The colours come from the vertices. */
export function masonry(size = 2, side: THREE.Side = THREE.FrontSide) {
  const m = painted(0.8, 0, side), { mix, vec3, step, float, normalWorldGeometry } = T;
  const skin = onBox(mix(float(layer('plaster')), float(layer('concrete')), step(0.6, normalWorldGeometry.y)).add(0.5).floor(), size);
  const upright = step(T.abs(normalWorldGeometry.y), 0.5);
  m.colorNode = mix(vec3(1), skin.ratio, AMOUNT.mul(nearby(30, 0.25)).mul(0.7)).mul(mix(vec3(1), weathered(T.positionGeometry.y, 0.6), upright)); m.normalNode = skin.normal(AMOUNT.mul(0.6));
  return m;
}
/** Sand, turf and the like: two colours in soft patches with the grain of a photographed surface over them. */
export function patchy(a: THREE.Color, b: THREE.Color, name: Layer, roughness = 0.96) {
  const { texture, positionWorld, mix, uniform, vec3 } = T, m = new THREE.MeshStandardNodeMaterial({ roughness }), w = positionWorld.xz, k = AMOUNT.mul(nearby(50, 0)), l = surfaceAt(uniform(layer(name)), w.div(1.7));
  m.colorNode = mix(uniform(a), uniform(b), texture(noiseTexture(), w.mul(0.09)).g).mul(mix(vec3(1), l.ratio, k)).mul(damp(0.62)); m.normalNode = groundNormal(l.slope, k);
  return m;
}
