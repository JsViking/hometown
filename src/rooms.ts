// What is behind the panes. No rooms are built: the shader follows the line of sight through the glass into a box and colours the wall, floor or shelf it meets.
import * as THREE from 'three/webgpu';
import { mirrors } from './around';
import { EVENING } from './hour';
import { T, noiseTexture } from './util';
import { OVERCAST } from './weather';

/** The line of sight in the wall's own directions: right, up, inwards. */
export function sight() {
  const { positionWorld, cameraPosition, normalWorldGeometry: n, vec3 } = T, d = positionWorld.sub(cameraPosition).normalize(), right = vec3(n.z, 0, n.x.negate());
  return { right, d: vec3(d.dot(right), d.y, d.dot(n).negate().max(0.03)).toVar() };
}
/** Where it meets the inside of a box from x0 to x1, y0 to y1, `deep` metres deep. */
function meet(p: any, d: any, x0: any, x1: any, y0: any, y1: any, deep: any) {
  const { mix, step, min, vec3, abs, sign } = T, safe = (v: any) => sign(v).add(0.5).sign().mul(abs(v).max(0.0001));
  const tx = mix(x0, x1, step(0, d.x)).sub(p.x).div(safe(d.x)).max(0), ty = mix(y0, y1, step(0, d.y)).sub(p.y).div(safe(d.y)).max(0), tz = T.float(deep).div(d.z), t = min(tx, min(ty, tz)).toVar();
  return { at: vec3(p.x, p.y, 0).add(d.mul(t)).toVar(), back: step(tz, t), flat: step(ty, t) };
}
const cloudy = () => OVERCAST.mul(0.45).oneMinus();

