// The yard of 2 к2 and its neighbours, set out by hand from street panoramas and aerial photos (used as reference only).
import * as THREE from 'three/webgpu';
import { town, rng, inside, isCarRoad, type P2 } from './map';
import { patchy } from './textures';
import { box, cyl, merge, painted, instanced, place, sign, noiseTexture, T } from './util';
import type { Collision } from './collision';
import { CORNER_WALKS, FORECOURTS, NORTH_GROUND } from './places';
import { MAGNIT_GROUND } from './magnit';
import { SCHOOL_GROUND } from './school';
import { GROUND_10 } from './house10';
import { SHOP_GROUND } from './frontshops';
import { moving } from './life';
import { equipment, monkeyBars, playTowers, springer, swings, yardBench } from './play';
import { GATE_GROUND } from './gatehouse';
import { GARDEN_GATES, GARDEN_GROUND } from './garden';

/** A strip along a line: `s` metres along it, `out` metres to one side. */
class Strip {
  readonly yaw: number;
  constructor(readonly o: P2, readonly d: P2, readonly n: P2) { this.yaw = Math.atan2(d[0], d[1]); }
  at(s: number, out: number): P2 { return [this.o[0] + this.d[0] * s + this.n[0] * out, this.o[1] + this.d[1] * s + this.n[1] * out]; }
  of(x: number, z: number): P2 { const a = x - this.o[0], b = z - this.o[1]; return [a * this.d[0] + b * this.d[1], a * this.n[0] + b * this.n[1]]; }
  quad(s0: number, s1: number, o0: number, o1: number): P2[] { return [this.at(s0, o0), this.at(s1, o0), this.at(s1, o1), this.at(s0, o1)]; }
  has(x: number, z: number, s0: number, s1: number, o0: number, o1: number) { const [s, o] = this.of(x, z); return s > s0 && s < s1 && o > o0 && o < o1; }
}
/** Along the yard front of 2 к2 from entrance 1 southwards; `out` is the distance from the wall. */
const HOUSE = new Strip([-16.9, -53.2], [0.304, 0.9527], [-0.9527, 0.304]);
/** Along the drive in front of 2 к1; `out` is the distance from its middle towards the playground. */
const SOUTH = new Strip([10, 86], [-0.64, 0.768], [-0.768, -0.64]);

const STEP = 23.24;
const ENTRANCES = ['574–621', '622–669', '670–717', '718–765', '766–813', '814–860'].map((flats, i) => ({ ref: i + 1, flats, s: i * STEP + 2.4 })); // 2.4 is PORCH_SHIFT of buildings.ts
/** The entrance of 2 к2 whose door is near this point. */
export const entranceAt = (x: number, z: number) => ENTRANCES.find((e) => { const [s, o] = HOUSE.of(x, z); return Math.abs(s - e.s) < 4 && Math.abs(o) < 3; });

const PLAYGROUND: P2[] = [[-40.7, 103.6], [-26.2, 98.2], [-19.9, 104.8], [-29.8, 115]];
const SAND: P2[] = [[25.8, -66.1], [31.2, -67.5], [33, -60.7], [36, -61.5], [37.8, -54.7], [35.8, -54.2], [38.7, -43.4], [31.3, -41.4], [28.9, -50.4], [23.6, -49], [20.5, -60.5], [26.9, -62.2]];
town.areas.push({ kind: 'playground', sport: 'yard', pts: PLAYGROUND, holes: [] });

/*
 * Across the yard, metres from the wall of 2 к2 (measured on aerial photos):
 * lawn 0–8.4, pavement 8.4–11.4, kerb, cars along the kerb to 13.4, drive, bays nose to the drive 18–22.8, fence 23.4.
 */
const KERB = 11.4, BAY = 17.8, BACK = 22.8, FENCE = 23.4;
/** Kerbed islands between the bays; the only places on that side where posts and trees stand. */
const ISLANDS: P2[] = [[18.9, 20.7], [51.4, 55.4], [84, 87], [117.2, 121]];
/** The map puts the drive askew and the kindergarten fence three metres too close: move both to their real lines. */
const move = (pts: P2[], from: P2, to: P2) => { for (const p of pts) if (Math.hypot(p[0] - from[0], p[1] - from[1]) < 0.6) { p[0] = to[0]; p[1] = to[1]; } };
for (const r of town.roads) { move(r.pts, HOUSE.at(-11.6, 13.2), HOUSE.at(-11.6, KERB + 3.2)); if (r.kind === 'service') move(r.pts, HOUSE.at(137.4, 16.6), HOUSE.at(134, KERB + 3.2)); }
/** Street side of 12 к1, its corner by the bus stop and the outer side of its wing, metres from their walls. */
const FRONT_121 = new Strip([-214.24, -256.46], [0.6545, -0.756], [-0.756, -0.6545]), CORNER_121 = new Strip([-121.79, -350.56], [0.6547, -0.7559], [-0.7559, -0.6547]), WING_121 = new Strip([-108.08, -353.85], [0.7563, 0.6542], [0.6542, -0.7563]);
/** The doors there; see BLUE_12 in buildings.ts. */
const DOORS_121: [Strip, number][] = [...[6.9, 31.1, 55.3, 79.5, 103.7].map((s): [Strip, number] => [FRONT_121, s]), [CORNER_121, 2.36], [WING_121, 17.65]];
// on panoramas the drive runs 13 m from the wall; the map has it closer, through the steps. `was` keeps the old line for what is planted at random
for (const r of town.roads) if (r.pts.some((p) => Math.hypot(p[0] + 132.94, p[1] + 363.43) < 0.6 || Math.hypot(p[0] + 232.17, p[1] + 253.39) < 0.6)) { r.was = r.pts.map((p): P2 => [p[0], p[1]]); move(r.pts, [-232.17, -253.39], FRONT_121.at(-14.1, 13)); move(r.pts, [-132.94, -363.43], FRONT_121.at(133, 13)); }
for (const f of town.barriers) { move(f.pts, HOUSE.at(53, 19.4), HOUSE.at(50, FENCE)); move(f.pts, HOUSE.at(105.7, 20.1), HOUSE.at(107, FENCE)); }

/*
 * The neighbouring yards, measured the same way. Each strip starts at a building corner or a drive; `out` as noted.
 */
