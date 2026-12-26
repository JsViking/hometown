// The ends of 2 к2 after photos: two columns of loggias over the whole width, every one glazed by its owner, parapets of small lilac-grey tiles,
// white panels and a tiled plinth below; then the corner by entrance 1 with its address boxes, the way down to the cellar and the road signs before it.
import * as THREE from 'three/webgpu';
import { T, box, cyl, instanced, merge, noiseTexture, paint, painted, place } from './util';
import { flatGlass } from './rooms';
import { AMOUNT, layer, nearby, onBox } from './textures';
import { plate, Sheet, fit, pill, type Cell, type Pen } from './busstop';
import type { P2 } from './map';
import type { Collision } from './collision';

type G = THREE.BufferGeometry;
export interface End { x: number; z: number; yaw: number; width: number; height: number; plinth: number; fh: number; levels: number; north: boolean }

const WHITE = 0xe9e9e6, PVC = 0xf3f4f3, BROWN = 0x4a3426, DARK = 0x2d2b2a, GREY = 0x55585a, TILES = 0xcfccd4;
/** How a loggia is closed: colour of the frames, number of panes, width of the blind panels on the left and on the right and their colour. */
interface Look { c: number; n: number; l: number; r: number; panel?: number; cooler?: number; bare?: boolean }
const W = (l: number, r: number, n = 5, cooler?: number): Look => ({ c: PVC, n, l, r, cooler }), D = (c: number, n: number, l = 0, r = 0, panel = BROWN): Look => ({ c, n, l, r, panel });
/** From the second floor up, the left column and the right one, as in the photo; the topmost floors are guessed. */
const LEFT: Look[] = [W(0.85, 0.12, 5), W(0.62, 0.95, 4), D(BROWN, 6, 0.55, 0.55), W(0.75, 0.6, 5), W(0.95, 1.3, 4), W(0.75, 0.6, 5), W(0.4, 0.1, 6, 1.5), D(DARK, 9), D(DARK, 8), W(0.5, 0.5, 5), W(0.2, 0.9, 5)];
const RIGHT: Look[] = [W(0.6, 0.6, 5), W(0.6, 0.6, 5), W(0.7, 0.5, 5), D(GREY, 6), W(0.05, 0.05, 6), D(DARK, 7, 0.5, 0.4), W(1.0, 0.9, 3), W(0.45, 0.45, 5), { c: PVC, n: 0, l: 0, r: 0, bare: true }, W(0.5, 0.5, 5), D(BROWN, 7)];

/** White panels with rust and soot under the joints; what is painted `TILES` gets small square tiles, the plinth large dark ones. */
function skin(plinth: number) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, vertexColors: true }), { positionGeometry: p, normalGeometry: n, attribute, texture, vec2, vec3, float, mix, step, smoothstep, abs, fract, min, fwidth, hash, floor } = T;
  const c = attribute('color', 'vec3'), s = mix(p.x, p.z, step(0.5, abs(n.x))), lilac = step(c.x.add(0.01), c.z), low = step(p.y, plinth), front = step(abs(n.y), 0.5);
  const grid = (size: number, gap: number) => { const u = s.div(size), v = p.y.div(size), f = min(min(fract(u), fract(u).oneMinus()), min(fract(v), fract(v).oneMinus())), near = smoothstep(0.5, 0.12, fwidth(u).max(fwidth(v))); return { line: mix(float(1), smoothstep(gap * 0.5, gap, f), near), id: hash(floor(u).add(floor(v).mul(113)).add(5000)), near }; };
  const small = grid(0.05, 0.12), large = grid(0.3, 0.025);
  const run = texture(noiseTexture(), vec2(s.mul(0.6), p.y.mul(0.045))).g, blot = texture(noiseTexture(), vec2(s, p.y).mul(0.13)).b, soot = smoothstep(0.5, 0.85, run.mul(0.7).add(blot.mul(0.45))).mul(front);
  const tiles = mix(float(0.74), float(1), small.line).mul(mix(float(1), small.id.mul(0.22).add(0.89), small.near)), stones = mix(float(1.3), float(1), large.line).mul(large.id.mul(0.18).add(0.91));
  const k = onBox(float(layer('concrete')), 2), look = mix(mix(float(1), tiles, lilac), stones, low).mul(mix(float(1), blot.mul(0.25).add(0.85), lilac));
  m.colorNode = mix(vec3(1), look, front).mul(mix(vec3(1), vec3(0.68, 0.62, 0.53), soot.mul(low.oneMinus()).mul(0.5))).mul(mix(vec3(1), k.ratio, AMOUNT.mul(nearby(30, 0.3)).mul(0.45)));
  m.roughnessNode = mix(float(0.88), float(0.42), low.max(lilac.mul(0.35))); m.normalNode = k.normal(AMOUNT.mul(0.35)); return m;
}

