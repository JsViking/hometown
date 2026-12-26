// Turns downloaded cars (models/*.glb) into what src/ownmodels.ts loads: metres, nose along +z, wheels apart, our materials, three levels of detail.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS, LOOKS } from './list.js';
import { simplify } from './simplify.js';
import { scan } from './scan.js';
import { toT31 } from './t31.js';

const GLASS = { pane: 0x1c2528, tinted: 0x050607, cover: 0xe8eef0 }, V = THREE.Vector3;
const pixels = new Map();
/** Pixels of a picture, for reading single points of it. */
const read = (t) => { let p = pixels.get(t); if (!p) { const c = new OffscreenCanvas(t.image.width, t.image.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0); pixels.set(t, (p = { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height })); } return p; };
const at = (t, u, v) => { const m = t.matrix.elements, x = u * m[0] + v * m[3] + m[6], y = u * m[1] + v * m[4] + m[7], p = read(t), i = Math.min(p.w - 1, ((x - Math.floor(x)) * p.w) | 0), j = Math.min(p.h - 1, ((y - Math.floor(y)) * p.h) | 0), k = (j * p.w + i) * 4; return [p.d[k] / 255, p.d[k + 1] / 255, p.d[k + 2] / 255, p.d[k + 3] / 255]; };
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Colours of corners as three plain numbers each. */
const tint = (a) => { const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) o.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); return o; };
/** All triangles of a file, standing on the ground, as separate corners with the look of each face. */
async function gather(id) {
  const car = CARS[id], g = (await new GLTFLoader().loadAsync('/models/' + car.file + '.glb')).scene, faces = []; g.updateMatrixWorld(true);
  const box = new THREE.Box3(), list = [];
  g.traverse((m) => {
    if (!m.isMesh) return;
    const name = m.material.name, role = car.roles[name] ?? car.rule?.(name); if (role === 'skip' || car.drop?.test(m.name) || car.inner?.test(m.name)) return; // inner: a hidden panel that pokes through the outer one
    m.geometry.computeBoundingBox(); const b = new THREE.Box3().setFromObject(m, true), s = b.getSize(new V()); if (Math.max(s.x, s.y, s.z) < 1e-6) return;
    list.push([m, role, name]); box.union(b);
  });
  const turn = new THREE.Matrix4().makeRotationY(car.yaw), size = box.getSize(new V()), long = Math.abs(Math.sin(car.yaw)) > 0.5 ? size.x : size.z, k = car.length / long, mid = box.getCenter(new V());
  const fix = turn.clone().multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z));
  for (const [m, role, name] of list) {
    const G = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); if (!G.attributes.normal) G.computeVertexNormals();
    if (m.isSkinnedMesh) { const v = new V(), idx = m.geometry.index; for (let i = 0; i < G.attributes.position.count; i++) { m.getVertexPosition(idx ? idx.getX(i) : i, v); G.attributes.position.setXYZ(i, v.x, v.y, v.z); } G.deleteAttribute('normal'); G.setAttribute('normal', toCreasedNormals(new THREE.BufferGeometry().setAttribute('position', G.attributes.position), 0.6).attributes.normal); }
    G.applyMatrix4(fix.clone().multiply(m.matrixWorld));
    faces.push({ part: m.name, name, role, mat: m.material, pos: G.attributes.position.array.slice(), nor: G.attributes.normal.array.slice(), uv: (G.attributes[['uv', 'uv1', 'uv2', 'uv3'][(m.material.map ?? m.material.roughnessMap)?.channel ?? 0]] ?? G.attributes.uv)?.array.slice(), col: m.material.vertexColors && G.attributes.color ? tint(G.attributes.color) : undefined, flip: m.matrixWorld.determinant() < 0 });
    // a part of the driver's place goes to the other side
    if (car.across?.test(m.name)) { const f = faces.at(-1); for (let i = 0; i < f.pos.length; i += 3) { f.pos[i] *= -1; f.nor[i] *= -1; } f.flip = !f.flip; }
  }
  for (const f of faces) if (f.flip) for (const [a, n] of [[f.pos, 3], [f.nor, 3], [f.uv, 2], [f.col, 3]]) if (a) for (let i = 0; i < a.length; i += n * 3) for (let c = 0; c < n; c++) { const q = a[i + n + c]; a[i + n + c] = a[i + 2 * n + c]; a[i + 2 * n + c] = q; }
  return { car, faces };
}
/** Colour and finish of every face. */
function colours(f, car, z = 0) {
  const n = f.pos.length / 9, out = new Float32Array(n * 5), m = f.mat, c = m.color, plain = Array.isArray(f.role) ? f.role : null, col = new THREE.Color();
  if (plain) col.setHex(plain[0]);
  for (let i = 0; i < n; i++) {
    if (plain) { out.set([col.r, col.g, col.b, plain[1], plain[2]], i * 5); continue; }
    let r = c.r, g = c.g, b = c.b, ro = m.roughness, me = m.metalness;
    if (f.uv && (m.map || m.roughnessMap)) {
      const U = f.uv, k = i * 6, pts = [[0, 1], [2, 3], [4, 5]].map(([a, e]) => [U[k + a], U[k + e]]); pts.push([(U[k] + U[k + 2] + U[k + 4]) / 3, (U[k + 1] + U[k + 3] + U[k + 5]) / 3]);
      if (m.map) { let s = [0, 0, 0]; for (const [u, v] of pts) at(m.map, u, v).forEach((q, j) => { if (j < 3) s[j] += lin(q) / 4; }); r *= s[0]; g *= s[1]; b *= s[2]; }
      if (m.roughnessMap) { const p = at(m.roughnessMap, ...pts[3]); ro *= p[1]; me *= p[2]; }
    }
    if (f.col) { const q = f.col, k = i * 9; r *= (q[k] + q[k + 3] + q[k + 6]) / 3; g *= (q[k + 1] + q[k + 4] + q[k + 7]) / 3; b *= (q[k + 2] + q[k + 5] + q[k + 8]) / 3; }
    out.set([r, g, b, Math.max(0.04, ro), me], i * 5);
  }
  return out;
}
/** Splits faces by a test on their middle. */
const split = (f, test) => { const a = [], b = []; for (let i = 0; i < f.pos.length / 9; i++) (test(i) ? a : b).push(i); const take = (l) => { const o = { ...f, pos: new Float32Array(l.length * 9), nor: new Float32Array(l.length * 9), uv: f.uv && new Float32Array(l.length * 6), col: f.col && new Float32Array(l.length * 9), look: f.look && new Float32Array(l.length * 5) }; l.forEach((i, j) => { o.pos.set(f.pos.subarray(i * 9, i * 9 + 9), j * 9); o.nor.set(f.nor.subarray(i * 9, i * 9 + 9), j * 9); if (f.uv) o.uv.set(f.uv.subarray(i * 6, i * 6 + 6), j * 6); if (f.col) o.col.set(f.col.subarray(i * 9, i * 9 + 9), j * 9); if (f.look) o.look.set(f.look.subarray(i * 5, i * 5 + 5), j * 5); }); return o; }; return [take(a), take(b)]; };
const mean = (f, i, c) => (f.pos[i * 9 + c] + f.pos[i * 9 + 3 + c] + f.pos[i * 9 + 6 + c]) / 3;

