import { mirrors } from './around';
import { LAYER } from './view';
import * as THREE from 'three/webgpu';
import { town, inPlay, centroid, rng, type Building, type P2 } from './map';
import { alongWall, weathered } from './wear';
import { AMOUNT, nearby, masonry, onBox, surfaceAt, layer } from './textures';
import { T, noiseTexture, box, cyl, merge, paint, place, painted, instanced, sign } from './util';
import type { Collision } from './collision';
import { RECESS } from './places';
import { walls10, LOBBY_DEPTH, OFFICE_10 } from './house10';
import { walls7, boxLoggia, roundBalcony, taken7, foot7, DEEP_7, ROUND_FROM } from './house7';
import { SIDE_DOORS, backDoor, entranceAt } from './yard';
import { buildLobbies, type Lobby } from './lobby';
import { buildEntrances } from './entrance';
import { DOORWAY, Stairwell } from './stairwell';
import { shopAt } from './frontshops';
import { flatGlass } from './rooms';
import { buildEndCorner, buildEnds, type End } from './endwall';
import { Balconies } from './balcony';
import { equipment, slatBench, yardBench } from './play';

/** How one bay (a vertical strip of wall) looks. */
const PLAIN = 0, TILED = 1, STAIR = 2, SMOOTH = 3;
/** 2 к1, from photos: white tiles with blue insets round a window, round the stairwell, and none at all. */
const BLUE_WINDOW = 4, BLUE_STAIR = 5, WHITE_TILES = 6;
/** House 6, from a photo: panels with upright ribs between smooth bands. */
const RIBBED = 7;
/** Blank wall whose windows are made by hand elsewhere: no streaks from sills. */
const BARE = 8;
/** Courses of bricks; big square cladding tiles. */
const BRICK = 9, SLABS = 10;
/** Plaster without floors or windows: water runs down from the roof only. */
const BLANK = 11;
/** Big blocks with deep joints, on the lower floors of 7 к1. */
const BLOCKS = 12;

interface Style {
  fh: number; bay: number; plinth: number; top: number;
  base: number; accent: number; plinthColor: number;
  win: [number, number]; loggia: number; seams: number;
  /** Letters repeat along the facade: W window, D wide window, N narrow one, A window in an accent panel, L loggia, O open recess, S stairwell, _ blank. */
  street: string; yard: string; end: string;
  /** Walls up to this length take the `end` letters. */
  endMax: number;
  /** Houses of the northern part. Letters there also: B rounded glazed bay, G open gallery, E window over an entrance. The row of letters is centred on every wall. */
  free?: boolean;
  /** Colour and look of the wall behind single letters, `W` for those not named. */
  skins?: Record<string, [number, number]>;
  /** Belts over all letters: from floor, to floor, colour, look; below zero counts from the top; the letters it belongs to, if not all. */
  bands?: [number, number, number, number, string?][];
  /** Colour of the rounded bays. */
  bulge?: number;
}
const S = (s: Partial<Style>): Style => ({
  fh: 2.8, bay: 3.3, plinth: 0.9, top: 0.9, base: 0xe6e5e0, accent: 0xe0b23a, plinthColor: 0x6f6e6c,
  win: [1.5, 1.45], loggia: 0xd9d9d6, seams: 1, street: 'W', yard: 'W', end: '_W_', endMax: 0, ...s,
});
const STYLES: Record<string, Style> = {
  white: S({ endMax: 20, yard: 'WWWSWWW', street: 'LWWLWWL', accent: 0xcb7a22, base: 0xcfc8b7, plinth: 1.2, plinthColor: 0x57585c }),
  blue: S({ endMax: 20, base: 0xc3c6c2, accent: 0x3f7f99, loggia: 0xc9c6bb, street: 'ALLALLA', yard: 'AAASAAA', end: '____', win: [1.45, 1.45], plinth: 1.1, plinthColor: 0x2a2c30 }),
  slab: S({ endMax: 20, base: 0xd3d5d3, loggia: 0xe6e5e0, bay: 3.06, street: 'LLLLLLLLLLLL', yard: 'WWWWWLLWWWWW', end: '_W__W', win: [1.9, 1.5], plinth: 1.2, plinthColor: 0x25272a, top: 1.4 }),
  ribbed: S({ endMax: 20, base: 0xc2c7ca, loggia: 0xd2d5d5, bay: 3.06, street: 'LLLLLLLLLLLL', yard: 'DNDNDOODNDND', end: '_W__W', win: [1.9, 1.5], plinth: 1.2, plinthColor: 0x25272a, top: 1.4 }),
  tower: S({ endMax: 20, base: 0xc9ccca, accent: 0xa8adae, loggia: 0xb8b2a6, street: 'LWWL', yard: 'LWWL', end: 'W_LW', top: 1.6 }),
  brickYellow: S({ base: 0xe2d2a4, accent: 0xe0c48e, plinthColor: 0x7e2f27, fh: 3.2, bay: 3, seams: 0, win: [1.3, 1.75], plinth: 0.8, top: 0.5, end: 'W' }),
  school: S({ base: 0xe4e6e6, accent: 0x9dbccb, fh: 3.4, bay: 3.6, win: [2.7, 1.9], street: 'WAAW', yard: 'WAAW', end: 'WA', plinth: 0.6 }),
  gatehouse: S({ base: 0x6b4a30, fh: 2.5, plinth: 0.1, top: 0.6 }),
  gashouse: S({ base: 0xe9e8e3, fh: 3.4, plinth: 0.25, top: 0.35 }),
  campus: S({ fh: 3.3, plinth: 0.9, top: 1.7 }),
  clinic: S({ base: 0x44658c, plinthColor: 0xc4b396, fh: 3.4, bay: 3.3, seams: 0, plinth: 0.8, top: 0.9, street: '_', yard: '_', end: '_' }),
  garden: S({ fh: 3.2, plinth: 0.5, top: 0.9 }),
  nursery: S({ base: 0xe6e8e7, accent: 0xa6cbd6, fh: 3.2, bay: 3.4, win: [2.2, 1.7], street: 'WAW', yard: 'WAW', end: '_', endMax: 9, plinth: 0.5 }),
  kinder: S({ endMax: 10, base: 0xd8caa6, accent: 0xc3b48c, fh: 3.2, bay: 3.4, win: [2.2, 1.7], street: 'WWAW', yard: 'WWAW', end: '_', plinth: 0.5 }),
  market: S({ base: 0xe7e7e4, fh: 3.9, bay: 5, win: [3.6, 2.2], seams: 0, plinth: 0.4, top: 1, street: '_', yard: '_', end: '_' }),
  pavilion: S({ base: 0xd9d0b0, fh: 3.2, bay: 3.4, win: [1.8, 1.4], seams: 0, plinth: 0.3, top: 0.4, street: '_', yard: '_', end: '_' }),
  lodge: S({ base: 0xdcc23c, plinthColor: 0x59514b, fh: 2.9, bay: 3.4, seams: 0, plinth: 0.5, top: 0, street: '_', yard: '_', end: '_' }),
  kiosk: S({ base: 0x3a3c3e, fh: 2.6, bay: 3, seams: 0, plinth: 0.2, top: 0.2, street: '_', yard: '_', end: '_' }),
  retail: S({ base: 0x5c4438, fh: 3.2, bay: 3.4, win: [2.7, 1.9], seams: 0, plinth: 0.3, top: 0.4, street: 'W', yard: 'W_', end: 'W' }),
  cottage: S({ base: 0xc9b797, fh: 2.9, bay: 3.4, win: [1.2, 1.35], seams: 0, plinth: 0.5, top: 0, street: 'W', yard: 'W', end: 'W' }),
  industrial: S({ base: 0xa9acad, fh: 3.6, bay: 6, win: [4.2, 1.2], street: 'W', yard: 'W_', end: '_W', plinth: 0.5 }),
  service: S({ base: 0xd8d8d4, accent: 0x3c6aa0, fh: 2.9, bay: 4, seams: 0, plinth: 0.3, top: 0.2, street: '_', yard: '_', end: '_', win: [1, 1] }),
  veranda: S({ base: 0xb98a4a, fh: 2.5, bay: 3, seams: 0, plinth: 0.3, top: 0.1, street: '_', yard: '_', end: '_' }),
};

