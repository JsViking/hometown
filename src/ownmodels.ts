// Downloaded car models. tools/models/pack.js makes models/ready/ (not in git) out of the original files,
// tools/models/publish.mjs copies those with an open licence to public/cars/ for the site.
import * as THREE from 'three/webgpu';
import type { Cars } from './cars';
import type { Mirror, Seat, Wipers } from './carkit';
import { fitXtrail } from './ownxtrail';
import { T } from './util';

type G = THREE.BufferGeometry;
interface Pictured { geometry: G; material: THREE.MeshStandardNodeMaterial }
export interface OwnModel { length: number; hub: { R: number; x: number; zr: number; zf: number }; lods: { body?: G; glass?: G; trim: G }[]; wheels: (G | undefined)[]; pictures: Pictured[]; wheelPictures: Pictured[]; tints?: number[]; eye: [number, number, number];
  /** For a car that keeps our moving wheel, instruments, mirrors and wipers: where they are, and what has to be added around them. */
  live?: { extras: G; seat: Seat; wipers: Wipers; mirrors: Mirror[] } }
interface Part { kind: 'body' | 'glass' | 'trim' | 'wheel' | 'tex' | 'wheeltex'; lod: number; attrs: Record<string, [number, number, number, number[]?, number[]?]>; index: [number, number]; name?: string; map?: number; normal?: number | null; rough?: number | null; color?: number[]; roughness?: number; metalness?: number; bend?: number; blend?: boolean }

type Entry = [string, string, [number, number, number], number[]?];
/** File, the car it stands for, the eyes of its driver (left, up, forward), and tints for cars whose paint is a picture. These may be passed on (CC BY 4.0) and lie in public/cars; authors are named on the start page. */
const OPEN: Entry[] = [
  ['xtrail', 'Nissan X-Trail', [0.36, 1.33, 0]], ['xtrail30', 'внедорожник', [-0.36, 1.33, 0]], ['uaz', 'УАЗ-2206', [0.45, 1.5, 0.95], [0x3a6a90, 0xe9e8e2, 0x4c7a6a, 0x8f9293, 0x5b6146]],
  ['carnival', 'Kia Carnival', [0.42, 1.42, 0.35]], ['sorento', 'Kia Sorento', [0.38, 1.36, -0.3]], ['e34', 'BMW E34 Touring', [0.36, 1.18, 0]],
];
/** These may not: they are in models/ready on this computer only, for the development server. */
const PRIVATE: Entry[] = import.meta.env.DEV ? [['passat', 'Volkswagen Passat Variant', [0.36, 1.12, -0.02]], ['jazz', 'Honda Jazz', [-0.33, 1.12, -0.15]], ['caravan', 'Dodge Caravan', [0.4, 1.3, 0.25]]] : [];

/** Undoes tools/models/publish.mjs. */
async function unpack(url: string, parts: Part[]) {
  const packed = await fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.body!; }), b = new Uint8Array(await new Response(packed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const total = parts.reduce((n, p) => n + p.index[1] + Object.values(p.attrs).reduce((m, a) => m + a[1], 0), 0), out = new ArrayBuffer(total * 4), real = new Float32Array(out), whole = new Uint32Array(out);
  let at = 0;
  for (const p of parts) {
    for (const a of Object.values(p.attrs)) {
      const [o, l, size, low, high] = a, n = l / size;
      for (let c = 0; c < size; c++) { const k = (high![c] - low![c]) / 65535; let q = 0; for (let i = 0; i < n; i++) { const j = o + c * n + i; q = (q + b[j] + b[j + l] * 256) & 65535; real[at + i * size + c] = low![c] + q * k; } }
      a[0] = at * 4; at += l;
    }
    const [o, l] = p.index; let q = 0;
    for (let i = 0; i < l; i++) { const j = o + i, d = (b[j] | (b[j + l] << 8) | (b[j + 2 * l] << 16) | (b[j + 3 * l] << 24)) >>> 0; q += (d >>> 1) ^ -(d & 1); whole[at + i] = q; }
    p.index = [at * 4, l]; at += l;
  }
  return out;
}

/** The faded picture of the UAZ gives only a little shade in the seams, its relief stays; the paint itself is fresh lacquer like that of our cars.
 * Blue and green ones are white below the belt and on the roof, the others have one colour all over. */
function repaint(old: THREE.MeshStandardNodeMaterial) {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.42, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide }), { texture, vec3, float, mix, smoothstep, step, positionGeometry, varyingProperty } = T, own = varyingProperty('vec3', 'vInstanceColor').max(0.004);
  const y = positionGeometry.y, c = old.map ? texture(old.map).rgb : vec3(0, 0, 1), belt = /body/i.test(old.name) ? smoothstep(1.106, 1.112, y).mul(smoothstep(1.822, 1.814, y)) : float(0), seam = mix(float(0.72), float(1), smoothstep(-0.1, 0.03, c.b.sub(c.r))), two = step(0.04, own.b.sub(own.r));
  m.colorNode = mix(vec3(1), vec3(0.8, 0.79, 0.74).div(own), two.mul(belt.oneMinus())).mul(seam);
  m.name = old.name; m.color.setScalar(0.12); m.normalMap = old.normalMap; m.normalScale.copy(old.normalScale); m.userData.lacquer = true;
  return m;
}

