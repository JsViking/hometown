import * as THREE from 'three/webgpu';
import { town, inside, inPlay, inCore, along, isCarRoad, isStreet, lineDist, segDist, centroid, type P2 } from './map';
import { box, cyl, merge, paint, painted, instanced, place, sign } from './util';
import type { Collision } from './collision';
import { YARD, buildYard } from './yard';
import { moving } from './life';
import { CAR, HORSE, equipment, goal, hoop, sandbox, seesaw, slideTower, springer, swings, workout, yardBench } from './play';
import { buildPlaces } from './places';
import { buildMagnit } from './magnit';
import { buildCorner } from './corner';
import { buildFrontShops } from './frontshops';
import { buildHouse7 } from './house7';
import { buildSchool } from './school';
import { buildGarden } from './garden';
import { buildStreet, type Post } from './street';

const PANEL = 2.5;

function panelGeo(style: string, yellow: boolean) {
  const g: THREE.BufferGeometry[] = [], c = style === 'school' ? (yellow ? 0xd9a21c : 0x1f5a40) : style === 'bars' ? 0x2c2f31 : 0x1f9440;
  if (style === 'concrete') return merge([box(PANEL, 2.3, 0.14, 0, 1.15, 0, 0xa8a69f), box(PANEL * 0.8, 1.5, 0.2, 0, 1.2, 0, 0x9b9992)]);
  if (style === 'sheet') return merge([box(PANEL, 1.95, 0.03, 0, 1.05, 0, 0x0f6f42), ...Array.from({ length: 10 }, (_, i) => box(0.06, 1.95, 0.05, -PANEL / 2 + (PANEL * (i + 0.5)) / 10, 1.05, 0.02, 0x138350)), box(PANEL, 0.06, 0.08, 0, 2.03, 0, 0x0c5a36), box(0.09, 2.1, 0.09, -PANEL / 2, 1.05, 0, 0x0c5a36)]);
  // the mesh behind the green bars is seen from both sides
  const deep = style === 'solid' ? 0.08 : 0.025;
  g.push(box(0.09, style === 'solid' ? 2.1 : 1.95, 0.09, -PANEL / 2, 0.97, 0, style === 'school' ? 0x1f5a40 : c), box(PANEL, 0.05, deep + 0.015, 0, 1.75, 0, c), box(PANEL, 0.05, deep + 0.015, 0, 0.25, 0, c));
  for (let i = 1; i < 16; i++) g.push(box(0.025, 1.7, deep, -PANEL / 2 + (PANEL * i) / 16, 0.98, 0, c));
  if (style === 'solid') g.push(box(PANEL, 1.6, 0.02, 0, 1.0, 0, 0x1aa08a));
  return merge(g);
}

function fences(scene: THREE.Scene, col: Collision, mat: THREE.Material) {
  const sets = new Map<string, THREE.Matrix4[]>();
  const k = [0, 0];
  for (const b of town.barriers) {
    if (!b.pts.some((p) => inPlay(p[0], p[1], 90))) continue;
    for (let i = 0; i + 1 < b.pts.length; i++) {
      const [ax, az] = b.pts[i], [bx, bz] = b.pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / PANEL));
      if (L < 0.8) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, w = L / n, yaw = Math.atan2(-dz, dx);
      for (let s = 0; s < n; s++) {
        const x = ax + dx * w * (s + 0.5), z = az + dz * w * (s + 0.5);
        if (!inPlay(x, z, 90)) continue;
        // leave a gap where a road or a path goes through
        if (town.roads.some((r) => { const lim = r.width / 2 + (isCarRoad(r) ? 1.4 : 0.5); return crossing(r.pts, ax, az, bx, bz) && lineDist(x, z, r.pts) < lim; })) continue;
        const key = b.style + (b.style === 'school' && k[inCore(x, z, 90) && !b.north ? 0 : 1]++ % 5 === 2 ? '-y' : '');
        // no panel stands on the carriageway itself, whatever the map says
        if (town.roads.some((r) => isCarRoad(r) && !r.tunnel && [-0.5, 0, 0.5].some((e) => lineDist(x + dx * w * e, z + dz * w * e, r.pts) < r.width / 2 + 0.2))) continue;
        (sets.get(key) ?? sets.set(key, []).get(key)!).push(place(x, 0, z, yaw, w / PANEL, 1, 1));
        col.segment(x - dx * w / 2, z - dz * w / 2, x + dx * w / 2, z + dz * w / 2, b.style === 'concrete' ? 2.3 : 1.9);
      }
    }
  }
  for (const [k, ms] of sets) scene.add(instanced(panelGeo(k.replace('-y', ''), k.endsWith('-y')), mat, ms));
}
function crossing(pts: P2[], ax: number, az: number, bx: number, bz: number) {
  const side = (px: number, pz: number, qx: number, qz: number, x: number, z: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [cx, cz] = pts[i], [dx, dz] = pts[i + 1];
    if (side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) <= 0 && side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) <= 0) return true;
  }
  return false;
}

