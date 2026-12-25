// White and yellow paint on the asphalt: lines and crossings on the streets, places in the yards and car parks.
import * as THREE from 'three/webgpu';
import { town, isCarRoad, isStreet, inPlay, along, lineDist, segDist, rng, type P2 } from './map';
import { T, noiseTexture } from './util';
import { WEAR } from './wear';
import { parkingRows } from './yard';

const WHITE = 0, YELLOW = 1;
/** A car park of the map as a corner, the way along its row and the way in from its edge. */
const LOTS: { from: P2; to: P2; inwards: P2 }[] = (() => {
  const side = (a: P2, b: P2, c: P2) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n: P2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], k = Math.sign((c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]); return { from: a, to: b, inwards: [n[0] * k, n[1] * k] as P2 }; };
  // along the railway side of the street, and both long sides of the one between 2А and the sports field
  return [side([-338.92, -207.1], [-232.2, -326.26], [-222.8, -317.9]), side([-140.11, 4.91], [-167.64, -20.05], [-152, -37.2]), side([-152.05, -37.23], [-124.53, -12.28], [-140, 4.9])];
})();

const rowOf = ({ from: a, to: b }: (typeof LOTS)[number]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor((L - 0.6) / 2.6); return { dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L, n, w: (L - 0.6) / n }; };
/** Middles of the places by the sports field, nose outwards. */
export const lotBays = () => LOTS.slice(1).flatMap((l) => {
  const { dx, dz, n, w } = rowOf(l);
  return Array.from({ length: n }, (_, i) => ({ x: l.from[0] + dx * (0.3 + w * (i + 0.5)) + l.inwards[0] * 2.8, z: l.from[1] + dz * (0.3 + w * (i + 0.5)) + l.inwards[1] * 2.8, yaw: Math.atan2(l.inwards[0], l.inwards[1]) }))
    .filter((p) => !town.roads.some((q) => q.kind === 'service' && lineDist(p.x, p.z, q.pts) < 5));
});