/** Windows of flats, one copy of the pane for each. `low` is the height of the floor in the pane's own numbers; a loggia is shallow and has the wall of the house at its back. */
export function flatGlass(low: number, loggia = false, side: THREE.Side = THREE.FrontSide) {
  const { positionGeometry: g, uv, hash, instanceIndex, floor, vec2, vec3, float, mix, step, smoothstep, abs, texture, uniform, min } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.06, side }), k = uniform(loggia ? 1 : 0), y0 = uniform(low);
  const h = (i: number) => hash(instanceIndex.add(i * 911)), { d } = sight(), q = uv();
  const { at, back, flat } = meet(g, d, float(-1.6), float(1.6), y0, y0.add(2.6), mix(float(3.6), float(1.15), k)), up = at.y.sub(y0);
  // wallpaper, wooden floor, white ceiling
  const paper = mix(mix(vec3(0.62, 0.55, 0.42), vec3(0.42, 0.5, 0.48), h(1)), vec3(0.6, 0.42, 0.36), step(0.72, h(2)));
  const x = at.x.add(h(3).sub(0.5).mul(1.6)), cupboard = step(abs(x), 0.62).mul(step(up, 2.05)), frame = step(abs(x.add(1.15)), 0.3).mul(step(abs(up.sub(1.55)), 0.2)), bed = step(up, 0.75).mul(step(0.5, h(4)));
  const wood = mix(vec3(0.16, 0.085, 0.045), vec3(0.42, 0.34, 0.25), h(5)), room = mix(mix(paper, vec3(0.2, 0.25, 0.3), frame), wood, cupboard.max(bed));
  // a loggia: the wall of the house with a window and a door, things put away below
  const hole = step(abs(at.x.add(0.45)), 0.62).mul(step(0.95, up)).mul(step(up, 2.25)).max(step(abs(at.x.sub(0.75)), 0.36).mul(step(up, 2.25))), things = step(up, h(6).mul(0.9).add(0.4)).mul(step(h(7).sub(0.5).mul(2), at.x));
  const house = mix(mix(vec3(0.55, 0.54, 0.5), vec3(0.07, 0.085, 0.1), hole), wood, things);
  const seen = mix(mix(paper.mul(0.8), mix(vec3(0.24, 0.14, 0.075), vec3(0.75, 0.74, 0.7), step(0.5, up)), flat), mix(room, house, k), back);
  const deep = at.z.mul(at.z).mul(0.45).add(1), lamp = step(EVENING ? 0.62 : 0.93, h(8)).mul(k.mul(0.7).oneMinus());
  const warm = mix(vec3(1, 0.56, 0.22), vec3(1, 0.8, 0.52), h(9)), glow = lamp.mul(EVENING ? 1.35 : 0.75);
  const day = float(EVENING ? 0.2 : 0.42).div(deep).mul(cloudy());
  // cloth: none, at both sides, a thin net over everything, blinds
  const kind = h(10).add(floor(k.mul(q.x.mul(3))).mul(0.37)).fract(), edge = min(q.x, q.x.oneMinus()), folds = texture(noiseTexture(), vec2(g.x.mul(0.8).add(h(11).mul(7)), 0.3)).r;
  const sides = step(0.3, kind).mul(step(kind, 0.62)).mul(step(edge, h(12).mul(0.16).add(0.1).add(q.y.sub(0.5).abs().mul(0.05)))), net = step(0.62, kind).mul(step(kind, 0.87)).mul(0.72);
  const slats = step(0.87, kind).mul(step(h(13).mul(0.6), q.y)).mul(step(0.22, g.y.mul(16).fract()).mul(0.5).add(0.45));
  const cover = sides.mul(0.95).max(net).max(slats).toVar();
  const cloth = mix(mix(vec3(0.68, 0.66, 0.6), vec3(0.5, 0.4, 0.27), step(0.45, h(14))), mix(vec3(0.34, 0.12, 0.1), vec3(0.2, 0.32, 0.34), step(0.88, h(14))), step(0.76, h(14)).mul(step(0.01, sides)));
  const shade = cloth.mul(folds.mul(0.7).add(0.5));
  // flower pots on the sill
  const pot = q.x.sub(h(15).mul(0.6).add(0.2)), leaf = texture(noiseTexture(), g.xy.mul(1.3).add(h(15))).g, plant = step(0.68, h(16)).mul(smoothstep(0.13, 0.06, abs(pot).add(leaf.sub(0.5).mul(0.16)))).mul(step(q.y, 0.2 + 0.0).max(step(q.y, leaf.mul(0.62)))).mul(k.oneMinus());
  const inside = mix(seen.mul(day.add(warm.mul(glow))), vec3(0.018, 0.042, 0.01), plant);
  const clear = d.z.mul(0.75).add(0.25);
  m.colorNode = mix(vec3(0.3, 0.36, 0.42).mul(h(17).mul(0.4).add(0.7)), shade, cover.mul(0.85));
  m.metalnessNode = mix(float(0.26), float(0.05), cover);
  m.emissiveNode = mix(inside, shade.mul(warm).mul(glow).mul(0.55), cover).mul(clear);
  return mirrors(m, 2.4);
}