const strip = (a: P2, b: P2, left: boolean) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  return new Strip(a, d, left ? [d[1], -d[0]] : [-d[1], d[0]]);
};
/** Yard side of 2 к1, metres from the wall: lawn, pavement 3.8–6.2, cars along the kerb, drive, bays 12.9–17.9. */
const BLUE_YARD = strip([-130.1, 65.7], [-30.9, 151.9], true);
/** Outer side of 2 к1, metres from the wall: lawn, cars along the kerb from 8.3, drive to 14.7. */
const BLUE_BACK = strip([-141.6, 78.8], [-38.8, 168.2], false);
/** Yard side of 12 к2 from its southern corner, metres from the wall. The drive comes closer to the house in the south; `kerb12` is its edge. */
export const TWELVE = strip([-61.28, -200.16], [-88.26, -290.3], true);
/** The doors: four stairwells, each shifted by PORCH_SHIFT. */
export const DOORS_12 = [0, 1, 2, 3].map((i) => (i * 7 + 3.5) * (94.09 / 28) - 2.4);
export const kerb12 = (s: number) => (s < 60 ? 7.94 + (s + 8.7) * 0.0198 : 9.3 + (s - 60) * 0.043);
/** A pavement along the kerb with a paved way to every door. */
const WALKS_12: P2[][] = [
  [...[1, 20, 40, 60, 76, 92].map((s) => TWELVE.at(s, kerb12(s) + 0.1)), ...[92, 76, 60, 40, 20, 1].map((s) => TWELVE.at(s, kerb12(s) - 1.9))],
  ...DOORS_12.map((s) => TWELVE.quad(s - 3.1, s + 4.6, 1, kerb12(s) - 1)),
];
const WALKS_121: P2[][] = [...DOORS_121.filter(([t]) => t !== CORNER_121).map(([t, s]) => t.quad(s - (t === WING_121 ? 4.8 : 3.5), s + 4.4, 0.5, t === WING_121 ? 9.5 : 9.95)), CORNER_121.quad(-0.7, 7, 0.5, 8.3), [CORNER_121.at(-3.4, 8.4), CORNER_121.at(-0.7, 7.6), CORNER_121.at(7, 7.6), CORNER_121.at(9.5, 13.5), CORNER_121.at(9, 18.2), CORNER_121.at(-6, 18.2)]];
const door121 = (x: number, z: number) => DOORS_121.some(([t, s]) => t.has(x, z, s - 5.6, s + 5.6, -1, 10.4)) || CORNER_121.has(x, z, -7, 10, -1, 18.4);
/**
 * Yard side of 12 к1 from the inner corner, metres from the wall: a strip of concrete, lawn with trees, the drive (its middle is `mid121`),
 * cars along its far side, then the grove and 12 к4 behind low fences. The short wing closes the yard in the north.
 */
