// A car that comes as one closed skin with a picture on it: finds its parts by colour, with smooth outlines, takes the wheels off and gives the lamps some depth.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { simplify } from './simplify.js';

const PAINT = 0, DARK = 1, WINDOW = 2, LAMP = 3, TAIL = 4, CHROME = 5, KINDS = 6;

/** `at` reads a point of the picture as red, green, blue 0..1 (linear). Returns, for three levels of detail, the triangles of body, glass and trim. */
export function scan(car, faces, at, looks, glass) {
  const { fit, hub, raw } = car, [fx, fy] = fit, corners = faces.reduce((n, f) => n + f.pos.length / 3, 0);
  // corners that share a place become one vertex
  const size = 2 ** Math.ceil(Math.log2(corners / 2)), table = new Int32Array(size).fill(-1), P = new Float32Array(corners), C = new Float32Array(corners), M = new Float32Array(corners), hits = new Uint16Array(corners / 3), I = new Uint32Array(corners);
  let nv = 0, w = 0;
  for (const f of faces) for (let i = 0; i < f.pos.length / 3; i++) {
    const x = f.pos[i * 3], y = f.pos[i * 3 + 1], z = f.pos[i * 3 + 2], a = Math.round(x * 2e4), b = Math.round(y * 2e4), c = Math.round(z * 2e4);
    let s = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0; s = (s ^ (s >>> 15)) & (size - 1);
    let v; for (;;) { v = table[s]; if (v < 0) { v = table[s] = nv++; P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; break; } if (Math.round(P[v * 3] * 2e4) === a && Math.round(P[v * 3 + 1] * 2e4) === b && Math.round(P[v * 3 + 2] * 2e4) === c) break; s = (s + 1) & (size - 1); }
    const q = at(f, f.uv[i * 2], f.uv[i * 2 + 1]); hits[v]++; for (let k = 0; k < 3; k++) { C[v * 3 + k] += q[k]; M[v * 3 + k] += f.nor[i * 3 + k]; } I[w++] = v;
  }
  // true proportions, the middle of the wheels at the height of ours
  const drop = raw.cy * fy - hub.R; for (let v = 0; v < nv; v++) { P[v * 3] *= fx; P[v * 3 + 1] = P[v * 3 + 1] * fy - drop; }
  const round = (y, z, h) => Math.hypot((y - hub.R) / fy, z - h);
  // the wheels go, with whatever is left of the tyres near the ground
  const wheel = (v) => { const x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2]; if (x < raw.inner) return false; const r = Math.min(round(y, z, hub.zr), round(y, z, hub.zf)); return r < raw.R * 1.03 || (y < 0.24 && r < raw.R * 1.22); };
  const gone = new Uint8Array(nv); for (let v = 0; v < nv; v++) gone[v] = wheel(v) ? 1 : 0;
  let T = []; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; if (a !== b && b !== c && a !== c && !(gone[a] || gone[b] || gone[c])) T.push(a, b, c); }

  // what each vertex is, by colour and place
  let kind = new Uint8Array(nv);
  for (let v = 0; v < nv; v++) {
    const [r, g, b] = [0, 1, 2].map((k) => C[v * 3 + k] / hits[v]), x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    let k = hi > 0.12 && (hi - lo) / hi > 0.35 && r > b ? (z > 0 ? LAMP : TAIL) : hi > 0.28 ? PAINT : y > 0.9 && y < 1.6 && hi < 0.1 ? WINDOW : DARK;
    for (const h of [hub.zr, hub.zf]) { const d = round(y, z, h), n = Math.hypot(M[v * 3], M[v * 3 + 1], M[v * 3 + 2]) || 1; if (d < raw.R * 1.45 && Math.abs(x) < 0.9 && (M[v * 3 + 1] * (y - hub.R) + M[v * 3 + 2] * (z - h)) / d / n < 0.3) k = DARK; if (d < raw.R * 1.2 && y > 0.25) k = DARK; }
    if (z > 1.75 && y < 0.47 && k === PAINT) k = DARK; // the bumper is black from there down
    if (z > 1.9 && Math.abs(x) < 0.25 && y > car.badge - 0.072 && y < car.badge + 0.09) k = DARK;
    if (z > 1.9 && (x / 0.092) ** 2 + ((y - car.badge) / 0.05) ** 2 < 1) k = CHROME;
    kind[v] = k;
  }
  // outlines are evened out: every vertex takes the average of its neighbours a few times over
  // across a crease next to nothing passes, so the outlines settle on the edges of the bodywork
  let W = new Float32Array(nv * KINDS); const pass = new Float32Array(T.length);
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e] * 3, b = T[t + ((e + 1) % 3)] * 3, d = (M[a] * M[b] + M[a + 1] * M[b + 1] + M[a + 2] * M[b + 2]) / (Math.hypot(M[a], M[a + 1], M[a + 2]) * Math.hypot(M[b], M[b + 1], M[b + 2]) || 1); pass[t + e] = P[a + 2] > 1.4 && P[a + 1] > 0.72 ? 1 : Math.max(0.03, Math.min(1, (d - 0.86) / 0.12)); }
  const held = new Uint8Array(nv);
  const soften = (times) => {
    W.fill(0); for (let v = 0; v < nv; v++) W[v * KINDS + kind[v]] = 1;
    for (let n = 0; n < times; n++) {
      const S = W.slice(), cnt = new Float32Array(nv).fill(1);
      for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + ((e + 1) % 3)], p = pass[t + e]; for (let k = 0; k < KINDS; k++) { S[a * KINDS + k] += p * W[b * KINDS + k]; S[b * KINDS + k] += p * W[a * KINDS + k]; } cnt[a] += p; cnt[b] += p; }
      for (let v = 0; v < nv; v++) for (let k = 0; k < KINDS; k++) S[v * KINDS + k] = held[v] ? W[v * KINDS + k] : S[v * KINDS + k] / cnt[v];
      W = S;
    }
    for (let v = 0; v < nv; v++) { let best = 0; for (let k = 1; k < KINDS; k++) if (W[v * KINDS + k] > W[v * KINDS + best]) best = k; kind[v] = best; }
  };
  const grille = (v) => P[v * 3 + 2] > 1.9 && Math.abs(P[v * 3]) < 0.24 && P[v * 3 + 1] > car.badge - 0.07 && P[v * 3 + 1] < car.badge + 0.085;
  for (let v = 0; v < nv; v++) held[v] = kind[v] === CHROME || grille(v) ? 1 : 0;
  soften(6);
  // small islands: light ones on black are chrome, the rest join whatever is around them
  {
    const up = new Int32Array(nv); for (let v = 0; v < nv; v++) up[v] = v; const root = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
    for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + ((e + 1) % 3)]; if (kind[a] === kind[b]) up[root(a)] = root(b); }
    const count = new Map(), around = new Map(); for (let v = 0; v < nv; v++) { const r = root(v); count.set(r, (count.get(r) ?? 0) + 1); }
    for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = root(T[t + e]), b = root(T[t + ((e + 1) % 3)]); if (a === b) continue; for (const [p, q] of [[a, b], [b, a]]) if (count.get(p) < 900) { const m = around.get(p) ?? new Array(KINDS).fill(0); m[kind[q]]++; around.set(p, m); } }
    const turn = new Map(); for (const [r, m] of around) { const k = m.indexOf(Math.max(...m)), mid = Math.abs(P[r * 3]) < 0.15; turn.set(r, count.get(r) > 40 && ((kind[r] === PAINT && k === DARK) || (kind[r] === DARK && k === PAINT && mid && P[r * 3 + 1] > 0.8)) ? CHROME : kind[r] === CHROME || (kind[r] === TAIL && count.get(r) > 60) ? kind[r] : k); }
    const was = kind.slice(); for (let v = 0; v < nv; v++) { const k = turn.get(root(v)); if (k !== undefined) was[v] = k; } kind = was;
    for (let v = 0; v < nv; v++) held[v] = kind[v] === CHROME || grille(v) || (kind[v] === TAIL && count.get(root(v)) < 900) ? 1 : 0;
  }
  soften(45);

  // triangles across an outline are cut along it
  const pos = Array.from(P.subarray(0, nv * 3)), tri = [], tag = [], cuts = new Map(), add = (a, b, c, k) => { tri.push(a, b, c); tag.push(k); };
  const cut = (a, b) => {
    if (a > b) [a, b] = [b, a]; const key = a * 4194304 + b; let v = cuts.get(key); if (v !== undefined) return v;
    const ka = kind[a], kb = kind[b], d0 = W[a * KINDS + ka] - W[a * KINDS + kb], d1 = W[b * KINDS + kb] - W[b * KINDS + ka], s = Math.min(0.97, Math.max(0.03, d0 / (d0 + d1 || 1)));
    v = pos.length / 3; for (let k = 0; k < 3; k++) pos.push(P[a * 3 + k] + (P[b * 3 + k] - P[a * 3 + k]) * s); cuts.set(key, v); return v;
  };
  for (let t = 0; t < T.length; t += 3) {
    const q = [T[t], T[t + 1], T[t + 2]], k = q.map((v) => kind[v]);
    if (k[0] === k[1] && k[1] === k[2]) { add(...q, k[0]); continue; }
    const odd = [0, 1, 2].find((i) => k[(i + 1) % 3] === k[(i + 2) % 3]);
    if (odd === undefined) { const m = [0, 1, 2].map((i) => cut(q[i], q[(i + 1) % 3])), c = pos.length / 3; for (let j = 0; j < 3; j++) pos.push((P[q[0] * 3 + j] + P[q[1] * 3 + j] + P[q[2] * 3 + j]) / 3); for (let i = 0; i < 3; i++) { add(q[i], m[i], c, k[i]); add(q[i], c, m[(i + 2) % 3], k[i]); } continue; }
    const a = q[odd], b = q[(odd + 1) % 3], c = q[(odd + 2) % 3], ab = cut(a, b), ac = cut(a, c); add(a, ab, ac, k[odd]); add(ab, b, c, k[(odd + 1) % 3]); add(ab, c, ac, k[(odd + 1) % 3]);
  }

  // behind the clear cover of a headlamp a bowl, as deep as the distance to its rim allows, with two bulbs
  const far = new Float32Array(pos.length / 3).fill(-1), next = new Map(), lampTri = []; const rim = new Set();
  tag.forEach((k, t) => { const q = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]; if (k === LAMP) { lampTri.push(...q); for (let e = 0; e < 3; e++) for (const [a, b] of [[q[e], q[(e + 1) % 3]], [q[(e + 1) % 3], q[e]]]) (next.get(a) ?? next.set(a, []).get(a)).push(b); } });
  tag.forEach((k, t) => { if (k !== LAMP) for (let e = 0; e < 3; e++) if (next.has(tri[t * 3 + e])) rim.add(tri[t * 3 + e]); });
  let front = [...rim]; for (const v of front) far[v] = 0;
  while (front.length) { const more = new Set(); for (const v of front) for (const u of next.get(v)) { const d = far[v] + Math.hypot(pos[v * 3] - pos[u * 3], pos[v * 3 + 1] - pos[u * 3 + 1], pos[v * 3 + 2] - pos[u * 3 + 2]); if (far[u] < 0 || d < far[u] - 1e-6) { far[u] = d; more.add(u); } } front = [...more]; }
  const bowl = [], sunk = (v) => { const s = Math.sign(pos[v * 3]), d = 0.075 * Math.min(1, Math.max(0, far[v]) / 0.04); return [pos[v * 3] - s * 0.3 * d, pos[v * 3 + 1] - 0.12 * d, pos[v * 3 + 2] - 0.93 * d]; };
  for (const v of lampTri) bowl.push(...sunk(v));
  const bulbs = []; for (const s of [1, -1]) { const deep = [...next.keys()].filter((v) => pos[v * 3] * s > 0 && far[v] > 0.045).sort((a, b) => Math.abs(pos[a * 3]) - Math.abs(pos[b * 3])); if (deep.length < 50) continue; for (const q of [0.3, 0.68]) { const part = deep.slice((deep.length * (q - 0.06)) | 0, (deep.length * (q + 0.06)) | 0), m = [0, 1, 2].map((k) => part.reduce((n, v) => n + pos[v * 3 + k], 0) / part.length); bulbs.push([m[0] - s * 0.3 * 0.055, m[1] - 0.006, m[2] - 0.93 * 0.055]); } }

  // thin dark lines where doors, bonnet and tailgate open, laid on the side of the finished surface
  const cell = new Map(), key = (s, y, z) => `${s}|${Math.round(y / 0.012)}|${Math.round(z / 0.012)}`;
  for (let v = 0; v < nv; v++) { if (gone[v] || Math.abs(P[v * 3]) < 0.6) continue; const n = Math.hypot(M[v * 3], M[v * 3 + 1], M[v * 3 + 2]) || 1, s = Math.sign(P[v * 3]); if ((M[v * 3] * s) / n < 0.45) continue; const k = key(s, P[v * 3 + 1], P[v * 3 + 2]), o = cell.get(k); if (o === undefined || Math.abs(P[v * 3]) > Math.abs(P[o * 3])) cell.set(k, v); }
  const side = (s, y, z) => { let best, d = 1; for (const a of [-0.012, 0, 0.012]) for (const b of [-0.012, 0, 0.012]) { const v = cell.get(key(s, y + a, z + b)); if (v === undefined) continue; const e = Math.hypot(P[v * 3 + 1] - y, P[v * 3 + 2] - z); if (e < d) { d = e; best = v; } } if (best === undefined) return null; const n = [0, 1, 2].map((k) => M[best * 3 + k]); return P[best * 3] - (n[1] * (y - P[best * 3 + 1]) + n[2] * (z - P[best * 3 + 2])) / n[0] + s * 0.0022; };
  const lines = [];
  for (const s of [1, -1]) for (const path of car.seams ?? []) {
    const c = new THREE.CatmullRomCurve3(path.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal'), n = Math.ceil(c.getLength() / 0.015), rows = [];
    for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), d = c.getTangentAt(i / n), e = 0.0028; rows.push([1, -1].map((q) => { const y = p.y + d.z * e * q, z = p.z - d.y * e * q, x = side(s, y, z); return x === null ? null : [x, y, z]; })); }
    for (let i = 0; i < n; i++) { const [a, b] = rows[i], [d, e] = rows[i + 1]; if (a && b && d && e && Math.abs(a[0] - d[0]) < 0.02) lines.push(...a, ...b, ...e, ...a, ...e, ...d); }
  }
  // the dark back of every wheel arch
  const wells = []; for (const s of [1, -1]) for (const h of [hub.zr, hub.zf]) { const R = raw.R * 1.06, N = 40, pt = (i, r, x) => [s * x, hub.R + r * fy * Math.sin((i / N) * 2 * Math.PI), h + r * Math.cos((i / N) * 2 * Math.PI)]; for (let i = 0; i < N; i++) { if (pt(i, R, 0)[1] < 0.2) continue; wells.push(...pt(i, 0, raw.inner), ...pt(i, R, raw.inner), ...pt(i + 1, R, raw.inner), ...pt(i, R, raw.inner), ...pt(i, R, raw.inner + 0.3), ...pt(i + 1, R, raw.inner + 0.3), ...pt(i, R, raw.inner), ...pt(i + 1, R, raw.inner + 0.3), ...pt(i + 1, R, raw.inner)); } }

  const colour = new THREE.Color(), look = (n, [hex, ro, me]) => { colour.setHex(hex); const o = new Float32Array(n * 5); for (let i = 0; i < o.length; i += 5) o.set([colour.r, colour.g, colour.b, ro, me], i); return o; };
  const shade = (p) => toCreasedNormals(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p), 3)), 0.7).attributes.normal.array;
  const LOOK = { [DARK]: [0x17181a, 0.6, 0], [WINDOW]: looks.SHINE, [TAIL]: looks.RED, [CHROME]: [0xc6cbcf, 0.16, 0.9] };
  const bulb = bulbs.flatMap((b) => Array.from(new THREE.SphereGeometry(0.027, 20, 14).toNonIndexed().translate(...b).attributes.position.array));
  const weld = (p) => { const m = new Map(), out = [], idx = []; for (let i = 0; i < p.length; i += 3) { const k = `${p[i].toFixed(5)},${p[i + 1].toFixed(5)},${p[i + 2].toFixed(5)}`; let v = m.get(k); if (v === undefined) { m.set(k, (v = out.length / 3)); out.push(p[i], p[i + 1], p[i + 2]); } idx.push(v); } return [out, idx]; };
  const info = { vertices: nv, triangles: tag.length, lamp: lampTri.length / 3, bulbs: bulbs.length, seams: lines.length / 9, kinds: [0, 1, 2, 3, 4, 5].map((k) => tag.filter((q) => q === k).length) };
  const lods = car.targets.map((target, lod) => {
    // all parts together, so that their edges stay joined
    const r = simplify(pos, tri, tag, target), nor = shade(r.pos), part = (ks) => { const l = []; r.tag.forEach((k, i) => { if (ks.includes(k)) l.push(i); }); const o = { pos: new Float32Array(l.length * 9), nor: new Float32Array(l.length * 9) }; l.forEach((i, j) => { o.pos.set(r.pos.subarray(i * 9, i * 9 + 9), j * 9); o.nor.set(nor.subarray(i * 9, i * 9 + 9), j * 9); }); return o; };
    const plain = (p, l) => ({ pos: Float32Array.from(p), nor: shade(p), look: look(p.length / 9, l) }), done = (o, l) => ({ ...o, look: look(o.pos.length / 9, l) });
    const trim = [DARK, WINDOW, TAIL, CHROME].map((k) => done(part([k]), LOOK[k])); let cover = part([LAMP]);
    trim.push(plain(wells, [0x0c0d0e, 0.9, 0]));
    if (lod < 2) { const [bp, bi] = weld(bowl), b = simplify(bp, bi, new Array(bi.length / 3).fill(0), lod ? 1500 : 5000); trim.push(plain(b.pos, [0xb9bfc4, 0.22, 0.75]), plain(bulb, looks.CLEAR), plain(lines, [0x08090a, 0.8, 0])); }
    else { trim.push(done(cover, [0xaab6c2, 0.1, 0.3])); cover = { pos: new Float32Array(0), nor: new Float32Array(0) }; }
    return { body: done(part([PAINT]), [0xffffff, 0.4, 0]), glass: cover.pos.length ? done(cover, [glass, 0, 0]) : null, trim: trim.filter((o) => o.pos.length) };
  });
  return { lods, info };
}
