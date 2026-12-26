// Downloaded car models, kept on this computer only (models/ is not in git) and used by the development server alone.
// tools/models/pack.js makes models/ready/ out of the original files.
import * as THREE from 'three/webgpu';
import type { Cars } from './cars';
import type { Mirror, Seat, Wipers } from './carkit';
import { fitXtrail } from './ownxtrail';

type G = THREE.BufferGeometry;
interface Pictured { geometry: G; material: THREE.MeshStandardNodeMaterial }
export interface OwnModel { length: number; hub: { R: number; x: number; zr: number; zf: number }; lods: { body?: G; glass?: G; trim: G }[]; wheels: (G | undefined)[]; pictures: Pictured[]; wheelPictures: Pictured[]; tints?: number[]; eye: [number, number, number];
  /** For a car that keeps our moving wheel, instruments, mirrors and wipers: where they are, and what has to be added around them. */
  live?: { extras: G; seat: Seat; wipers: Wipers; mirrors: Mirror[] } }
interface Part { kind: 'body' | 'glass' | 'trim' | 'wheel' | 'tex' | 'wheeltex'; lod: number; attrs: Record<string, [number, number, number]>; index: [number, number]; name?: string; map?: number; normal?: number | null; rough?: number | null; color?: number[]; roughness?: number; metalness?: number; bend?: number; blend?: boolean }

/** File, the car it stands for, the eyes of its driver (left, up, forward), and tints for cars whose paint is a picture. */
const FILES: [string, string, [number, number, number], number[]?][] = [
  ['xtrail', 'Nissan X-Trail', [0.36, 1.33, 0]],
  ['passat', 'Volkswagen Passat Variant', [0.36, 1.12, -0.02]], ['e34', 'BMW E34 Touring', [0.36, 1.18, 0]], ['sorento', 'Kia Sorento', [0, 1.62, 1.35]], ['jazz', 'Honda Jazz', [-0.33, 1.12, -0.15]], ['caravan', 'Dodge Caravan', [0.4, 1.3, 0.25]], ['carnival', 'Kia Carnival', [0.42, 1.42, 0.35]],
  ['uaz', 'УАЗ-2206', [0.45, 1.5, 0.95], [0xffffff, 0xffffff, 0xe6dcc0, 0xc9d2b4]], ['xtrail30', 'внедорожник', [-0.36, 1.33, 0]],
];

async function load(id: string, eye: OwnModel['eye'], tints?: number[]): Promise<OwnModel> {
  const at = `models/ready/${id}`, [info, bin] = await Promise.all([fetch(at + '.json').then((r) => r.json()), fetch(at + '.bin').then((r) => r.arrayBuffer())]) as [{ hub: OwnModel['hub']; length: number; parts: Part[] }, ArrayBuffer];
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
  return { ...info, eye, pictures, wheelPictures, tints, lods: [0, 1, 2].map((l) => ({ body: find('body', l), glass: find('glass', l), trim: find('trim', l)! })), wheels: [0, 1, 2].map((l) => find('wheel', l)) };
}

/** Swaps our cars for the downloaded ones, one after another; whatever is missing stays as it was. */
export async function loadOwnModels(cars: Cars) {
  for (const [id, name, eye, tints] of FILES) {
    const m = await load(id, eye, tints).catch(() => null);
    if (m && id === 'xtrail') m.live = fitXtrail();
    if (m) cars.adopt(name, m);
  }
}