export const BACK_121 = strip([-118.15, -344.76], [-203.01, -246.74], true);
const INNER_121 = strip([-91.95, -322.08], [-118.15, -344.76], true);
export const CELL_121 = 129.65 / 41;
/** The atelier and the steel door; both take the place of a window. */
export const DOORS_BACK_121 = [9.5 * CELL_121, 30.5 * CELL_121];
/** The wall above the plinth is taken by one of these doors here. */
export const backDoor = (x: number, z: number) => { const [s, o] = BACK_121.of(x, z); return Math.abs(o) < 0.3 && DOORS_BACK_121.some((d) => Math.abs(d - s) < 0.4); };
const mid121 = (s: number) => (s < 48.9 ? 12.85 - (s - 14.35) * 0.0333 : 11.7 - (s - 48.9) * 0.0249);
const far121 = (s: number) => mid121(s) + 3.2;
const back = (s: number, over: number) => BACK_121.at(s, far121(s) + over);
export const FENCES_121: [P2, P2][] = [[back(33, 0.6), back(43.2, 0.6)], [back(47.8, 0.6), back(55.4, 0.6)], [back(76, 0.6), back(86.5, 0.6)], [back(89, 0.6), back(100, 0.6)], [back(76, 0.6), back(76, 3.6)], [back(100, 0.6), back(100, 3.6)]];
/** By the path through the grove: x, z, where they look. */
export const BENCHES_121: [number, number, number][] = [[-120, -300.7, 0.05], [-126.5, -297.3, Math.PI + 0.05]];
export const LAMPS_121 = ([[BACK_121, 31, far121(31) + 1], [BACK_121, 67, far121(67) + 1], [BACK_121, 104, far121(104) + 1], [INNER_121, 16.6, 16.2]] as [Strip, number, number][]).map(([t, s, o]) => { const [x, z] = t.at(s, o); return { x, z, yaw: Math.atan2(-t.n[0], -t.n[1]) }; });
/** Cars along the far side of the drive; types are those of cars.ts. */
export const CARS_121 = [[23.5, 0, 1], [38, 4, 0], [44, 1, 0], [57, 2, 1], [63.5, 0, 0], [79, 6, 1], [85, 5, 0], [107, 1, 1], [113, 0, 0]].map(([s, type, turn]) => { const [x, z] = BACK_121.at(s, mid121(s) + 2.1); return { x, z, yaw: BACK_121.yaw + turn * Math.PI + Math.sin(s * 7) * 0.02, type }; });
/** The yard whose cars and lamps are set by hand. */
export const own121 = (x: number, z: number) => BACK_121.has(x, z, 8, 126, 3, 18) || INNER_121.has(x, z, -1, 34, 3, 16);
/** Lawn under the windows and along the drive: only the trees listed below. */
const lawn121 = (x: number, z: number) => BACK_121.has(x, z, -2, 131, -1, 16.5) || INNER_121.has(x, z, -2, 35, -1, 14.8);
/** Bushes grow under the windows in a few places only. */
const bare121 = (x: number, z: number) => BACK_121.has(x, z, -1, 131, -1, 9.5) && ![[14, 21], [36, 45], [58, 64], [80, 88], [108, 116]].some(([a, b]) => BACK_121.has(x, z, a, b, 2.6, 9.5));
/** x, z, kind and size: broad trees and birches on the lawn, birches in the grove, one by the wing. */
export const TREES_121: [number, number, number, number][] = [
  ...([[9, 6.2, 3, 0.72], [18, 4.9, 2, 0.75], [39, 5.6, 3, 0.74], [46.5, 6.8, 0, 0.8], [54, 5.2, 2, 0.8], [61, 6.4, 3, 0.7], [72.5, 5.4, 0, 0.85], [79, 6.2, 2, 0.75], [86.5, 5.4, 3, 0.7], [106, 5.2, 2, 0.78], [112.5, 5.8, 3, 0.74], [119, 4.8, 3, 0.7], [126, 5.2, 2, 0.8],
    [20.5, 19.5, 0, 0.95], [23.5, 23.5, 0, 1.05], [28.5, 18.8, 0, 0.9], [21.5, 28, 0, 1], [31, 25, 0, 1.1], [37, 19, 3, 0.8]] as const).map(([s, o, kind, k]): [number, number, number, number] => [...BACK_121.at(s, o), kind, k]),
  ...([[7, 5.2, 3, 0.72], [17, 5.6, 2, 0.72], [27.5, 4.8, 3, 0.7]] as const).map(([s, o, kind, k]): [number, number, number, number] => [...INNER_121.at(s, o), kind, k]),
];
/** Yard of 12 к2 beyond its drive: cars nose to the fence along the road to school 12 к3, asphalt between that road and the drive, a playground south of it. */
const LOT_122 = strip([-90.47, -254.1], [-99.12, -216.39], false);
const WEDGE_122: P2[] = [TWELVE.at(61, 13), LOT_122.at(0, 0), LOT_122.at(34, 0), LOT_122.at(38, 0), TWELVE.at(23.2, 27), TWELVE.at(23.2, 13), TWELVE.at(40, 12)];
export const PLAY_122 = strip([-77.86, -199.83], [-82.6, -216.27], true);
for (const a of town.areas) if (Math.hypot(a.pts[0][0] + 86.56, a.pts[0][1] + 197.31) < 0.1) a.sport = 'yard'; // what stands there is made by hand
// tall railings behind the parked cars and along the grove of 12 к4
town.barriers.push({ style: 'spears', pts: [LOT_122.at(27, 9), LOT_122.at(2, 9), TWELVE.at(66, kerb12(66) + 9.2), TWELVE.at(73, kerb12(73) + 9)] });
const nearWedge = (x: number, z: number) => inside(x, z, WEDGE_122) || LOT_122.has(x, z, 1, 37, -4, 9);
const lawn122 = (x: number, z: number) => TWELVE.has(x, z, -3, 97, -1, 12) || nearWedge(x, z) || TWELVE.has(x, z, 3, 23, 12, 26) || TWELVE.has(x, z, 72, 92, 12, 22);
/** Cars and lamps are set by hand here. */
export const own122 = (x: number, z: number) => TWELVE.has(x, z, -4, 97, 4, 17.6) || nearWedge(x, z);
const MID_122 = 5.7;
export const CARS_122 = [
  ...[[4, 5, 0], [15.5, 0, 0], [21.3, 6, 1], [27.2, 2, 0], [38.5, 1, 0], [44.4, 0, 1], [50.2, 3, 0], [62, 4, 0], [67.8, 0, 0], [73.6, 1, 1], [85.5, 6, 0]].map(([s, type, turn]) => ({ p: TWELVE.at(s, kerb12(s) + 1.15), yaw: TWELVE.yaw + turn * Math.PI, type })),
  ...[[0, 2, 1], [1, 0, 0], [2, 4, 1], [3, 6, 1], [4, 5, 0], [6, 0, 1], [7, 1, 1]].map(([i, type, turn]) => ({ p: LOT_122.at(5 + (i + 0.5) * 2.6, MID_122), yaw: Math.atan2(LOT_122.n[0], LOT_122.n[1]) + turn * Math.PI, type })),
].map(({ p, yaw, type }) => ({ x: p[0], z: p[1], yaw: yaw + Math.sin(p[0] * 7) * 0.025, type }));
export const LAMPS_122 = [[21.9, 15.2], [64, kerb12(64) + 7.1], [87.5, kerb12(87.5) + 7.2]].map(([s, o]) => { const [x, z] = TWELVE.at(s, o); return { x, z, yaw: Math.atan2(-TWELVE.n[0], -TWELVE.n[1]) }; });
export const TREES_122: [number, number, number, number][] = [[1, 7, 3, 0.8], [18.4, 3.9, 2, 0.72], [25.4, 4.3, 0, 0.85], [40.2, 4.4, 2, 0.7], [47.9, 4.8, 3, 0.8], [66.4, 3.6, 2, 0.72], [73.9, 4.6, 0, 0.88], [85.8, 6.6, 3, 0.8], [92.4, 5.2, 2, 0.75],
  [1.5, 20, 3, 0.9], [13, 27.4, 0, 0.95], [22.3, 23.5, 3, 0.75], [68, 22.4, 3, 0.85], [72, 25, 2, 0.8], [76.5, 22.8, 0, 0.95], [81, 25.5, 3, 0.9], [87, 23, 2, 0.8], [64.5, 26, 0, 0.9]].map(([s, o, kind, k]) => [...TWELVE.at(s, o), kind, k]);