// The northern part of the ring, from panoramas.
const ORANGE = 0xc68450, RED = 0xb3694a, CREAM = 0xd9c6a0, WHITE = 0xdfe0de;
Object.assign(STYLES, {
  // 9 к1: orange brick with cream bays, cream upper floors, a light ground floor
  brickTower: S({ free: true, fh: 2.95, bay: 3.3, base: ORANGE, plinthColor: 0x7d6a5c, seams: 0, top: 1.6, win: [1.5, 1.5], street: 'WBBWNWBBW', yard: 'WBBWNWBBW', loggia: CREAM, bulge: CREAM,
    skins: { W: [ORANGE, BRICK], B: [CREAM, BRICK], N: [ORANGE, BRICK] }, bands: [[0, 1.1, 0xd3cec1, SMOOTH], [15.92, 16.12, CREAM, SMOOTH], [-1.9, 99, CREAM, BRICK]] }),
  // 5 к4: the same bricks over two dark red floors
  brickRed: S({ free: true, fh: 2.95, bay: 3.4, base: ORANGE, plinthColor: 0x5d2c22, seams: 0, top: 1.6, win: [1.5, 1.5], street: 'WBLWBNBWLBW', yard: 'WBLWBNBWLBW', loggia: CREAM, bulge: CREAM,
    skins: { W: [ORANGE, BRICK], B: [CREAM, BRICK], L: [CREAM, BRICK] }, bands: [[0, 2, 0x96503f, BRICK], [2, 2.2, CREAM, SMOOTH], [-1.9, 99, CREAM, BRICK]] }),
  // 9 к2 and 5 к3: red brick between white columns of bays and open galleries, white belts
  brickWhite: S({ free: true, fh: 2.85, bay: 3.4, base: RED, plinthColor: 0x8b8d8d, seams: 0, top: 1.4, win: [1.5, 1.45], street: 'WGBEWWBGW', yard: 'WGBWWWBGW', loggia: 0xe8e8e6, bulge: 0xe4e5e3,
    skins: { W: [RED, BRICK], B: [WHITE, SMOOTH], G: [WHITE, SMOOTH] }, bands: [[0, 2.6, 0xc9cac9, SMOOTH], [6.93, 7.13, WHITE, SMOOTH], [11.93, 12.13, WHITE, SMOOTH], [-0.75, 99, WHITE, SMOOTH]] }),
  // 7 к1, from photos: cream panels over two floors of sand-coloured blocks; the letters are in house7.ts
  panelCream: S({ free: true, fh: 2.8, bay: 3.3, base: 0xebe2cd, plinthColor: 0xd2b67a, plinth: 1.2, top: 1.4, win: [2.1, 1.45], street: 'W', yard: 'W',
    skins: { W: [0xebe2cd, PLAIN], F: [0xf0dfb8, SMOOTH], R: [0xeddfbf, SMOOTH] }, bands: [[0, 2, 0xe8cd93, BLOCKS, 'WNE'], [0, 2, 0xe6c78a, SMOOTH, 'R']] }),
  // school 11: cream plaster, wide windows
  schoolCream: S({ free: true, base: 0xd9d2c2, fh: 3.7, bay: 3.8, win: [2.7, 1.95], seams: 0, plinth: 0.7, top: 1.3, street: 'W', yard: 'W', skins: { W: [0xd9d2c2, SMOOTH], _: [0xd9d2c2, BLANK] } }),
  schoolHall: S({ free: true, base: 0xd9d2c2, fh: 3.7, bay: 3.8, seams: 0, plinth: 0.7, top: 2.7, street: '_', yard: '_', end: '_', skins: { W: [0xd9d2c2, SMOOTH], _: [0xd9d2c2, BLANK] } }),
  schoolGym: S({ free: true, base: 0xd9d2c2, fh: 3.7, bay: 3.8, seams: 0, plinth: 0.7, top: 2.2, street: '_', yard: '_', end: '_', skins: { W: [0xd9d2c2, SMOOTH], _: [0xd9d2c2, BLANK] } }),
  schoolLink: S({ free: true, base: 0xd9d2c2, fh: 3.7, bay: 3.8, seams: 0, plinth: 0.7, top: 0.2, street: '_', yard: '_', end: '_', skins: { W: [0xd9d2c2, SMOOTH], _: [0xd9d2c2, BLANK] } }),
  // 11 к2: grey tiles, blue strips between the parts and a blue ground floor
  clinicGrey: S({ free: true, base: 0xaaa69d, fh: 3.5, bay: 3.9, win: [3, 1.75], seams: 0, plinth: 0.5, top: 1.5, street: 'WWAWWWAWW', yard: 'WWAWWWAWW', skins: { W: [0xaaa69d, SLABS], A: [0x5c7f9f, SMOOTH] }, bands: [[0, 0.95, 0x5c7f9f, SMOOTH]] }),
  // 13: a car dealer in dark cladding
  dealer: S({ free: true, base: 0x3b3f44, fh: 4.6, bay: 6, seams: 0, plinth: 0.3, top: 0.6, street: '_', yard: '_', skins: { W: [0x3b3f44, SLABS] } }),
  // the shop at the foot of 9 к1
  cafe: S({ free: true, base: 0xc9a880, plinthColor: 0x8a4a34, fh: 4, bay: 4, seams: 0, plinth: 0.7, top: 0.6, street: '_', yard: '_', skins: { W: [0xc9a880, SLABS] } }),
  // Зональная, 8 с1: white with brick between the pilasters
  manor: S({ free: true, base: 0xe0ded7, plinthColor: 0x8b867c, fh: 3, bay: 1.9, win: [1.25, 1.5], seams: 0, plinth: 1, top: 0.2, street: '_W', yard: '_W', skins: { W: [0xc3ad86, BRICK], _: [0xe0ded7, BLANK] }, bands: [[0, 1, 0xe0ded7, SMOOTH]] }),
});

// 10 к1, from panoramas: the same series as 2 к1, with a blank belt under the roof
STYLES.blueTen = { ...STYLES.blue, base: 0xdadbd7, accent: 0x587f94, top: 1.9 };
const isTen = (b: Building) => b.num === '10 к1';
const styleOf = (b: Building) => STYLES[isTen(b) ? 'blueTen' : b.num === '6' && b.style === 'slab' ? 'ribbed' : b.style];
export const baseColor = (b: Building) => new THREE.Color(b.num === '2 к3' ? 0xdcc22c : styleOf(b).base);
export const heightOf = (b: Building) => { const s = styleOf(b); return s.plinth + b.levels * s.fh + s.top; };