/** Large panes built in place, their colour from the vertices; a pale one has blinds drawn behind it. Bottles on shelves stand only in the wine shop, an office has just walls; the other shops are in halls.ts. */
export function shopGlass(kind: 'wine' | 'office', ground = 0.15) {
  const { positionGeometry: g, vertexColor, hash, floor, fract, vec2, vec3, float, mix, step, smoothstep, abs, positionWorld, cameraPosition, uniform } = T;
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.06, vertexColors: true }), { right, d } = sight(), c = vertexColor(), goods = uniform(kind === 'wine' ? 1 : 0), counter = uniform(kind === 'office' ? 0 : 1), y0 = uniform(ground);
  const p = vec2(g.dot(right), g.y), { at, back, flat } = meet(p, d, float(-1e5), float(1e5), y0, y0.add(2.95), float(3.4)), up = at.y.sub(y0);
  const near = smoothstep(55, 18, positionWorld.distance(cameraPosition)), upright = step(abs(T.normalWorldGeometry.y), 0.5);
  /** Rows of packets: each its own colour and height. */
  const rows = (x: any, y: any, w: number, tall: number, seed: number) => {
    // groups of the same goods: boxes, narrow packets or round jars and bottles, with a pale label across
    const j = floor(y.div(tall)), group = floor(x.div(w * 6)).add(40000), b = hash(group.add(j.mul(613)).add(seed)), e = hash(group.add(j.mul(397)).add(seed + 31)), wide = mix(float(w * 0.75), float(w * 2), step(0.45, e)), u = fract(x.div(wide)), v = fract(y.div(tall));
    const tint = mix(mix(vec3(0.62, 0.55, 0.42), vec3(0.5, 0.1, 0.06), step(0.3, b)), mix(vec3(0.6, 0.4, 0.08), mix(vec3(0.1, 0.24, 0.1), vec3(0.12, 0.2, 0.42), step(0.88, b)), step(0.74, b)), step(0.5, b));
    const jar = step(e, 0.45), round = mix(float(1), u.mul(u.oneMinus()).mul(3).add(0.35), jar), label = step(abs(v.sub(0.36)), 0.11).mul(step(0.12, u)).mul(step(u, 0.88)).mul(0.7), gap = step(0.05, u).mul(step(u, 0.95)), high = mix(e.mul(0.35).add(0.4), mix(float(0.62), float(0.8), step(abs(u.sub(0.5)), 0.16)), jar);
    const board = step(0.94, v).mul(0.4), full = step(v, high).mul(gap);
    return mix(vec3(0.3, 0.25, 0.19), mix(vec3(0.13, 0.12, 0.11).add(board), mix(tint, vec3(0.75, 0.72, 0.64), label).mul(round), full), near);
  };
  const shelf = mix(vec3(0.62, 0.6, 0.56), rows(at.x, up, 0.13, 0.39, 11), step(up, 2.34)), plain = mix(vec3(0.55, 0.53, 0.48), vec3(0.3, 0.2, 0.13), step(fract(at.x.div(3.7)), 0.25).mul(step(up, 2.05)));
  // ceiling with rows of lamps, tiled floor
  const tube = step(abs(fract(at.x.div(2.4)).sub(0.5)), 0.055).mul(step(0.4, up)), tiles = step(0.5, fract(at.x.div(1.2).floor().add(at.z.div(1.2).floor()).mul(0.5))).mul(0.06).add(0.26);
  const seen = mix(mix(plain, shelf, goods), mix(vec3(tiles), vec3(0.6), step(1.5, up)), flat).mul(mix(float(1), back.max(flat), 1));
  const lit = seen.mul(EVENING ? 0.7 : 0.46).add(vec3(1, 0.95, 0.85).mul(tube).mul(flat).mul(EVENING ? 1.6 : 0.9));
  // the counter stands in front
  const t = float(1.25).div(d.z), cx = p.x.add(d.x.mul(t)), cy = p.y.add(d.y.mul(t)).sub(y0), bar = step(cy, 1.02).mul(step(0.3, fract(cx.div(4.1)))).mul(step(0, cy)).mul(counter);
  const front = mix(mix(vec3(0.36, 0.33, 0.29), rows(cx, cy.add(3), 0.19, 0.5, 503), goods), vec3(0.42, 0.4, 0.37), step(0.94, cy)).mul(EVENING ? 0.55 : 0.36);
  const inside = mix(lit, front, bar).mul(vec3(1, 0.93, 0.8)).mul(cloudy().mul(0.4).add(0.6));
  const blind = smoothstep(0.2, 0.3, c.g), slats = step(0.2, fract(g.y.mul(18))).mul(0.25).add(0.75);
  m.colorNode = mix(c, vec3(0.66, 0.64, 0.58).mul(slats), blind); m.metalnessNode = mix(float(0.5), float(0.12), blind);
  m.emissiveNode = inside.mul(blind.oneMinus()).mul(d.z.mul(0.75).add(0.25)).mul(upright);
  return mirrors(m, 2.4);
}