const WALKS_BACK_121: P2[][] = [BACK_121.quad(0.2, 130.4, 0.3, 1.7), INNER_121.quad(-0.6, 34.4, 0.3, 1.7), BACK_121.quad(DOORS_BACK_121[1] - 3.4, DOORS_BACK_121[1] + 1.2, 1.6, 2.1)];
/** Slabs from the drive to the stair of the atelier. */
const PAVED_121: P2[][] = [BACK_121.quad(DOORS_BACK_121[0] - 1.05, DOORS_BACK_121[0] + 0.2, 1.6, mid121(30) - 3.1)];
/** In front of 12 к2 and 12 к1: ways to the doors with porches and benches, kept free of bushes, and a wider place kept free of trees, whose crowns would hide the doors. */
export const front12 = {
  door: (x: number, z: number) => door121(x, z) || bare121(x, z) || DOORS_12.some((s) => TWELVE.has(x, z, s - 4.6, s + 6, -1, 11)),
  open: (x: number, z: number) => { if (door121(x, z) || lawn121(x, z) || lawn122(x, z) || DOORS_121.some(([t, s]) => t.has(x, z, s - 6.5, s + 6.5, -1, 17))) return true; const [s, o] = TWELVE.of(x, z); return o > -1 && o < 13 && s > -2 && s < 96 && (o > kerb12(s) - 3.2 || DOORS_12.some((d) => Math.abs(d - s) < 7.5)); },
  walk: (x: number, z: number) => [...WALKS_12, ...WALKS_121].some((p) => inside(x, z, p)) || lawn121(x, z) || lawn122(x, z),
};
/** Drive behind 2 к2, metres from its middle, away from the house. */
const EAST = strip([8.51, -51.42], [49.41, 86.44], true);
/** Drive between house 4 and 2 к1, metres from its middle towards house 4. */
const FOUR = strip([-97.26, 10.31], [-136.73, 54.68], false);
/** Court west of house 4, metres from the mapped line, north-eastwards. */
const COURT = strip([-210.87, 4.7], [-167.34, 41.5], true);
/** Car park by the sports field, metres from the drive's middle. */
const FIELD = strip([-192.12, -77.63], [-151.05, -41.09], false);
const BLUE_DOORS = [10.9, 32.8, 54.7, 76.6, 98.5, 120.5];
/** Doors of offices on the ground floor by entrance 1 of 2 к1, from a photo: metres along the wall, colour. */
export const SIDE_DOORS = [{ s: 4.38, color: 0x8b9092 }, { s: 23.36, color: 0x4b2d25 }];
/** Yard side of the short wing of 2 к1, metres from the wall: lawn up to the kerb of the drive at 9.4. */
const BLUE_WING = strip([-30.9, 151.91], [20.31, 93], true);
const WING_DOORS = [13, 39, 65.1];
/** Entrance in the stepped outer corner of 2 к1, metres from its wall, and the asphalt in front of it down to the drive. */
const CORNER = strip([-29.34, 169.32], [-24, 163.17], false);
const CORNER_LOT: P2[] = [[-26.3, 173.3], [-21.9, 168.3], [-19, 169], [-13.8, 173.2], [-12.8, 176.8], [-17.8, 183.8], [-19, 193.1], [-29, 188.6], [-31.5, 177]];
/**
 * Drive from entrance 1 of 2 к2 to 2 к1, metres from the school fence: parking 1–5, drive to the kerb at 10,
 * pavement 10–12, a strip of lawn with trees, the green kindergarten fence at 14.2.
 */
const LANE = strip([-11.16, -98.15], [-92.86, -0.73], true);
const LANE_MID = 6.8, LANE_END: P2 = LANE.at(127, LANE_MID);
/** Asphalt around the transformer house of 2 к2, round the green island between the two rows of cars. */
const LOT: P2[] = [
  LANE.at(43, 9), LANE.at(84, 9), LANE.at(84, 20.6), LANE.at(74, 20.6), [-29.5, -18.5], HOUSE.at(30, 22), HOUSE.at(13, 22), HOUSE.at(13, 24.2), HOUSE.at(3.2, 24.2), HOUSE.at(0.5, 22.9), HOUSE.at(-5, 15),
];
/** Pavement from entrance 1 round the north end of the house to the drive behind it, and the one along the kindergarten fence to 2 к1. */
const NORTH_WALK: P2[] = [HOUSE.at(-6, 11.5), HOUSE.at(-9, 11.5), LANE.at(40, 10.8), LANE.at(4.6, 11.5), LANE.at(6.2, 13.5), LANE.at(38, 12.8), HOUSE.at(-7.6, 9.2), HOUSE.at(-6, 8.4)];
/** Drive between 2 к2 and 2 к1 out to Зональная, metres from its middle towards 2 к2, and the pavements on both sides of it. */
const PASS = strip([9.91, 85.61], [49.41, 86.44], true);
const PASS_WALKS: P2[][] = [
  [HOUSE.at(128, 8.4), HOUSE.at(128, 11.5), [12.7, 80.5], [12.8, 82.7], [14.6, 83.2], [44.6, 83.2], [43.9, 80.9], [17, 80.5], [15.9, 79.6]],
  [BLUE_WING.at(5, 9.2), BLUE_WING.at(73.5, 9.25), [12.6, 88.8], [49, 89.5], [47.7, 91.8], [16.3, 91.1], BLUE_WING.at(73.5, 6.6), BLUE_WING.at(5, 6.6)],
];
const LANE_WALK: P2[] = [LANE.at(55, 9.9), LANE.at(127, 9.9), LANE.at(170, 6.9), LANE.at(170, 8.9), LANE.at(127, 12), LANE.at(55, 12)];
for (const f of town.barriers) { move(f.pts, [-62.43, -20.04], LANE.at(92.7, 14.2)); move(f.pts, [-103.56, 30.85], LANE.at(158, 14.2)); }
// the kindergarten fence starts at its northern corner; open it at the wicket and at the vehicle gate
{
  const ring = town.barriers.find((b) => b.style === 'solid' && b.pts.length === 9)!, p = ring.pts, { wicket, drive } = GARDEN_GATES;
  town.barriers.push({ ...ring, pts: [wicket[1], ...p.slice(3, 8), drive[0]] }, { ...ring, pts: [drive[1], p[8]] });
  ring.pts = [...p.slice(0, 3), wicket[0]];
}
for (const r of town.roads) {
  if (isCarRoad(r)) {
    move(r.pts, [-97.26, 10.31], LANE_END);
    move(r.pts, [-136.73, 54.68], FOUR.at(53.7, 0)); move(r.pts, [-68.67, 111.67], BLUE_YARD.at(76.5, 9.7)); move(r.pts, [-35.05, 139.82], BLUE_YARD.at(120.4, 9.7));
    move(r.pts, [-135.18, 98.96], BLUE_BACK.at(18.2, 11.5)); move(r.pts, [-94.1, 133.74], BLUE_BACK.at(72, 11.5)); move(r.pts, [-92.34, 135.23], BLUE_BACK.at(74.4, 11.5));
    move(r.pts, [-188.92, 23.23], COURT.at(28.7, -3));
  } else {
    move(r.pts, [-68.67, 111.67], BLUE_YARD.at(83, 13)); move(r.pts, [-92.34, 135.23], BLUE_BACK.at(74.4, 14.9));
    move(r.pts, [32.95, -28.43], [29, -29]); move(r.pts, [23.75, -43.16], [21.5, -41]);
  }
}
const NEAR_ASPHALT: P2[][] = [
  BLUE_YARD.quad(-4, 124, 6.2, 13), BLUE_YARD.quad(22, 82, 12.9, 17.9), BLUE_YARD.quad(84, 104, 12.9, 17.9), BLUE_YARD.quad(22, 45, 17, 27.2), BLUE_YARD.quad(-12, 27.5, 22, 31), BLUE_YARD.quad(1.5, 7.5, 12.8, 16.2),
  WEDGE_122, LOT_122.quad(4, 26.8, 0, 8.3), CORNER_LOT, BLUE_BACK.quad(18, 50, 14, 29), BLUE_BACK.quad(138, 157, 1.5, 9),
  EAST.quad(4, 124, -5.2, 0), EAST.quad(16, 24, 0, 8.2), EAST.quad(50, 74, 0, 8.2), EAST.quad(78, 86, 0, 8.2),
  FOUR.quad(24, 92, 0, 5.2), FOUR.quad(66, 82, -8.4, 0),
  COURT.quad(6, 52, -7.6, 0.5), COURT.quad(31, 45, 0, 6.6), COURT.quad(20.5, 26.5, 0, 4.4),
  FIELD.quad(11.5, 32, 0, 18), FIELD.quad(32, 55, 0, 9.5), [LANE.at(2, 5.8), LANE.at(9, 1), LANE.at(121, 1), LANE.at(124, 5), LANE.at(60, 6)], LOT,
];
const nearOwn = (x: number, z: number) => BLUE_YARD.has(x, z, -13, 126, 3, 32) || BLUE_BACK.has(x, z, -2, 160, 1, 30) || EAST.has(x, z, 2, 130, -7, 9)
  || FOUR.has(x, z, 20, 94, -9, 7) || COURT.has(x, z, 5, 53, -9, 8) || FIELD.has(x, z, 9, 56, -5, 19) || LANE.has(x, z, 3, 172, 0.3, 14.4) || inside(x, z, LOT);