/** For every face: does the piece it belongs to reach the ground? */
function grounded(f) {
  const n = f.pos.length / 3, keys = new Map(), of = new Int32Array(n), up = [], low = [];
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(f.pos[i * 3 + c] * 2e4)).join(); let j = keys.get(k); if (j === undefined) { keys.set(k, (j = up.length)); up.push(j); low.push(f.pos[i * 3 + 1]); } of[i] = j; }
  const root = (j) => { while (up[j] !== j) j = up[j] = up[up[j]]; return j; };
  for (let i = 0; i < n; i += 3) for (const q of [of[i + 1], of[i + 2]]) { const a = root(of[i]), b = root(q); if (a !== b) { up[b] = a; low[a] = Math.min(low[a], low[b]); } }
  return Array.from({ length: n / 3 }, (_, i) => low[root(of[i * 3])] < 0.03);
}
/** Paint with dirty normals of its own: they are worked out anew from the shape, large faces count more, edges sharper than `limit` stay; faces lying twice in one place go. */
function smooth(faces, limit) {
  const list = faces.filter((f) => f.role === 'paint'), keys = new Map(), seen = new Set(), at = [], all = [], cos = Math.cos(limit); let twice = 0;
  const spot = (p, i) => { const k = Math.round(p[i] * 5e3) + ',' + Math.round(p[i + 1] * 5e3) + ',' + Math.round(p[i + 2] * 5e3); let j = keys.get(k); if (j === undefined) { keys.set(k, (j = at.length)); at.push([]); } return j; };
  for (const [n, f] of faces.entries()) {
    if (!list.includes(f)) continue;
    const [once] = split(f, (i) => { const s = [0, 3, 6].map((c) => spot(f.pos, i * 9 + c)), k = [...s].sort((a, b) => a - b).join(); if (seen.has(k) || s[0] === s[1] || s[1] === s[2] || s[0] === s[2]) { twice++; return false; } seen.add(k); return true; });
    faces[n] = once;
    for (let i = 0; i < once.pos.length; i += 9) {
      const p = once.pos, a = new V(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]), b = new V(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]), area = a.cross(b), size = area.length(), q = { n: area.divideScalar(size || 1), size };
      const s = [0, 3, 6].map((c) => spot(p, i + c)); s.forEach((j) => at[j].push(q)); all.push([once, i, q, s]);
    }
  }
  const sum = new V();
  for (const [f, i, q, s] of all) s.forEach((j, c) => { sum.set(0, 0, 0); for (const o of at[j]) if (o.n.dot(q.n) > cos) sum.addScaledVector(o.n, o.size); sum.normalize(); f.nor.set([sum.x, sum.y, sum.z], i + c * 3); });
  return twice;
}
/** Turns the hard edges of a pressed panel into soft bends: normals of its upper side are averaged over a small neighbourhood. */
function soften(faces, { part, radius }) {
  for (const f of faces) {
    if (!part.test(f.part)) continue;
    const p = f.pos, cells = new Map(), key = (x, z) => Math.floor(x / radius) + ',' + Math.floor(z / radius), up = [], old = f.nor.slice(), n = new V();
    for (let i = 0; i < p.length; i += 9) {
      const a = new V(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]).cross(new V(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2])), size = a.length(); if (size < 1e-10 || a.y / size < 0.8) continue;
      up.push(i); // samples spread over the face, each with its share of the area
      const m = Math.min(12, Math.ceil(Math.sqrt(size) / (radius * 0.3)));
      for (let u = 0; u < m; u++) for (let v = 0; v < m - u; v++) { const s = (u + 1 / 3) / m, t = (v + 1 / 3) / m, r = 1 - s - t, at = [0, 1, 2].map((c) => p[i + c] * r + p[i + 3 + c] * s + p[i + 6 + c] * t), k = key(at[0], at[2]); (cells.get(k) ?? cells.set(k, []).get(k)).push([at, a, 1 / (m * (m + 1) / 2)]); }
    }
    for (const i of up) for (let c = 0; c < 9; c += 3) {
      const x = p[i + c], y = p[i + c + 1], z = p[i + c + 2]; n.set(0, 0, 0);
      for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) for (const [at, a, w] of cells.get(key(x + dx * radius, z + dz * radius)) ?? []) { const d = Math.hypot(at[0] - x, at[1] - y, at[2] - z) / radius; if (d < 1) n.addScaledVector(a, w * (1 - d * d) ** 2); }
      if (n.lengthSq() > 0) { n.normalize(); f.nor.set([n.x, n.y, n.z], i + c); } else f.nor.set(old.subarray(i + c, i + c + 3), i + c);
    }
  }
}