function wallMaterial() {
  const { attribute, texture, mix, smoothstep, fract, abs, step, vec2, vec3, float, min, max, positionWorld } = T;
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.88 });
  // face: metres from the bay's left edge, height, bay width, kind; grid: floor height, plinth, seams, far windows
  const face = attribute('face', 'vec4'), grid = attribute('grid', 'vec4');
  const base = attribute('base', 'vec3'), accent = attribute('accent', 'vec3'), plinthC = attribute('plinthC', 'vec3');
  const u = face.x, y = face.y, w = face.z, kind = face.w;
  const f = y.sub(grid.y).div(grid.x), cell = fract(f), s = u.div(w);
  const run = alongWall();
  const n = texture(noiseTexture(), vec2(run, y).mul(0.045));
  const streak = texture(noiseTexture(), vec2(run.mul(0.057), y.mul(0.009)));
  const edge = min(min(s, s.oneMinus()).mul(w), min(cell, cell.oneMinus()).mul(grid.x));
  const seam = smoothstep(0.012, 0.035, edge);
  const inCell = smoothstep(0.1, 0.13, edge);
  const tiles = fract(vec2(u.div(0.3), y.div(0.3))), tj = min(min(tiles.x, tiles.y), min(tiles.x.oneMinus(), tiles.y.oneMinus()));
  const tiled = mix(accent.mul(1.35), accent, smoothstep(0.02, 0.1, tj)).mul(n.g.mul(0.3).add(0.85));
  // stairwell: accent field with light vertical ribs and a cross rib on every floor
  const rib = smoothstep(0.42, 0.45, abs(fract(s.mul(3)).sub(0.5))).max(smoothstep(0.455, 0.47, abs(cell.sub(0.5))));
  // 2 к2 has five thin ribs, and the cross ribs run along the floor slabs
  const own = step(grid.w, -0.5), five = smoothstep(0.13, 0.1, abs(fract(s.sub(0.035).div(0.19)).sub(0.5))).mul(step(abs(s.sub(0.51)), 0.44));
  const stair = mix(accent, vec3(0.8), mix(rib, five.max(smoothstep(0.478, 0.484, abs(cell.sub(0.5)))), own));
  const is = (k: number) => step(abs(kind.sub(k)), 0.5);
  const above = smoothstep(0, 0.01, f);
  let c = base.mul(n.r.mul(0.12).add(0.94));
  c = mix(c, tiled, is(TILED).mul(inCell).mul(above));
  c = mix(c, stair, is(STAIR).mul(step(1, f)));
  // 2 к1: small upright tiles that melt together far away; v is metres above the floor, l metres from the left as seen from outside
  const { fwidth } = T, v = cell.mul(grid.x), l = w.sub(u);
  const inside = (x: any, a: any, b: any) => step(a, x).mul(step(x, b));
  const small = fract(vec2(u.div(0.15), y.div(0.3))), fine = smoothstep(0.35, 0.08, fwidth(u.div(0.15)).max(fwidth(y.div(0.15))));
  const grout = smoothstep(0.03, 0.12, min(min(small.x, small.x.oneMinus()), min(small.y, small.y.oneMinus()).mul(2))).oneMinus().mul(fine).mul(0.3).oneMinus();
  const side = min(u, l), reach = w.mul(0.5).sub(0.95).sub(step(1.98, v).mul(0.12));
  const aroundWin = inside(side, 0.07, reach).mul(inside(v, 0.72, 2.2)).max(inside(v, 2.48, 2.72))
    .max(inside(v, 2.2, 2.48).mul(inside(side, 0.07, 0.12).max(inside(side, reach.sub(0.05), reach)))); // two thin lines join the insets to the belt
  const strips = inside(l, 0.05, 0.27).max(inside(l, 1.75, 1.95)).max(inside(l, 2.15, 3)).max(inside(l, 3.35, 4.05));
  const inset = is(BLUE_WINDOW).mul(aroundWin).add(is(BLUE_STAIR).mul(strips)).mul(inCell);
  const isBlue = step(3.5, kind).mul(step(kind, 6.5));
  c = mix(c, mix(base, accent, inset).mul(n.r.mul(0.14).add(0.9)).mul(grout), isBlue);
  c = c.mul(mix(float(1), seam.mul(0.38).add(0.62), grid.z.mul(is(STAIR).oneMinus())));
  // upright ribs, averaged out far away
  const pitch = u.div(0.19), groove = mix(float(0.3), smoothstep(0.24, 0.36, abs(fract(pitch).sub(0.5))), smoothstep(0.5, 0.15, fwidth(pitch)));
  c = c.mul(groove.mul(0.34).mul(inside(cell, 0.1, 0.9)).mul(is(RIBBED)).oneMinus());
  // courses of bricks and big tiles; both fade away with distance
  const course = y.div(0.085), brick = vec2(fract(u.div(0.26).add(T.floor(course).mul(0.5))), fract(course)), nearBrick = smoothstep(0.6, 0.15, fwidth(course));
  const mortar = max(smoothstep(0.1, 0.03, min(brick.x, brick.x.oneMinus()).mul(3)), smoothstep(0.16, 0.06, min(brick.y, brick.y.oneMinus())));
  c = mix(c, c.mul(0.6).add(0.16), mortar.mul(nearBrick).mul(is(BRICK)).mul(0.55));
  const plate = fract(vec2(u.div(0.6), y.div(0.6))), pj = min(min(plate.x, plate.x.oneMinus()), min(plate.y, plate.y.oneMinus()));
  c = c.mul(smoothstep(0.03, 0.01, pj).mul(smoothstep(0.35, 0.08, fwidth(y.div(0.6)))).mul(is(SLABS)).mul(0.4).oneMinus());
  // blocks half a metre high, every other course shifted
  const rowOf = y.div(0.47), across = fract(u.div(1.35).add(T.floor(rowOf).mul(0.5))), joint = max(smoothstep(0.075, 0.04, min(fract(rowOf), fract(rowOf).oneMinus())), smoothstep(0.026, 0.014, min(across, across.oneMinus())));
  c = c.mul(joint.mul(smoothstep(0.4, 0.1, fwidth(rowOf))).mul(is(BLOCKS)).mul(0.5).oneMinus());
  c = c.mul(streak.b.mul(0.2).add(0.88));
  // painted windows for buildings in the distance
  const wx = smoothstep(0.24, 0.22, abs(s.sub(0.5))), wy = smoothstep(0.27, 0.25, abs(cell.sub(0.55)));
  const farWin = wx.mul(wy).mul(grid.w.max(0)).mul(above);
  c = mix(c, vec3(0.1, 0.13, 0.17), farWin);
  // whitewashed ground floor
  c = mix(c, vec3(0.8, 0.8, 0.77).mul(n.r.mul(0.14).add(0.9)).mul(seam.mul(0.2).add(0.8)), step(grid.w, -0.5).mul(step(f, 1)));
  const plinth = plinthC.mul(n.a.mul(0.3).add(0.8)).mul(mix(float(1), smoothstep(0.01, 0.05, tj).mul(0.3).add(0.7), own));
  // paint and concrete with their grain; glazed tiles are smoother
  const wall = step(grid.y, y), skin = onBox(mix(float(layer('concrete')), float(layer('plaster')), wall).add(0.5).floor(), 2), k = AMOUNT.mul(mix(float(1), isBlue.max(is(TILED)).mul(0.6).oneMinus().mul(0.75), wall));
  // water runs from the seams between floors and from the ends of the window sills
  const wet = smoothstep(0.38, 0.72, texture(noiseTexture(), vec2(run.mul(0.071), f.floor().mul(0.137))).b);
  const sill = smoothstep(0.07, 0.02, abs(abs(s.sub(0.5)).sub(0.22))).mul(smoothstep(wet.mul(-0.3).add(0.3), 0.32, cell)).mul(smoothstep(0.34, 0.28, cell)).mul(wet).mul(step(kind, BARE - 0.5));
  const under = smoothstep(0.55, 1, cell).mul(0.75).add(sill.mul(1.2)).mul(is(BLANK).oneMinus()).add(0.3).mul(farWin.oneMinus()).mul(wall);
  mat.colorNode = mix(plinth, c, wall).mul(weathered(y, under)).mul(mix(vec3(1), skin.ratio, k.mul(nearby(30, 0.35))));
  mat.normalNode = skin.normal(k.mul(farWin.oneMinus()));
  mat.roughnessNode = mix(float(0.9), float(0.25), farWin);
  return mat;
}