const between = [-12, ...ISLANDS.flat(), 131];
export const YARD = {
  asphalt: [HOUSE.quad(-12, 134, KERB, BAY), ...[0, 2, 4, 6, 8].map((i) => HOUSE.quad(between[i], between[i + 1], KERB, BACK)), SOUTH.quad(7, 65, 1, 8.6), ...NEAR_ASPHALT, ...FORECOURTS.asphalt, NORTH_GROUND.court, ...MAGNIT_GROUND.asphalt],
  /** Paths of slabs. */
  paved: PAVED_121,
  /** Drives painted over the pavements they cross. */
  drives: GARDEN_GROUND.drives,
  /** Grass where the map would put a pavement beside the street. */
  lawns: [...GATE_GROUND.lawns, ...MAGNIT_GROUND.lawns],
  /** Asphalt pavement along the kerb and the paths to the entrances, behind a kerb. */
  walks: [...GATE_GROUND.walks, HOUSE.quad(55.6, 57.6, BAY, FENCE + 0.6), ...GARDEN_GROUND.walks, NORTH_WALK, LANE_WALK, ...PASS_WALKS, HOUSE.quad(-6.2, 129, 8.4, KERB + 0.1), ...ENTRANCES.map((e) => HOUSE.quad(e.s - 3.1, e.s + 3.1, 1, KERB)),
    BLUE_YARD.quad(-2, 124, 3.8, 6.3), ...BLUE_DOORS.map((s) => BLUE_YARD.quad(s - 2.6, s + 4.3, 1, 6.2)), ...WING_DOORS.map((s) => BLUE_WING.quad(s - 2.6, s + 4.3, 1, 8.7)), ...SIDE_DOORS.map((d) => BLUE_YARD.quad(d.s - 0.9, d.s + 0.9, 1, 4)), BLUE_BACK.quad(0, 134, 0.6, 2.2), CORNER.quad(-1.4, 7.9, 0.3, 5), ...FORECOURTS.walks, ...CORNER_WALKS, ...WALKS_12, ...WALKS_121, ...WALKS_BACK_121, ...NORTH_GROUND.walks, ...MAGNIT_GROUND.walks, ...SCHOOL_GROUND.walks, ...GROUND_10.walks, ...SHOP_GROUND.walks],
  /** No kerbs here: paths and drives go through on the level. */
  flush: [HOUSE.quad(55.7, 57.5, BAY, FENCE + 1), ...GARDEN_GROUND.flush, ...MAGNIT_GROUND.flush],
  /** Kept free of random trees; the lawn and the islands are planted by hand. */
  noTrees: [...GATE_GROUND.noTrees, ...FORECOURTS.noTrees, PASS.quad(2, 36, -9, 12), ...GARDEN_GROUND.noTrees, BLUE_WING.quad(0, 78, 0, 9.4), CORNER.quad(-4, 9, 0, 6), LANE.quad(3, 172, 0.3, 14.4), HOUSE.quad(-14, 136, 0, FENCE + 0.8), SOUTH.quad(6, 66, 0, 10), SAND, BLUE_YARD.quad(-5, 125, 0, 18.6), BLUE_BACK.quad(-2, 160, 0, 15.4), ...NEAR_ASPHALT, ...FORECOURTS.asphalt, ...FORECOURTS.walks, ...MAGNIT_GROUND.asphalt, ...MAGNIT_GROUND.walks, ...MAGNIT_GROUND.noTrees, ...SCHOOL_GROUND.noTrees, ...GROUND_10.noTrees, ...SHOP_GROUND.noTrees],
  /** Porches, their paths and benches: no bushes here. */
  porch: (x: number, z: number) => HOUSE.has(x, z, -12.5, -1, -1, 3.2) || GROUND_10.porch(x, z) || BLUE_YARD.has(x, z, -2, 3, -1, 7) || SIDE_DOORS.some((d) => BLUE_YARD.has(x, z, d.s - 2, d.s + 2, -1, 7)) || CORNER.has(x, z, -4, 9, -1, 7) || ENTRANCES.some((e) => HOUSE.has(x, z, e.s - 6, e.s + 4.5, -1, 11)) || BLUE_DOORS.some((s) => BLUE_YARD.has(x, z, s - 8.5, s + 8.5, -1, 7)) || WING_DOORS.some((s) => BLUE_WING.has(x, z, s - 8.5, s + 5.5, -1, 10)),
  /** Places where cars and lamps are set by hand. */
  own: (x: number, z: number) => DOORS_121.some(([t, s]) => t.has(x, z, s - 5.5, s + 5.5, 0, 21)) || GROUND_10.own(x, z) || PASS.has(x, z, 1, 40, -6, 6.5) || HOUSE.has(x, z, -13, 136, 3, 25) || SOUTH.has(x, z, 6, 66, 1, 10) || WING_DOORS.some((s) => BLUE_WING.has(x, z, s - 5.5, s + 7, 0, 12)) || nearOwn(x, z) || [...FORECOURTS.asphalt, ...FORECOURTS.walks, ...MAGNIT_GROUND.asphalt, ...MAGNIT_GROUND.walks].some((p) => inside(x, z, p)),
};

