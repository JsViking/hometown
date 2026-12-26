// Beige slabs of the footways, pavements and bus stops: one surface, laid in rows along every path. A coarse picture holds the number of the stretch
// each spot belongs to; a table tells where that stretch begins and which way it runs, so the seams are exact however coarse the picture is.
import * as THREE from 'three/webgpu';
import { town, REGION, isCarRoad, isStreet, inside, type P2 } from './map';
import { T, noiseTexture } from './util';
import { stopPads } from './busstop';

export const SPOTS = 2048;
const M = SPOTS, K = M / REGION.size, LONG = 0.6, WIDE = 0.4;
/** `a` start, `d` direction, `u` metres of the path before it, `half` how far the slabs reach from the line, `kerb` where the first row begins. */
interface Stretch { a: P2; d: P2; l: number; u: number; half: number; kerb: number; first: boolean; last: boolean; street: boolean }

function stretches() {
  const list: Stretch[] = [];
  const lay = (pts: P2[], half: number, kerb: number, street = false, corners = 0.82) => {
    let u = 0, before: Stretch | undefined;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) continue;
      const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], sharp = !before || before.d[0] * d[0] + before.d[1] * d[1] < corners;
      if (sharp && before) before.last = true;
      list.push(before = { a, d, l, u, half, kerb, first: sharp, last: false, street }); u += l;
    }
    if (before) before.last = true;
  };
  for (const r of town.roads) if (isStreet(r) && r.kind !== 'residential' && !r.verge) lay(r.pts, r.width / 2 + 2.2, r.width / 2, true, -1);
  for (const r of town.roads) if (!isCarRoad(r) && !r.tunnel && !r.asphalt) lay(r.pts, r.width / 2, -r.width / 2);
  for (const b of town.buildings) lay([...b.outer, b.outer[0]], 0.9, 0);
  return list;
}

/** Numbers of the stretches on a grid of SPOTS × SPOTS, and their table. The ground has no texture to spare: the numbers travel in two channels of the map of worn lawns. */
export function survey() {
  const list = stretches(), index = new Uint16Array(M * M), best = new Float32Array(M * M).fill(1.2), pads = stopPads();
  const mark = (s: Stretch, n: number, reach: number, only?: P2[]) => {
    const b: P2 = [s.a[0] + s.d[0] * s.l, s.a[1] + s.d[1] * s.l], lo = (p: number, q: number, o: number) => Math.max(0, Math.floor((Math.min(p, q) - reach - o) * K)), hi = (p: number, q: number, o: number) => Math.min(M - 1, Math.ceil((Math.max(p, q) + reach - o) * K));
    for (let j = lo(s.a[1], b[1], REGION.z), j1 = hi(s.a[1], b[1], REGION.z); j <= j1; j++) for (let i = lo(s.a[0], b[0], REGION.x), i1 = hi(s.a[0], b[0], REGION.x); i <= i1; i++) {
      const x = (i + 0.5) / K + REGION.x, z = (j + 0.5) / K + REGION.z; if (only && !inside(x, z, only)) continue;
      const px = x - s.a[0], pz = z - s.a[1], t = Math.max(0, Math.min(s.l, px * s.d[0] + pz * s.d[1])), off = Math.hypot(px - s.d[0] * t, pz - s.d[1] * t);
      // a path that is met first keeps its whole width: others end at its edge
      const score = only ? off - 1000 : off < s.half ? -100 + n * 1e-3 + off * 1e-6 : off - s.half;
      if (score < best[j * M + i]) { best[j * M + i] = score; index[j * M + i] = n + 1; }
    }
  };
  // stretches of one path take the spots nearest to them, so they share a number until it is known which is nearest
  let run = 0;
  list.forEach((s, n) => { if (s.first) run = n; mark(s, run, s.half + 1.3); });
  // second pass: within a path, the nearest stretch
  const near = new Float32Array(M * M).fill(Infinity), final = new Uint16Array(M * M);
  run = 0;
  list.forEach((s, n) => {
    if (s.first) run = n;
    const b: P2 = [s.a[0] + s.d[0] * s.l, s.a[1] + s.d[1] * s.l], R = s.half + 1.3;
    for (let j = Math.max(0, Math.floor((Math.min(s.a[1], b[1]) - R - REGION.z) * K)); j <= Math.min(M - 1, (Math.max(s.a[1], b[1]) + R - REGION.z) * K); j++) for (let i = Math.max(0, Math.floor((Math.min(s.a[0], b[0]) - R - REGION.x) * K)); i <= Math.min(M - 1, (Math.max(s.a[0], b[0]) + R - REGION.x) * K); i++) {
      const at = j * M + i; if (index[at] !== run + 1) continue;
      const px = (i + 0.5) / K + REGION.x - s.a[0], pz = (j + 0.5) / K + REGION.z - s.a[1], t = Math.max(0, Math.min(s.l, px * s.d[0] + pz * s.d[1])), off = Math.hypot(px - s.d[0] * t, pz - s.d[1] * t);
      if (off < near[at] - 1e-6) { near[at] = off; final[at] = n + 1; }
    }
  });
  // the place of a bus stop goes on with the rows of its pavement
  for (const p of pads) {
    const kx = (p[2][0] + p[3][0]) * 0.45 + (p[0][0] + p[1][0]) * 0.05, kz = (p[2][1] + p[3][1]) * 0.45 + (p[0][1] + p[1][1]) * 0.05, pick = final[Math.floor((kz - REGION.z) * K) * M + Math.floor((kx - REGION.x) * K)] - 1;
    if (pick < 0 || !list[pick].street) continue;
    let n0 = pick, n1 = pick; while (!list[n0].first) n0--; while (!list[n1].last) n1++;
    best.fill(Infinity); index.fill(0);
    for (let n = n0; n <= n1; n++) mark(list[n], n, 14, p);
    for (let i = 0; i < index.length; i++) if (index[i]) final[i] = index[i];
  }
  const rows = new Float32Array((list.length + 1) * 8); rows.set([0, 0, 1, 0, 0, 0, 0, 0]);
  list.forEach((s, n) => rows.set([s.a[0], s.a[1], s.d[0], s.d[1], s.u, s.kerb, s.kerb > 0 || s.half === 0.9 ? 1 : 0, 0], (n + 1) * 8));
  return { index: final, table: T.storage(new THREE.StorageBufferAttribute(rows, 4), 'vec4', rows.length / 4).toReadOnly() };
}

