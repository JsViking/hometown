import * as THREE from 'three/webgpu';
import { town, inside, inPlay, inCore, along, isCarRoad, isStreet, lineDist, segDist, centroid, type P2 } from './map';
import { box, cyl, merge, paint, painted, instanced, place, sign } from './util';
import type { Collision } from './collision';
import { YARD, buildYard, front12, own121, own122, LAMPS_121, LAMPS_122 } from './yard';
import { buildYard12 } from './yard12';
import { buildYard122 } from './yard122';
import { buildVkusVill } from './vkusvill';
import { buildSchool1573 } from './school1573';
import { moving } from './life';
import { CAR, HORSE, equipment, goal, hoop, sandbox, seesaw, slideTower, springer, swings, workout, yardBench } from './play';
import { buildPlaces } from './places';
import { buildMagnit } from './magnit';
import { buildCorner } from './corner';
import { buildFrontShops } from './frontshops';
import { buildHouse7 } from './house7';
import { buildSchool } from './school';
import { buildGarden } from './garden';
import { buildSportsGround } from './sportsground';
import { buildGatehouse } from './gatehouse';
import { buildGasHouse } from './gashouse';
import { buildBusStops } from './busstop';
import { buildStreet, type Post } from './street';

const PANEL = 2.5;

function panelGeo(style: string, yellow: boolean) {
  const g: THREE.BufferGeometry[] = [], c = style === 'school' ? (yellow ? 0xd9a21c : 0x1f5a40) : style === 'bars' ? 0x2c2f31 : 0x1f9440;
  if (style === 'concrete') return merge([box(PANEL, 2.3, 0.14, 0, 1.15, 0, 0xa8a69f), box(PANEL * 0.8, 1.5, 0.2, 0, 1.2, 0, 0x9b9992)]);
  if (style === 'sheet') return merge([box(PANEL, 1.95, 0.03, 0, 1.05, 0, 0x0f6f42), ...Array.from({ length: 10 }, (_, i) => box(0.06, 1.95, 0.05, -PANEL / 2 + (PANEL * (i + 0.5)) / 10, 1.05, 0.02, 0x138350)), box(PANEL, 0.06, 0.08, 0, 2.03, 0, 0x0c5a36), box(0.09, 2.1, 0.09, -PANEL / 2, 1.05, 0, 0x0c5a36)]);
  if (style === 'gem') {
    // round school 1573: panels in two colours by turns, rows of diamonds and of flat hexagons below plain bars
    const K = yellow ? 0xd39a1c : 0x1f7f6e, P = PANEL, stick = (x0: number, y0: number, x1: number, y1: number, t = 0.022) => g.push(box(Math.hypot(x1 - x0, y1 - y0), t, 0.022, 0, 0, 0, K).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0));
    g.push(box(0.09, 2.1, 0.09, -P / 2, 1.05, 0, 0x1a6f60)); for (const y of [0.22, 0.72, 1.14, 1.96]) g.push(box(P, 0.035, 0.03, 0, y, 0, K));
    for (let i = 1; i < 18; i++) { const x = -P / 2 + (P * i) / 18; g.push(box(0.02, 0.84, 0.02, x, 1.55, 0, K)); }
    for (let i = 0; i < 8; i++) { const x = -P / 2 + (P * (i + 0.5)) / 8, a = 0.115; stick(x - a, 0.93, x, 1.12); stick(x, 1.12, x + a, 0.93); stick(x - a, 0.93, x, 0.74); stick(x, 0.74, x + a, 0.93); g.push(box(0.02, 0.4, 0.02, x + P / 16, 0.93, 0, K)); g.push(box(0.02, 0.62, 0.02, x + P / 16, 0.4, 0, K)); if (i % 2) { stick(x - 0.2, 0.47, x - 0.1, 0.57); stick(x - 0.1, 0.57, x + 0.1, 0.57); stick(x + 0.1, 0.57, x + 0.2, 0.47); stick(x - 0.2, 0.47, x - 0.1, 0.37); stick(x - 0.1, 0.37, x + 0.1, 0.37); stick(x + 0.1, 0.37, x + 0.2, 0.47); } }
    return merge(g);
  }
  // the mesh behind the green bars is seen from both sides
  const deep = style === 'solid' ? 0.08 : 0.025;
  if (style === 'spears') {
    // tall railings: square bars that run through both rails and end in points
    const INK = 0x272e37;
    g.push(box(0.08, 2.15, 0.08, -PANEL / 2, 1.07, 0, 0x2c3743), box(0.1, 0.03, 0.1, -PANEL / 2, 2.16, 0, 0x2c3743), box(PANEL, 0.045, 0.035, 0, 1.68, 0, INK), box(PANEL, 0.045, 0.035, 0, 0.27, 0, INK));
    for (let i = 1; i < 18; i++) { const x = -PANEL / 2 + (PANEL * i) / 18; g.push(box(0.02, 1.85, 0.02, x, 1.06, 0, INK), paint(new THREE.ConeGeometry(0.018, 0.09, 5).translate(x, 2.03, 0), INK)); }
    return merge(g);
  }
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
        const key = b.style + (b.style === 'school' && k[inCore(x, z, 90) && !b.north ? 0 : 1]++ % 5 === 2 ? '-y' : b.style === 'gem' && s % 2 ? '-y' : '');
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
      if (!here(X, Z, 40) || YARD.own(X, Z) || front12.door(X, Z) || own121(X, Z) || own122(X, Z) || town.areas.some((a) => a.kind === 'parking' && inside(X, Z, a.pts)) || spots.some((s) => Math.hypot(s[0] - X, s[1] - Z) < 22)) return;
      if (town.roads.some((q) => lineDist(X, Z, q.pts) < q.width / 2 + 0.35)) return;
      if (town.buildings.some((b) => lineDist(X, Z, [...b.outer, b.outer[0]]) < 1.5)) return;
      spots.push([X, Z]);
      (r.verge ? double : big ? street : yard).push(place(X, 0, Z, Math.atan2(dz, -dx)));
      (big || r.verge ? row : others).push({ x: X, z: Z, h: r.verge ? 9 : big ? 8.5 : 7, r: r.verge ? 0.105 : big ? 0.113 : 0.121, yaw: Math.atan2(dz, -dx) });
      col.disc(X, Z, 0.16);
    });
  }
  for (const { x, z, yaw } of [...LAMPS_121, ...LAMPS_122]) { yard.push(place(x, 0, z, yaw)); others.push({ x, z, h: 7, r: 0.121, yaw }); col.disc(x, z, 0.16); }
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

export function buildProps(scene: THREE.Scene, col: Collision) {
  const mat = painted();
  fences(scene, col, mat); const posts = lamps(scene, col, mat); rails(scene, mat); playgrounds(scene, col); buildBusStops(scene, col); buildGasHouse(scene, col); buildGatehouse(scene, col); buildSportsGround(scene, col); buildYard(scene, col); buildYard12(scene, col); buildYard122(scene, col); buildVkusVill(scene, col); buildSchool1573(scene, col); buildPlaces(scene, col); buildCorner(scene, col); buildMagnit(scene, col); buildFrontShops(scene, col); buildHouse7(scene, col); buildSchool(scene, col); buildGarden(scene, col);
  buildStreet(scene, col, posts.rows, posts.others);
}
