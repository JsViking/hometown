import type { BufferGeometry } from 'three/webgpu';
import { DETAILED, RIMS, fineRim, finish, weld, type Rim } from './cardetail';
import { MODEL } from './carkit';

/** A geometry on its way between threads. */
export interface Packed { attributes: [string, Float32Array, number][]; index: Uint32Array }
export type Fine = { rim: Rim; wheel: Packed } | { rim?: undefined; name: string; body: Packed; glass: Packed; trim: Packed };

const pack = (g: BufferGeometry): Packed => { const w = weld(g); return { attributes: Object.entries(w.attributes).map(([n, a]) => [n, a.array as Float32Array, a.itemSize]), index: w.index!.array as Uint32Array }; };
const post = (m: Fine, all: Packed[]) => (self as unknown as Worker).postMessage(m, all.flatMap((p) => [...p.attributes.map((a) => a[1].buffer), p.index.buffer]) as Transferable[]);

MODEL.fine = true;
// the player's own wheels first
for (const rim of ['split', ...RIMS.filter((r) => r !== 'split')] as Rim[]) { const wheel = pack(finish(fineRim(rim))); post({ rim, wheel }, [wheel]); }
for (const [shape, make] of DETAILED) { const g = make(), body = pack(g.body), glass = pack(g.glass), trim = pack(finish(g.trim)); post({ name: shape.name, body, glass, trim }, [body, glass, trim]); }
self.postMessage(null);
