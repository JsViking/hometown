import data from './map.json';

export type P2 = [number, number];
export interface Building { id: number; addr: string; num: string; levels: number; style: string; outer: P2[]; holes: P2[][] }
export interface Road { kind: string; width: number; name: string; pts: P2[]; tunnel: boolean }
export interface Barrier { style: string; pts: P2[] }
export interface Area { kind: string; sport: string; pts: P2[]; holes: P2[][] }
export interface TownMap { buildings: Building[]; roads: Road[]; rails: P2[][]; barriers: Barrier[]; areas: Area[]; trees: P2[]; stops: P2[] }

export const town = data as unknown as TownMap;

/** The detailed part of the world: the red outline plus a small margin. */
export const PLAY = { x0: -350, x1: 170, z0: -255, z1: 300 };
/** Square covered by the ground mask. */
export const REGION = { x: -545, z: -400, size: 900 };

export const isStreet = (r: Road) => ['secondary', 'tertiary', 'tertiary_link', 'residential', 'unclassified'].includes(r.kind);
export const isCarRoad = (r: Road) => isStreet(r) || r.kind === 'service';
export const inPlay = (x: number, z: number, m = 0) => x > PLAY.x0 - m && x < PLAY.x1 + m && z > PLAY.z0 - m && z < PLAY.z1 + m;

export function centroid(pts: P2[]): P2 {
  let x = 0, z = 0;
  for (const p of pts) { x += p[0]; z += p[1]; }
  return [x / pts.length, z / pts.length];
}

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Walks a polyline and calls back every `step` metres with position and unit direction. */
export function along(pts: P2[], step: number, start: number, fn: (x: number, z: number, dx: number, dz: number) => void) {
  let next = start, done = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-6) continue;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    while (next <= done + len) {
      const t = next - done;
      fn(ax + dx * t, az + dz * t, dx, dz);
      next += step;
    }
    done += len;
  }
}

export function segDist(x: number, z: number, a: P2, b: P2) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

export function lineDist(x: number, z: number, pts: P2[]) {
  let d = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, segDist(x, z, pts[i], pts[i + 1]));
  return d;
}

export function inside(x: number, z: number, ring: P2[]) {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) r = !r;
  }
  return r;
}