export function buildEnds(scene: THREE.Scene, ends: End[]) {
  if (!ends.length) return;
  const wall: G[] = [], trim: G[] = [], panes = new Map<number, THREE.Matrix4[]>(), dark: G[] = [];
  for (const e of ends) {
    const M = place(e.x, 0, e.z, e.yaw), half = e.width / 2, { plinth: P, fh } = e, top = P + e.levels * fh, to = (list: G[], ...g: G[]) => list.push(...g.map((q) => (q.index ? q.toNonIndexed() : q).applyMatrix4(M)));
    const face = (x0: number, x1: number, y0: number, y1: number, z: number, d: number, c: number, list = wall) => to(list, box(x1 - x0, y1 - y0, d, (x0 + x1) / 2, (y0 + y1) / 2, z - d / 2, c));
    const pane = (x0: number, x1: number, y0: number, y1: number, z: number) => { const w = +(x1 - x0).toFixed(2); panes.set(w, [...(panes.get(w) ?? []), M.clone().multiply(place((x0 + x1) / 2, (y0 + y1) / 2 - 1.97, z, 0))]); };
    // plinth, a white ledge on it, the wall behind everything, the attic
    face(-half, half, 0, P, 0, 0.2, 0x57585c); face(-half - 0.02, half + 0.02, P - 0.02, P + 0.1, 0.04, 0.24, WHITE); face(-half, half, top, e.height, 0, 0.2, WHITE); face(-half, half, e.height - 0.12, e.height, 0.05, 0.25, 0xb9bab6);
    for (const x of [-half + 0.13, 0, half - 0.13]) face(x - (x ? 0.13 : 0.09), x + (x ? 0.13 : 0.09), P + 0.1, top, x ? 0.0 : 0.02, x ? 1.05 : 0.95, WHITE);
    for (const [col, looks] of [LEFT, RIGHT].entries()) {
      const a = col ? 0.09 : -half + 0.26, b = col ? half - 0.26 : -0.09, mid = (a + b) / 2;
      // the ground floor: panels with a joint in the middle, a white window in four parts on the left, three windows of a bus on the right
      face(a, b, P + 0.1, P + 1.18, 0.0, 0.12, WHITE); face(a, b, P + 1.18, P + fh, -0.03, 0.12, 0xeeeeec); face(a, b, P + 1.15, P + 1.2, 0.03, 0.1, 0xd9d8d3);
      const y0 = P + 1.27, y1 = P + 2.32;
      if (!col) {
        const u = mid - 1.5, v = mid + 1.5; for (let i = 0; i <= 4; i++) { const x = u + ((v - u) * i) / 4; face(x - 0.04, x + 0.04, y0, y1, 0.04, 0.08, PVC, trim); } for (const y of [y0, y1]) face(u - 0.04, v + 0.04, y - 0.04, y + 0.04, 0.04, 0.08, PVC, trim); pane(u, mid, y0, y1, 0.005); pane(mid, v, y0, y1, 0.005); face(u - 0.1, v + 0.1, y0 - 0.08, y0 - 0.04, 0.1, 0.14, 0xc3c5c5, trim);
      } else for (let i = 0; i < 3; i++) {
        const w = 1.08, x = mid + (i - 1) * 1.16; to(trim, paint(plate(w, 0.96, 0.035, 0.16, 0.008).translate(x, P + 1.8, -0.01), 0x33373a));
        const g = plate(w - 0.1, 0.86, 0.02, 0.13, 0.002).translate(x, P + 1.8, 0.012); to(dark, paint(g, 0xffffff)); to(trim, box(w - 0.1, 0.03, 0.02, x, P + 1.98, 0.03, 0x33373a));
      }
      looks.slice(0, e.levels - 1).forEach((_, i) => {
        // the southern end has its own order
        const k = looks[e.north ? i : (i * 4 + col * 3 + 2) % looks.length], y = P + (i + 1) * fh, z = -0.07, y0 = y + 1.2, y1 = y + fh - 0.14;
        face(a - 0.1, b + 0.1, y - 0.12, y + 0.1, 0.05, 1.0, 0xdededa); face(a, b, y + 0.1, y + 1.1, 0.0, 0.1, TILES); face(a, b, y + 1.1, y + 1.18, 0.04, 0.18, WHITE);
        if (k.bare) {
          // open: a blue-grey wall with a door and a window at the back
          face(a, b, y + 0.1, y1 + 0.02, -0.88, 0.06, 0xc9cbc7); for (const [p, q, s] of [[mid - 1.5, mid - 0.1, 0.95], [mid, mid + 0.75, 0.2]]) { for (const x of [p, q]) face(x - 0.05, x + 0.05, y + s, y + 2.3, -0.84, 0.06, PVC, trim); for (const h of [s, 2.3]) face(p - 0.05, q + 0.05, y + h - 0.05, y + h + 0.05, -0.84, 0.06, PVC, trim); pane(p, q, y + s + 0.05, y + 2.25, -0.865); }
          to(trim, box(b - a - 0.4, 0.012, 0.012, mid, y + 2.35, -0.3, 0xb9bcbc), box(0.3, 0.22, 0.2, b - 0.35, y + 2.35, -0.6, 0x3a3d3f)); return;
        }
        const u = a + k.l, v = b - k.r, pc = k.panel ?? 0xf0f1f0;
        for (const [p, q] of [[a, u], [v, b]]) if (q - p > 0.03) { face(p, q, y0 - 0.03, y1 + 0.03, z, 0.05, pc, trim); if (k.panel) for (let x = p + 0.1; x < q; x += 0.1) face(x - 0.005, x + 0.005, y0, y1, z + 0.004, 0.02, 0x2c1e15, trim); }
        const t = k.panel ? 0.035 : 0.055, deep = k.panel ? 0.05 : 0.08; for (const h of [y0, y1]) face(a, b, h - t, h + t, z + 0.02, deep, k.c, trim);
        for (let j = 0; j <= k.n; j++) { const x = u + ((v - u) * j) / k.n; face(x - t, x + t, y0, y1, z + 0.02, deep, k.c, trim); if (!k.panel && j < k.n && (j + i) % 2) { const s = (v - u) / k.n; for (const h of [y0 + 0.09, y1 - 0.09]) face(x + 0.05, x + s - 0.05, h - 0.03, h + 0.03, z + 0.035, 0.05, k.c, trim); for (const h of [x + 0.08, x + s - 0.08]) face(h - 0.03, h + 0.03, y0 + 0.05, y1 - 0.05, z + 0.035, 0.05, k.c, trim); } }
        if (k.panel && k.n > 5) face(u, v, y1 - 0.42, y1 - 0.38, z + 0.015, 0.04, k.c, trim);
        const cut = u + ((v - u) * Math.ceil(k.n / 2)) / k.n; pane(u, cut, y0, y1, z - 0.02); pane(cut, v, y0, y1, z - 0.02);
        if (k.cooler) to(trim, box(0.78, 0.54, 0.3, b - k.cooler + 0.7, y + 0.82, 0.24, 0xc9cac6), cyl(0.2, 0.2, 0.02, 0, 0, 0, 0x4c5254, 24).rotateX(Math.PI / 2).translate(b - k.cooler + 0.58, y + 0.82, 0.395), box(0.9, 0.04, 0.36, b - k.cooler + 0.7, y + 0.52, 0.2, 0x8a8d8d));
      });
    }
  }
  const add = (g: G[], m: THREE.Material) => { const o = new THREE.Mesh(merge(g), m); o.castShadow = o.receiveShadow = true; scene.add(o); };
  add(wall, skin(ends[0].plinth)); add(trim, painted(0.5));
  // grey curtains with a pattern behind the windows of the bus
  const lace = new THREE.MeshStandardNodeMaterial({ roughness: 0.12 }), n = T.texture(noiseTexture(), T.positionGeometry.xy.add(T.positionGeometry.zz).mul(1.9)); lace.colorNode = T.vec3(0.3, 0.32, 0.33).mul(n.r.mul(1.1).add(T.sin(T.positionGeometry.x.mul(46)).mul(0.12)).add(0.35)); add(dark, lace);
  const glass = flatGlass(-1.97, true); for (const [w, ms] of panes) scene.add(instanced(new THREE.PlaneGeometry(w, 1.46).translate(0, 1.97, 0), glass, ms, false));
}