function lamps(scene: THREE.Scene, col: Collision, mat: THREE.Material) {
  const street: THREE.Matrix4[] = [], yard: THREE.Matrix4[] = [], double: THREE.Matrix4[] = [], spots: P2[] = [], rows: Post[][] = [], others: Post[] = [];
  for (const here of [inCore, inPlay]) for (const r of town.roads) {
    if (!isCarRoad(r) || !r.pts.some((p) => here(p[0], p[1], 40))) continue;
    const big = isStreet(r) && r.width >= 7, row: Post[] = []; rows.push(row);
    along(r.pts, big ? 32 : 38, 9, (x, z, dx, dz) => {
      const o = r.width / 2 + 0.8, X = x - dz * o, Z = z + dx * o;
      if (!here(X, Z, 40) || YARD.own(X, Z) || town.areas.some((a) => a.kind === 'parking' && inside(X, Z, a.pts)) || spots.some((s) => Math.hypot(s[0] - X, s[1] - Z) < 22)) return;
      if (town.roads.some((q) => lineDist(X, Z, q.pts) < q.width / 2 + 0.35)) return;
      if (town.buildings.some((b) => lineDist(X, Z, [...b.outer, b.outer[0]]) < 1.5)) return;
      spots.push([X, Z]);
      (r.verge ? double : big ? street : yard).push(place(X, 0, Z, Math.atan2(dz, -dx)));
      (big || r.verge ? row : others).push({ x: X, z: Z, h: r.verge ? 9 : big ? 8.5 : 7, r: r.verge ? 0.105 : big ? 0.113 : 0.121, yaw: Math.atan2(dz, -dx) });
      col.disc(X, Z, 0.16);
    });
  }
  // local +z leans over the road
  const lamp = (h: number, c: number, r: number) => merge([cyl(r, r * 0.6, h, 0, h / 2, 0, c), cyl(r * 1.7, r * 1.4, 1, 0, 0.5, 0, c), box(0.07, 0.07, 1.9, 0, h, 0.9, 0x8d9194), box(0.26, 0.12, 0.65, 0, h, 2, 0x3a3e41), box(0.2, 0.02, 0.5, 0, h - 0.07, 2, 0xf4f1e4)]);
  // one arm over the road, one over the pavement, both rising outwards
  const arm = (k: number) => merge([box(0.06, 0.06, 1.75, 0, 0, 0.85, 0x5a5f63), box(0.24, 0.09, 0.75, 0, 0.02, 1.95, 0x3a3e41), box(0.18, 0.02, 0.55, 0, -0.03, 1.95, 0xf4f1e4)]).rotateX(-0.27).rotateY(k ? Math.PI : 0).translate(0, 9, 0);
  scene.add(instanced(merge([cyl(0.11, 0.05, 9, 0, 4.5, 0, 0x5a5f63), cyl(0.14, 0.13, 1.1, 0, 0.55, 0, 0x5a5f63), arm(0), arm(1)]), mat, double));
  scene.add(instanced(lamp(8.5, 0x9a9ea0, 0.12), mat, street), instanced(lamp(7, 0xa09c93, 0.13), mat, yard));
  return { rows, others };
}

function rails(scene: THREE.Scene, mat: THREE.Material) {
  const sleepers: THREE.Matrix4[] = [], steel: THREE.Matrix4[] = [];
  for (const r of town.rails) {
    along(r, 0.6, 0, (x, z, dx, dz) => { if (inPlay(x, z, 150)) sleepers.push(place(x, 0.06, z, Math.atan2(-dz, dx))); });
    for (let i = 0; i + 1 < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.01) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      // short pieces, so the rails bend with the land
      const n = Math.ceil(L / 5);
      for (let k = 0; k < n; k++) for (const o of [-0.76, 0.76]) { const t = (k + 0.5) / n; steel.push(place(ax + (bx - ax) * t + nx * o, 0.21, az + (bz - az) * t + nz * o, Math.atan2(-(bz - az), bx - ax), L / n + 0.02, 1, 1)); }
    }
  }
  scene.add(instanced(box(0.24, 0.16, 2.6, 0, 0, 0, 0x8d8980), mat, sleepers, false));
  scene.add(instanced(box(1, 0.15, 0.07, 0, 0, 0, 0xffffff), new THREE.MeshStandardNodeMaterial({ color: 0x8a7a6c, metalness: 0.8, roughness: 0.4 }), steel, false));
}

