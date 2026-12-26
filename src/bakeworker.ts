// Works out how lamps and windows light a stairwell: direct light with shadows, then one bounce between the painted walls, for every corner of the geometry.
export interface Bake {
  /** min xyz, max xyz, reflectance rgb of everything that stops light. */
  boxes: Float32Array;
  /** x y z, intensity r g b, direction it shines to (0 0 0: all round), 1 if light bounced from walls may use it alone for its group. */
  lamps: Float32Array;
  origins: Float32Array; normals: Float32Array; index: Uint32Array;
}
export interface Baked { light: Float32Array; aim: Float32Array }

const RAYS = 64, dirs = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, a = i * 2.399963; return [Math.cos(a) * Math.sqrt(u), Math.sin(a) * Math.sqrt(u), Math.sqrt(1 - u)]; });

function bake({ boxes: B, lamps: L, origins: O, normals: N, index }: Bake): Baked {
  const n = O.length / 3, nb = B.length / 9, nl = L.length / 10, light = new Float32Array(n * 3), aim = new Float32Array(n * 3), bad = new Uint8Array(n);
  const clear = (x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number) => {
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (let b = 0; b < nb; b++) {
      const k = b * 9; let a = (B[k] - x) * ix, c = (B[k + 3] - x) * ix, lo = Math.min(a, c), hi = Math.max(a, c);
      a = (B[k + 1] - y) * iy; c = (B[k + 4] - y) * iy; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); if (hi < lo || hi < 0) continue;
      a = (B[k + 2] - z) * iz; c = (B[k + 5] - z) * iz; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c));
      if (hi >= lo && hi > 0.001 && lo < far) return false;
    }
    return true;
  };
  const sum = [0, 0, 0], to = [0, 0, 0];
  /** Light that comes straight from the lamps; `bounce` takes the few that stand for all. */
  const direct = (x: number, y: number, z: number, nx: number, ny: number, nz: number, bounce: boolean) => {
    sum[0] = sum[1] = sum[2] = to[0] = to[1] = to[2] = 0;
    for (let i = 0; i < nl; i++) {
      const k = i * 10, share = L[k + 9]; if (bounce && !share) continue;
      const dx = L[k] - x, dy = L[k + 1] - y, dz = L[k + 2] - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), c = (dx * nx + dy * ny + dz * nz) / d; if (c <= 0 || d2 > 60) continue;
      const beam = L[k + 6] || L[k + 7] || L[k + 8] ? Math.max(0, -(dx * L[k + 6] + dy * L[k + 7] + dz * L[k + 8]) / d) : 1, e = (c * beam * (bounce ? share : 1)) / (d2 + 0.05); if (e < 1e-4) continue;
      if (!clear(x, y, z, dx / d, dy / d, dz / d, d - 0.02)) continue;
      for (let j = 0; j < 3; j++) sum[j] += L[k + 3 + j] * e;
      const w = (e * (L[k + 3] + L[k + 4] + L[k + 5])) / 3 / d; to[0] += dx * w; to[1] += dy * w; to[2] += dz * w;
    }
  };
  for (let v = 0; v < n; v++) {
    const i = v * 3, x = O[i], y = O[i + 1], z = O[i + 2], nx = N[i], ny = N[i + 1], nz = N[i + 2];
    for (let b = 0; b < nb; b++) { const k = b * 9; if (x > B[k] && x < B[k + 3] && y > B[k + 1] && y < B[k + 4] && z > B[k + 2] && z < B[k + 5]) { bad[v] = 1; break; } }
    if (bad[v]) continue;
    direct(x, y, z, nx, ny, nz, false);
    let r = sum[0], g = sum[1], q = sum[2], ax = to[0], ay = to[1], az = to[2];
    // two directions across the surface
    const s = Math.abs(ny) > 0.9 ? 1 : 0, l = Math.hypot(s ? 0 : nz, s ? nz : 0, s ? -ny : -nx) || 1, tx = s ? 0 : nz / l, ty = s ? nz / l : 0, tz = (s ? -ny : -nx) / l, bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    for (const [a, c, h] of dirs) {
      const dx = tx * a + bx * c + nx * h, dy = ty * a + by * c + ny * h, dz = tz * a + bz * c + nz * h;
      let best = 1e9, hit = -1, side = 0; const D = [dx, dy, dz], P = [x, y, z];
      for (let b = 0; b < nb; b++) {
        const k = b * 9; let lo = -1e9, hi = 1e9, f = 0;
        for (let j = 0; j < 3; j++) { const inv = 1 / (D[j] || 1e-9), t0 = (B[k + j] - P[j]) * inv, t1 = (B[k + 3 + j] - P[j]) * inv, u = Math.min(t0, t1); if (u > lo) { lo = u; f = j; } hi = Math.min(hi, Math.max(t0, t1)); if (hi < lo) break; }
        if (hi >= lo && lo > 0 && lo < best) { best = lo; hit = k; side = f; }
      }
      if (hit < 0 || best > 14) continue;
      const m = [0, 0, 0]; m[side] = D[side] > 0 ? -1 : 1;
      direct(x + dx * best + m[0] * 0.01, y + dy * best + m[1] * 0.01, z + dz * best + m[2] * 0.01, m[0], m[1], m[2], true);
      // what has bounced more than once is taken as an even greenish glow
      const er = ((sum[0] + 0.14) * B[hit + 6]) / RAYS, eg = ((sum[1] + 0.22) * B[hit + 7]) / RAYS, eb = ((sum[2] + 0.2) * B[hit + 8]) / RAYS;
      r += er; g += eg; q += eb; const w = (er + eg + eb) / 3; ax += dx * w; ay += dy * w; az += dz * w;
    }
    light[i] = r; light[i + 1] = g; light[i + 2] = q; aim[i] = ax; aim[i + 1] = ay; aim[i + 2] = az;
  }
  // corners buried in a neighbouring wall take over the light beside them
  for (let pass = 0; pass < 6; pass++) {
    const add = new Map<number, number[]>();
    for (let t = 0; t < index.length; t += 3) for (let a = 0; a < 3; a++) { const v = index[t + a]; if (bad[v] !== 1) continue; for (let b = 1; b < 3; b++) { const w = index[t + ((a + b) % 3)]; if (bad[w] === 1) continue; const s = add.get(v) ?? add.set(v, [0, 0, 0, 0, 0, 0, 0]).get(v)!; for (let j = 0; j < 3; j++) { s[j] += light[w * 3 + j]; s[j + 3] += aim[w * 3 + j]; } s[6]++; } }
    if (!add.size) break;
    for (const [v, s] of add) { bad[v] = 2; for (let j = 0; j < 3; j++) { light[v * 3 + j] = s[j] / s[6]; aim[v * 3 + j] = s[j + 3] / s[6]; } }
  }
  return { light, aim };
}
self.onmessage = (e: MessageEvent<Bake[]>) => { const out = e.data.map(bake); (self as unknown as Worker).postMessage(out, out.flatMap((o) => [o.light.buffer, o.aim.buffer])); };