// ---- the corner by entrance 1
const address = (g: Pen, w: number, h: number) => { pill(g, 0, 0, w, h, 14, '#16357e'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; fit(g, 'ПСКОВСКАЯ', w * 0.37, h * 0.4, 70, w * 0.62, 700); fit(g, 'улица', w * 0.37, h * 0.78, 34, w * 0.5); g.fillRect(w * 0.735, h * 0.14, 3, h * 0.72); fit(g, '2', w * 0.865, h * 0.41, 96, w * 0.2, 700); fit(g, 'корпус 2', w * 0.865, h * 0.8, 26, w * 0.2); };
const letter = (g: Pen, w: number, h: number) => { g.fillStyle = '#eef0f2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8d97a8'; g.lineWidth = 3; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#20262e'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'Е', w / 2, h * 0.55, 130, w * 0.7, 700); g.fillStyle = '#5c6470'; g.fillRect(w * 0.2, h * 0.13, w * 0.6, 5); g.fillRect(w * 0.25, h * 0.89, w * 0.5, 4); };
const noStop = (g: Pen, w: number) => { const c = w / 2; g.fillStyle = '#c4282b'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); g.fillStyle = '#1d4a9e'; g.beginPath(); g.arc(c, c, c * 0.82, 0, 7); g.fill(); g.strokeStyle = '#c4282b'; g.lineWidth = w * 0.09; for (const s of [1, -1]) { g.beginPath(); g.moveTo(c - c * 0.6, c - s * c * 0.6); g.lineTo(c + c * 0.6, c + s * c * 0.6); g.stroke(); } };
const board = (g: Pen, w: number, h: number) => { pill(g, 0, 0, w, h, 16, '#22262a'); pill(g, 5, 5, w - 10, h - 10, 12, '#f1f2f1'); g.fillStyle = '#17191b'; g.textAlign = 'center'; g.textBaseline = 'middle'; };
const truck = (g: Pen, w: number, h: number) => { board(g, w, h); ['ПЛОЩАДКА', 'ПОЖАРНОЙ-', 'СПЕЦИАЛЬНОЙ', 'ТЕХНИКИ'].forEach((s, i) => fit(g, s, w / 2, h * (0.2 + i * 0.21), 32, w * 0.86, 700)); };
const ahead = (g: Pen, w: number, h: number) => { board(g, w, h); g.fillRect(w / 2 - 7, h * 0.22, 14, h * 0.22); g.beginPath(); g.moveTo(w / 2, h * 0.07); g.lineTo(w / 2 + 25, h * 0.25); g.lineTo(w / 2 - 25, h * 0.25); g.fill(); fit(g, '10', w / 2, h * 0.6, 70, w * 0.7, 700); fit(g, 'м', w / 2, h * 0.84, 50, w * 0.5, 700); };
/** A walking figure 100 units high around its middle. */
function walker(g: Pen, x: number, y: number, k: number, lean = 0) { g.save(); g.translate(x, y); g.scale(k, k); g.rotate(lean); g.fillStyle = g.strokeStyle = '#15181b'; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(2, -42, 9, 0, 7); g.fill(); const line = (w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }; line(14, 0, -24, 0, 4); line(8, 0, 4, -10, 24, -24, 42); line(8, 0, 4, 12, 22, 18, 44); line(7, 0, -26, -15, -12, -22, 4); line(7, 0, -26, 15, -10, 26, -8); g.restore(); }
export const children = (g: Pen, w: number) => { g.fillStyle = '#d7f205'; g.fillRect(0, 0, w, w); g.fillStyle = '#c4282b'; g.strokeStyle = '#c4282b'; g.lineJoin = 'round'; g.lineWidth = 26; g.beginPath(); g.moveTo(w / 2, w * 0.13); g.lineTo(w * 0.9, w * 0.83); g.lineTo(w * 0.1, w * 0.83); g.closePath(); g.stroke(); g.fillStyle = '#f5f5f3'; g.fill(); walker(g, w * 0.4, w * 0.64, 0.68, 0.22); walker(g, w * 0.61, w * 0.65, 0.62, 0.22); };
export const crossing = (g: Pen, w: number) => { g.fillStyle = '#d7f205'; g.fillRect(0, 0, w, w); g.fillStyle = '#1c4b9f'; g.fillRect(w * 0.13, w * 0.1, w * 0.74, w * 0.8); g.fillStyle = '#f5f5f3'; g.beginPath(); g.moveTo(w / 2, w * 0.17); g.lineTo(w * 0.83, w * 0.81); g.lineTo(w * 0.17, w * 0.81); g.fill(); walker(g, w / 2, w * 0.58, 0.92, 0.08); g.fillStyle = '#15181b'; for (let i = 0; i < 4; i++) g.fillRect(w * (0.27 + i * 0.125), w * 0.76, w * 0.075, w * 0.035); };
const bump = (g: Pen, w: number) => { pill(g, 0, 0, w, w, 14, '#eef0f1'); pill(g, 5, 5, w - 10, w - 10, 10, '#1c4b9f'); g.fillStyle = '#f5f5f3'; g.beginPath(); g.moveTo(w / 2, w * 0.12); g.lineTo(w * 0.9, w * 0.84); g.lineTo(w * 0.1, w * 0.84); g.fill(); g.fillStyle = '#15181b'; g.fillRect(w * 0.24, w * 0.7, w * 0.52, w * 0.05); g.beginPath(); g.ellipse(w / 2, w * 0.71, w * 0.13, w * 0.1, 0, Math.PI, 0); g.fill(); };

/** `at(s, o)`: s along the yard front from its northern corner, o out of it. `street`: the same on the other front. */
export function buildEndCorner(scene: THREE.Scene, col: Collision, at: (s: number, o: number) => P2, yaw: number, street: (s: number, o: number) => P2, streetYaw: number) {
  const sheet = new Sheet(1024, 1024), prints: G[] = [], solid: G[] = [], concrete: G[] = [], steel: G[] = [];
  const show = (c: Cell, g: G, [x, z]: P2, turn: number) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (c.x + uv.getX(k) * c.w) / sheet.W, 1 - (c.y + (1 - uv.getY(k)) * c.h) / sheet.H); prints.push((g.index ? g.toNonIndexed() : g).rotateY(turn).translate(x, 0, z)); };
  const put = (list: G[], g: G, [x, z]: P2, turn: number) => list.push(g.rotateY(turn).translate(x, 0, z));
  const ca = sheet.add(560, 150, (g) => address(g, 560, 150)), ce = sheet.add(150, 200, (g) => letter(g, 150, 200)), cn = sheet.add(240, 240, (g) => noStop(g, 240)), ct = sheet.add(300, 150, (g) => truck(g, 300, 150)), cm = sheet.add(150, 280, (g) => ahead(g, 150, 280)), cc = sheet.add(300, 300, (g) => children(g, 300)), cw = sheet.add(300, 300, (g) => crossing(g, 300)), cb = sheet.add(200, 200, (g) => bump(g, 200));
  // light boxes with the address on both fronts
  for (const [p, turn] of [[at(1.05, 0), yaw], [street(1.05, 0), streetYaw]] as const) { put(solid, paint(plate(1.5, 0.42, 0.13, 0.03, 0.012).translate(0, 4.35, 0.11), 0x152f70), p, turn); show(ca, new THREE.PlaneGeometry(1.46, 0.39).translate(0, 4.35, 0.182), p, turn); put(steel, box(0.05, 0.12, 0.05, -0.3, 4.1, 0.05, 0x55585a), p, turn); }
  put(solid, box(0.32, 0.43, 0.012, 0, 3.05, 0.012, 0xdfe2e5), at(0.45, 0), yaw); show(ce, new THREE.PlaneGeometry(0.31, 0.42).translate(0, 3.05, 0.02), at(0.45, 0), yaw);
  // an outdoor unit under the first window of the second floor
  put(solid, merge([box(0.8, 0.55, 0.3, 0, 4.32, 0.32, 0xd9dad6), cyl(0.21, 0.21, 0.02, 0, 0, 0, 0x4c5254, 28).rotateX(Math.PI / 2).translate(-0.12, 4.32, 0.475), box(0.9, 0.05, 0.42, 0, 4.0, 0.24, 0x8f9291), box(0.04, 0.2, 0.36, -0.35, 3.9, 0.2, 0x8f9291), box(0.04, 0.2, 0.36, 0.35, 3.9, 0.2, 0x8f9291)]), at(2.75, 0), yaw);

  // the way down to the cellar: a grey wall round it on two sides, steps lost in the dark, a steel hatch in the plinth
  const S0 = 6.2, S1 = 8.9, O = 1.3, PAINT = 0x85898c, slab = (s0: number, s1: number, o0: number, o1: number, h: number, c: number, list = concrete, y = 0) => put(list, box(s1 - s0, h, o1 - o0, 0, y + h / 2, 0, c), at((s0 + s1) / 2, (o0 + o1) / 2), yaw);
  slab(S0, S0 + 0.16, 0, O, 0.92, PAINT); slab(S0 + 0.16, S1, O - 0.16, O, 0.92, PAINT); slab(S0 - 0.03, S0 + 0.19, 0, O + 0.03, 0.05, 0xb4b6b7, concrete, 0.92); slab(S0 + 0.16, S1 + 0.03, O - 0.19, O + 0.03, 0.05, 0xb4b6b7, concrete, 0.92);
  slab(S0 + 0.16, S1, 0, O - 0.16, 0.05, 0x55544f); for (let i = 0; i < 3; i++) slab(S1 - 0.3 * (i + 1), S1 - 0.3 * i, 0.02, O - 0.16, 0.052 - i * 0.0005 + 0.03 * (3 - i), [0x8b8a85, 0x7b7a75, 0x696863][i]);
  put(steel, merge([paint(plate(0.86, 0.98, 0.05, 0.01, 0.006).translate(0, 0.56, 0.03), 0x4c5358), paint(plate(0.74, 0.86, 0.03, 0.01, 0.006).translate(0, 0.56, 0.065), 0x596167), box(0.03, 0.12, 0.05, 0.28, 0.6, 0.1, 0xb8bbbc), cyl(0.012, 0.012, 0.16, -0.38, 0.8, 0.075, 0x2f3437, 10), cyl(0.012, 0.012, 0.16, -0.38, 0.3, 0.075, 0x2f3437, 10)]), at(S0 + 0.95, 0), yaw);
  { const a = at(S0 + 0.08, 0), b = at(S0 + 0.08, O - 0.08), c = at(S1, O - 0.08); col.segment(a[0], a[1], b[0], b[1], 1); col.segment(b[0], b[1], c[0], c[1], 1); }

  // road signs on the lawn before the end
  const N = streetYaw + Math.PI / 2, post = (p: P2, h: number) => { put(steel, cyl(0.03, 0.03, h, 0, h / 2, 0, 0x9aa0a2, 18), p, 0); col.disc(p[0], p[1], 0.06); };
  const back = (g: G, p: P2, turn: number) => { g.deleteAttribute('uv'); put(steel, paint(g, 0x8f9598), p, turn); };
  const flat = (c: Cell, w: number, h: number, y: number, p: P2, turn: number, round = false) => { const make = () => (round ? new THREE.CircleGeometry(w / 2, 44) : new THREE.PlaneGeometry(w, h)); show(c, make().translate(0, y, 0.05), p, turn); back(make().rotateY(Math.PI).translate(0, y, 0.038), p, turn); };
  const one = street(-10.5, 4.6); post(one, 3.35); flat(cn, 0.7, 0.7, 2.98, one, N, true); flat(ct, 0.72, 0.36, 2.42, one, N); flat(cm, 0.38, 0.72, 1.86, one, N);
  const hump = street(-4, 6.3); post(hump, 2.7); flat(cb, 0.6, 0.6, 2.35, hump, N);
  const two = street(-9.2, -1.2), T2 = N - 0.55; post(two, 3.1); flat(cc, 0.75, 0.75, 2.7, two, T2); flat(cw, 0.75, 0.75, 1.92, two, T2);

  const add = (g: G[], m: THREE.Material, cast = true) => { const o = new THREE.Mesh(merge(g.map((q) => (q.index ? q.toNonIndexed() : q))), m); o.castShadow = cast; o.receiveShadow = true; scene.add(o); };
  add(solid, painted(0.5)); add(steel, painted(0.45, 0.4, THREE.DoubleSide));
  const rough = painted(0.9), k = onBox(T.float(layer('concrete')), 1.4); rough.colorNode = T.mix(T.vec3(1), k.ratio, AMOUNT.mul(0.8)); rough.normalNode = k.normal(AMOUNT.mul(0.7)); add(concrete, rough);
  const t = new THREE.CanvasTexture(sheet.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; add(prints, new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.4 }), false);
}