/** Parked cars: along the kerb by the house, and nose to the drive in the bays. */
export const yardCars = () => layout().cars;
/** The painted lines between the bays. */
export const parkingRows = () => layout().rows;
function layout() {
  const rows: { line: [P2, P2]; worn: number }[] = [];
  const r = rng(202), out: { x: number; z: number; yaw: number; bay: boolean }[] = [];
  const put = (p: P2, yaw: number, bay: boolean) => out.push({ bay, x: p[0], z: p[1], yaw: yaw + (r() - 0.5) * 0.05 });
  for (let s = -8; s < 128; s += 5.5) {
    if (r() < 0.1 || ENTRANCES.some((e) => Math.abs(e.s - s) < 4)) continue;
    put(HOUSE.at(s, KERB + 1.12), HOUSE.yaw + (r() < 0.3 ? Math.PI : 0), false);
  }
  // `side` is where the drive lies from the bays: -1 towards the strip's line, 1 away from it
  const bays = (strip: Strip, s0: number, s1: number, mid: number, side = -1) => {
    const nose = Math.atan2(strip.n[0] * side, strip.n[1] * side), n = Math.floor((s1 - s0) / 2.6), w = (s1 - s0) / n, worn = 0.42 + ((Math.abs(s0 * 7.3 + mid * 3.1) % 1) * 0.22);
    for (let i = 0; i <= n; i++) rows.push({ line: [strip.at(s0 + w * i, mid - 2.5), strip.at(s0 + w * i, mid + 2.5)], worn });
    for (let i = 0; i < n; i++) if (r() > 0.1) put(strip.at(s0 + w * (i + 0.5), mid + (r() - 0.5) * 0.3), nose + (r() < 0.25 ? Math.PI : 0), true);
  };
  for (const [s0, s1] of [[0, 13], [21, 51.2], [58, 83.8], [87.2, 110.2], [121.4, 129.6]]) bays(HOUSE, s0, s1, 20.4);
  bays(SOUTH, 18.6, 64, 6);
  const kerbside = (strip: Strip, s0: number, s1: number, o: number, gaps: number[] = [], empty = 0.15) => {
    for (let s = s0; s < s1; s += 5.6) if (r() > empty && !gaps.some((g) => Math.abs(g - s) < 4)) put(strip.at(s, o), strip.yaw + (r() < 0.3 ? Math.PI : 0), false);
  };
  for (const s of [17, 23, 28.8]) put(PASS.at(s, -2.15), PASS.yaw, true);
  kerbside(BLUE_YARD, 2, 120, 7.3, BLUE_DOORS);
  bays(BLUE_YARD, 22.5, 81.5, 15.4); bays(BLUE_YARD, 84.5, 103.5, 15.4); bays(BLUE_YARD, 8, 21, 28.4);
  kerbside(BLUE_BACK, 4, 130, 9.4); bays(BLUE_BACK, 20, 47, 18.7, 1); bays(BLUE_BACK, 139.5, 150, 4.6, 1);
  for (const p of [[-19.3, 181.4], [-20.6, 184.3], [-21.9, 187.2]] as P2[]) put(p, 1.05 + Math.PI, true);
  kerbside(EAST, 8, 122, -4.1, [], 0.3); bays(EAST, 50.5, 73.5, 5.7); bays(EAST, 78.4, 85.6, 5.7); bays(EAST, 16.4, 23.6, 5.7);
  kerbside(FOUR, 28, 90, 4.1); bays(FOUR, 66.5, 81.5, -5.8, 1);
  bays(COURT, 31.5, 44.5, 4); kerbside(COURT, 11, 50, -6.5, [], 0.3);
  bays(FIELD, 12.8, 31.5, 7.3); bays(FIELD, 21, 31.5, 15.3);
  bays(HOUSE, 4.4, 12.8, 26.6, 1);
  bays(LANE, 51, 64, 3.2, 1); bays(LANE, 72, 82.4, 3.2, 1); bays(LANE, 98, 106, 3.2, 1); kerbside(LANE, 12, 34, 9.7, [], 0.35);
  out.push(...MAGNIT_GROUND.cars);
  for (let i = 0; i <= 8; i++) rows.push({ line: [LOT_122.at(5 + i * 2.6, MID_122 - 2.5), LOT_122.at(5 + i * 2.6, MID_122 + 2.5)], worn: 0.5 });
  rows.push(...MAGNIT_GROUND.bays.map((line) => ({ line, worn: 0.4 })));
  return { cars: out, rows };
}

/** Birches and a few broad trees on the lawn under the windows: [x, z, species, size]. */
export function yardTrees() {
  const out: [number, number, number, number][] = [];
  const row: [number, number, number, number][] = [[6.8, 5.6, 0, 0.95], [9.6, 6.8, 1, 0.8], [13.2, 5.4, 0, 1.05], [16, 6.6, 2, 0.75]];
  ENTRANCES.forEach((e, i) => row.forEach(([s, o, kind, k], j) => {
    if ((i * 3 + j) % 5 === 4 || e.s + s > 126) return;
    const p = HOUSE.at(e.s + s + ((i * 7 + j * 3) % 5) * 0.3, o);
    out.push([p[0], p[1], i % 2 && j === 0 ? 2 : kind, k * (0.92 + ((i + j) % 3) * 0.07)]);
  }));
  for (const [s, o, kind] of [[-7, 6, 3], [54.2, 20.8, 0], [85.9, 21, 2]]) { const p = HOUSE.at(s, o); out.push([p[0], p[1], kind, 0.95]); }
  for (const [s, o, kind, k] of [[95, 13.2, 3, 0.9], [102, 13, 2, 0.95], [110, 13.3, 3, 0.8], [119, 13, 0, 0.9], [130, 13, 2, 1], [142, 12.6, 0, 0.85], [158, 12.2, 3, 0.9], [90, 13.3, 2, 0.8], [27, 14.2, 2, 0.85], [13, 17.5, 0, 1.05]]) { const p = LANE.at(s, o); out.push([p[0], p[1], kind, k]); }
  // along the pavements between 2 к2 and 2 к1: broad trees and pines on the lawn of 2 к2, birches by the wing
  for (const [s, o, kind, k] of [[9.5, 8.6, 2, 0.85], [7.6, 12.4, 6, 0.95], [14.2, 11.2, 6, 1.05], [22, 12.6, 6, 0.9], [18.8, 7.6, 3, 0.95], [25, 8.2, 2, 1], [31, 7.4, 3, 0.8]]) { const p = PASS.at(s, o); out.push([p[0], p[1], kind, k]); }
  for (const [s, o, k] of [[56.2, 5.2, 0.95], [73.5, 4.4, 1.05]]) { const p = BLUE_WING.at(s, o); out.push([p[0], p[1], 0, k]); }
  out.push(...GARDEN_GROUND.trees, ...MAGNIT_GROUND.trees);
  BLUE_DOORS.forEach((m, i) => [-8.8, 9.6].forEach((o, j) => { const s = m + o, p = BLUE_YARD.at(s, 2.9); if ((i + j) % 4 < 3 && !SIDE_DOORS.some((d) => Math.abs(d.s - s) < 2.5)) out.push([p[0], p[1], (i + j) % 2 ? 2 : 0, 0.7]); }));
  return out;
}

