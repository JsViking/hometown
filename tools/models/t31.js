// Turns the X-Trail of the first generation into the second one (T31): a new nose with its lamps, grille and bumper,
// red tail lamps with a clear band, a spoiler, and roof rails with lamps in their front ends.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const V = THREE.Vector3, GAP = [0x0b0b0c, 0.8, 0], BLACK = [0x141517, 0.55, 0], CHROME = [0xc6cbcf, 0.16, 0.9], CLEAR = [0xe4e9f0, 0.1, 0.85], AMBER = [0xd0620e, 0.15, 0], RED = [0xb00c12, 0.12, 0], SATIN = [0x9ba1a5, 0.35, 0.6], RAIL = [0x8b9094, 0.32, 0.7], MESH = [0x2c2f32, 0.5, 0.2];
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mirror = (p) => p.map(([x, y]) => [-x, y]).reverse();
const round = (p, r, n = 5) => p.flatMap((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], cut = (q) => { const d = Math.hypot(q[0] - b[0], q[1] - b[1]), t = Math.min(0.45, r / d); return [b[0] + (q[0] - b[0]) * t, b[1] + (q[1] - b[1]) * t]; }, s = cut(a), e = cut(c); return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return [u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]; }); });
const disc = (x, y, r, n = 36) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * 2 * Math.PI), y + r * Math.sin((i / n) * 2 * Math.PI)]);
const inside = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const edge = (x, y, p) => { let d = 9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[j], [c, e] = p[i], l = (c - a) ** 2 + (e - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / l)) : 0; d = Math.min(d, Math.hypot(x - a - t * (c - a), y - b - t * (e - b))); } return d; };

