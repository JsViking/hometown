// Photographed surfaces for the yard of 2 к2, from Poly Haven (CC0). They only add detail to the colours chosen by hand:
// a picture holds how much lighter or darker each point is than the average, so until it has arrived, and outside the yard, everything looks as before.
import * as THREE from 'three/webgpu';
import { T } from './util';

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
/** 1 in the yard of 2 к2 and on the house itself, 0 a few metres outside. The numbers are those of HOUSE in yard.ts. */
export function inYard(p: any) {
  const { smoothstep, vec2 } = T, q = p.sub(vec2(-16.9, -53.2)), s = q.dot(vec2(0.304, 0.9527)), out = q.dot(vec2(-0.9527, 0.304));
  return smoothstep(-22, -15, s).mul(smoothstep(143, 136, s)).mul(smoothstep(-20, -14, out)).mul(smoothstep(30, 24, out)).mul(AMOUNT);
}

/** `ratio` multiplies a colour; `slope` is how the surface leans along the picture's right and up. */
export interface Look { ratio: any; slope: any; rough: any }
const look = (c: any, s: any): Look => ({ ratio: c.rgb.mul(c.rgb).mul(4), slope: s.rg.mul(2).sub(1.004), rough: s.b });
/** One of the small surfaces; `which` may be a number or a node. */
export const surfaceAt = (which: any, uv: any): Look => look(T.texture(others.color, uv).depth(which), T.texture(others.shape, uv).depth(which));

/** Asphalt lying flat. Two copies turned against each other take turns, so the same crack does not come back every three metres. */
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