const FRAME = 0xf0f0ee;
function windowGeo(w: number, h: number) {
  const t = 0.07, d = 0.07, parts = [
    box(w, t, d, 0, h / 2, 0.02, FRAME), box(w, t, d, 0, -h / 2, 0.02, FRAME),
    box(t, h, d, -w / 2, 0, 0.02, FRAME), box(t, h, d, w / 2, 0, 0.02, FRAME),
    box(w + 0.16, 0.035, 0.2, 0, -h / 2 - 0.05, 0.07, 0xb9bcbe),
  ];
  const cuts = w > 2.4 ? [-w / 6, w / 6] : w > 1.1 ? [w * 0.12] : [];
  for (const x of cuts) parts.push(box(0.06, h, d, x, 0, 0.02, FRAME));
  return { solid: merge(parts), glass: new THREE.PlaneGeometry(w, h).translate(0, 0, 0.022) };
}
/** `kind`: plain, with a parapet of corrugated sheet, or such a one left open. */
function loggiaGeo(w: number, fh: number, kind: '' | 'sheet' | 'open' | 'bare' = '') {
  const d = 1.1, sill = 1.05, W = w - 0.12, solid = [
    box(w, 0.16, d + 0.06, 0, 0.08, d / 2, 0xb4b3ae), // slab
    box(W, sill - 0.16, 0.08, 0, sill / 2 + 0.08, d, 0xffffff), // parapet, tinted per building
    box(0.1, fh, d, -w / 2 + 0.05, fh / 2, d / 2, 0xffffff), box(0.1, fh, d, w / 2 - 0.05, fh / 2, d / 2, 0xffffff),
    box(W, 0.06, 0.08, 0, sill, d, FRAME),
  ];
  if (kind === 'bare') return { solid: merge(solid), glass: undefined };
  if (kind) for (let i = 0; i < 9; i++) solid.push(box(W / 18, sill - 0.24, 0.05, W * ((i + 0.5) / 9 - 0.5), sill / 2 + 0.08, d + 0.05, 0xdcdcdc));
  if (kind === 'open') return { solid: merge(solid), glass: undefined };
  solid.push(box(W, 0.08, 0.08, 0, fh - 0.04, d, FRAME));
  for (let i = 0; i <= 3; i++) solid.push(box(0.06, fh - sill, 0.07, -W / 2 + (W * i) / 3, (fh + sill) / 2, d, FRAME));
  return { solid: merge(solid), glass: new THREE.PlaneGeometry(W, fh - sill).translate(0, (fh + sill) / 2, d) };
}
/** One floor of a rounded bay: a parapet, a band of panes, a lintel. */
function bayGeo(w: number, fh: number) {
  const N = 5, a = w / 2 - 0.06, d = 1.05, sill = 0.95, head = fh - 0.32, solid: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  const at = (i: number): P2 => [-a * Math.cos((Math.PI * i) / N), d * Math.sin((Math.PI * i) / N)];
  for (let i = 0; i < N; i++) {
    const p = at(i), q = at(i + 1), l = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.atan2(p[1] - q[1], q[0] - p[0]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
    const add = (g: THREE.BufferGeometry, list = solid) => list.push(g.rotateY(turn).translate(x, 0, z));
    add(box(l + 0.03, sill, 0.06, 0, sill / 2, 0, 0xffffff)); add(box(l + 0.03, fh - head, 0.06, 0, (fh + head) / 2, 0, 0xffffff));
    add(box(l + 0.05, 0.06, 0.12, 0, sill, 0.01, FRAME)); add(box(0.07, head - sill, 0.07, -l / 2, (sill + head) / 2, 0, FRAME));
    add(new THREE.PlaneGeometry(l, head - sill).translate(0, (sill + head) / 2, 0), glass);
  }
  const under = new THREE.Shape(Array.from({ length: N + 1 }, (_, i) => new THREE.Vector2(...at(i))));
  solid.push(paint(new THREE.ShapeGeometry(under).rotateX(Math.PI / 2), 0xb4b3ae));
  return { solid: merge(solid), glass: merge(glass) };
}
/** Entrance of the northern blocks: a white slab on two posts over a low platform and a steel door. */
function porchPosts() {
  const W = 0xe3e4e2, g = [box(5, 0.34, 2.6, 0, 3.1, 1.3, W), box(5.06, 0.05, 2.66, 0, 3.3, 1.33, 0x8c9092), box(5, 0.14, 2.8, 0, 0.07, 1.4, 0x9b9c99), box(2.4, 2.9, 0.08, 0, 1.45, 0.04, 0xcfd0cd), box(1.5, 2.2, 0.08, 0, 1.24, 0.1, 0x3b4146), box(0.03, 2.1, 0.03, 0.25, 1.22, 0.15, 0x22262a), box(0.05, 0.4, 0.06, 0.1, 1.2, 0.17, 0xc4c8ca)];
  for (const x of [-2.1, 2.1]) g.push(cyl(0.17, 0.17, 2.8, x, 1.54, 2.2, W, 12));
  return merge(g);
}
/** How far the entrances of 2 к2 stand to the right of their stairwells. */
export const PORCH_SHIFT = 2.4;
/** Entrance of 2 к1, from photos: a deep flat-roofed lobby. On the left an open recess with a side door, on the right a glazed steel front. */
const LOBBY = { left: -4.05, mid: -2.2, right: 2.3, depth: 3.4 };
function porchLobby(D = LOBBY.depth) {
  const { left: A, mid: M, right: B } = LOBBY, TOP = 2.95, WHITE = 0xe6e6e2, STEEL = 0x6d7274, FRAME_C = 0x5d6264, DARK = 0x2f3336, g: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  const W = B - A, X = (A + B) / 2;
  // roof: a fascia of three grey boards
  for (let i = 0; i < 3; i++) g.push(box(W + 0.7, 0.17, D + 0.75, X, TOP + 0.1 + i * 0.19, (D + 0.75) / 2, 0xa3a6a2));
  g.push(box(W + 0.62, 0.5, D + 0.68, X, TOP + 0.27, (D + 0.68) / 2, 0x4c5052), box(W + 0.74, 0.04, D + 0.79, X, TOP + 0.59, (D + 0.79) / 2, 0x767a7a), box(W + 0.5, 0.04, D + 0.6, X, TOP, (D + 0.6) / 2, 0xdededa));
  // white walls on a dark foot
  for (const x of [A, M, B]) g.push(box(0.2, TOP, D, x, TOP / 2, D / 2, WHITE), box(0.215, 0.24, D + 0.01, x, 0.12, D / 2, 0x55595b));
  g.push(box(M - A, TOP, 0.12, (A + M) / 2, TOP / 2, 0.06, WHITE), box(M - A, 0.24, 0.13, (A + M) / 2, 0.12, 0.07, 0x55595b));
  // joints of the big tiles on the right-hand side
  for (const y of [0.55, 1.05, 1.55, 2.05, 2.55]) g.push(box(0.01, 0.014, D, B + 0.1, y, D / 2, 0x9a9c99));
  for (let z = 0.5; z < D; z += 0.5) g.push(box(0.01, TOP - 0.24, 0.014, B + 0.1, TOP / 2 + 0.12, z, 0x9a9c99));
  // side door in the recess
  const sx = (A + M) / 2 + 0.25;
  g.push(box(0.98, 2.1, 0.08, sx, 1.1, 0.14, DARK), box(0.05, 0.2, 0.07, sx - 0.36, 1.1, 0.2, 0xc9ccce));
  // front: a steel sheet, a door on its left, two rows of panes
  const l = M + 0.1, r = B - 0.1, z = D - 0.14, c = -0.1;
  g.push(box(r - l, TOP, 0.06, (l + r) / 2, TOP / 2, z, STEEL));
  const pane = (x0: number, x1: number, y0: number, y1: number) => {
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0;
    glass.push(new THREE.PlaneGeometry(w, h).translate(x, y, z + 0.04));
    for (const e of [x0, x1]) g.push(box(0.06, h + 0.06, 0.08, e, y, z + 0.03, FRAME_C));
    for (const e of [y0, y1]) g.push(box(w + 0.06, 0.06, 0.08, x, e, z + 0.03, FRAME_C));
  };
  const m1 = (l + c) / 2, m2 = (c + r) / 2;
  pane(l + 0.08, m1 - 0.05, 2.12, 2.86); pane(m1 + 0.05, c - 0.05, 2.12, 2.86);
  for (const [y0, y1] of [[2.12, 2.86], [1.02, 1.98]]) { pane(c + 0.07, m2 - 0.05, y0, y1); pane(m2 + 0.05, r - 0.08, y0, y1); }
  for (const x of [l + 0.36, c - 0.42, c]) g.push(box(0.02, 2.02, 0.07, x, 1.04, z + 0.005, 0x3c4042));
  g.push(box(0.09, 0.3, 0.09, c - 0.38, 1.12, z + 0.07, DARK), box(0.07, 0.14, 0.04, c - 0.32, 1.62, z + 0.05, 0x1d2022), box(0.11, 0.22, 0.05, c - 0.2, 1.36, z + 0.05, 0xc3c7c9), box(0.3, 0.13, 0.02, c - 0.22, 2.02, z + 0.07, 0xf0f1ee));
  for (const x of [m1 + 0.3, m2 + 0.1]) g.push(cyl(0.08, 0.06, 0.11, x, TOP - 0.06, D + 0.1, 0x8d9496, 10));
  // paving slabs with two foot grates
  g.push(box(r - l + 0.3, 0.1, 0.95, (l + r) / 2, 0.02, D + 0.42, 0xb7a988));
  for (const x of [m1 + 0.35, m2 - 0.4]) g.push(box(0.75, 0.02, 0.36, x, 0.072, D + 0.3, 0x7f8687));
  return { solid: merge(g), glass: merge(glass) };
}

/** Office door of 2 к1 above the plinth, from a photo: a rounded dark canopy, a small landing with a stair and rails. */
const SIDE_STAIR = { top: 1.05, landing: 1.15, foot: 2.8, half: 0.75 };
function sideDoor(color: number) {
  const { top, landing, foot, half: W } = SIDE_STAIR, RAIL = 0x7f8588, STONE = 0x9b9c99, CANOPY = 0x37302d, g: THREE.BufferGeometry[] = [];
  g.push(box(1.12, 2.16, 0.06, 0, top + 1.08, 0.04, 0xd9dad6), box(1, 2.08, 0.08, 0, top + 1.04, 0.06, color), box(0.82, 0.8, 0.02, 0, top + 1.5, 0.105, color), box(0.82, 0.75, 0.02, 0, top + 0.55, 0.105, color), box(0.05, 0.22, 0.06, -0.38, top + 1, 0.13, 0xc9ccce));
  g.push(box(W * 2, top, landing, 0, top / 2, landing / 2, STONE));
  const n = 6, run = (foot - landing) / (n - 1);
  for (let i = 1; i < n; i++) { const h = top - (i * top) / n; g.push(box(W * 2, h, run, 0, h / 2, landing + run * (i - 0.5), STONE)); }
  const slope = Math.atan2(top, foot - landing), l = Math.hypot(top, foot - landing);
  for (const x of [-W + 0.04, W - 0.04]) {
    for (const h of [0.5, 0.92]) g.push(box(0.04, 0.04, landing, x, top + h, landing / 2, RAIL), box(0.04, 0.04, l, 0, 0, 0, RAIL).rotateX(slope).translate(x, top / 2 + h, (landing + foot) / 2));
    for (const [z, y] of [[0.08, top], [landing, top], [foot, 0]]) g.push(box(0.04, 0.94, 0.04, x, y + 0.47, z, RAIL));
  }
  // canopy: a shallow arc of boards on two brackets
  const R = 1.15, a0 = 0.95;
  for (let i = 0; i < 9; i++) { const a = -a0 + (2 * a0 * (i + 0.5)) / 9; g.push(box((2 * a0 * R) / 9 + 0.02, 0.05, 1.05, 0, R, 0, CANOPY).rotateZ(-a).translate(0, top + 2.75 - R, 0.53)); }
  for (const x of [-0.88, 0.88]) g.push(box(0.04, 0.04, 1, x, top + 2.24, 0.5, CANOPY), box(0.04, 0.04, 0.8, 0, 0, 0, CANOPY).rotateX(-0.75).translate(x, top + 1.96, 0.3));
  return merge(g);
}

/** Where the doorway of entrance 4 of 2 к2 cuts a piece of wall that starts at (x, z) and runs along d: metres along it. */
function doorOf4(x: number, z: number, dx: number, dz: number, w: number): [number, number] | undefined {
  // the middle of the stairwell of entrance 4; the axis of the entrance looks against the run of the wall
  const door = STAIR_4.at; if (!door) return;
  const s = (door[0] - x) * dx + (door[1] - z) * dz, a = Math.max(0, s - DOORWAY.x1), b = Math.min(w, s - DOORWAY.x0); return b > a ? [a, b] : undefined;
}
/** The foot of entrance 4, worked out before the walls are put together. */
const STAIR_4: { at?: P2 } = {};

/** Drops points that lie on a straight line, so a facade split into sections becomes one wall. */
function simplify(ring: P2[]) {
  return ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const ux = p[0] - a[0], uz = p[1] - a[1], vx = b[0] - p[0], vz = b[1] - p[1];
    return Math.abs(ux * vz - uz * vx) > 0.04 * Math.hypot(ux, uz) * Math.hypot(vx, vz);
  });
}