const BLUE = 0x1f4f9a, GREY = 0xb3b6b4;
/** Shelter for rubbish containers; the open side looks along local +z. */
function binShelter(roof: number, L: number) {
  const g: THREE.BufferGeometry[] = [], P = L * 0.24, D = 2.7, H = 2.25;
  const ribs = (w: number, h: number, x: number, y: number, z: number, turn: boolean, c: number) => {
    g.push(turn ? box(0.03, h, w, x, y, z, c) : box(w, h, 0.03, x, y, z, c));
    for (let i = 0.12; i < w; i += 0.24) g.push(turn ? box(0.075, h, 0.09, x, y, z - w / 2 + i, c) : box(0.09, h, 0.075, x - w / 2 + i, y, z, c));
  };
  ribs(L, 1.35, 0, 0.72, -D / 2, false, GREY);
  ribs(D, 1.35, -L / 2, 0.72, 0, true, BLUE); ribs(D, 1.35, L / 2, 0.72, 0, true, roof === GREY ? BLUE : 0xe2c21c);
  ribs(P, 1.35, -L / 2 + P / 2, 0.72, D / 2, false, BLUE); ribs(P, 1.35, L / 2 - P / 2, 0.72, D / 2, false, GREY);
  for (const x of [-L / 2, -L / 2 + P, L / 2 - P, L / 2]) for (const z of [-D / 2, D / 2]) g.push(box(0.08, H, 0.08, x, H / 2, z, BLUE));
  for (const z of [-D / 2, D / 2]) for (const y of [1.75, H]) if (y === H || z < 0) g.push(box(L, 0.07, 0.07, 0, y, z, BLUE));
  for (const x of [-L / 2, L / 2]) for (const y of [1.75, H]) g.push(box(0.07, 0.07, D, x, y, 0, BLUE));
  g.push(box(L + 0.4, 0.04, D + 0.4, 0, H + 0.08, 0, roof));
  for (let i = 0.15; i < L + 0.3; i += 0.3) g.push(box(0.1, 0.09, D + 0.4, -L / 2 - 0.2 + i, H + 0.09, 0, roof));
  // containers
  [[-2.75, 0x24282b], [-0.95, 0x1d4fa3], [0.85, 0x24282b], [2.65, 0x2a2e30]].slice(0, Math.floor((L - 0.4) / 1.8)).map(([x, c], i, all) => [(i - (all.length - 1) / 2) * 1.6, c]).forEach(([x, c]) => g.push(box(1.35, 1.0, 1.05, x, 0.68, -0.4, c), box(1.42, 0.1, 1.12, x, 1.22, -0.4, c), ...[-0.5, 0.5].map((o) => box(0.12, 0.16, 0.8, x + o, 0.1, -0.4, 0x111111))));
  return merge(g);
}

const flat = (pts: P2[], hole: P2[] | null, y: number, mat: THREE.Material) => {
  const v = (p: P2) => new THREE.Vector2(p[0], -p[1]), shape = new THREE.Shape(pts.map(v));
  if (hole) shape.holes.push(new THREE.Path(hole.map(v)));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0), mat);
  m.receiveShadow = true;
  return m;
};

