// The rays behind light.ts. Apart from the numbers handed in it knows nothing of the scene.
export interface Plan {
  NX: number; NY: number; NZ: number; STEP: number; RISE: number; LOW: number;
  /** Heights of the houses and their colours, how dense the crowns are and how high they reach, colours of the ground; one value or three for each cell of the plan. */
  roof: Float32Array; wall: Float32Array; crown: Float32Array; top: Float32Array; floor: Float32Array;
  /** Towards the sun, and the strength of its light. */
  dir: { x: number; y: number; z: number }; sun: number[];
}
/** Seven numbers for each place: the lean of the open sky, its size, the light sent back. */
export function follow({ NX, NY, NZ, STEP, RISE, LOW, roof, wall, crown, top, floor, dir, sun }: Plan) {
  const COUNT = NX * NY * NZ;
  // what is left of a ray after one step at this place: a house stops it, a crown takes a part
  const passes = (q: number, y: number) => (y < roof[q] ? 0 : y < top[q] && y > top[q] * 0.25 ? 1 - crown[q] : 1);
  const lit = new Float32Array(COUNT), flat = Math.hypot(dir.x, dir.z), ux = dir.x / flat, uz = dir.z / flat, climb = dir.y / flat;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    let left = 1, y = LOW + j * RISE;
    if (y >= roof[k * NX + i]) for (let s = 1; left > 0.02; s++) {
      y += climb * STEP;
      const a = Math.round(i + ux * s), c = Math.round(k + uz * s);
      if (y > 60 || a < 0 || c < 0 || a >= NX || c >= NZ) break;
      left *= passes(c * NX + a, y);
    } else left = 0;
    lit[(k * NY + j) * NX + i] = left;
  }
  const dirs: { x: number; y: number; z: number; w: number; run: number; face: number }[] = [];
  for (const [e, w, n] of [[-55, 0.18, 4], [-18, 0.32, 8], [14, 0.27, 8], [42, 0.17, 6], [75, 0.06, 3]] as const) for (let a = 0; a < n; a++) {
    const t = ((a + 0.5) / n) * Math.PI * 2, c = Math.cos((e * Math.PI) / 180);
    dirs.push({ x: Math.cos(t) * c, y: Math.sin((e * Math.PI) / 180), z: Math.sin(t) * c, w: w / n, run: STEP / Math.max(c, 0.77), face: Math.max(0, (-Math.cos(t) * dir.x) - Math.sin(t) * dir.z) });
  }
  // the same rays over open ground give the scale
  let open = 0, tilt = 0;
  for (const d of dirs) if (d.y > 0) { open += d.w; tilt += d.w * d.y; }
  const sums = new Float32Array(COUNT * 7), solid = new Uint8Array(COUNT);
  // the highest thing a ray can meet from here, by blocks: above it the sky is open
  const B = 7, BX = Math.ceil(NX / B), BZ = Math.ceil(NZ / B), high = new Float32Array(BX * BZ), reach = new Float32Array(BX * BZ);
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const b = ((k / B) | 0) * BX + ((i / B) | 0); high[b] = Math.max(high[b], roof[k * NX + i], crown[k * NX + i] ? top[k * NX + i] : 0); }
  for (let k = 0; k < BZ; k++) for (let i = 0; i < BX; i++) for (let c = Math.max(0, k - 2); c <= Math.min(BZ - 1, k + 2); c++) for (let a = Math.max(0, i - 2); a <= Math.min(BX - 1, i + 2); a++) reach[k * BX + i] = Math.max(reach[k * BX + i], high[c * BX + a]);
  // high up the light changes slowly: every other layer is enough
  const between = (j: number) => j > 4 && j % 2 === 1 && j < NY - 1;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const at = (k * NY + j) * NX + i, y0 = LOW + j * RISE, free = reach[((k / B) | 0) * BX + ((i / B) | 0)];
    if (y0 < roof[k * NX + i]) { solid[at] = 1; continue; }
    if (between(j)) continue;
    let sx = 0, sy = 0, sz = 0, s0 = 0, r = 0, g = 0, b = 0;
    for (const d of dirs) {
      let left = 1, last = at, px = i, py = y0, pz = k;
      const dx = (d.x * d.run) / STEP, dy = d.y * d.run, dz = (d.z * d.run) / STEP;
      for (let s = 0; s < 14; s++) {
        px += dx; py += dy; pz += dz;
        const a = (px + 0.5) | 0, c = (pz + 0.5) | 0;
        if (a < 0 || c < 0 || a >= NX || c >= NZ || (dy > 0 && py > free)) break;
        const q = c * NX + a;
        if (py < roof[q]) {
          // a wall, seen face on
          const v = left * d.w * lit[last] * d.face;
          r += v * wall[q * 3]; g += v * wall[q * 3 + 1]; b += v * wall[q * 3 + 2]; left = 0; break;
        }
        if (py < 0) { const v = left * d.w * lit[c * NY * NX + a] * dir.y; r += v * floor[q * 3]; g += v * floor[q * 3 + 1]; b += v * floor[q * 3 + 2]; left = 0; break; }
        const j1 = Math.min(NY - 1, Math.max(0, Math.round((py - LOW) / RISE))), through = passes(q, py);
        last = (c * NY + j1) * NX + a;
        if (through < 1) { const v = left * (1 - through) * d.w * lit[last]; r += v * 0.09; g += v * 0.13; b += v * 0.035; left *= through; if (left < 0.03) { left = 0; break; } }
      }
      if (d.y > 0) { s0 += left * d.w; sx += left * d.w * d.x; sy += left * d.w * d.y; sz += left * d.w * d.z; }
    }
    const o = at * 7;
    sums[o] = (sx / tilt) * 0.75; sums[o + 1] = (sy / tilt) * 0.75; sums[o + 2] = (sz / tilt) * 0.75; sums[o + 3] = (s0 / open) * 0.5; sums[o + 4] = r * sun[0]; sums[o + 5] = g * sun[1]; sums[o + 6] = b * sun[2];
  }
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) if (between(j)) for (let i = 0; i < NX; i++) {
    const at = (k * NY + j) * NX + i, up = at + NX, down = solid[at - NX] ? up : at - NX;
    if (!solid[at]) for (let c = 0; c < 7; c++) sums[at * 7 + c] = (sums[up * 7 + c] + sums[down * 7 + c]) / 2;
  }
  // places inside the houses take the light of their neighbours outside
  const near = [1, -1, NX, -NX, NX * NY, -NX * NY];
  for (let pass = 0; pass < 2; pass++) {
    const was = solid.slice();
    for (let q = 0; q < COUNT; q++) {
      if (!was[q]) continue;
      let n = 0; const v = [0, 0, 0, 0, 0, 0, 0];
      for (const d of near) if (q + d >= 0 && q + d < COUNT && !was[q + d]) { n++; for (let c = 0; c < 7; c++) v[c] += sums[(q + d) * 7 + c]; }
      if (n) { for (let c = 0; c < 7; c++) sums[q * 7 + c] = v[c] / n; solid[q] = 0; }
    }
  }
  return sums;
}