/** Place on the slabs at a point of the plan: metres along the path and across it. */
export function layout(w: any, on: any, map: THREE.Texture, table: any) {
  const { Fn, If, vec2, ivec2, int, float, textureLoad, floor, fract, abs, max, mix, step, clamp } = T;
  return Fn(() => {
    const out = vec2(0).toVar();
    If(on.greaterThan(0.01), () => {
      const g = w.sub(vec2(REGION.x, REGION.z)).mul(K).sub(0.5).toVar(), c = floor(g).toVar(), f = fract(g).toVar();
      const taps = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => {
        const pair = textureLoad(map, ivec2(clamp(c.add(vec2(i, j)), 0, M - 1))).gb.mul(255).add(0.5).floor(), n = int(pair.x.add(pair.y.mul(256)).add(0.5)).toVar();
        const p = table.element(n.mul(2)).toVar(), q = table.element(n.mul(2).add(1)).toVar(), r = w.sub(p.xy), v = r.x.mul(p.w).negate().add(r.y.mul(p.z));
        const place = vec2(q.x.add(r.dot(p.zw)), mix(v, abs(v), q.z).sub(q.y)).toVar();
        return { place, weight: (i ? f.x : f.x.oneMinus()).mul(j ? f.y : f.y.oneMinus()).toVar() };
      });
      const same = (a: any, b: any) => step(max(abs(a.x.sub(b.x)), abs(a.y.sub(b.y))), 0.35), top = float(-1).toVar();
      for (const a of taps) {
        const sum = float(0).toVar(), mean = vec2(0).toVar();
        for (const b of taps) { const k = same(a.place, b.place).mul(b.weight).toVar(); sum.addAssign(k); mean.addAssign(b.place.mul(k)); }
        If(sum.greaterThan(top), () => { top.assign(sum); out.assign(mean.div(max(sum, 1e-4))); });
      }
    });
    return out;
  })().toVar();
}

/** Colour of the slabs and their seams; `at` comes from `layout`. */
export function slabs(at: any, w: any) {
  const { positionWorld, texture, fract, floor, min, mix, smoothstep, vec2, vec3, float, sin } = T;
  const row = floor(at.y.div(WIDE)), u = at.x.div(LONG).add(fract(sin(row.mul(12.99)).mul(43.7))), id = floor(u), f = vec2(fract(u), fract(at.y.div(WIDE)));
  const edge = min(min(f.x, f.x.oneMinus()).mul(LONG), min(f.y, f.y.oneMinus()).mul(WIDE)), far = smoothstep(45, 12, positionWorld.distance(T.cameraPosition)), seam = smoothstep(0.0025, 0.0065, edge).oneMinus().mul(far.mul(0.75).add(0.1));
  const n = (s: number) => texture(noiseTexture(), w.mul(s)), tone = fract(sin(id.mul(78.23).add(row.mul(37.7))).mul(437.5)), grain = texture(noiseTexture(), w.mul(6.1));
  let c = mix(vec3(0.4, 0.362, 0.295), vec3(0.51, 0.468, 0.392), tone.mul(0.6).add(n(0.21).r.mul(0.4)));
  // dark and light chips in the concrete, broad stains
  c = c.mul(mix(float(1), smoothstep(0.2, 0.34, grain.r).mul(0.3).add(0.7), far)).add(smoothstep(0.7, 0.8, grain.g).mul(0.12).mul(far)).mul(smoothstep(0.45, 0.8, n(0.09).b).mul(0.2).oneMinus());
  return { color: mix(c, vec3(0.075, 0.068, 0.058), seam), seam };
}