function playgrounds(scene: THREE.Scene, col: Collision) {
  const kits: Record<string, THREE.BufferGeometry> = { tower: slideTower(0x2f6fb0, 1.45, 0x3a9a55), swing: swings(0x2f6fb0, 0xc9372c), sand: sandbox(), seesaw: seesaw(), horse: springer(HORSE), car: springer(CAR, true), bench: yardBench(), hoop: hoop(), goal: goal(), bars: workout() };
  const sets = new Map<string, THREE.Matrix4[]>(Object.keys(kits).map((k) => [k, []]));
  /** What stands on a playground, best first: place along and across it, turn, half sizes. Things that do not fit inside its outline are left out. */
  const plan: [string, number, number, number, number, number, number?][] = [['tower', 0, -0.8, 0, 0.8, 0.8, 2.6], ['swing', -5, 1.5, 0, 1.9, 0.8], ['sand', 4.5, -1, 0, 1.5, 1.5], ['round', 4.2, 3.4, 0, 1, 1], ['seesaw', -4.6, -2.4, 0.3, 1.4, 0.3], ['bench', 1, -4.3, 0, 1.9, 0.4], ['horse', -1.9, 3.6, 0.5, 0.25, 0.5], ['car', -2.2, -3.6, -0.6, 0.25, 0.5], ['bench', 8.4, 0.5, -Math.PI / 2, 1.9, 0.4], ['bench', -8.6, 0, Math.PI / 2, 1.9, 0.4]];
  for (const a of town.areas) {
    const [x, z] = centroid(a.pts);
    if (!inPlay(x, z, 60) || a.sport === 'yard') continue;
    const e = a.pts.map((p, i) => [p, a.pts[(i + 1) % a.pts.length]] as const).sort((m, n) => Math.hypot(n[1][0] - n[0][0], n[1][1] - n[0][1]) - Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]))[0];
    const yaw = Math.atan2(-(e[1][1] - e[0][1]), e[1][0] - e[0][0]), c = Math.cos(yaw), s = Math.sin(yaw), world = (u: number, v: number): P2 => [x + u * c + v * s, z - u * s + v * c];
    const at = (kind: string, u: number, v: number, turn = 0, hx = 1.6, hz = 0.5) => { const [X, Z] = world(u, v); const m = place(X, 0.02, Z, yaw + turn); sets.get(kind)?.push(m); if (kind === 'swing' || kind === 'round' || kind === 'seesaw') moving(kind, m, 0xe5b020); col.box(X, Z, hx, hz, yaw + turn, 2.5); };
    if (a.kind === 'playground') for (const [kind, u, v, turn, hx, hz, front] of plan) {
      const cs = Math.cos(turn), sn = Math.sin(turn), fits = [[-hx, -hz], [hx, -hz], [-hx, front ?? hz], [hx, front ?? hz]].every(([p, q]) => { const w = world(u + p * cs + q * sn, v - p * sn + q * cs); return inside(w[0], w[1], a.pts); });
      if (fits) at(kind, u, v, turn, hx, hz);
    }
    else if (a.kind === 'fitness_station') at('bars', 0.4, -0.9, 0, 2.1, 0.3);
    else if (a.sport === 'basketball') { const d = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) / 2 - 1; at('hoop', -d, 0, Math.PI / 2, 0.1, 0.1); at('hoop', d, 0, -Math.PI / 2, 0.1, 0.1); }
    else if (a.sport === 'soccer') { at('goal', -27, 0, Math.PI / 2, 1.5, 0.1); at('goal', 27, 0, -Math.PI / 2, 1.5, 0.1); }
  }
  // artificial turf inside the school's running track
  for (const a of town.areas) if (a.sport === 'soccer') {
    const m = new THREE.Mesh(paint(new THREE.ShapeGeometry(new THREE.Shape(a.pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, 0.03, 0), 0x3f7a35), painted(0.95));
    m.receiveShadow = true; scene.add(m);
  }
  const kitMat = equipment();
  for (const [k, m] of sets) if (m.length) scene.add(instanced(kits[k], kitMat, m));
}