export async function pack(id) {
  const t0 = performance.now(); let { car, faces } = await gather(id);
  // roles that depend on the place
  faces = faces.flatMap((f) => { if (typeof f.role !== 'function') return [f]; const [a, b] = split(f, (i) => mean(f, i, 2) > 0); return [{ ...a, role: f.role(1) }, { ...b, role: f.role(-1) }]; }).filter((f) => f.pos.length);
  // tyres that share their black with half of the car: the connected pieces that touch the ground
  if (car.loose) faces = faces.flatMap((f) => { if (f.name !== car.loose) return [f]; const down = grounded(f); const [a, b] = split(f, (i) => down[i]); return [{ ...a, name: 'tyre', role: LOOKS.TYRE }, b].filter((q) => q.pos.length); });
  const twice = car.smooth ? smooth(faces, car.smooth) : 0;
  if (car.soft) soften(faces, car.soft);
  // wheels: a rear one is kept, all four places are cleared
  let changed; if (car.t31) { const r = toT31(faces, car.t31); faces = r.faces; changed = r.info; }
  let hub = car.scan ? car.hub : null; const wheel = [];
  if (car.tyre) {
    const quarter = (sx, sz) => { const b = new THREE.Box3(), v = new V(); for (const f of faces) if (car.tyre?.test(f.name)) for (let i = 0; i < f.pos.length; i += 3) { v.fromArray(f.pos, i); if (v.x * sx > 0 && v.z * sz > 0) b.expandByPoint(v); } return b; };
    const r = quarter(1, -1), f = quarter(1, 1), R = (r.max.y - r.min.y) / 2, cy = (r.max.y + r.min.y) / 2, x0 = r.min.x, x1 = r.max.x, zr = (r.min.z + r.max.z) / 2, zf = (f.min.z + f.max.z) / 2;
    hub = { R, x: (x0 + x1) / 2, zr, zf, cy, width: x1 - x0 };
    const inside = (f, i, z, sx, grow) => { for (let c = 0; c < 3; c++) { const x = f.pos[i * 9 + c * 3] * sx, y = f.pos[i * 9 + c * 3 + 1] - cy, d = f.pos[i * 9 + c * 3 + 2] - z; if (x < x0 - 0.01 - grow || x > x1 + 0.05 + grow || Math.hypot(y, d) > R * (1.004 + grow)) return false; } return true; };
    faces = faces.flatMap((f) => { const [w, rest] = split(f, (i) => inside(f, i, zr, 1, 0)); if (w.pos.length) wheel.push(w); const [, b] = split(rest, (i) => car.tyre?.test(f.name) || inside(rest, i, zr, -1, 0) || inside(rest, i, zf, 1, 0.04) || inside(rest, i, zf, -1, 0.04)); return b.pos.length ? [b] : []; });
    for (const w of wheel) for (let i = 0; i < w.pos.length; i += 3) { w.pos[i] = (w.pos[i] - hub.x) / R; w.pos[i + 1] = (w.pos[i + 1] - cy) / R; w.pos[i + 2] = (w.pos[i + 2] - zr) / R; }
  }
  if (car.rim) {
    // one loose rim lies under the car: it goes on all four wheels, with a tyre around it
    const { R, x, zr, zf, cy } = car.rim, b = new THREE.Box3(), v = new V(); hub = { R, x, zr, zf, cy, width: 0.225 };
    const i = faces.findIndex((f) => { b.makeEmpty(); for (let k = 0; k < f.pos.length; k += 3) b.expandByPoint(v.fromArray(f.pos, k)); return b.min.y < 0.02 && b.max.y < 0.5; }), [rim] = faces.splice(i, 1), mid = b.getCenter(new V());
    for (let k = 0; k < rim.pos.length; k += 3) { rim.pos[k] = (rim.pos[k] - mid.x) / R; rim.pos[k + 1] = (rim.pos[k + 1] - mid.y) / R; rim.pos[k + 2] = (rim.pos[k + 2] - mid.z) / R; }
    const r = (b.max.y - b.min.y) / 2 / R, w = 0.1125 / R, half = [[r - 0.03, w * 0.72], [r + 0.02, w * 0.84], [r + (1 - r) * 0.5, w], [0.965, w * 0.93], [0.992, w * 0.8], [1, w * 0.6], [0.985, w * 0.33], [0.985, w * 0.28], [1, w * 0.26], [1, 0]], line = [...half, ...half.slice(0, -1).reverse().map(([a, c]) => [a, -c])].map(([a, c]) => new THREE.Vector2(a, c));
    const t = new THREE.LatheGeometry(line, 72).rotateZ(Math.PI / 2).toNonIndexed(); wheel.push({ ...rim, role: LOOKS.RIM }, { name: 'tyre', role: LOOKS.TYRE, mat: rim.mat, pos: t.attributes.position.array.slice(), nor: t.attributes.normal.array.slice() });
  }
  // ground under the tyres, not under whatever hangs lowest
  const drop = hub && !car.scan ? hub.cy - hub.R : 0; if (drop) for (const f of faces) for (let i = 1; i < f.pos.length; i += 3) f.pos[i] -= drop;

  const parts = [], blobs = [], pictures = []; let off = 0;
  const save = (geo, kind, lod, extra = {}) => { const g = geo.index ? geo : mergeVertices(geo, 1e-5), a = {}; for (const [n, q] of Object.entries(g.attributes)) { const d = new Float32Array(q.array); a[n] = [off, d.length, q.itemSize]; blobs.push(d); off += d.byteLength; } const d = new Uint32Array(g.index.array); parts.push({ kind, lod, attrs: a, index: [off, d.length], ...extra }); blobs.push(d); off += d.byteLength; return d.length / 3; };
  const picture = async (t, colour) => { if (!t) return null; const n = pictures.findIndex((p) => p === t); if (n >= 0) return n; const c = new OffscreenCanvas(t.image.width, t.image.height); c.getContext('2d').drawImage(t.image, 0, 0); if (car.plate && t === faces.find((f) => f.role === 'plate')?.mat.map) car.plate(c.getContext('2d'), c.width, c.height); await fetch(`/out/${id}-${pictures.length}.webp`, { method: 'PUT', body: await c.convertToBlob({ type: 'image/webp', quality: 0.93 }) }); pictures.push(t); return pictures.length - 1; };
  const join = (list) => { const n = list.reduce((a, f) => a + f.pos.length, 0), pos = new Float32Array(n), nor = new Float32Array(n), look = new Float32Array((n / 9) * 5); let i = 0; for (const f of list) { pos.set(f.pos, i); nor.set(f.nor, i); look.set(f.look, (i / 9) * 5); i += f.pos.length; } return { pos, nor, look }; };
  const geometry = ({ pos, nor, look }, kind) => {
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (nor) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); else { g = toCreasedNormals(g, 0.75); }
    const n = pos.length / 3; if (kind !== 'body') { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(look.subarray(((i / 3) | 0) * 5, ((i / 3) | 0) * 5 + 3), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (kind === 'trim' || kind === 'wheel') { const c = new Float32Array(n * 2); for (let i = 0; i < n; i++) c.set(look.subarray(((i / 3) | 0) * 5 + 3, ((i / 3) | 0) * 5 + 5), i * 2); g.setAttribute('finish', new THREE.BufferAttribute(c, 2)); }
    return g;
  };
  const less = (s, target) => {
    if (s.pos.length / 9 <= target) return s;
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g = mergeVertices(g, 1e-4);
    const tri = [], tag = [], I = g.index.array; for (let t = 0; t < I.length / 3; t++) { const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]]; if (a === b || b === c || a === c) continue; tri.push(a, b, c); tag.push(t); }
    // faces that look alike share a tag while edges are weighed, so number the looks
    const names = new Map(), first = [], id2 = tag.map((t) => { const k = [0, 1, 2, 3, 4].map((c) => Math.round(s.look[t * 5 + c] * 24)).join(); let n = names.get(k); if (n === undefined) { names.set(k, (n = first.length)); first.push(t); } return n; });
    const r = simplify(g.attributes.position.array, tri, id2, target), look = new Float32Array(r.tag.length * 5); r.tag.forEach((q, i) => look.set(s.look.subarray(first[q] * 5, first[q] * 5 + 5), i * 5)); return { pos: r.pos, look };
  };
  const count = {}, sort = (list, wheelToo) => {
    const g = { body: [], glass: [], trim: [], tex: [] };
    for (const f of list) {
      const r = f.role === 'plate' ? 'tex' : f.role;
      if (typeof r === 'string' && GLASS[r]) { f.look = new Float32Array((f.pos.length / 9) * 5); const c = new THREE.Color(GLASS[r]); for (let i = 0; i < f.look.length; i += 5) f.look.set([c.r, c.g, c.b, 0, 0], i); g.glass.push(f); }
      else { f.look = colours(f, car); (r === 'paint' && !wheelToo ? g.body : r === 'tex' && f.uv && f.mat.map ? g.tex : g.trim).push(f); }
    }
    return g;
  };
  if (car.scan) {
    const map = faces[0].mat.map, { lods, info } = scan(car, faces, (f, u, v) => at(map, u, v).slice(0, 3).map(lin), LOOKS, GLASS.cover);
    lods.forEach((l, lod) => { count['body' + lod] = save(geometry(l.body, 'body'), 'body', lod); if (l.glass) count['glass' + lod] = save(geometry(l.glass, 'glass'), 'glass', lod); count['trim' + lod] = save(geometry(join(l.trim), 'trim'), 'trim', lod); });
    faces = []; count.scan = info;
  }
  const ALL = sort(faces), W = sort(wheel, true);
  const textured = async (list, kind) => { const by = new Map(); for (const f of list) { const k = by.get(f.mat); if (k) k.push(f); else by.set(f.mat, [f]); } for (const [m, fs] of by) { const n = fs.reduce((a, f) => a + f.pos.length, 0) / 3, g = new THREE.BufferGeometry(); for (const [name, key, size] of [['position', 'pos', 3], ['normal', 'nor', 3], ['uv', 'uv', 2], ...(fs.every((f) => f.col) ? [['color', 'col', 3]] : [])]) { const a = new Float32Array(n * size); let i = 0; for (const f of fs) { a.set(f[key], i); i += f[key].length; } g.setAttribute(name, new THREE.BufferAttribute(a, size)); }
      const mt = m.map.matrix, U = g.attributes.uv; m.map.updateMatrix(); { const e = m.map.matrix.elements; for (let i = 0; i < U.count; i++) { const u = U.getX(i), v = U.getY(i); U.setXY(i, u * e[0] + v * e[3] + e[6], u * e[1] + v * e[4] + e[7]); } }
      count[m.name] = save(g, kind, 0, { name: m.name, map: await picture(m.map), normal: await picture(m.normalMap?.channel === m.map.channel ? m.normalMap : null), rough: await picture(m.roughnessMap?.channel === m.map.channel ? m.roughnessMap : null), color: m.color.toArray().map((q) => q * (car.dim?.[m.name] ?? 1)), roughness: m.roughness, metalness: m.metalness, bend: m.normalScale?.x ?? 1, blend: m.transparent }); } };
  await textured(ALL.tex, 'tex'); await textured(W.tex, 'wheeltex');
  const total = (l) => l.reduce((a, f) => a + f.pos.length / 9, 0);
  if (!car.scan) for (const lod of [0, 1, 2]) {
    const all = lod === 2 ? { ...ALL, trim: [...ALL.trim, ...ALL.tex] } : ALL, sum = total(all.body) + total(all.glass) + total(all.trim), max = [car.most ?? 1e9, 90000, 11000][lod];
    for (const kind of ['body', 'glass', 'trim']) { if (!all[kind].length) continue; const j = join(all[kind]), n = j.pos.length / 9, want = max >= sum ? n : Math.max(Math.min(n, kind === 'body' ? max * 0.35 : 300), (max * n) / sum); count[kind + lod] = save(geometry(less(j, want), kind), kind, lod); await new Promise((r) => setTimeout(r)); }
    if (wheel.length) { const l = lod === 2 ? [...W.trim, ...W.tex, ...W.body, ...W.glass] : [...W.trim, ...W.body]; if (l.length) { const j = join(l); count['wheel' + lod] = save(geometry(less(j, [40000, 9000, 500][lod]), 'wheel'), 'wheel', lod); } }
  }
  const bin = new Uint8Array(off); let o = 0; for (const b of blobs) { bin.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), o); o += b.byteLength; }
  await fetch(`/out/${id}.bin`, { method: 'PUT', body: bin }); await fetch(`/out/${id}.json`, { method: 'PUT', body: JSON.stringify({ hub, parts, pictures: pictures.length, length: car.t31 ? 4.63 : car.length }) });
  pixels.clear();
  return JSON.stringify({ id, changed, twice, s: ((performance.now() - t0) / 1000).toFixed(1), hub: hub && Object.fromEntries(Object.entries(hub).map(([k, v]) => [k, +v.toFixed(3)])), mb: (off / 1e6).toFixed(1), count });
}
window.pack = pack; window.CARS = CARS; window.gather = gather; window.THREE = THREE; window.ready = 1;
