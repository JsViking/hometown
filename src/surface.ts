// What a wheel feels: kerb stones and the speed bumps marked on the map.
import * as THREE from 'three/webgpu';
import { town, isCarRoad, segDist, type P2 } from './map';
import { merge, paint, painted } from './util';
import { KERB, type Ground } from './ground';

const LEN = 0.9, HIGH = 0.065;
interface Bump { x: number; z: number; dx: number; dz: number; half: number }
/** OpenStreetMap nodes with traffic_calming=bump, in the map's metres. */
const BUMPS: Bump[] = ([[-339.3, -166], [48.4, 108.9], [-320.9, -187.1], [62.8, 87], [9, -185], [19.1, -153.6]] as P2[]).flatMap(([x, z]) => {
  let best = 6, found: Bump | null = null;
  for (const r of town.roads) if (isCarRoad(r)) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], d = segDist(x, z, a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d >= best || L < 0.5) continue;
    best = d;
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, t = (x - a[0]) * dx + (z - a[1]) * dz;
    found = { x: a[0] + dx * t, z: a[1] + dz * t, dx, dz, half: r.width / 2 - 0.35 };
  }
  return found ? [found] : [];
});

export function buildBumps(scene: THREE.Scene) {
  const g: THREE.BufferGeometry[] = [], n = 8;
  const shape = new THREE.Shape(Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(-LEN / 2 + (LEN * i) / n, HIGH * Math.sin((Math.PI * i) / n))));
  for (const b of BUMPS) {
    const count = Math.round((b.half * 2) / 0.5), w = (b.half * 2) / count;
    for (let i = 0; i < count; i++) {
      // profile along the road (local x), extruded across it (local z)
      const s = new THREE.ExtrudeGeometry(shape, { depth: w - 0.015, bevelEnabled: false }).translate(0, 0.004, -b.half + w * i);
      g.push(paint(s.rotateY(Math.atan2(-b.dz, b.dx)).translate(b.x, 0, b.z), i % 2 ? 0x1c1c1d : 0xe0ac12));
    }
  }
  if (!g.length) return;
  const m = new THREE.Mesh(merge(g).translate(0, -KERB, 0), painted());
  m.receiveShadow = true; m.userData.ground = true;
  scene.add(m);
}

export function surface(ground: Ground) {
  return {
    grass: (x: number, z: number) => ground.sample(x, z, 0) < 90 && ground.sample(x, z, 1) < 90,
    /** Height under a wheel: the road, a speed bump on it, or the kerb and what lies behind it. */
    height(x: number, z: number) {
      for (const b of BUMPS) {
        const u = (x - b.x) * b.dx + (z - b.z) * b.dz, v = (z - b.z) * b.dx - (x - b.x) * b.dz;
        if (Math.abs(u) < LEN / 2 && Math.abs(v) < b.half) return ground.level(x, z) + HIGH * Math.cos((Math.PI * u) / LEN);
      }
      return ground.level(x, z);
    },
  };
}
export type Surface = ReturnType<typeof surface>;