function stops(scene: THREE.Scene, col: Collision, mat: THREE.Material) {
  const shelter = merge([box(4.2, 0.12, 1.7, 0, 2.5, 0, 0x4a4f53), box(0.1, 2.5, 0.1, -2, 1.25, -0.7, 0x4a4f53), box(0.1, 2.5, 0.1, 2, 1.25, -0.7, 0x4a4f53), box(4, 0.1, 0.06, 0, 0.3, -0.7, 0x4a4f53), box(2.4, 0.08, 0.4, -0.5, 0.5, -0.45, 0x9a7a4a), box(0.12, 2.1, 1.3, 2, 1.25, 0, 0xe9e9e9)]);
  const glass = new THREE.MeshStandardNodeMaterial({ color: 0xbfd4dc, transparent: true, opacity: 0.28, roughness: 0.05 });
  const m: THREE.Matrix4[] = [];
  for (const [x, z] of town.stops) {
    if (!inPlay(x, z, 30)) continue;
    let best = Infinity, dir: P2 = [1, 0], q: P2 = [x, z];
    for (const r of town.roads) if (isStreet(r)) for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1], d = segDist(x, z, a, b);
      if (d < best) { best = d; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const t = (x - a[0]) * dir[0] + (z - a[1]) * dir[1]; q = [a[0] + dir[0] * t, a[1] + dir[1] * t]; }
    }
    if (best > 25) continue;
    let nx = -dir[1], nz = dir[0];
    if ((x - q[0]) * nx + (z - q[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const X = q[0] + nx * 7.4, Z = q[1] + nz * 7.4, yaw = Math.atan2(-nx, -nz);
    if (m.some((k) => Math.hypot(k.elements[12] - X, k.elements[14] - Z) < 8)) continue;
    m.push(place(X, 0, Z, yaw));
    const pane = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.9, 0.02), glass);
    pane.position.set(X + nx * 0.7, 1.35, Z + nz * 0.7); pane.rotation.y = yaw; scene.add(pane);
    col.box(X + nx * 0.6, Z + nz * 0.6, 2.05, 0.15, yaw, 2.5);
    const s = sign('А', 0.5, 0.5, '#1c57b5', '#ffffff', true);
    s.position.set(X - nx * 1.9 + dir[0] * 3.2, 2.5, Z - nz * 1.9 + dir[1] * 3.2); s.rotation.y = Math.atan2(dir[0], dir[1]);
    scene.add(s);
    // a poster on both sides of the end wall
    const [bg, fg, accent, ...lines] = [['#1f5f4a', '#f6f1df', '#e9b23c', 'ЛЕТО', 'В ПАРКЕ', 'каждый день'], ['#5a2f1f', '#f8ead2', '#d9793a', 'КОФЕ', 'С СОБОЙ', 'за углом'], ['#23477f', '#ffffff', '#c8332b', 'ЧИТАЙТЕ', 'КНИГИ', 'библиотека рядом']][m.length % 3];
    for (const k of [1, -1]) lines.forEach((t, i) => {
      const o = 2 + k * 0.066, h = [0.75, 0.75, 0.4][i], b = sign(t, 1.16, h, i === 2 ? accent : bg, fg);
      b.userData.board.matt = true; b.position.set(X + Math.cos(yaw) * o, [1.875, 1.125, 0.55][i], Z - Math.sin(yaw) * o); b.rotation.y = yaw + (k * Math.PI) / 2; scene.add(b);
    });
    const pole = new THREE.Mesh(cyl(0.035, 0.035, 2.26, 0, 1.13, 0, 0x9a9ea0), mat); pole.position.set(s.position.x, 0, s.position.z); scene.add(pole);
  }
  scene.add(instanced(shelter, mat, m));
}

export function buildProps(scene: THREE.Scene, col: Collision) {
  const mat = painted();
  fences(scene, col, mat); const posts = lamps(scene, col, mat); rails(scene, mat); playgrounds(scene, col); stops(scene, col, mat); buildYard(scene, col); buildPlaces(scene, col); buildCorner(scene, col); buildMagnit(scene, col); buildFrontShops(scene, col); buildHouse7(scene, col); buildSchool(scene, col); buildGarden(scene, col);
  buildStreet(scene, col, posts.rows, posts.others);
}