type Row = [y0: number, y1: number, look: number, tone?: number[]];
/** The wall behind one letter, cut into belts. */
function rowsOf(st: Style, levels: number, H: number, ch: string): Row[] {
  const tone = (c: number) => new THREE.Color(c).toArray(), skin = st.skins?.[ch] ?? st.skins!.W, rows: Row[] = [];
  let from = 0;
  for (const [a, b, c, look, only] of st.bands ?? []) {
    if (only && !only.includes(ch)) continue;
    const y = (f: number) => { const k = f < 0 ? levels + f : f; return k <= 0 ? 0 : k >= levels ? H : st.plinth + k * st.fh; };
    const y0 = y(a), y1 = y(b);
    if (y0 > from) rows.push([from, y0, skin[1], tone(skin[0])]);
    if (y1 > y0) rows.push([y0, y1, look, tone(c)]);
    from = y1;
  }
  if (from < H) rows.push([from, H, skin[1], tone(skin[0])]);
  return rows;
}
/** School 11: the gym and the round corner in the north-east have blank walls. */
const schoolRow = (p: P2, q: P2) => { const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2; return (x > -161 && z < -448 && z > -513) || Math.hypot(x + 127.15, z + 445.85) < 1 || (x > -140 && z > -435.5) ? '_' : 'W'; };
/** Where its windows are, for the frames put on them in school1573.ts. */
export const classrooms: { m: THREE.Matrix4; w: number }[] = [];