/** `faces` as pack.js gathers them; `part` is the name in the file. Returns the new list. */
export function toT31(faces, strip) {
  const extra = [], MAT = { color: new THREE.Color(1, 1, 1), roughness: 0.4, metalness: 0 };
  const push = (role, pos, crease = 0.6) => { if (!pos.length) return; const g = toCreasedNormals(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)), crease); extra.push({ name: 't31', part: 't31', role, mat: MAT, pos: Float32Array.from(pos), nor: g.attributes.normal.array.slice() }); };
  const solid = (role, g, crease) => push(role, (g.index ? g.toNonIndexed() : g).attributes.position.array, crease);
  // longer overhangs: 4.63 m from end to end
  for (const f of faces) for (let i = 2; i < f.pos.length; i += 3) { const z = f.pos[i]; f.pos[i] = z + 0.05 * smooth(1.7, 2.15, z) - 0.07 * smooth(-1.6, -2.1, z); }

  // ---- the skin of the nose, as distances from an upright axis behind it
  const Z0 = 0.9, TH = (42.5 * Math.PI) / 180, NT = 171, Y0 = 0.3, Y1 = 1.035, NY = 76, G = new Float64Array(NT * NY), good = new Uint8Array(NT * NY), angle = (i) => -TH + (2 * TH * i) / (NT - 1), high = (j) => Y0 + ((Y1 - Y0) * j) / (NY - 1);
  const OVER = /^Object_(448|544|424|427|430|433|439|442|34|37|40|172|181)$/;
  for (const f of faces) {
    if (OVER.test(f.part)) continue;
    for (let t = 0; t < f.pos.length; t += 9) {
      const p = f.pos.subarray(t, t + 9); if (Math.max(p[2], p[5], p[8]) < 1.7) continue;
      // each corner as angle, height; the plane gives the distance
      const a = [0, 1, 2].map((k) => Math.atan2(p[k * 3], p[k * 3 + 2] - Z0)), y = [p[1], p[4], p[7]], i0 = Math.max(0, Math.floor(((Math.min(...a) + TH) / (2 * TH)) * (NT - 1))), i1 = Math.min(NT - 1, Math.ceil(((Math.max(...a) + TH) / (2 * TH)) * (NT - 1))), j0 = Math.max(0, Math.floor(((Math.min(...y) - Y0) / (Y1 - Y0)) * (NY - 1))), j1 = Math.min(NY - 1, Math.ceil(((Math.max(...y) - Y0) / (Y1 - Y0)) * (NY - 1)));
      const A = new V(p[0], p[1], p[2]), e1 = new V(p[3], p[4], p[5]).sub(A), e2 = new V(p[6], p[7], p[8]).sub(A);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = new V(Math.sin(angle(i)), 0, Math.cos(angle(i))), o = new V(0, high(j), Z0), h = d.clone().cross(e2), det = e1.dot(h); if (Math.abs(det) < 1e-12) continue; const s = o.sub(A), u = s.dot(h) / det; if (u < -1e-6 || u > 1 + 1e-6) continue; const q = s.clone().cross(e1), v = d.dot(q) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue; const r = e2.dot(q) / det; if (r > G[i * NY + j]) G[i * NY + j] = r; }
    }
  }
  const old = Float64Array.from(G);
  for (let i = 0; i < NT; i++) { let top = 0; for (let j = 0; j < NY; j++) top = Math.max(top, G[i * NY + j]); for (let j = 0; j < NY; j++) good[i * NY + j] = G[i * NY + j] > top - 0.13 - Math.max(0, high(j) - 0.88) * 1.3 ? 1 : 0; for (let j = 0; j < NY; j++) if (!good[i * NY + j]) G[i * NY + j] = top - 0.04; }
  const soft = (n, all) => { for (let q = 0; q < n; q++) { const S = Float64Array.from(G); for (let i = 1; i < NT - 1; i++) for (let j = 0; j < NY; j++) if (all || !good[i * NY + j]) G[i * NY + j] = (S[(i - 1) * NY + j] + S[(i + 1) * NY + j] + S[i * NY + Math.max(0, j - 1)] + S[i * NY + Math.min(NY - 1, j + 1)]) / 4; } };
  soft(900, false); soft(10, true);
  // a more upright nose under a higher bonnet
  for (let i = 0; i < NT; i++) { const k = 1 - smooth(0.42, 0.68, Math.abs(angle(i))), at = Math.round(((0.77 - Y0) / (Y1 - Y0)) * (NY - 1)), r0 = G[i * NY + at]; for (let j = at; j < NY; j++) { const y = high(j) - 0.77, r = r0 - 0.012 * smooth(0, 0.05, y) - 0.1 * y - 1.1 * Math.max(0, y - 0.19) ** 1.35; G[i * NY + j] += Math.max(0, r - G[i * NY + j]) * k; } }
  soft(4, true);
  const read = (a, y) => { const i = Math.max(0, Math.min(NT - 1.001, ((a + TH) / (2 * TH)) * (NT - 1))), j = Math.max(0, Math.min(NY - 1.001, ((y - Y0) / (Y1 - Y0)) * (NY - 1))), I = i | 0, J = j | 0, u = i - I, v = j - J; return (G[I * NY + J] * (1 - u) + G[(I + 1) * NY + J] * u) * (1 - v) + (G[I * NY + J + 1] * (1 - u) + G[(I + 1) * NY + J + 1] * u) * v; };
  // the way round the nose from the middle, metres, against the angle
  const N = 400, way = [0]; for (let i = 1; i <= N; i++) { const a = (TH * i) / N, b = (TH * (i - 1)) / N, r = read(a, 0.9), q = read(b, 0.9); way.push(way[i - 1] + Math.hypot(r * Math.sin(a) - q * Math.sin(b), r * Math.cos(a) - q * Math.cos(b))); }
  const turn = (u) => { const s = Math.abs(u); let i = 1; while (i < N && way[i] < s) i++; return Math.sign(u) * (TH / N) * (i - 1 + Math.min(1, (s - way[i - 1]) / (way[i] - way[i - 1]))); }, END = way[N];
  const raw = (u, y) => { const a = turn(u), r = read(a, y); return new V(r * Math.sin(a), y, Z0 + r * Math.cos(a)); };
  const normal = (u, y) => { const e = 0.008, a = raw(u + e, y).sub(raw(u - e, y)), b = raw(u, Math.min(Y1, y + e)).sub(raw(u, Math.max(Y0, y - e))); return a.cross(b).normalize(); };
  const spot = (u, y, lift = 0) => { const p = raw(u, y); return lift ? p.addScaledVector(normal(u, y), lift) : p; };

  /** The part of the skin inside an outline, lifted or sunk by `lift` (a number or a function of the place). */
  const patch = (role, p, lift, step = 0.012, crease) => {
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), out = [], h = typeof lift === 'function' ? lift : () => lift;
    for (let x = Math.min(...xs); x < Math.max(...xs); x += step) for (let y = Math.min(...ys); y < Math.max(...ys); y += step) {
      let c = p; for (const [k, s, v] of [[0, 1, x], [0, -1, x + step], [1, 1, y], [1, -1, y + step]]) { const o = []; c.forEach((a, i) => { const b = c[(i + 1) % c.length], da = (a[k] - v) * s, db = (b[k] - v) * s; if (da >= 0) o.push(a); if (da * db < 0) o.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)]); }); c = o; if (c.length < 3) break; }
      if (c.length < 3) continue; const q = c.map(([a, b]) => spot(a, b, h(a, b)).toArray()); for (let i = 1; i + 1 < q.length; i++) out.push(...q[0], ...q[i], ...q[i + 1]);
    }
    push(role, out, crease);
  };
  /** A raised strip along a line. */
  const strip2 = (role, p, w, lift, closed = true) => {
    const n = p.length, row = p.map((b, i) => { const a = closed ? p[(i + n - 1) % n] : p[Math.max(0, i - 1)], c = closed ? p[(i + 1) % n] : p[Math.min(n - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l; return [[-w / 2, 0], [-w * 0.3, lift], [w * 0.3, lift], [w / 2, 0]].map(([o, h]) => spot(b[0] + nx * o, b[1] + ny * o, h + 0.0012).toArray()); }), out = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = row[i], b = row[(i + 1) % n]; for (let k = 0; k < 3; k++) out.push(...a[k], ...b[k], ...b[k + 1], ...a[k], ...b[k + 1], ...a[k + 1]); }
    push(role, out);
  };
  const dense = (p, s = 0.02) => p.slice(0, -1).flatMap((a, i) => { const b = p[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / s); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }).concat([p.at(-1)]);
  const ring = (p) => dense([...p, p[0]], 0.02).slice(0, -1), ways = [(p) => p, mirror];
  /** A reflector with its bulb, looking forward and a little out, its rim `deep` behind the skin. */
  const bowl = (u, y, r, deep, out = 0.25) => {
    const at = spot(u, y, -deep), q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(Math.sign(u) * out, 0, 1).normalize()), put = (role, g, crease) => solid(role, g.applyQuaternion(q).translate(...at), crease);
    put(CHROME, new THREE.LatheGeometry([[0, -r * 0.62], [r * 0.35, -r * 0.56], [r * 0.66, -r * 0.4], [r * 0.88, -r * 0.18], [r, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 40), 1); put(CHROME, new THREE.TorusGeometry(r * 1.02, r * 0.07, 8, 44).rotateX(Math.PI / 2), 1); put(CLEAR, new THREE.SphereGeometry(r * 0.36, 20, 14).translate(0, -r * 0.2, 0), 1);
  };

  // ---- outlines, metres round the nose and up
  const LAMP = round([[0.475, 0.835], [0.6, 0.808], [0.78, 0.8], [0.93, 0.822], [0.985, 0.92], [0.985, 1.0], [0.88, 1.022], [0.72, 1.018], [0.57, 0.985], [0.485, 0.935]], 0.02), FOG = disc(0.69, 0.545, 0.07), SIDE = round([[0.2, 0.862], [0.418, 0.862], [0.445, 0.985], [0.268, 0.985]], 0.012), MID = round([[-0.105, 0.862], [0.105, 0.862], [0.172, 0.985], [-0.172, 0.985]], 0.012), LOW = round([[-0.52, 0.425], [0.52, 0.425], [0.46, 0.56], [-0.46, 0.56]], 0.03);
  const HOLES = [...ways.flatMap((w) => [w(LAMP), w(FOG), w(SIDE)]), MID, LOW], out = [];
  const cell = (x, y, s, h) => { const m = HOLES.filter((p) => { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return x + s > Math.min(...xs) && x < Math.max(...xs) && y + h > Math.min(...ys) && y < Math.max(...ys); }); if (m.length && s > 0.002) { const c = m.map((p) => [inside(x + s / 2, y + h / 2, p), edge(x + s / 2, y + h / 2, p)]); if (c.some(([i, d]) => i && d > s * 0.8)) return; if (c.some(([, d]) => d <= s * 0.8)) { for (const a of [0, 1]) for (const b of [0, 1]) cell(x + (a * s) / 2, y + (b * h) / 2, s / 2, h / 2); return; } } else if (m.some((p) => inside(x + s / 2, y + h / 2, p))) return; const [a, b, c, d] = [[x, y], [x + s, y], [x + s, y + h], [x, y + h]].map(([p, q]) => raw(p, q).toArray()); out.push(...a, ...b, ...c, ...a, ...c, ...d); };
  { const nx = 128, ny = 46, s = (2 * END) / nx, h = (Y1 - Y0) / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cell(-END + i * s, Y0 + j * h, s, h); }
  push('paint', out, 1.2);

  // the bonnet rises from the old one to the new edge of the nose
  const tall = (list) => (x, z) => { let y = 0; for (const f of list) for (let t = 0; t < f.pos.length; t += 9) { const p = f.pos, ax = p[t], az = p[t + 2], bx = p[t + 3], bz = p[t + 5], cx = p[t + 6], cz = p[t + 8], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) continue; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; y = Math.max(y, u * p[t + 1] + v * p[t + 4] + (1 - u - v) * p[t + 7]); } return y; };
  const painted = faces.filter((f) => (f.role === 'paint' && !/^Object_(304|307)$/.test(f.part)) || /^Object_(592|595)$/.test(f.part)), lid = tall(painted), B = 1.38, rows = [];
  const NB = 88;
  for (let i = 0; i <= NB; i++) {
    const u = -END + (2 * END * i) / NB, F = raw(u, Y1), x0 = F.x * 0.96, b = lid(x0, B), slope = (lid(x0, B + 0.04) - lid(x0, B - 0.04)) / 0.08, L = F.z - B, w = 1 - smooth(0.6, 0.78, Math.abs(u)), dive = i === 0 || i === NB ? 0.006 : 0, row = [];
    for (let k = 0; k <= 24; k++) { const t = k / 24, z = B + L * t, x = x0 + (F.x - x0) * t, h = (2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * L * slope + (3 * t * t - 2 * t ** 3) * Y1 + (t ** 3 - t * t) * L * -0.42, was = Math.max(lid(x, z), lid(x + 0.012, z), lid(x - 0.012, z), lid(x, z + 0.015)) || h, lift = 0.0008 + 0.0035 * Math.min(1, t * 6) - dive; row.push([x, k === 24 ? Y1 : was + Math.max(lift, (h - was) * Math.max(w, smooth(0.6, 1, t))), z]); }
    rows.push(row);
  }
  // iron out the old gaps beside the bonnet
  for (let q = 0; q < 10; q++) { const Y = rows.map((w) => w.map((p) => p[1])); for (let i = 1; i < NB; i++) for (let k = 1; k < 24; k++) rows[i][k][1] = q < 9 ? Y[i][k] + ((Y[i - 1][k] + Y[i + 1][k] + Y[i][k - 1] + Y[i][k + 1]) * 0.15 - Y[i][k] * 0.6) * (Math.abs(i / NB - 0.5) > 0.3 ? 1 : Math.min(1, Math.max(0, k - 2) / 5)) : Math.max(Y[i][k], lid(rows[i][k][0], rows[i][k][2]) + 0.001); }
  { const g = []; for (let i = 0; i < NB; i++) for (let k = 0; k < 24; k++) { const a = rows[i][k], b = rows[i][k + 1], c = rows[i + 1][k + 1], d = rows[i + 1][k]; g.push(...a, ...b, ...c, ...a, ...c, ...d); } push('paint', g, 1.2); }

  // ---- lamps
  for (const w of ways) {
    const L = w(LAMP), s = w === mirror ? -1 : 1, sunk = (d, r) => (p) => (x, y) => -d * Math.min(1, edge(x, y, p) / r);
    patch('cover', L, 0.004, 0.02, 1); patch([0x767e84, 0.28, 0.6], L, sunk(0.08, 0.03)(L), 0.006, 0.5); strip2(GAP, ring(L), 0.009, 0.004);
    bowl(s * 0.765, 0.915, 0.076, 0.03); bowl(s * 0.59, 0.9, 0.058, 0.03);
    patch(AMBER, w(round([[0.875, 0.935], [0.955, 0.93], [0.96, 0.98], [0.88, 0.995]], 0.012)), -0.035, 0.015);
    // fog lamps in black corners
    const C = w(round([[0.555, 0.43], [0.86, 0.43], [0.9, 0.52], [0.84, 0.64], [0.62, 0.64], [0.53, 0.54]], 0.03)), F = w(FOG); strip2(BLACK, ring(C), 0.02, 0.007); strip2(CHROME, ring(F), 0.012, 0.006);
    patch(BLACK, F, sunk(0.06, 0.012)(F), 0.01); patch('cover', F, 0.002, 0.02, 1); bowl(s * 0.69, 0.545, 0.05, 0.016, 0.1);
    // grille: black mesh behind two bright slats
    const S = w(SIDE); patch(GAP, S, sunk(0.04, 0.01)(S), 0.012); strip2(CHROME, ring(S), 0.013, 0.007); for (const y of [0.893, 0.924, 0.955]) { const a = 0.2 + (y - 0.862) * 0.553 + 0.008, b = 0.418 + (y - 0.862) * 0.22 - 0.006; strip2(SATIN, dense([[s * a, y], [s * b, y]]), 0.011, 0.004, false); }
    // the two broad bright bars of the V
    patch(CHROME, w(round([[0.118, 0.85], [0.186, 0.85], [0.258, 0.997], [0.184, 0.997]], 0.012)), 0.013, 0.012, 0.9); strip2(CHROME, ring(w(round([[0.118, 0.85], [0.186, 0.85], [0.258, 0.997], [0.184, 0.997]], 0.012))), 0.02, 0.012);
    strip2(GAP, dense(w([[0.48, 0.79], [0.75, 0.782], [1.0, 0.8], [END - 0.005, 0.82]])), 0.006, 0.0008, false);
  }
  patch(GAP, MID, (x, y) => -0.04 * Math.min(1, edge(x, y, MID) / 0.01), 0.012); for (const y of [0.875, 0.972]) strip2(SATIN, dense([[-0.105 - (y - 0.862) * 0.545, y], [0.105 + (y - 0.862) * 0.545, y]]), 0.01, 0.004, false);
  // badge: a ring and a bar
  { const at = spot(0, 0.924, 0.012), put = (g, r) => solid(r, g.translate(...at), 1); put(new THREE.TorusGeometry(0.05, 0.0085, 10, 48), CHROME); put(new THREE.BoxGeometry(0.15, 0.027, 0.012).translate(0, 0, 0.004), CHROME); put(new THREE.CylinderGeometry(0.047, 0.047, 0.006, 40).rotateX(Math.PI / 2).translate(0, 0, -0.006), [0x1a1c1e, 0.4, 0.2]); }
  // lower intake with its mesh, the black lip and the plate under it
  patch(GAP, LOW, (x, y) => -0.05 * Math.min(1, edge(x, y, LOW) / 0.012), 0.016); strip2(BLACK, ring(LOW), 0.018, 0.006);
  for (let y = 0.445; y < 0.55; y += 0.021) { const e = 0.51 - (y - 0.425) * 0.444; strip2(MESH, dense([[-e, y], [e, y]], 0.04), 0.006, 0.002, false); } for (let x = -0.45; x < 0.46; x += 0.05) strip2(MESH, dense([[x, 0.43], [x, 0.555]]), 0.005, 0.0015, false);
  patch(BLACK, round([[-END + 0.02, Y0], [END - 0.02, Y0], [END - 0.02, 0.395], [-END + 0.02, 0.395]], 0.02), 0.012, 0.02); patch(SATIN, round([[-0.34, 0.31], [0.34, 0.31], [0.42, 0.385], [-0.42, 0.385]], 0.02), 0.02, 0.02);
  strip2(GAP, dense([[-0.76, 1.024], [0.76, 1.024]]), 0.006, 0.0006, false);

  // ---- what is left of the old car
  let kept = faces.filter((f) => !strip.test(f.part)).map((f) => {
    if (f.role === 'pane' || f.role === 'tinted' || /^Object_(172|181)$/.test(f.part)) return f;
    // cut exactly along the border of the new skin, and leave out what lies inside it
    const pos = [], nor = [], tan = Math.tan(TH), add = (q) => { for (let i = 1; i + 1 < q.length; i++) for (const v of [q[0], q[i], q[i + 1]]) { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); } };
    const cut = (q, d) => { const o = []; q.forEach((u, i) => { const v = q[(i + 1) % q.length], a = d(u), b = d(v); if (a >= 0) o.push(u); if (a * b < 0) o.push(u.map((c, k) => c + ((v[k] - c) * a) / (a - b))); }); return o; };
    for (let t = 0; t < f.pos.length; t += 9) {
      let q = [0, 3, 6].map((k) => [...f.pos.subarray(t + k, t + k + 3), ...f.nor.subarray(t + k, t + k + 3)]); if (Math.max(q[0][2], q[1][2], q[2][2]) < 1.72) { add(q); continue; }
      for (const d of [(p) => p[0] - tan * (p[2] - Z0), (p) => -p[0] - tan * (p[2] - Z0), (p) => p[1] - Y1, (p) => Y0 - p[1]]) { const out = cut(q, d); if (out.length > 2) add(out); q = cut(q, (p) => -d(p)); if (q.length < 3) break; }
      if (q.length < 3) continue; const [x, y, z] = [0, 1, 2].map((c) => q.reduce((n, p) => n + p[c], 0) / q.length), at = Math.atan2(x, z - Z0), r = Math.hypot(x, z - Z0), was = old[Math.round(((at + TH) / (2 * TH)) * (NT - 1)) * NY + Math.max(0, Math.min(NY - 1, Math.round(((y - Y0) / (Y1 - Y0)) * (NY - 1))))];
      if (z < 1.7 || r < Math.min(read(at, y), was + 0.01) - 0.14) add(q);
    }
    return { ...f, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: undefined, col: undefined };
  }).filter((f) => f.pos.length);
  // tail lamps: red from top to bottom but for one clear band
  kept = kept.flatMap((f) => {
    if (!/^Object_(334|337)$/.test(f.part)) return [f]; const parts = [[], [], []];
    for (let t = 0; t < f.pos.length; t += 9) { let p = [0, 3, 6].map((k) => [f.pos[t + k], f.pos[t + k + 1], f.pos[t + k + 2]]); const slice = (q, v, s) => { const o = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length], da = (a[1] - v) * s, db = (b[1] - v) * s; if (da >= 0) o.push(a); if (da * db < 0) o.push(a.map((c, k) => c + ((b[k] - c) * da) / (da - db))); }); return o; }; [[slice(p, 1.17, -1), 0], [slice(slice(p, 1.17, 1), 1.265, -1), 1], [slice(p, 1.265, 1), 2]].forEach(([q, k]) => { for (let i = 1; i + 1 < q.length; i++) parts[k].push(...q[0], ...q[i], ...q[i + 1]); }); }
    push(RED, parts[0]); push([0xdfe3e6, 0.16, 0.8], parts[1]); push(RED, parts[2]); return [];
  });

  // ---- roof: rails with two lamps in the front end of each, and a spoiler with the third stop lamp
  const roof = tall(kept.filter((f) => f.role === 'paint' && f.pos.some((v, i) => i % 3 === 1 && v > 1.5)));
  for (const s of [1, -1]) {
    const X = 0.565, tops = Array.from({ length: 41 }, (_, i) => { const z = 0.2 - i * 0.05; return Math.max(...[-0.02, 0, 0.02].flatMap((a) => [-0.02, 0, 0.02].map((b) => roof(s * X + a, z + b)))); }), base = (z) => { const i = Math.max(1, Math.min(38, Math.round((0.2 - z) / 0.05))); let n = 0, h = 0; for (let k = -2; k <= 2; k++) { const v = tops[Math.max(0, Math.min(40, i + k))]; if (v > 1.5) { const q = Math.exp(-((z - 0.2 + (i + k) * 0.05) ** 2) / 0.004); n += q; h += q * v; } } return n ? h / n : 1.6; }, rings = [], K = 28, z0 = 0.13, z1 = -1.71, M = 64;
    for (let i = 0; i <= M; i++) {
      const t = i / M, z = z0 + (z1 - z0) * t, d = z0 - z, pod = 1 - smooth(0.16, 0.5, d), tail = smooth(0.0, 0.16, z - z1), w = 0.024 + 0.052 * pod, h = (0.02 + 0.021 * pod) * (0.25 + 0.75 * tail), up = base(z) + (0.052 - 0.014 * pod) * tail + 0.002 - 0.012 * (1 - smooth(0, 0.05, d));
      rings.push(Array.from({ length: K }, (_, k) => { const a = (k / K) * 2 * Math.PI, c = Math.cos(a), e = Math.sin(a), sq = (v) => Math.sign(v) * Math.abs(v) ** 0.7; return [s * (X - 0.012 * pod) + sq(c) * w, up + sq(e) * h, z - (e > 0 ? 0.03 : 0) * (1 - smooth(0, 0.05, d)) * e]; }));
    }
    const g = []; for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) { const a = rings[i][k], b = rings[i][(k + 1) % K], c = rings[i + 1][(k + 1) % K], e = rings[i + 1][k]; g.push(...a, ...e, ...c, ...a, ...c, ...b); } push(RAIL, g, 1);
    // a dark channel in the roof under the rail, and its feet
    { const row = (z) => [-0.045, 0.045].map((o) => [s * X + o, base(z) + 0.011, z]), c = []; for (let i = 0; i < 40; i++) { const [a, b] = row(-0.1 - i * 0.039), [d, e] = row(-0.1 - (i + 1) * 0.039); c.push(...a, ...b, ...e, ...a, ...e, ...d); } for (const o of [-0.012, 0.012]) for (let i = 0; i < 40; i++) { const a = -0.1 - i * 0.039, b = a - 0.039, p = [s * X + o, base(a), a], q = [s * X + o, base(b), b], u = [p[0], p[1] + 0.05, a], v = [q[0], q[1] + 0.05, b]; if (o * s > 0 === s > 0) c.push(...p, ...q, ...v, ...p, ...v, ...u); else c.push(...p, ...v, ...q, ...p, ...u, ...v); } push(BLACK, c, 1.2); }
    for (const z of [-0.62, -1.14, -1.56]) solid(BLACK, new THREE.BoxGeometry(0.036, 0.06, 0.13).translate(s * X, base(z) + 0.02, z));
    solid(BLACK, new THREE.BoxGeometry(0.12, 0.05, 0.3).translate(s * (X - 0.012), base(-0.05) + 0.012, -0.06));
    // the lit end: dark face, two reflectors, a clear cover
    const front = rings[0], mid = [0, 1, 2].map((k) => front.reduce((n, p) => n + p[k], 0) / K), cap = (role, k, dz) => { const o = []; for (let i = 0; i < K; i++) { const a = front[i], b = front[(i + 1) % K], q = (p) => [mid[0] + (p[0] - mid[0]) * k, mid[1] + (p[1] - mid[1]) * k, p[2] + dz]; o.push(mid[0], mid[1], mid[2] + dz, ...q(a), ...q(b)); } push(role, o); };
    cap([0x1b1d1f, 0.4, 0.2], 1, -0.004); cap('cover', 0.97, 0.017);
    for (const o of [-0.036, 0.036]) { const at = [mid[0] + o, mid[1], mid[2] + 0.004], put = (r, q) => solid(r, q.rotateX(Math.PI / 2).translate(...at), 1); put(CHROME, new THREE.TorusGeometry(0.029, 0.0035, 8, 32).rotateX(Math.PI / 2)); put(CHROME, new THREE.CircleGeometry(0.028, 28).rotateX(-Math.PI / 2)); put(CLEAR, new THREE.SphereGeometry(0.017, 16, 12)); }
  }
  { const zs = -1.93, y = Math.max(roof(0, -1.8), 1.6); const sh = new THREE.Shape(round([[-0.1, -0.012], [0.14, -0.004], [0.14, 0.03], [0.02, 0.034], [-0.1, 0.022]], 0.01, 3).map((p) => new THREE.Vector2(...p))); solid('paint', new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false, steps: 12 }).rotateY(-Math.PI / 2).translate(0.55, y - 0.022, zs).applyMatrix4(new THREE.Matrix4())); solid(RED, new THREE.BoxGeometry(0.28, 0.014, 0.01).translate(0, y - 0.017, zs - 0.099)); }
  const plate = spot(0, 0.67, 0.016);
  return { faces: [...kept, ...extra], info: { front: plate.toArray().map((v) => +v.toFixed(3)), nose: [0.35, 0.6, 0.8, 0.9, 1.0].map((y) => +raw(0, y).z.toFixed(3)), end: +END.toFixed(3), side: raw(END, 0.9).toArray().map((v) => +v.toFixed(3)), roof: [0, -0.8, -1.7].map((z) => +roof(0.565, z).toFixed(3)), added: extra.reduce((n, f) => n + f.pos.length / 9, 0) } };
}