/** Bare metal in the colour of the old paint: the panel between the headlamps gets the new one, the walls of the cabin a light grey. */
function reclad(trim: G, lod: number): Pictured[] {
  const c = trim.attributes.color as THREE.BufferAttribute, p = trim.attributes.position, old = (i: number) => Math.abs(c.getX(i) - 0.54) < 0.012 && Math.abs(c.getY(i) - 0.65) < 0.012 && Math.abs(c.getZ(i) - 0.61) < 0.012, nose: number[] = [], rest: number[] = [], index = trim.index!.array;
  for (let i = 0; i < index.length; i += 3) { const k = [index[i], index[i + 1], index[i + 2]]; (k.every((j) => old(j) && p.getZ(j) > 1.7) ? nose : rest).push(...k); }
  if (lod < 2) trim.setIndex(rest);
  const metal = new THREE.BufferGeometry().setAttribute('position', p).setAttribute('normal', trim.attributes.normal).setIndex(nose);
  for (let i = 0; i < c.count; i++) if (old(i)) c.setXYZ(i, 0.5, 0.5, 0.47);
  return lod || !nose.length ? [] : [{ geometry: metal, material: repaint(new THREE.MeshStandardNodeMaterial({ name: 'paint_nose' })) }];
}

async function load(folder: string, id: string, eye: OwnModel['eye'], tints?: number[]): Promise<OwnModel> {
  const at = `${folder}/${id}`, info = await fetch(at + '.json').then((r) => r.json()) as { hub: OwnModel['hub']; length: number; packed?: boolean; parts: Part[] };
  const bin = info.packed ? await unpack(at + '.pack', info.parts) : await fetch(at + '.bin').then((r) => r.arrayBuffer());
  const geometry = (p: Part) => { const g = new THREE.BufferGeometry(); for (const [n, [o, l, size]] of Object.entries(p.attrs)) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(bin, o, l), size)); return g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, ...p.index), 1)); };
  const seen = new Map<string, Promise<THREE.Texture>>();
  const picture = (n: number | null | undefined, colour: boolean) => {
    if (n == null) return null;
    const key = `${n}${colour}`; let t = seen.get(key);
    if (!t) seen.set(key, (t = new THREE.TextureLoader().loadAsync(`${at}-${n}.webp`).then((q) => { q.flipY = false; q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; if (colour) q.colorSpace = THREE.SRGBColorSpace; return q; })));
    return t;
  };
  const pictured = (kind: Part['kind']) => Promise.all(info.parts.filter((p) => p.kind === kind).map(async (p): Promise<Pictured> => {
    const [map, normalMap, rough] = await Promise.all([picture(p.map, true), picture(p.normal, false), picture(p.rough, false)]);
    const m = new THREE.MeshStandardNodeMaterial({ map, normalMap, roughnessMap: rough, metalnessMap: rough, roughness: rough ? p.roughness : Math.max(0.35, p.roughness ?? 0.5), metalness: p.metalness, side: THREE.DoubleSide, transparent: !!p.blend, depthWrite: !p.blend });
    m.name = p.name ?? ''; m.color.setRGB(...(p.color as [number, number, number])); m.normalScale.set(p.bend ?? 1, p.bend ?? 1);
    if (p.attrs.color) m.vertexColors = true;
    if (p.blend) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
    return { geometry: geometry(p), material: m };
  }));
  const find = (kind: string, lod: number) => { const p = info.parts.find((q) => q.kind === kind && q.lod === lod); return p && geometry(p); };
  const [pictures, wheelPictures] = await Promise.all([pictured('tex'), pictured('wheeltex')]);
  if (id === 'uaz') for (const p of pictures) if (/^pain/i.test(p.material.name)) p.material = repaint(p.material);
  const lods = [0, 1, 2].map((l) => ({ body: find('body', l), glass: find('glass', l), trim: find('trim', l)! }));
  if (id === 'uaz') lods.forEach((g, l) => pictures.push(...reclad(g.trim, l)));
  return { ...info, eye, pictures, wheelPictures, tints, lods, wheels: [0, 1, 2].map((l) => find('wheel', l)) };
}

/** Swaps our cars for the downloaded ones, one after another; whatever is missing stays as it was. */
export async function loadOwnModels(cars: Cars) {
  for (const e of [...OPEN, ...PRIVATE]) {
    const [id, name, eye, tints] = e, m = await load(PRIVATE.includes(e) ? 'models/ready' : 'cars', id, eye, tints).catch(() => null);
    if (m && id === 'xtrail') m.live = fitXtrail();
    if (m) cars.adopt(name, m);
  }
}
