// Fewer triangles for a mesh seen from further away: edges collapse where the surface changes least (quadric error, after sp4cerat's fast version).
/** `pos` xyz per vertex, `tri` three vertices per face, `tag` one number per face that stays with it. */
export function simplify(pos, tri, tag, target) {
  let nt = tri.length / 3; const nv = pos.length / 3, P = Float64Array.from(pos), F = Int32Array.from(tri), G = Int32Array.from(tag), dead = new Uint8Array(nt), dirty = new Uint8Array(nt), E = new Float64Array(nt * 4), N = new Float64Array(nt * 3), Q = new Float64Array(nv * 10), border = new Uint8Array(nv), start = new Int32Array(nv), count = new Int32Array(nv);
  let refs = new Int32Array(nt * 3 * 3);
  const normal = (t) => { const a = F[t * 3] * 3, b = F[t * 3 + 1] * 3, c = F[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l; return l; };
  const plane = (v, a, b, c, d, w) => { const i = v * 10; Q[i] += w * a * a; Q[i + 1] += w * a * b; Q[i + 2] += w * a * c; Q[i + 3] += w * a * d; Q[i + 4] += w * b * b; Q[i + 5] += w * b * c; Q[i + 6] += w * b * d; Q[i + 7] += w * c * c; Q[i + 8] += w * c * d; Q[i + 9] += w * d * d; };
  const q = new Float64Array(10), out = [0, 0, 0];
  const err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const edge = (a, b) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const A = a * 3, B = b * 3; let best = Infinity;
    for (const k of [0, 1, 0.5]) { const x = P[A] + (P[B] - P[A]) * k, y = P[A + 1] + (P[B + 1] - P[A + 1]) * k, z = P[A + 2] + (P[B + 2] - P[A + 2]) * k, e = err(x, y, z); if (e < best) { best = e; out[0] = x; out[1] = y; out[2] = z; } }
    // short edges first where the surface is flat anyway
    return Math.abs(best) + 1e-9 * ((P[A] - P[B]) ** 2 + (P[A + 1] - P[B + 1]) ** 2 + (P[A + 2] - P[B + 2]) ** 2);
  };
  const errors = (t) => { const a = F[t * 3], b = F[t * 3 + 1], c = F[t * 3 + 2]; E[t * 4] = edge(a, b); E[t * 4 + 1] = edge(b, c); E[t * 4 + 2] = edge(c, a); E[t * 4 + 3] = Math.min(E[t * 4], E[t * 4 + 1], E[t * 4 + 2]); };
  const link = () => { count.fill(0); for (let i = 0; i < nt * 3; i++) count[F[i]]++; let s = 0; for (let v = 0; v < nv; v++) { start[v] = s; s += count[v]; count[v] = 0; } if (refs.length < s * 3) refs = new Int32Array(s * 3); for (let i = 0; i < nt * 3; i++) refs[start[F[i]] + count[F[i]]++] = i; return s; };
  let used = 0; const total = nt; let gone = 0;
  const flips = (p, a, b, del) => {
    for (let k = 0; k < count[a]; k++) {
      const r = refs[start[a] + k], t = (r / 3) | 0; if (dead[t]) { del[k] = 0; continue; }
      const s = r - t * 3, u = F[t * 3 + ((s + 1) % 3)], v = F[t * 3 + ((s + 2) % 3)];
      if (u === b || v === b) { del[k] = 1; continue; }
      let ax = P[u * 3] - p[0], ay = P[u * 3 + 1] - p[1], az = P[u * 3 + 2] - p[2], bx = P[v * 3] - p[0], by = P[v * 3 + 1] - p[1], bz = P[v * 3 + 2] - p[2]; const la = Math.hypot(ax, ay, az) || 1e-12, lb = Math.hypot(bx, by, bz) || 1e-12; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb;
      if (Math.abs(ax * bx + ay * by + az * bz) > 0.9995) return true;
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z); del[k] = 0;
      if ((x * N[t * 3] + y * N[t * 3 + 1] + z * N[t * 3 + 2]) / l < 0.2) return true;
    }
    return false;
  };
  const del0 = [], del1 = [];
  for (let round = 0; round < 60 && total - gone > target; round++) {
    if (round % 4 === 0) {
      let n = 0; for (let t = 0; t < nt; t++) if (!dead[t]) { F.copyWithin(n * 3, t * 3, t * 3 + 3); N.copyWithin(n * 3, t * 3, t * 3 + 3); E.copyWithin(n * 4, t * 4, t * 4 + 4); G[n++] = G[t]; } nt = n; dead.fill(0);
      used = link();
      if (round === 0) {
        const near = new Map();
        for (let t = 0; t < nt; t++) { const w = normal(t); const a = F[t * 3] * 3, d = -(N[t * 3] * P[a] + N[t * 3 + 1] * P[a + 1] + N[t * 3 + 2] * P[a + 2]); for (let k = 0; k < 3; k++) plane(F[t * 3 + k], N[t * 3], N[t * 3 + 1], N[t * 3 + 2], d, Math.sqrt(w)); }
        // open edges, and edges between two looks, hold on to their line
        for (let v = 0; v < nv; v++) {
          near.clear();
          for (let k = 0; k < count[v]; k++) { const r = refs[start[v] + k], t = (r / 3) | 0; for (let s = 0; s < 3; s++) { const u = F[t * 3 + s]; if (u === v) continue; const e = near.get(u); if (!e) near.set(u, [1, G[t], t]); else { e[0]++; if (e[1] !== G[t]) e[0] = 1e6; } } }
          for (const [u, e] of near) if (e[0] === 1 || e[0] >= 1e6) { if (e[0] === 1) border[v] = border[u] = 1; const t = e[2], ex = P[u * 3] - P[v * 3], ey = P[u * 3 + 1] - P[v * 3 + 1], ez = P[u * 3 + 2] - P[v * 3 + 2]; let x = ey * N[t * 3 + 2] - ez * N[t * 3 + 1], y = ez * N[t * 3] - ex * N[t * 3 + 2], z = ex * N[t * 3 + 1] - ey * N[t * 3]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; plane(v, x, y, z, -(x * P[v * 3] + y * P[v * 3 + 1] + z * P[v * 3 + 2]), l * 6); }
        }
        for (let t = 0; t < nt; t++) errors(t);
      }
    }
    dirty.fill(0);
    const limit = 1e-10 * (round + 3) ** 7;
    for (let t = 0; t < nt; t++) {
      if (dead[t] || dirty[t] || E[t * 4 + 3] > limit) continue;
      for (let j = 0; j < 3; j++) {
        if (E[t * 4 + j] > limit) continue;
        const a = F[t * 3 + j], b = F[t * 3 + ((j + 1) % 3)]; if (border[a] !== border[b]) continue;
        edge(a, b); const p = [out[0], out[1], out[2]]; del0.length = count[a]; del1.length = count[b];
        if (flips(p, a, b, del0) || flips(p, b, a, del1)) continue;
        P[a * 3] = p[0]; P[a * 3 + 1] = p[1]; P[a * 3 + 2] = p[2]; for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
        const at = used; let n = 0;
        if (used + count[a] + count[b] > refs.length) { const big = new Int32Array(refs.length * 2 + 64); big.set(refs); refs = big; }
        for (const [v, del] of [[a, del0], [b, del1]]) for (let k = 0; k < count[v]; k++) { const r = refs[start[v] + k], w = (r / 3) | 0; if (dead[w]) continue; if (del[k]) { dead[w] = 1; gone++; continue; } F[r] = a; dirty[w] = 1; refs[at + n++] = r; }
        for (let k = 0; k < n; k++) { const w = (refs[at + k] / 3) | 0; normal(w); errors(w); }
        used += n; start[a] = at; count[a] = n; break;
      }
      if (total - gone <= target) break;
    }
  }
  const o = [], g = []; for (let t = 0; t < nt; t++) if (!dead[t]) { for (let k = 0; k < 3; k++) { const v = F[t * 3 + k] * 3; o.push(P[v], P[v + 1], P[v + 2]); } g.push(G[t]); }
  return { pos: new Float32Array(o), tag: g };
}
