import data from './map.json';

export type P2 = [number, number];
export interface Building { id: number; addr: string; num: string; levels: number; style: string; outer: P2[]; holes: P2[][]; north?: boolean }
export interface Road { /** Added with the northern part of the ring. */ north?: boolean; kind: string; width: number; name: string; pts: P2[]; /** The line before it was corrected by hand. */ was?: P2[]; tunnel: boolean; /** Grass right behind the kerb: the pavement runs apart, as a footway of its own. */ verge?: boolean; /** A path of asphalt, not of tiles. */ asphalt?: boolean }
export interface Barrier { style: string; pts: P2[]; north?: boolean }
/** The outline of school 1573 as the map has it, and its gym. */
export const SCHOOL_11: P2[] = [], SCHOOL_GYM: P2[] = [[-201.75, -487.21], [-205.26, -504.66], [-166.43, -514.7], [-161.3, -497.4]];
export interface Area { kind: string; sport: string; pts: P2[]; holes: P2[][]; north?: boolean }
export interface TownMap { buildings: Building[]; roads: Road[]; rails: P2[][]; barriers: Barrier[]; areas: Area[]; trees: P2[]; stops: P2[] }

export const town = data as unknown as TownMap;

// Corrections to the map, checked against panoramas: building 6 is a block of flats with a shop at its foot, and several small houses have their own look.
{
  const own = (num: string) => town.buildings.find((b) => b.num === num && b.addr.startsWith('Псковская'))!;
  const shop = own('6');
  town.buildings.push({ ...shop, id: shop.id + 1, levels: 14, style: 'slab', holes: [], outer: [[-214.89, 19.37], [-186.94, 43.2], [-197.3, 55.3], [-223.76, 32.72], [-218.98, 27.12], [-220.44, 25.87]] });
  // the cut corner by the street is the open passage built in magnit.ts
  shop.outer = [[-195.9, 50.85], [-169, 73.79], [-191.2, 99.83], [-195.42, 96.23], [-197.56, 98.74], [-238.19, 64.08], [-225.37, 49.04], [-211.58, 60.8], [-202.85, 50.55], [-197.3, 55.3]];
  own('2А').style = 'pavilion'; own('2Б').style = 'lodge'; own('10 к2').style = 'nursery'; own('12 к3').style = 'campus'; own('12 к4').style = 'clinic'; own('2 к3').style = 'garden';
  // the gas house by the street, from photos: it stands on open grass, without the fence of the map
  town.buildings.find((b) => b.addr === 'Псковская улица, 2 к2 с1')!.style = 'gashouse';
  town.barriers = town.barriers.filter((b) => !(b.pts[0][0] === 31.61 && b.pts[0][1] === -10.35));
  // the north: styles from panoramas; the shop at the foot of 9 к1 has one floor only
  const tower = own('9 к1'), foot: P2[] = [[-203.5, -364.4], [-203.5, -351.6], [-215.79, -337.6], [-222.56, -343.53], [-224.67, -341.13], [-235.5, -350.6], [-222.1, -365.8]]; // its corner is an open porch, see vkusvill.ts
  town.buildings.push({ ...tower, id: tower.id + 1, num: '', levels: 1, style: 'cafe', holes: [], outer: foot });
  tower.outer = [[-203.7, -406.1], [-203.5, -364.4], [-222.1, -365.8], [-222.1, -381.8], [-227.1, -381.8], [-227.2, -392.2], [-222.6, -392.3], [-222.6, -406.1]];
  tower.style = 'brickTower'; own('5 к4').style = 'brickRed'; own('9 к2').style = own('5 к3').style = 'brickWhite'; own('7 к1').style = 'panelCream'; own('13').style = 'dealer';
  {
    // school 1573: a ring of classrooms, a higher hall, a lower gym and a passage between them
    const b = own('11'), o = b.outer, more = (id: number, style: string, levels: number, outer: P2[]) => town.buildings.push({ ...b, id: b.id + id, num: '', style, levels, holes: [], outer });
    SCHOOL_11.push(...o); const M1: P2 = [-201.36, -485.28], M2: P2 = [-157, -496], [G1, , , G2] = SCHOOL_GYM;
    more(1, 'schoolHall', 3, [...o.slice(5, 11), o[11]]); more(2, 'schoolGym', 2, SCHOOL_GYM); more(3, 'schoolLink', 1, [M1, G1, G2, M2]);
    // one corner stands open on a pier
    Object.assign(b, { style: 'schoolCream', levels: 3, outer: [...o.slice(0, 3), M1, M2, ...o.slice(11, 18), [-127.44, -434.73], [-129.38, -434.25], [-128.87, -432.31], ...o.slice(19)] });
    town.barriers.find((f) => f.style === 'school' && f.pts[0][0] === -161.78)!.style = 'gem';
  }
  Object.assign(own('11 к2'), { style: 'clinicGrey', levels: 4 });
  Object.assign(town.buildings.find((b) => b.addr === 'Зональная улица, 8 с1')!, { style: 'manor', levels: 3 });
  for (const b of town.buildings) if (b.style === 'retail' && Math.hypot(b.outer[0][0] + 173, b.outer[0][1] - 116) < 9) b.style = 'kiosk';
  for (const b of town.barriers) if (b.style === 'school' && b.pts[0][0] === -197.55) b.style = 'sheet';
  // the fence behind school 12 к3 stands on the grass past the kerb of the drive, not on its asphalt
  const ring = town.barriers.find((b) => b.style === 'school' && b.pts[0][0] === -92.86)!;
  ring.pts[1] = [-180.02, -84.11]; ring.pts[2] = [-92.5, -176.32];
}