export function buildYard(scene: THREE.Scene, col: Collision) {
  const mat = painted(), kitMat = equipment();

  // rubbish shelters
  for (const [strip, s, o, roof, len] of [[HOUSE, 16, 19.4, GREY, 5], [HOUSE, 113.8, 19.4, GREY, 5], [SOUTH, 12.6, 5.9, 0xe2c21c, 8], [BLUE_YARD, 4.4, 14.6, 0xe2c21c, 5], [COURT, 23.5, 2.8, 0xe2c21c, 5]] as const) {
    const [x, z] = strip.at(s, o), yaw = Math.atan2(-strip.n[0], -strip.n[1]);
    const m = new THREE.Mesh(binShelter(roof, len), mat);
    m.position.set(x, 0, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true;
    scene.add(m);
    col.box(x, z, len / 2 + 0.05, 1.4, yaw, 2.3);
    for (const [text, u] of [['ВТОРСЫРЬЁ', -1], ['СМЕШАННЫЕ ОТХОДЫ', 1]] as const) {
      const w = len * 0.24 - 0.2, b = sign(text, w, w * 0.3, u < 0 ? '#1d4fa3' : '#7d8486', '#ffffff');
      b.position.set(u * len * 0.38, 0.95, 1.41); m.add(b);
    }
  }

  // lamps stand on the islands, and behind the bays on the south drive
  const lamp = merge([cyl(0.15, 0.1, 7.6, 0, 3.8, 0, 0xa09c93), cyl(0.2, 0.18, 1.1, 0, 0.55, 0, 0xe4e2dc), box(0.06, 0.06, 1.7, 0, 7.6, 0.8, 0x8d9194), box(0.26, 0.12, 0.6, 0, 7.6, 1.8, 0x3a3e41)]);
  const posts: THREE.Matrix4[] = [];
  // a lamp leans over its strip's line, or away from it when `turn` is set
  for (const [strip, s, o, turn] of [[HOUSE, 19.8, 19], [HOUSE, 52.4, 19], [HOUSE, 85, 19], [HOUSE, 119.6, 19], [SOUTH, 32, 9], [SOUTH, 60, 9], [BLUE_YARD, 14, 14], [BLUE_YARD, 60, 18.7], [BLUE_YARD, 105.5, 14.4], [BLUE_BACK, 60, 15.5], [BLUE_BACK, 92, 15.5], [BLUE_BACK, 124, 15.5],
    [EAST, 34, 4], [EAST, 98, 4], [FOUR, 44, 6], [FOUR, 78, 6], [COURT, 28, -8.3, 1], [FIELD, 26, -4.2, 1], [PASS, 21.5, 5.7], [LANE, 48, 0.65, 1], [LANE, 90, 0.65, 1], [LANE, 136, 11.6]] as [Strip, number, number, number?][]) {
    const [x, z] = strip.at(s, o);
    posts.push(place(x, 0, z, Math.atan2(-strip.n[0], -strip.n[1]) + (turn ? Math.PI : 0))); col.disc(x, z, 0.16);
  }
  scene.add(instanced(lamp, mat, posts));

  // road signs by the turn to entrance 1: parking on the island, no stopping and parking at the junction
  const signs: THREE.BufferGeometry[] = [], blue = 0x1f56a8, red = 0xc22a26, white = 0xf0f1ef;
  for (const [strip, s, o, kind] of [[HOUSE, 2.6, 23.5, 0], [HOUSE, 7, 23.5, 1], [LANE, 20, 13.8, 0]] as const) {
    const [x, z] = strip.at(s, o), yaw = Math.atan2(-strip.n[0], -strip.n[1]), g = [cyl(0.035, 0.035, 2.9, 0, 1.45, 0, 0x9aa0a3)];
    if (kind) g.push(cyl(0.35, 0.35, 0.02, 0, 0, 0, 0x9aa0a3).rotateX(Math.PI / 2).translate(0, 2.6, 0.028), cyl(0.35, 0.35, 0.03, 0, 0, 0, red).rotateX(Math.PI / 2).translate(0, 2.6, 0.05), cyl(0.28, 0.28, 0.03, 0, 0, 0, blue).rotateX(Math.PI / 2).translate(0, 2.6, 0.06), box(0.6, 0.07, 0.02, 0, 0, 0.08, red).rotateZ(-Math.PI / 4).translate(0, 2.6, 0));
    else g.push(box(0.6, 0.6, 0.03, 0, 2.6, 0.05, blue), box(0.07, 0.38, 0.02, -0.08, 2.6, 0.075, white), box(0.2, 0.07, 0.02, 0.02, 2.755, 0.075, white), box(0.2, 0.07, 0.02, 0.02, 2.6, 0.075, white), box(0.07, 0.2, 0.02, 0.12, 2.68, 0.075, white));
    signs.push(merge(g).rotateY(yaw).translate(x, 0, z)); col.disc(x, z, 0.06);
  }
  const signMesh = new THREE.Mesh(merge(signs), mat); signMesh.castShadow = true; scene.add(signMesh);

  // doors of the two transformer houses
  const doors: THREE.BufferGeometry[] = [];
  for (const [num, parts] of [['2 к2 с2', [[0.2, 3, 2.1], [0.55, 0.95, 2], [0.86, 2.4, 2.1]]], ['2 к1 с1', [[0.28, 2.3, 2.2], [0.74, 2.3, 2.2]]]] as const) {
    const b = town.buildings.find((q) => q.num === num);
    if (!b) continue;
    const [p, q] = b.outer, L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
    for (const [t, w, h] of parts) {
      const yaw = Math.atan2(dz, -dx), x = p[0] + dx * L * t, z = p[1] + dz * L * t;
      doors.push(merge([box(w, h, 0.1, 0, h / 2 + 0.1, 0, 0x2b5f9e), box(0.04, h, 0.12, 0, h / 2 + 0.1, 0, 0x1f4778), box(w, 0.4, 0.1, 0, h + 0.4, 0, 0x9b8f72)]).rotateY(yaw).translate(x, 0, z));
    }
  }
  if (doors.length) { const m = new THREE.Mesh(merge(doors), mat); m.receiveShadow = true; scene.add(m); }

  // playground: red rubber in the middle (from the ground mask), a green border around it
  const cx = PLAYGROUND.reduce((s, p) => s + p[0], 0) / 4, cz = PLAYGROUND.reduce((s, p) => s + p[1], 0) / 4;
  const green = new THREE.Color(0.07, 0.17, 0.06), turf = patchy(green, green, 'grass', 0.95);
  scene.add(flat(PLAYGROUND, PLAYGROUND.map(([x, z]): P2 => [cx + (x - cx) * 0.72, cz + (z - cz) * 0.72]), 0.02, turf));
  const face = Math.atan2(PLAYGROUND[1][0] - PLAYGROUND[0][0], PLAYGROUND[1][1] - PLAYGROUND[0][1]) - Math.PI / 2, k = Math.cos(face), q = Math.sin(face);
  const things: [THREE.BufferGeometry, number, number, number, number, number][] = [
    [playTowers(), 0, -0.6, 0, 3.6, 0.8], [swings(), 5.6, 2.2, 1.2, 1.8, 0.3], [monkeyBars(), -5.2, -0.8, 1.4, 1.6, 0.5],
    [springer(0x2f6fb0), -2.6, 5, 0.6, 0.2, 0.3], [springer(0xe7b71c, true), -0.4, 5.8, -0.5, 0.2, 0.3],
    [yardBench(), 1.4, -5.2, 0, 1, 0.3], [yardBench(), 4.2, 6, Math.PI, 1, 0.3],
  ];
  const kit: THREE.BufferGeometry[] = [];
  for (const [g, u, v, turn, hx, hz] of things) {
    const x = cx + u * k + v * q, z = cz - u * q + v * k;
    if (u === 5.6) moving('swing', place(x, 0.02, z, face + turn));
    kit.push(g.rotateY(face + turn).translate(x, 0.02, z));
    col.box(x, z, hx, hz, face + turn, 2);
  }
  const play = new THREE.Mesh(merge(kit), kitMat);
  play.castShadow = play.receiveShadow = true;
  scene.add(play);

  // fenced sand area behind the house
  const sand = patchy(new THREE.Color(0.4, 0.27, 0.15), new THREE.Color(0.56, 0.41, 0.25), 'soil', 1);
  scene.add(flat(SAND, null, 0.02, sand));
  const seats: THREE.Matrix4[] = [];
  for (const [x, z, yaw] of [[30.4, -64.6, 0], [34.3, -46, -2.2], [26.4, -51.6, 2.9], [21.5, -42.5, -1.1]]) { seats.push(place(x, 0.02, z, yaw)); col.box(x, z, 1, 0.3, yaw, 0.9); }
  scene.add(instanced(yardBench(), kitMat, seats));
}