export function buildMarkings(scene: THREE.Scene, asphalt: (x: number, z: number) => boolean, level: (x: number, z: number) => number) {
  const pos: number[] = [], look: number[] = [], r = rng(97);
  /** A painted stroke from a to b; `worn` 0..1 is how much of it traffic has taken off. Long ones are cut to follow the land. */
  const stroke = (a: P2, b: P2, wide: number, colour = WHITE, worn = 0.5) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) return;
    const nx = (-(b[1] - a[1]) / L) * wide / 2, nz = ((b[0] - a[0]) / L) * wide / 2, n = Math.ceil(L / 2);
    const at = (t: number, k: number) => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; pos.push(x + nx * k, level(x, z) + 0.016, z + nz * k); look.push(colour, worn); };
    for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n; at(p, -1); at(p, 1); at(q, 1); at(p, -1); at(q, 1); at(q, -1); }
  };
  /** Only the parts of a line that lie on the road. */
  const onRoad = (a: P2, b: P2, wide: number, colour = WHITE, worn = 0.5) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.2)), at = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    let from = -1;
    for (let i = 0; i <= n + 1; i++) {
      const ok = i <= n && asphalt(...at(i / n));
      if (ok && from < 0) from = i;
      if (!ok && from >= 0) { if (i - 1 - from > 3) stroke(at(from / n), at((i - 1) / n), wide, colour, worn); from = -1; }
    }
  };

  // ---- streets
  const streets = town.roads.filter((s) => isStreet(s) && s.width >= 7 && s.pts.some((p) => inPlay(...p, 120)));
  const zebras: P2[] = [];
  for (const f of town.roads) {
    if (isCarRoad(f) || f.tunnel) continue;
    for (let i = 0; i + 1 < f.pts.length; i++) for (const s of streets) if (s.width >= 9) for (let j = 0; j + 1 < s.pts.length; j++) {
      const [ax, az] = f.pts[i], [bx, bz] = f.pts[i + 1], [cx, cz] = s.pts[j], [dx, dz] = s.pts[j + 1];
      const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx, L = Math.hypot(sx, sz), R = Math.hypot(rx, rz);
      if (Math.abs(den) < 0.5 * L * R) continue;
      const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = ax + rx * t, z = az + rz * t;
      if (zebras.some((q) => Math.hypot(q[0] - x, q[1] - z) < 12)) continue;
      zebras.push([x, z]);
      const ux = sx / L, uz = sz / L;
      for (let o = -s.width / 2 + 0.6; o < s.width / 2 - 0.3; o += 1) stroke([x - uz * o - ux * 1.8, z + ux * o - uz * 1.8], [x - uz * o + ux * 1.8, z + ux * o + uz * 1.8], 0.48, WHITE, 0.36 + r() * 0.16);
    }
  }
  const drives = town.roads.filter((q) => q.kind === 'service' && !q.tunnel);
  for (const s of streets) {
    const others = streets.filter((q) => q !== s && q.name !== s.name), STEP = 0.5;
    // other streets that meet this one, and the mouths of the yards
    const crossings = others.flatMap((q) => q.pts.filter((p) => lineDist(p[0], p[1], s.pts) < 2)), mouths = drives.flatMap((q) => [q.pts[0], q.pts[q.pts.length - 1]].filter((p) => lineDist(p[0], p[1], s.pts) < 3));
    const near = (list: P2[], x: number, z: number) => list.reduce((d, p) => Math.min(d, Math.hypot(p[0] - x, p[1] - z)), 1e9);
    let from: P2 | null = null, last: P2 = [0, 0], dist = 0;
    const flush = () => { if (from) stroke(from, last, 0.12, WHITE, 0.42); from = null; };
    along(s.pts, STEP, 0, (x, z, dx, dz) => {
      dist += STEP;
      const zebra = near(zebras, x, z), cross = near(crossings, x, z);
      let on = inPlay(x, z, 150) && zebra > 3.2 && cross > 8;
      if (on) {
        const d = Math.min(zebra, cross);
        if (near(mouths, x, z) < 6) on = dist % 2 < 1;                    // short dashes: turning is allowed here
        else if (d > 24) on = d < 48 && s.width >= 9 ? dist % 4 < 3 : dist % 8 < 2; // a warning before the solid line, then plain dashes
      }
      // a bend starts a new piece, so the line follows the street
      if (on && from && Math.abs((x - from[0]) * dz - (z - from[1]) * dx) > 0.02) { const joint = last; flush(); from = joint; }
      if (on) { from ??= [x, z]; last = [x, z]; } else flush();
    });
    flush();
  }
  // the yellow zigzag of a bus stop, along the kerb on its side of the street
  for (const [x, z] of town.stops) {
    if (!inPlay(x, z, 40)) continue;
    let best = 12, hit: { x: number; z: number; dx: number; dz: number; k: number; w: number } | undefined;
    for (const s of streets) for (let i = 0; i + 1 < s.pts.length; i++) {
      const a = s.pts[i], b = s.pts[i + 1], d = segDist(x, z, a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d >= best) continue;
      const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, t = (x - a[0]) * dx + (z - a[1]) * dz;
      best = d; hit = { x: a[0] + dx * t, z: a[1] + dz * t, dx, dz, k: Math.sign((z - a[1]) * dx - (x - a[0]) * dz) || 1, w: s.width };
    }
    if (!hit) continue;
    const { x: X, z: Z, dx, dz, k, w } = hit, at = (u: number, o: number): P2 => [X + dx * u - dz * o * k, Z + dz * u + dx * o * k], near = w / 2 - 0.35, far = near - 1.1;
    for (let u = -10, i = 0; u < 10; u += 1, i++) if (!zebras.some((q) => Math.hypot(q[0] - X, q[1] - Z) < 25 && Math.abs((q[0] - X) * dx + (q[1] - Z) * dz - u - 0.5) < 3.4)) onRoad(at(u, i % 2 ? far : near), at(u + 1, i % 2 ? near : far), 0.11, YELLOW, 0.35);
  }

  // ---- places in the yards: a line between every two cars
  for (const { line, worn } of parkingRows()) onRoad(line[0], line[1], 0.1, WHITE, worn);
  for (const lot of LOTS) {
    const { from: a, inwards: n } = lot, { dx, dz, n: count, w } = rowOf(lot);
    for (let i = 0; i <= count; i++) {
      const x = a[0] + dx * (0.3 + w * i), z = a[1] + dz * (0.3 + w * i), p = (o: number): P2 => [x + n[0] * o, z + n[1] * o];
      if (inPlay(x, z, 25) && !drives.some((q) => Math.min(...[1, 3, 5].map((o) => lineDist(...p(o), q.pts))) < 2.2)) onRoad(p(0.25), p(5.2), 0.1, WHITE, 0.55);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('look', new THREE.Float32BufferAttribute(look, 2));
  const { attribute, texture, vec3, mix, smoothstep, positionWorld } = T, l = attribute('look', 'vec2'), w = positionWorld.xz;
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
  mat.colorNode = mix(vec3(0.6, 0.6, 0.58), vec3(0.62, 0.4, 0.04), l.x).mul(texture(noiseTexture(), w.mul(0.4)).r.mul(0.4).add(0.68));
  // the asphalt shows through where the paint has come off, in crumbs and in whole stretches
  const crumbs = texture(noiseTexture(), w.mul(1.7)).g.mul(0.62).add(texture(noiseTexture(), w.mul(0.11)).b.mul(0.38)), edge = l.y.mul(0.62).oneMinus();
  mat.opacityNode = mix(T.float(0.95), smoothstep(edge.add(0.12), edge.sub(0.1), crumbs).mul(0.88).add(0.04), WEAR);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.userData.ground = true; mesh.renderOrder = -0.5; // over the repairs, under the glass of the cars
  scene.add(mesh);
}