// Псковская street by the railway, from panoramas: a strip of grass behind the kerb, an asphalt pavement on the side of the houses only.
{
  const street = town.roads.find((r) => r.name === 'Псковская улица' && r.pts.some((p) => p[0] === -198.49))!;
  street.verge = true;
  town.roads = town.roads.filter((r) => !(r.kind === 'footway' && r.pts.length === 2 && r.pts[1][0] === -334.72));
  for (const r of town.roads) if (r.kind === 'footway' && [-188.17, -282.07].some((x) => r.pts.some((p) => p[0] === x))) { r.asphalt = true; r.width = 2.6; }
}

// Fences along the streets of the cottages: the map has them where the carriageway drawn here already ends, so they move out, behind the pavement where there is one.
{
  const behind = (first: P2, name: string, gap: number) => {
    const fence = town.barriers.find((b) => b.pts[0][0] === first[0] && b.pts[0][1] === first[1])!;
    const ways = town.roads.filter((r) => r.name === name).flatMap((r) => r.pts.slice(1).map((b, i) => [r.pts[i], b, r.width / 2 + gap] as const));
    fence.pts = fence.pts.map(([x, z]): P2 => {
      let best = Infinity, out: P2 = [x, z];
      for (const [a, b, need] of ways) {
        const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)));
        const qx = a[0] + ux * t, qz = a[1] + uz * t, d = Math.hypot(x - qx, z - qz);
        if (d >= best) continue;
        best = d; out = d > 0.5 && d < need ? [qx + ((x - qx) * need) / d, qz + ((z - qz) * need) / d] : [x, z];
      }
      return out;
    });
  };
  behind([-76.67, -473.49], 'Зональная улица', 2.7);
  // cottages 8 and 10: bars behind an asphalt pavement
  town.barriers.push({ style: 'bars', north: true, pts: [[-77.7, -478], [-96.4, -541]] });
  town.roads.push({ kind: 'footway', name: '', width: 1.9, tunnel: false, asphalt: true, north: true, pts: [[-78.7, -477.7], [-97.4, -540.7]] });
  // the pavements of the north are of asphalt too
  for (const r of town.roads) if (r.kind === 'footway' && r.pts.every(([x, z]) => z < -370 && z > -625 && x > -240 && x < -55)) r.asphalt = true;
  behind([93.19, 56.83], 'улица Кренкеля', 0.9);
}

/** The first detailed part, around the home yard. What is strewn at random is laid here first and with its own numbers, so it stays put when the world grows. */
const CORE = { x0: -350, x1: 170, z0: -255, z1: 300 };
/** The detailed part of the world: the whole ring of Зональная and Псковская. */
export const PLAY = { x0: -395, x1: 170, z0: -480, z1: 300 };
/** Square covered by the ground mask. */
export const REGION = { x: -545, z: -625, size: 1125 };
/** The square as it was around the first part alone. */
export const OLD_REGION = { x: -545, z: -400, size: 900 };

export const isStreet = (r: Road) => ['secondary', 'tertiary', 'tertiary_link', 'residential', 'unclassified'].includes(r.kind);
export const isCarRoad = (r: Road) => isStreet(r) || r.kind === 'service';
const within = (b: typeof PLAY) => (x: number, z: number, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
export const inPlay = within(PLAY), inCore = within(CORE);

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

/** The turn from Псковская street to «Магнит»: `a` metres along the street away from the shop, `b` metres from its middle towards the houses. */
export const TURN = { yaw: Math.atan2(0.745, 0.667), at: (a: number, b: number): P2 => [-198.49 + 0.745 * a + 0.667 * b, 124.89 + 0.667 * a - 0.745 * b] };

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
