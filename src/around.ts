// What car bodies and windows mirror: not only the sky, but the houses, trees and ground that really stand around.
// Nothing is drawn twice. The plan of the district lies in a few pictures, and the shader follows the mirrored ray over it from the very place it starts.
import * as THREE from 'three/webgpu';
import { town, inside, PLAY, type Building, type P2 } from './map';
import type { Ground } from './ground';
import { EVENING } from './hour';
import type { Plant } from './foliage';
import { landAt } from './relief';
import { T, noiseTexture } from './util';
import { OVERCAST } from './weather';

const EDGE = 130, X0 = PLAY.x0 - EDGE, Z0 = PLAY.z0 - EDGE, NX = PLAY.x1 + EDGE - X0, NZ = PLAY.z1 + EDGE - Z0, FAR = 20, STEPS = 26;
const half = THREE.DataUtils.toHalfFloat;

function picture(type: THREE.TextureDataType, first: number[]) {
  const a = type === THREE.HalfFloatType ? new Uint16Array(NX * NZ * 4) : new Uint8Array(NX * NZ * 4);
  for (let i = 0; i < a.length; i++) a[i] = first[i & 3];
  const t = new THREE.DataTexture(a, NX, NZ, THREE.RGBAFormat, type);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Metres to the nearest house and its height; the middle of the nearest crown and half its thickness, below zero the way to it. Empty until worked out. */
const shape = picture(THREE.HalfFloatType, [FAR, 0, 0, -9].map(half));
/** Colour of the nearest house; colour of the ground, with the sunlight that reaches it. */
const walls = picture(THREE.UnsignedByteType, [150, 148, 140, 255]), floor = picture(THREE.UnsignedByteType, [60, 62, 50, 255]);

/** `share`: how much of what stands around is shown; `sun`, `sky`: how strongly it is lit. */
export const AROUND = { share: T.uniform(1), sun: T.uniform(EVENING ? new THREE.Color(1.15, 0.92, 0.7) : new THREE.Color(1.5, 1.4, 1.24)), sky: T.uniform(EVENING ? 0.85 : 1.05) };

/** Colour (xyz) and presence (w) of whatever a ray from `from` towards `dir` meets first. */
const look = /*@__PURE__*/ T.Fn(([from, dir]: any[]) => {
  const { vec2, vec3, vec4, float, texture, mix, step, smoothstep, abs, fract, floor: whole, hash, max, min, normalize, If, Loop, Break } = T;
  const at = (p: any) => p.sub(vec2(X0, Z0)).div(vec2(NX, NZ)), sun = AROUND.sun.mul(OVERCAST.oneMinus()).toVar(), up = given.up.mul(AROUND.sky).mul(OVERCAST.mul(0.35).oneMinus()).toVar();
  const flat = dir.xz.length().max(0.001).toVar(), way = dir.xz.div(flat).toVar(), climb = dir.y.div(flat).toVar();
  // the way along the ground at which the ray comes down to it
  const land = mix(float(1e4), from.y.div(climb.negate().max(0.0001)), step(climb, -0.0001)).toVar();
  const s = float(0.35).toVar(), out = vec4(0).toVar(), thick = float(0).toVar(), green = float(0).toVar(), start = from.xz.toVar();
  Loop(STEPS, () => {
    If(s.greaterThan(land).or(s.greaterThan(230)).or(from.y.add(climb.mul(s)).greaterThan(82)), () => { Break(); });
    const p = start.add(way.mul(s)).toVar(), y = from.y.add(climb.mul(s)).toVar(), m = texture(shape, at(p)).level(0).toVar();
    // a house: its wall begins where the distance runs out
    If(m.x.lessThan(0.12).and(y.lessThan(m.y)).and(s.greaterThan(1.2)), () => {
      const e = 0.7, d = (o: any) => texture(shape, at(p.add(o))).level(0).x, g = vec2(d(vec2(e, 0)).sub(d(vec2(-e, 0))), d(vec2(0, e)).sub(d(vec2(0, -e)))).toVar(), n = g.div(g.length().max(0.001)).toVar();
      const c = texture(walls, at(p)).level(0).rgb.toVar(), run = p.dot(vec2(n.y, n.x.negate())).toVar(), soft = s.mul(0.006).add(0.03).toVar();
      // rows of windows, each with its own tone, softer the farther away
      const col = run.div(3.05), row = y.sub(1.1).div(2.8), u = abs(fract(col).sub(0.5)).mul(3.05), v = abs(fract(row).sub(0.5)).mul(2.8);
      const pane = smoothstep(soft.add(0.82), float(0.82).sub(soft), u).mul(smoothstep(soft.add(0.74), float(0.74).sub(soft), v)).mul(step(0.4, y)).mul(step(y, m.y.sub(1.2))).toVar();
      const own = hash(whole(col).add(3000).mul(131).add(whole(row).mul(17))), lamp = step(0.72, own).mul(EVENING ? 1 : 0);
      const light = sun.mul(vec3(n.x, 0, n.y).dot(vec3(given.dir.x, given.dir.y, given.dir.z)).max(0)).add(up.mul(smoothstep(0, 9, y).mul(0.35).add(0.65)));
      out.assign(vec4(mix(c.mul(light), up.mul(own.mul(0.3).add(0.12)).add(vec3(1, 0.62, 0.28).mul(lamp).mul(0.6)), pane.mul(0.92)), 1));
      Break();
    });
    // a crown: soft, thinner at its edge, ragged by noise
    const rough = texture(noiseTexture(), p.add(vec2(y.mul(0.7), y.mul(-0.5))).mul(0.055)).level(0).toVar(), deep = m.w.mul(rough.r.mul(0.7).add(0.62)).sub(abs(y.sub(m.z))).toVar();
    const stride = max(min(m.x, m.w.negate().max(0)), s.mul(0.028).add(0.45)).toVar();
    If(m.w.greaterThan(0).and(deep.greaterThan(0)), () => {
      const a = deep.mul(1.5).clamp(0, 1).mul(stride.mul(0.75).min(1)).mul(thick.oneMinus()).toVar(), high = y.sub(m.z).div(m.w.max(0.5)).mul(0.5).add(0.5).clamp(0, 1);
      green.addAssign(a.mul(high.mul(0.75).add(0.25)).mul(rough.g.mul(1.1).add(0.45))); thick.addAssign(a);
      If(thick.greaterThan(0.96), () => { Break(); });
    });
    s.addAssign(stride);
  });
  // the ground, if nothing stood before it
  If(out.w.lessThan(0.5).and(s.greaterThanEqual(land)), () => {
    const g = texture(floor, at(start.add(way.mul(land)))).level(0);
    out.assign(vec4(g.rgb.mul(sun.mul(given.dir.y).mul(g.a).add(up)), 1));
  });
  // towards the horizon everything that was not met is far houses in the haze: the sky map says it well enough
  const leaves = vec3(0.062, 0.105, 0.022).mul(sun.mul(green).mul(1.15).add(up.mul(thick).mul(0.8)));
  return vec4(out.rgb.mul(out.w).mul(thick.oneMinus()).add(leaves), mix(out.w, float(1), thick));
});

/** The surroundings for a shiny surface. `gain` makes up for materials that show the sky map weakly on purpose. */
class Around extends (THREE.TempNode as any) {
  static get type() { return 'Around'; }
  constructor(private sky: any, private gain: any, private coat: boolean) { super('vec3'); }
  setup(builder: any) {
    const { getUV, getTextureLevel } = builder.context, sky = this.sky;
    if (!getUV || !getTextureLevel) return sky;
    const level = getTextureLevel(this);
    // light gathered from everywhere, and the dull layer below the lacquer, take the sky alone
    if (level !== (this.coat ? T.clearcoatRoughness : T.roughness)) return sky;
    const dir = getUV(this, builder).toVar(), n = T.normalWorldGeometry.mul(T.normalWorldGeometry.dot(T.cameraPosition.sub(T.positionWorld)).sign());
    const from = T.vec3(T.positionWorld.x.add(n.x.mul(0.25)), T.varying(T.positionWorld.y.sub(landAt(T.positionWorld.xz))).max(0.03), T.positionWorld.z.add(n.z.mul(0.25)));
    const met = look(from, dir).toVar();
    return T.mix(sky, met.rgb.div(met.w.max(0.001)), met.w.mul(AROUND.share)).mul(this.gain).mul(this.coat ? OVERCAST.mul(0.45).oneMinus() : 1);
  }
}
let skyNode: any = null;
/** `up` is the light of the sky from above, `dir` the way to the sun. */
const given = { map: null as THREE.Texture | null, up: null as any, dir: new THREE.Vector3() };
/** The map of the sky that shows wherever nothing stands in the way; to be given before the first material is made. */
export const openSky = (map: THREE.Texture, up: any, dir: THREE.Vector3) => { Object.assign(given, { map, up, dir }); };
/** Makes a material mirror its surroundings. `coat`: only its lacquer does, as on car paint. */
export function mirrors<M extends THREE.MeshStandardNodeMaterial>(m: M, gain = 1, coat = false) {
  if (!given.map) return m;
  skyNode ??= T.pmremTexture(given.map);
  m.envNode = new Around(skyNode, T.float(gain), coat) as any;
  return m;
}

/** Draws the plan. `trees` are those with a crown above the head. */
export function chart(ground: Ground, trees: Plant[], heightOf: (b: Building) => number, baseColor: (b: Building) => THREE.Color) {
  const dist = new Float32Array(NX * NZ).fill(FAR), high = new Float32Array(NX * NZ), mid = new Float32Array(NX * NZ).fill(6), crown = new Float32Array(NX * NZ).fill(-9);
  const W = walls.image.data as unknown as Uint8Array, F = floor.image.data as unknown as Uint8Array, S = shape.image.data as unknown as Uint16Array, c = new THREE.Color();
  const range = (a: number, b: number, o: number, n: number) => [Math.max(0, Math.floor(a - o)), Math.min(n - 1, Math.ceil(b - o))];
  for (const b of town.buildings) {
    const ring = b.outer, xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), [i0, i1] = range(Math.min(...xs) - FAR, Math.max(...xs) + FAR, X0, NX), [k0, k1] = range(Math.min(...zs) - FAR, Math.max(...zs) + FAR, Z0, NZ);
    const h = heightOf(b); baseColor(b).getRGB(c);
    const sides = [ring, ...b.holes].flatMap((r: P2[]) => r.map((p, i) => { const q = r[(i + 1) % r.length], x = q[0] - p[0], z = q[1] - p[1]; return [p[0], p[1], x, z, 1 / Math.max(1e-6, x * x + z * z)]; }));
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const x = X0 + i + 0.5, z = Z0 + k + 0.5, q = k * NX + i; let d = dist[q] * dist[q], near = false;
      if (Math.max(0, bx0 - x, x - bx1) ** 2 + Math.max(0, bz0 - z, z - bz1) ** 2 > d) continue; // something else is nearer
      for (const [px, pz, ex, ez, l] of sides) { const u = x - px, v = z - pz, t = Math.max(0, Math.min(1, (u * ex + v * ez) * l)), a = u - ex * t, e = v - ez * t, w = a * a + e * e; if (w < d) { d = w; near = true; } }
      // half a cell below zero inside, so that the wall lies exactly on its line between two cells
      const within = inside(x, z, ring) && !b.holes.some((r: P2[]) => inside(x, z, r));
      if (!near && !within) continue;
      dist[q] = within ? -Math.min(3, Math.sqrt(d)) : Math.sqrt(d); high[q] = h; W[q * 4] = c.r * 255; W[q * 4 + 1] = c.g * 255; W[q * 4 + 2] = c.b * 255;
    }
  }
  for (const t of trees) {
    const r = t.h * 0.27, m = t.h * 0.62, tall = t.h * 0.38, [i0, i1] = range(t.x - r - 9, t.x + r + 9, X0, NX), [k0, k1] = range(t.z - r - 9, t.z + r + 9, Z0, NZ);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const d = Math.sqrt((X0 + i + 0.5 - t.x) ** 2 + (Z0 + k + 0.5 - t.z) ** 2), v = d < r ? tall * Math.sqrt(1 - (d / r) ** 2) : r - d, q = k * NX + i;
      if (v > crown[q]) { crown[q] = v; mid[q] = m; }
    }
  }
  // sunlight on the ground: followed towards the sun over the same plan
  const flat = Math.hypot(given.dir.x, given.dir.z), ux = given.dir.x / flat, uz = given.dir.z / flat, climb = given.dir.y / flat;
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = X0 + i + 0.5, z = Z0 + k + 0.5, q = k * NX + i, known = (i | k) & 1; let left = known ? F[((k & ~1) * NX + (i & ~1)) * 4 + 3] / 255 : 1; // one answer for four cells
    for (let s = 1; !known && left > 0.05 && s * climb < 60;) {
      const a = Math.round(i + ux * s), e = Math.round(k + uz * s); if (a < 0 || e < 0 || a >= NX || e >= NZ) break;
      const p = e * NX + a, y = s * climb;
      if (dist[p] < 0.3 && y < high[p]) { left = 0; break; }
      if (crown[p] > 0 && Math.abs(y - mid[p]) < crown[p]) left *= 0.72;
      s += Math.max(1.5, Math.min(Math.max(0, dist[p]), Math.max(0, -crown[p])));
    }
    const tar = ground.sample(x, z, 0) > 128, pave = ground.sample(x, z, 1) > 128, play = ground.sample(x, z, 2) > 128, g = tar ? (pave ? [0.2, 0.19, 0.175] : [0.105, 0.105, 0.105]) : pave ? [0.26, 0.25, 0.24] : play ? [0.3, 0.11, 0.07] : [0.075, 0.12, 0.028];
    F[q * 4] = g[0] * 255; F[q * 4 + 1] = g[1] * 255; F[q * 4 + 2] = g[2] * 255; F[q * 4 + 3] = left * 255;
    S[q * 4] = half(dist[q]); S[q * 4 + 1] = half(high[q]); S[q * 4 + 2] = half(mid[q]); S[q * 4 + 3] = half(crown[q]);
  }
  shape.needsUpdate = walls.needsUpdate = floor.needsUpdate = true;
}