function hipRoof(b: Building, y: number, color: number, over = 0.5) {
  const ring = simplify(b.outer);
  let best = 0, ang = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ang = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
  const c = Math.cos(ang), s = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  u0 -= over; u1 += over; v0 -= over; v1 += over;
  const half = Math.min(u1 - u0, v1 - v0) / 2, h = half * 0.55, vm = (v0 + v1) / 2, inset = Math.min(half, (u1 - u0) / 2 - 0.2);
  const P = (u: number, v: number, yy: number) => [u * c - v * s, yy, u * s + v * c];
  const A = P(u0, v0, y), B = P(u1, v0, y), C = P(u1, v1, y), D = P(u0, v1, y), R0 = P(u0 + inset, vm, y + h), R1 = P(u1 - inset, vm, y + h);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([A, R1, B, A, R0, R1, C, R0, D, C, R1, R0, B, R1, C, D, R0, A, A, B, C, A, C, D].flat(), 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(paint(geo, color), painted(0.8, 0, THREE.DoubleSide));
}

/** The stepped outer corner of 2 к1, from a photo: walls that start at these points get their own letters. */
const BLUE_CORNER: [number, number, string][] = [[-24, 163.17, '_S'], [-29.34, 169.32, '__A']];

/** The sides of 2 к1 without entrances, from a photo: groups of three windows and four balconies. The letters run from the right as seen from outside. */
const BLUE_STREET: [number, number, string][] = [[-38.77, 168.23, 'AAA' + 'LLLLAAA'.repeat(5) + 'LL'], [33.63, 104.59, 'AAA' + 'LLLLAAA'.repeat(3)]];

/** 12 к1, from street panoramas: the entrances look at Псковская, one more stands in the corner and one in the short wing; the balconies look into the yard. Widths in metres. */
const BLUE_12: { at: P2; pat: string; widths?: number[] }[] = [
  { at: [-214.24, -256.46], pat: 'ASA' + 'AAAASA'.repeat(4) + 'AAAAA', widths: [5.75, 5.2, 4.4, ...[0, 1, 2, 3].flatMap((i) => [3.4, 3.4, 3.4, 4.4, 5.2, i < 3 ? 4.4 : 4.7]), 3.175, 3.175, 3.175, 3.175, 6.55] },
  { at: [-121.79, -350.56], pat: 'S' },
  { at: [-108.08, -353.85], pat: 'AAAAASAAA', widths: [3.6, 2.97, 2.97, 2.97, 4, 5.2, 4.4, 3.45, 3.45] },
  { at: [-118.15, -344.76], pat: 'AAA' + 'LLLLAAA'.repeat(5) + 'LLL' },
  { at: [-91.95, -322.08], pat: 'AAALLLLAAAL' },
];

/** Cottages by Зональная seen on panoramas: walls and roof. */
const COTTAGES: Record<string, [number, number]> = { 'Зональная улица, 5': [0xe4e1d8, 0x8c2434], 'Зональная улица, 3': [0xe4e1d8, 0x8c2434], 'Зональная улица, 10 с1': [0xa3a09a, 0x55585a], 'Зональная улица, 8 с1': [0xe0ded7, 0x3a302c] };

export function buildBuildings(scene: THREE.Scene, col: Collision) {
  const ends: End[] = [];
  const wallMat = wallMaterial(), glassMat = flatGlass(-1.62), loggiaMat = flatGlass(0.1, true), solidMat = painted(), benchMat = equipment(), stoneMat = masonry();
  const roofs: THREE.BufferGeometry[][] = [[], []], lifts: THREE.BufferGeometry[][] = [[], []]; // near the player, far away
  const felt = surfaceAt(T.uniform(layer('concrete')), T.positionWorld.xz.div(2.4)), roofMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  roofMat.colorNode = T.uniform(new THREE.Color(0x4a4a4c)).mul(T.mix(T.vec3(1), felt.ratio, AMOUNT));
  const winCache = new Map<string, ReturnType<typeof windowGeo>>();
  const attrs = { position: [] as number[], normal: [] as number[], face: [] as number[], grid: [] as number[], base: [] as number[], accent: [] as number[], plinthC: [] as number[] };
  const farAttrs = structuredClone(attrs);
  const porchBlue = porchLobby(), porches: THREE.Matrix4[] = [], porchTen = porchLobby(LOBBY_DEPTH), porchesBlue: THREE.Matrix4[] = [], porchesTen: THREE.Matrix4[] = [], benches: THREE.Matrix4[] = [], benchesWhite: THREE.Matrix4[] = [];
  const lobbies: Lobby[] = [];
  const C = new THREE.Color(), ribs: THREE.BufferGeometry[] = [];

  for (const b of town.buildings) {
    if (b.style === 'gashouse' || b.style === 'gatehouse') continue; // made by hand
    const st = styleOf(b), [cx, cz] = centroid(b.outer), near = inPlay(cx, cz, st.free && b.levels > 9 ? 75 : st.free || b.addr.startsWith('Зональная') ? 110 : 40), H = heightOf(b), rand = rng(b.id);
    const out = near ? attrs : farAttrs;
    let baseHex = st.base;
    if (b.style === 'cottage') baseHex = [0xc9b797, 0xb06a4a, 0xd9d3c2, 0x8a6b4f, 0xa9b3a0, 0xe0c890][(rand() * 6) | 0];
    if (b.style === 'service') baseHex = [0xdcdcd8, 0xc3c7c9, 0x9fb1c4, 0xd5cbb6][(rand() * 4) | 0];
    const own3 = COTTAGES[b.addr];
    if (own3) baseHex = own3[0];
    if (b.num === '12 к2') baseHex = 0xb9ab8c; // sand-coloured with age, unlike 2 к2
    if (b.num === '12 к2 с1') baseHex = 0x2a62a4;
    const base = C.setHex(baseHex).toArray(), accent = C.setHex(b.num === '12 к2' ? 0xc28a1e : st.accent).toArray(), plinthC = C.setHex(st.plinthColor).toArray();
    const wins = new Map<string, THREE.Matrix4[]>(), logs = new Map<string, THREE.Matrix4[]>();
    const put = (m: Map<string, THREE.Matrix4[]>, k: string, x: THREE.Matrix4) => (m.get(k) ?? m.set(k, []).get(k)!).push(x);

    const rings = [simplify(b.outer), ...b.holes.map(simplify)];
    const own = b.style === 'campus' || b.style === 'garden'; // their walls are made by hand in school.ts and garden.ts
    if (!own && b.num !== '2 к2' && inPlay(cx, cz, 120)) rings.forEach((r) => col.ring(st !== STYLES.ribbed ? r : r.flatMap((p, i): P2[] => {
      // the entrance of house 6 lies in a recess
      const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l;
      if (l < 30 || ux < 0) return [p];
      return [p, ...([[5, 0], [5, RECESS], [7, RECESS], [7, 0]] as const).map(([k, d]): P2 => [p[0] + (ux * l * k) / 12 - uz * d, p[1] + (uz * l * k) / 12 + ux * d])];
    }), H));
    if (b.num === '2 к2') {
      // one side has the doorway of entrance 4 in it
      const foot = rings[0];
      foot.forEach((p, i) => {
        const q = foot[(i + 1) % foot.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, n = Math.max(1, Math.round(Math.round(L / st.bay) / st.yard.length)) * st.yard.length;
        if (L > 20 && dz < 0) for (let k = 0; k < n; k++) { const s = ((k + 0.5) * L) / n; if (st.yard[k % st.yard.length] === 'S' && entranceAt(p[0] + dx * s, p[1] + dz * s)?.ref === 4) STAIR_4.at = [p[0] + dx * (s - PORCH_SHIFT), p[1] + dz * (s - PORCH_SHIFT)]; }
        const gap = L > 20 && dz < 0 ? doorOf4(p[0], p[1], dx, dz, L) : undefined;
        for (const [a, c] of gap ? [[0, gap[0]], [gap[1], L]] : [[0, L]]) col.segment(p[0] + dx * a, p[1] + dz * a, p[0] + dx * c, p[1] + dz * c, H);
      });
    }
    let labelled = 0, flats: Balconies | undefined;
    if (!own) rings.forEach((ring, ri) => ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 0.05) return;
      const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, nx = dz, nz = -dx, yaw = Math.atan2(nx, nz);
      const long = L > 20, white = b.style === 'white';
      // the yard side of 2 к2 looks west; elsewhere it looks towards the block's middle
      const yard = b.num === '2 к2' ? nx < 0 : (-120 - (p[0] + q[0]) / 2) * nx + (-20 - (p[1] + q[1]) / 2) * nz > 0;
      const front = b.num === '12 к1' ? BLUE_12.find(({ at: [x, z] }) => Math.hypot(p[0] - x, p[1] - z) < 0.5) : undefined;
      const step = front?.pat ?? (b.num === '2 к1' ? [...BLUE_CORNER, ...BLUE_STREET].find(([x, z]) => Math.hypot(p[0] - x, p[1] - z) < 0.5)?.[2] : undefined);
      const ten = isTen(b) ? walls10(p, L) : undefined, seven = b.style === 'panelCream' && L >= 1.6 ? walls7(p, L) : undefined;
      if (b.num === '2 к2' && Math.abs(L - 10.16) < 0.1) { ends.push({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, yaw, width: L, height: H, plinth: st.plinth, fh: st.fh, levels: b.levels, north: nz < 0 }); return; }
      let pat = seven?.pat ?? ten?.pat ?? step ?? (L <= st.endMax ? st.end : yard ? st.yard : st.street);
      let n = seven?.pat.length ?? ten?.pat.length ?? step?.length ?? Math.max(1, Math.round(L / st.bay));
      if (st.free && !seven) {
        // the middle of the row stands in the middle of the wall
        const skip = ((Math.ceil(n / pat.length) * pat.length - n) >> 1) % pat.length;
        pat = b.style === 'schoolCream' ? schoolRow(p, q) : pat.slice(skip) + pat.slice(0, skip);
      } else if (!ten && long && pat.length > 4) n = Math.max(1, Math.round(n / pat.length)) * pat.length;
      if (seven && near) flats ??= new Balconies(rand);
      const street = !!step?.includes('L'), balconies = street ? (flats ??= new Balconies(rand)) : undefined;
      if (L < 1.6) n = 1;
      // the stairwell of 2 к1 is wider than its neighbours
      const blue = b.style === 'blue', wide = (k: number) => seven ? seven.widths[k] : front?.widths ? front.widths[k] : (blue && L >= 1.6 && pat[k % pat.length] === 'S' ? 1.5 : 1);
      let units = 0, done = 0;
      for (let k = 0; k < n; k++) units += wide(k);
      for (let k = 0; k < n; k++) {
        const w = (L * wide(k)) / units, from = (L * done) / units;
        done += wide(k);
        const ch = L < 1.6 ? '_' : pat[k % pat.length];
        const kind = b.style === 'clinic' ? BARE : blue ? (ch === 'A' ? BLUE_WINDOW : ch === 'S' ? BLUE_STAIR : WHITE_TILES) : ch === 'O' ? SMOOTH : st === STYLES.ribbed ? RIBBED : ch === 'A' ? TILED : ch === 'S' ? STAIR : st.seams ? PLAIN : SMOOTH;
        const open = ch === 'O', deep = open ? RECESS : 0, x0 = p[0] + dx * from - nx * deep, z0 = p[1] + dz * from - nz * deep, x1 = x0 + dx * w, z1 = z0 + dz * w;
        const belt = H - (ten ? st.top : 0);
        const rows: Row[] = st.free ? rowsOf(st, b.levels, H, ch) : ten ? [[0, belt, kind], [belt, H, WHITE_TILES]] : [[0, H, kind]];
        // the wall is open behind the door of entrance 4, into which one can go
        const hole = b.num === '2 к2' && yard && long ? doorOf4(x0, z0, dx, dz, w) : undefined;
        const pieces = hole ? [[0, hole[0], 0, H], [hole[1], w, 0, H], [hole[0], hole[1], 0, 0.48], [hole[0], hole[1], DOORWAY.top, H]].filter(([a, c]) => c - a > 0.001) : undefined;
        for (const [u0, u1, Y0, Y1, look, tone] of pieces ? pieces.map(([a, c, d, e]) => [a, c, d, e, kind, undefined] as const) : rows.map(([a, c, k, t]) => [0, w, a, c, k, t] as const)) for (const [X, Y, Z, U] of [[x0 + dx * u0, Y0, z0 + dz * u0, u0], [x0 + dx * u0, Y1, z0 + dz * u0, u0], [x0 + dx * u1, Y1, z0 + dz * u1, u1], [x0 + dx * u0, Y0, z0 + dz * u0, u0], [x0 + dx * u1, Y1, z0 + dz * u1, u1], [x0 + dx * u1, Y0, z0 + dz * u1, u1]]) {
          out.position.push(X, Y, Z); out.normal.push(nx, 0, nz); out.face.push(U, Y, w, look);
          out.grid.push(st.fh, open ? 0 : st.plinth, open ? 0 : st.seams, !near && ch !== '_' && !(blue && ch === 'S') ? 1 : (b.num === '2 к2' || b.num === '12 к2') && yard && long ? -1 : 0);
          out.base.push(...(open ? [0.76, 0.78, 0.79] : tone ?? base)); out.accent.push(...accent); out.plinthC.push(...plinthC);
        }
        if (!near || ch === '_' || open) continue;
        const mx = x0 + (dx * w) / 2, mz = z0 + (dz * w) / 2;
        const office = b.num === '2 к1' && yard && L > 100 ? SIDE_DOORS.find((d) => Math.abs(d.s - from - w / 2) < 0.5) : ten && L > 100 && nz > 0 && Math.abs(OFFICE_10.s - from - w / 2) < 0.5 ? OFFICE_10 : undefined;
        if (office) {
          const { top, landing, foot, half } = SIDE_STAIR, at = (x: number, o: number): P2 => [mx + dx * x + nx * o, mz + dz * x + nz * o];
          ribs.push(sideDoor(office.color).applyMatrix4(place(mx, 0, mz, yaw)));
          col.floor(at(0, 0), at(0, landing), half, top); col.floor(at(0, foot), at(0, landing), half, 0, top);
          for (const x of [-half, half]) { const a = at(x, 0), b = at(x, foot); col.segment(a[0], a[1], b[0], b[1], 2); }
          const a = at(-half, foot), c = at(half, foot); col.segment(a[0], a[1], c[0], c[1], 0.15);
        }
        // one shape stretched to every width keeps the number of draw calls low
        const stretched = (w: number, y: number) => place(mx, y, mz, yaw).multiply(new THREE.Matrix4().makeScale(w / st.bay, 1, 1));
        for (let f = 0; f < b.levels; f++) {
          const y = st.plinth + f * st.fh;
          if (st.free && f === 0 && b.style === 'brickTower') continue; // shop windows, made by hand
          if (balconies && f === 0 && shopAt(mx, mz)) { if (ch === 'A') balconies.cooler(mx, y, mz, yaw, false); continue; }
          if (seven && ch === 'F') {
            const face = (d: number): P2 => [mx + nx * d, mz + nz * d];
            if (f > 0) { put(logs, st.bay.toFixed(2) + 'x' + (rand() < 0.22 ? 'brown' : 'flat'), stretched(w, y)); continue; }
            ribs.push(box(w, st.plinth + st.fh, DEEP_7 - 0.02, 0, (st.plinth + st.fh) / 2, DEEP_7 / 2 - 0.01, foot7(mx, mz)).applyMatrix4(place(mx, 0, mz, yaw)), box(w, H - st.plinth - b.levels * st.fh + 0.1, DEEP_7, 0, (H + st.plinth + b.levels * st.fh + 0.1) / 2, DEEP_7 / 2, 0xe2dfd3).applyMatrix4(place(mx, 0, mz, yaw)));
            const c = face(DEEP_7 / 2), g = face(DEEP_7 + 0.01);
            col.box(c[0], c[1], w / 2, DEEP_7 / 2, yaw, H);
            if (!taken7(mx, mz)) put(wins, `2.3x${st.win[1]}`, place(g[0], y + st.fh * 0.55, g[1], yaw));
            continue;
          }
          if (seven && ch === 'R') { if (f >= ROUND_FROM) put(logs, st.bay.toFixed(2) + 'x' + (rand() < 0.35 ? 'glazed' : 'round'), stretched(w, y)); continue; }
          if (seven && f === 0 && taken7(mx, mz)) continue;
          if (ch === 'E' && f === 0) {
            ribs.push(porchPosts().applyMatrix4(place(mx, 0, mz, yaw)));
            for (const x of [-2.1, 2.1]) col.box(mx + dx * x + nx * 2.2, mz + dz * x + nz * 2.2, 0.17, 0.17, yaw, 3);
            continue;
          }
          if (st.free && f > 0 && (ch === 'B' || ch === 'G')) {
            put(logs, st.bay.toFixed(2) + (ch === 'B' ? 'xbay' : 'xbare'), stretched(w, y));
            if (ch === 'G') put(wins, `1.9x${st.win[1]}`, place(mx + nx * 0.02, y + st.fh * 0.55, mz + nz * 0.02, yaw));
            continue;
          }
          if (ch === 'L' && !((blue || st.free) && f === 0)) {
            if (st.free) { put(logs, st.bay.toFixed(2), stretched(w, y)); continue; }
            if (balconies) { balconies.add(pat[k - 1] === 'L' && pat[k + 1] === 'L' ? 'mid' : 'out', mx, y, mz, yaw, w); continue; }
            const open = ten && rand() < 0.14;
            put(logs, w.toFixed(2) + (open ? 'xopen' : ten ? 'xsheet' : ''), place(mx, y, mz, yaw));
            if (open) put(wins, `1.4x${st.win[1]}`, place(mx + nx * 0.02, y + st.fh * 0.55, mz + nz * 0.02, yaw));
            continue;
          }
          if (ch === 'S') {
            if (f === 0) continue;
            if (white) { for (const o of [-0.16, 1.08]) put(wins, '0.6x0.85', place(mx + dx * o + nx * 0.02, y + st.fh * 0.3, mz + dz * o + nz * 0.02, yaw)); continue; }
            if (blue) {
              // a kitchen window, then two slits on the landing
              const at = (l: number, v: number) => place(mx + dx * (w / 2 - l) + nx * 0.02, y + v, mz + dz * (w / 2 - l) + nz * 0.02, yaw);
              put(wins, '0.85x1.35', at(2.575, 1.5)); put(wins, '0.7x0.42', at(3.7, 0.75)); put(wins, '0.7x0.42', at(3.7, 1.4));
              continue;
            }
            for (const o of [-1, 1]) put(wins, '0.75x0.9', place(mx + dx * o * w * 0.17 + nx * 0.02, y + st.fh * 0.5, mz + dz * o * w * 0.17 + nz * 0.02, yaw));
            continue;
          }
          if (white && f === 0 && yard && entranceAt(mx, mz)) continue; // the entrance is here
          if (office && f === 0) continue;
          if (blue && f === 0 && backDoor(mx, mz)) { if (balconies) balconies.cooler(mx, y, mz, yaw, false); continue; } // a service door of 12 к1
          if (blue && !front && f === 0 && (ten?.side === 'street' ? pat[k + 1] === 'S' : k > 0 && pat[(k - 1) % pat.length] === 'S')) continue; // the lobby stands here
          const ww = ch === 'D' ? 2.4 : ch === 'N' ? (blue ? 0.7 : 1.3) : Math.min(st.win[0], w - 0.7);
          if (ww < 0.5) continue;
          put(wins, `${ww.toFixed(1)}x${st.win[1]}`, place(mx + nx * 0.02, y + st.fh * 0.55, mz + nz * 0.02, yaw));
          if (b.style === 'schoolCream') classrooms.push({ m: place(mx + nx * 0.02, y + st.fh * 0.55, mz + nz * 0.02, yaw), w: ww });
          if (seven && f > 0) flats!.cooler(mx, y, mz, yaw);
          if (balconies && ch === 'A') balconies.cooler(mx, y, mz, yaw, f > 1 || !shopAt(mx, mz)); // none where the roofs over the shop doors are
        }
        if (balconies) {
          const m = place(mx, 0, mz, yaw), top = H - st.top, left = pat[k + 1] !== 'L', right = pat[k - 1] !== 'L';
          if (ch === 'L') {
            // a slab over the top floor, walls between the groups that rise above the roof, a belt of blue tiles behind
            ribs.push(box(w, 0.14, left || right ? 1.45 : 0.95, 0, top + 0.07, left || right ? 0.72 : 0.47, 0xaeb0ac).applyMatrix4(m), box(w, 0.34, 0.03, 0, top + 0.55, 0.02, 0x3a7892).applyMatrix4(m));
            for (const [on, x] of [[left, -w / 2], [right, w / 2]] as const) if (on) ribs.push(box(0.16, st.fh + st.top + 0.9, 1.35, x, top - st.fh + (st.fh + st.top + 0.9) / 2, 0.66, 0x98958c).applyMatrix4(m));
          } else if (pat[k + 1] === 'L') ribs.push(cyl(0.05, 0.05, H - 1.2, w / 2, (H + 1.2) / 2, 0.08, 0xb4b6b1, 8).applyMatrix4(m)); // a drain pipe between two windows
        }
        if (ten && ch === 'L') {
          // a slab over the top balcony and the dark screen that stands above the roof line
          const y = H - st.top, m = place(mx, 0, mz, yaw);
          ribs.push(box(w, 0.14, 1.24, 0, y + 0.07, 0.6, 0xa9aba9).applyMatrix4(m), box(w, 1.5, 0.08, 0, y + 0.85, 1.14, 0x4d4d4b).applyMatrix4(m));
        }
        if (ch === 'S') {
          const rx = nz, rz = -nx; // local +x of the porch
          if (white) {
            const X = mx + rx * PORCH_SHIFT, Z = mz + rz * PORCH_SHIFT;
            if (b.num === '12 к2') continue; // its entrances are made in yard122.ts
            porches.push(place(X, 0, Z, yaw));
            // platform, steps and ramp to walk on; their edges stop those who come from the side, their feet stop cars
            const at = (x: number, z: number): P2 => [X + rx * x + nx * z, Z + rz * x + nz * z], F = 0.48;
            const edge = (x0: number, z0: number, x1: number, z1: number, h = F - 0.01) => { const a = at(x0, z0), b = at(x1, z1); col.segment(a[0], a[1], b[0], b[1], h); };
            col.floor(at(0.1, 0), at(0.1, 2.5), 3.05, F); col.floor(at(1.08, 3.14), at(1.08, 2.5), 2.02, 0, F); col.floor(at(2.45, 3.92), at(2.45, 2.42), 0.56, 0, F);
            edge(-2.95, 0, -2.95, 2.5); edge(-2.95, 2.5, -0.95, 2.5); edge(3.15, 2.5, 3.15, 0); edge(3.05, 2.5, 3.05, 3.6, 0.3);
            edge(-0.6, 1.85, -0.6, 3.3, 1.4); edge(-0.95, 3.14, 1.9, 3.14, 0.15); edge(1.9, 3.92, 3.0, 3.92, 0.15);
            // the cross wall and the lattice, the bench on the left of the path with a litter bin at its far end
            for (const [x, z, hx, hz] of [[-0.73, 0.68, 0.11, 0.68], [-1.53, 1.3, 0.66, 0.05]]) { const p = at(x, z); col.box(p[0], p[1], hx, hz, yaw, 3); }
            const bx = X - rx * 3.9 + nx * 4.6, bz = Z - rz * 3.9 + nz * 4.6;
            benchesWhite.push(place(bx, 0, bz, yaw + Math.PI / 2 - 0.12));
            col.box(bx + nx * 0.25, bz + nz * 0.25, 1.45, 0.35, yaw + Math.PI / 2, 0.9);
            continue;
          }
          if (front) {
            const lx = front.widths ? 1.45 : 0.8;
            lobbies.push({ x: mx + rx * lx, z: mz + rz * lx, yaw, no: !front.widths ? 2 : L < 50 ? 1 : 7 - Math.round((from - 5.75) / 24.2) });
            ribs.push(box(w, 1.5, 0.3, 0, H + 0.7, -0.12, 0xd6d7d3).applyMatrix4(place(mx, 0, mz, yaw)));
            if (front.widths) for (const o of [-front.widths[k - 1] - w / 2, front.widths[k + 1] + w / 2]) ribs.push(box(0.26, H - 0.9, 0.24, 0, 0, 0, 0xb9b6ab).translate(-o, (H + 0.9) / 2 + 0.1, 0.06).applyMatrix4(place(mx, 0, mz, yaw)));
            continue;
          }
          const lx = ten ? ten.shift : step ? 1.65 : 0, X = mx + rx * lx, Z = mz + rz * lx, depth = ten ? LOBBY_DEPTH : LOBBY.depth;
          (ten ? porchesTen : porchesBlue).push(place(X, 0, Z, yaw));
          const wall = (x0: number, x1: number) => { const x = (x0 + x1) / 2, d = depth / 2; col.box(X + rx * x + nx * d, Z + rz * x + nz * d, (x1 - x0) / 2, d, yaw, 3); };
          wall(LOBBY.left - 0.1, LOBBY.left + 0.1); wall(LOBBY.mid - 0.1, LOBBY.right + 0.1);
          if (ten) {
            // a tall white block over the whole recess, a bench to the right of the door
            ribs.push(box(L, 2.6, 0.4, 0, H + 1.28, -0.21, 0xd6d7d3).applyMatrix4(place((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, yaw)));
            if (ten.side === 'corner') continue;
            const bx = X + rx * 3.3 + nx * (depth + 1.7), bz = Z + rz * 3.3 + nz * (depth + 1.7);
            benches.push(place(bx, 0, bz, yaw - Math.PI / 2));
            col.box(bx, bz, 1, 0.3, yaw - Math.PI / 2, 0.9);
            continue;
          }
          ribs.push(box(w, 1.5, 0.3, 0, H + 0.7, -0.12, 0xd6d7d3).applyMatrix4(place(mx, 0, mz, yaw)));
          if (step) continue;
          // a bench on that side of the path, facing the drive: the pavement of 2 к1 runs close to the wall, so it stands on the lawn, past the office door if there is one
          const a = SIDE_DOORS.some((d) => Math.abs(d.s - (from + w / 2 - 5.6)) < 2.5) ? 10 : 5.6, o = 2.8, bx = mx + rx * a + nx * o, bz = mz + rz * a + nz * o;
          benches.push(place(bx, 0, bz, yaw));
          col.box(bx, bz, 1, 0.3, yaw, 0.9);
          // concrete ribs beside the bays next to the stairwell
          const rib = (L / units) * 1.75;
          for (const o of [-rib, rib]) ribs.push(box(0.26, H - 0.9, 0.24, 0, 0, 0, 0xb9b6ab).translate(o, (H + 0.9) / 2 + 0.1, 0.06).applyMatrix4(place(mx, 0, mz, yaw)));
        }
      }
      // arched gables over the loggias at the northern end of 7 к1
      if (b.style === 'panelCream' && p[0] > -275 && L > 8) for (let k = 0; k + 1 < n; k++) if (pat[k] === 'F' && pat[k + 1] === 'F') {
        const s = (L * seven!.widths.slice(0, k + 1).reduce((a, w) => a + w, 0)) / units, arc = new THREE.Shape().absarc(0, 0, 3, 0, Math.PI, false), hole = new THREE.Path().absarc(0, 0.2, 1.7, 0, Math.PI, false);
        arc.holes.push(hole);
        const m = place(p[0] + dx * s, 0, p[1] + dz * s, yaw);
        ribs.push(paint(new THREE.ExtrudeGeometry(arc, { depth: 0.5, bevelEnabled: false, curveSegments: 12 }).translate(0, H, DEEP_7 - 0.5), 0xe2dfd3).applyMatrix4(m), box(6.6, 0.3, DEEP_7 + 0.1, 0, H + 0.02, DEEP_7 / 2 + 0.05, 0xe2dfd3).applyMatrix4(m), box(3.6, 1.9, 0.1, 0, H + 0.9, 0.65, 0x8a8678).applyMatrix4(m));
        k++;
      }
      // a white pier where two sections meet between the recesses
      if (ten && pat === 'AAAA') ribs.push(box(0.3, H - 0.9, 0.2, 0, (H + 0.9) / 2 + 0.1, 0.06, 0xc9c9c4).applyMatrix4(place((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, yaw)));
      // house number plates near the corners
      if (near && ri === 0 && b.num && b.style !== 'lodge' && b.style !== 'pavilion' && L > 12 && labelled < 4 && b.num !== '2 к2') {
        labelled++;
        const plate = sign(`Псковская ул., ${b.num}`, 2.6, 0.5, '#14408c', '#ffffff');
        plate.position.set(p[0] + dx * 1.7 + nx * 0.06, Math.min(b.num === '12 к2' ? 4.05 : 3.6, H - 0.7), p[1] + dz * 1.7 + nz * 0.06);
        plate.rotation.y = yaw;
        scene.add(plate);
      }
    }));

    flats?.build(scene);
    for (const [k, ms] of wins) {
      if (!winCache.has(k)) { const [w, h] = k.split('x').map(Number); winCache.set(k, windowGeo(w, h)); }
      const g = winCache.get(k)!;
      const frames = instanced(g.solid, solidMat, ms, false), panes = instanced(g.glass, glassMat, ms, false);
      frames.layers.set(LAYER.detail); panes.layers.set(LAYER.detail);
      scene.add(frames, panes);
    }
    for (const [k, ms] of logs) {
      const [wide, kind = ''] = k.split('x') as [string, '' | 'sheet' | 'open' | 'bare' | 'bay' | 'flat' | 'brown' | 'round' | 'glazed'], g = kind === 'flat' || kind === 'brown' ? boxLoggia(+wide, st.fh, kind === 'flat' ? FRAME : 0x5e4a3a) : kind === 'round' || kind === 'glazed' ? roundBalcony(+wide, st.fh, kind === 'glazed') : kind === 'bay' ? bayGeo(+wide, st.fh) : loggiaGeo(+wide, st.fh, kind);
      // every flat has clad its balcony in its own way
      const tints = (b.style === 'panelCream' ? [0xffffff, 0xf8f3e6, 0xece8da, 0xf6f1e0] : kind === 'bay' ? [st.bulge ?? st.loggia] : kind === 'bare' ? [st.loggia] : kind ? [0xc9ccca, 0xb4babd, 0xdedcd2, 0xa3abb0, 0xd3d6d6] : [st.loggia]).map((c) => new THREE.Color(c));
      scene.add(instanced(g.solid, stoneMat, ms, true, ms.map(() => tints[(rand() * tints.length) | 0])));
      if (g.glass) scene.add(instanced(g.glass, loggiaMat, ms, false));
    }

    // roof slab, then a pitched roof or lift housings on top
    const shape = new THREE.Shape(rings[0].map(([x, z]) => new THREE.Vector2(x, -z)));
    rings.slice(1).forEach((h) => shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z)))));
    roofs[near ? 0 : 1].push(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, H - 0.02, 0));
    if (b.style === 'brickYellow' || b.style === 'cottage' || b.style === 'manor' || b.style === 'veranda') {
      const r = hipRoof(b, H, b.style === 'brickYellow' ? (b.num === '8' ? 0x8d9599 : 0x8a4c40) : own3 ? own3[1] : [0x6b3a30, 0x4d5358, 0x3f5a48, 0x7a4a3a][(rand() * 4) | 0], b.style === 'brickYellow' || b.style === 'manor' ? 0.7 : 0.4);
      r.castShadow = near; r.receiveShadow = true;
      scene.add(r);
    }
    if (b.levels >= 12) {
      const g = lifts[near ? 0 : 1];
      const ring = rings[0];
      const walls = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return { p, q, bl: Math.hypot(q[0] - p[0], q[1] - p[1]) }; }).sort((a, b) => b.bl - a.bl);
      // 10 к1 has two wings
      for (const { p, q, bl } of walls.slice(0, isTen(b) ? 2 : 1)) {
      const dx = (q[0] - p[0]) / bl, dz = (q[1] - p[1]) / bl;
      for (let s = 11.6; s < bl - 5; s += 23.2) g.push(box(5, 2.4, 4, 0, 0, 0, 0xc4c3be).rotateY(Math.atan2(dz, -dx)).translate(p[0] + dx * s - dz * 6, H + 1.2, p[1] + dz * s + dx * 6));
      }
    }
  }

  for (const [sets, mat] of [[roofs, roofMat], [lifts, stoneMat]] as const) sets.forEach((g, far) => {
    if (!g.length) return;
    const m = new THREE.Mesh(merge(g), mat);
    m.castShadow = !far; m.receiveShadow = true;
    scene.add(m);
  });
  for (const [a, near] of [[attrs, true], [farAttrs, false]] as const) {
    const geo = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(a)) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, k === 'face' || k === 'grid' ? 4 : 3));
    const m = new THREE.Mesh(geo, wallMat);
    m.castShadow = near; m.receiveShadow = true;
    scene.add(m);
  }
  if (ribs.length) { const m = new THREE.Mesh(merge(ribs), stoneMat); m.castShadow = m.receiveShadow = true; scene.add(m); }
  buildEnds(scene, ends);
  {
    // both long fronts of 2 к2 from their northern corners
    const west = Math.atan2(-0.9527, 0.304), front = (x: number, z: number, side: number) => (s: number, o: number): P2 => [x + 0.304 * s - side * 0.9527 * o, z + 0.9527 * s + side * 0.304 * o];
    buildEndCorner(scene, col, front(-20.4, -64.25, 1), west, front(-10.72, -67.35, -1), west + Math.PI);
  }
  buildLobbies(scene, col, lobbies);
  const leaves = buildEntrances(scene, porches, porches.map((m) => entranceAt(m.elements[12], m.elements[14])));
  const at = porches.find((m) => entranceAt(m.elements[12], m.elements[14])?.ref === 4)!, away = (x: number) => { const v = new THREE.Vector3(x, 0, 0).applyMatrix4(at); return [v.x, v.z] as const; };
  const stairs = new Stairwell(scene, at, leaves, 4, town.buildings.find((b) => b.num === '2 к2')!.levels, col.segment(...away(DOORWAY.x0), ...away(DOORWAY.x1), 3), col.segment(...Stairwell.leafLine(at), 0));
  col.room = stairs;
  scene.add(instanced(porchBlue.solid, stoneMat, porchesBlue), instanced(porchBlue.glass, mirrors(new THREE.MeshStandardNodeMaterial({ color: 0x5c6a72, roughness: 0.07, metalness: 0.65 }), 2.2), porchesBlue, false), instanced(porchTen.solid, stoneMat, porchesTen), instanced(porchTen.glass, mirrors(new THREE.MeshStandardNodeMaterial({ color: 0x5c6a72, roughness: 0.07, metalness: 0.65 }), 2.2), porchesTen, false), instanced(yardBench(), benchMat, benches), instanced(slatBench(), benchMat, benchesWhite));
  return stairs;
}
