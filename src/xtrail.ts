// Nissan X-Trail T31, the player's car. Body from the published dimensions (4630 x 1785 x 1685 mm, wheelbase 2630,
// overhangs 950 and 1050, clearance 200). Windows, lamps and trim are outlines projected onto that body.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Shape } from './carbody';
import { BLACK, CHROME, COVER, GAP, RED, carKit, disc, lettering, mirror, numberPlate, pipe, rect, round, type Face, type P2 } from './carkit';
import { box, cyl, paint } from './util';

const H = 2.315;
export const XTRAIL: Shape = {
  name: 'Nissan X-Trail', half: H, hw: 0.8925, wheel: 0.352, axles: [-1.265, 1.365], glassFrom: -1.8, glassTo: 0.7, pillars: [-1.05, -0.26],
  stations: [
    [-H, 0.36, 0.7, 0.58, 0.62, 0.62], [-2.28, 0.28, 0.81, 0.68, 0.73, 0.72], [-2.2, 0.25, 0.86, 1.0, 1.05, 0.78], [-1.95, 0.24, 0.885, 1.15, 1.6, 0.69],
    [-1.2, 0.22, 0.8925, 1.13, 1.655, 0.7], [-0.3, 0.21, 0.8925, 1.11, 1.66, 0.7], [0.36, 0.21, 0.8925, 1.1, 1.6, 0.68], [0.9, 0.21, 0.8925, 1.09, 1.17, 0.8],
    [1.5, 0.22, 0.8925, 1.075, 1.15, 0.81], [1.96, 0.23, 0.886, 1.03, 1.095, 0.8], [2.1, 0.24, 0.868, 0.97, 1.035, 0.785], [2.17, 0.245, 0.85, 0.895, 0.95, 0.765],
    [2.215, 0.25, 0.835, 0.79, 0.85, 0.75], [2.27, 0.28, 0.8, 0.68, 0.728, 0.71], [H, 0.36, 0.72, 0.58, 0.62, 0.64]],
};

export function xtrailGeo() {
  const k = carKit(XTRAIL, { front: 0.41, rear: 0.55, sill: 0.36 }), { at, widthAt, endAt, decal, body, glass, trim, put, plain, gap: line, wrap, band, strake, lips, crest, cabin, wipers, reflects, socket, inside, bowl, lens, FINE, done } = k;
  const SATIN = 0x9ba1a5, both = (p: P2[]) => [p, mirror(p)], on = (dir: number, p: P2[], c: number, lift: number) => { trim.push(paint(wrap(dir, p, lift), c)); if (dir < 0 && c === RED && lift === 0.012) lens(p); }, cover = (dir: number, p: P2[], lift: number) => glass.push(paint(wrap(dir, p, lift), COVER));
  const stick = (g: THREE.BufferGeometry[], dir: number, x: number, y: number, lift: number) => g.forEach((q) => trim.push((dir < 0 ? q.rotateY(Math.PI) : q).translate(x, y, endAt(x, y, dir) + dir * lift)));

  // ---- screens
  put('front', round([[-0.765, 1.215], [0.765, 1.215], [0.635, 1.575], [-0.635, 1.575]], 0.05), GAP, 0.004);
  glass.push(decal('front', round([[-0.735, 1.235], [0.735, 1.235], [0.613, 1.56], [-0.613, 1.56]], 0.05), 0.009));
  put('rear', round([[-0.635, 1.1], [0.635, 1.1], [0.59, 1.58], [-0.59, 1.58]], 0.05), GAP, 0.004);
  glass.push(decal('rear', round([[-0.61, 1.12], [0.61, 1.12], [0.565, 1.56], [-0.565, 1.56]], 0.05), 0.008));
  put('rear', [[-0.02, 1.135], [0.02, 1.135], [0.33, 1.2], [0.33, 1.212]], BLACK, 0.018); put('rear', disc(0, 1.13, 0.03), BLACK, 0.02);
  wipers(0.98, 0.62);

  // ---- both sides
  for (const s of [1, -1]) {
    const side: Face = s > 0 ? 'left' : 'right', m = (p: P2[]) => (s > 0 ? p : mirror(p));
    put(side, round([[0.8, 1.105], [0.26, 1.57], [-0.3, 1.598], [-1.52, 1.575], [-1.62, 1.54], [-1.76, 1.36], [-1.73, 1.27], [-1.56, 1.135]], 0.03), GAP, 0.004);
    for (const w of [
      [[0.71, 1.125], [0.22, 1.548], [-0.2, 1.575], [-0.21, 1.125]],
      [[-0.31, 1.125], [-0.3, 1.578], [-0.99, 1.565], [-1.01, 1.14]],
      [[-1.09, 1.145], [-1.07, 1.562], [-1.5, 1.548], [-1.59, 1.518], [-1.725, 1.35], [-1.7, 1.285], [-1.54, 1.16]]] as P2[][]) glass.push(decal(side, round(w, 0.035), 0.009));
    // door gaps and the pressed line along the doors
    const gap = (pts: P2[]) => line(side, pts);
    gap([[0.8, 1.1], [0.86, 0.95], [0.86, 0.37]]); gap([[-0.255, 1.12], [-0.27, 0.37]]); gap([[-1.05, 1.14], [-1.07, 0.92], [-0.86, 0.62], [-0.8, 0.38]]);
    gap([[0.84, 0.6], [-0.26, 0.61]]); gap([[-0.28, 0.61], [-0.84, 0.62]]);
    // handles, mirror and side repeater
    for (const [z, y] of [[-0.12, 0.965], [-0.9, 0.985]]) { const x = widthAt(z, y); put(side, round(rect(z, y, 0.2, 0.05), 0.02), GAP, 0.004); trim.push(paint(new THREE.CapsuleGeometry(0.014, 0.15, 3, 8).rotateX(Math.PI / 2).translate(s * (x + 0.024), y, z), CHROME)); }
    const cap = new RoundedBoxGeometry(0.23, 0.155, 0.12, FINE ? 8 : 4, 0.045).translate(s * 1.0, 1.19, 0.62);
    reflects(s * 1.0, 1.19, 0.552, 0.185, 0.115);
    body.push(plain(cap)); k.bezel(s * 1.0, 1.19, 0.564, 0.206, 0.135); k.lock(s, -0.25, 0.965); k.sensors(-1, 0.53, [0.29, 0.86], 0.034); k.sensors(1, 0.735, [0.3, 0.8], 0.004); trim.push(box(0.185, 0.115, 0.008, s * 1.0, 1.19, 0.557, 0x9fb2bf), box(0.11, 0.02, 0.02, s * 1.045, 1.19, 0.677, 0xd98420), box(0.12, 0.05, 0.06, s * 0.88, 1.13, 0.64, BLACK));
    // low dark roof rail along the edge of the roof, its ends sunk into it
    const rail = [-1.75, -1.2, -0.5, 0.05].map((z) => new THREE.Vector3(s * 0.645, at(z)[4] + 0.022, z));
    rail.unshift(new THREE.Vector3(s * 0.64, at(-1.9)[4] - 0.03, -1.92)); rail.push(new THREE.Vector3(s * 0.63, at(0.32)[4] - 0.03, 0.34));
    trim.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 40, 0.022, 10), 0x24272a));

    // ---- lamps: a deep housing with two bowls under a clear cover that wraps onto the wing
    const lamp: P2[] = [[0.475, 0.835], [0.6, 0.812], [0.78, 0.808], [0.92, 0.828], [0.965, 0.92], [0.965, 1.005], [0.88, 1.03], [0.72, 1.025], [0.57, 0.99], [0.485, 0.935]];
    socket(1, m(round(lamp, 0.02)), 0x4b5359); cover(1, m(round(lamp, 0.02)), 0.026);
    inside(1, m(round([[0.495, 0.848], [0.6, 0.826], [0.78, 0.822], [0.9, 0.84], [0.915, 0.872], [0.5, 0.872]], 0.01)), 0xb7c1c8, 0.003);
    bowl(1, s * 0.755, 0.925, 0.074, true); bowl(1, s * 0.585, 0.908, 0.058);
    inside(1, m(round([[0.855, 0.945], [0.94, 0.94], [0.945, 0.99], [0.86, 1.005]], 0.01)), 0xd98420, 0.005);
    // small round fog lamp sunk into the painted bumper
    socket(1, m(disc(0.69, 0.565, 0.072)), BLACK); bowl(1, s * 0.69, 0.565, 0.052, true);
    // seam between bumper and wing, side marker, moulding along the doors
    on(1, m([[0.47, 0.792], [0.9, 0.79], [1.12, 0.83], [1.12, 0.836], [0.9, 0.798], [0.47, 0.8]]), GAP, 0.005);
    put(side, round(rect(1.0, 0.93, 0.075, 0.03), 0.012), 0xd98420, 0.008, 0.04);
    for (const [z0, z1] of [[0.84, -0.25], [-0.28, -0.84]]) trim.push(paint(strake(s, z0, z1, 0.5, 0.565, 0.014), BLACK));
    trim.push(paint(strake(s, 0.93, -0.83, 0.33, 0.4, 0.03), BLACK));
    if (s < 0) { line(side, [[-1.62, 0.86], [-1.62, 1.0], [-1.46, 1.0], [-1.46, 0.86], [-1.62, 0.86]], 0.003); }
    // tall tail lamp climbing the rear pillar, half on the tailgate side and half on the wing
    on(-1, m(round([[0.635, 0.99], [0.95, 0.99], [0.925, 1.14], [0.88, 1.3], [0.83, 1.45], [0.775, 1.545], [0.635, 1.54], [0.64, 1.3], [0.645, 1.12]], 0.02)), RED, 0.012);
    on(-1, m(round([[0.665, 1.27], [0.775, 1.27], [0.755, 1.4], [0.66, 1.4]], 0.012)), 0xd9731c, 0.017);
    for (const y of [1.06, 1.11, 1.16, 1.21, 1.445, 1.49]) on(-1, m([[0.625, y], [0.87 - (y - 1.2) * 0.42, y], [0.87 - (y - 1.2) * 0.42, y + 0.005], [0.625, y + 0.005]]), 0x7a0a0e, 0.016);
    on(-1, m(disc(0.7, 0.5, 0.055)), BLACK, 0.034); on(-1, m(disc(0.7, 0.5, 0.043)), RED, 0.038);
    line('rear', m([[0.615, 0.72], [0.63, 1.0], [0.615, 1.1]]), 0.004);
    trim.push(pipe(0.028, 0.12).translate(-0.5, 0.29, -H + 0.09));
  }

  // ---- nose: grille of three openings between two bright slanted bars
  put('front', round([[-0.44, 0.852], [0.44, 0.852], [0.462, 1.012], [-0.462, 1.012]], 0.03), CHROME, 0.007, 0.03);
  for (const p of [...both([[0.185, 0.87], [0.415, 0.87], [0.437, 0.993], [0.24, 0.993]]), [[-0.115, 0.87], [0.115, 0.87], [0.17, 0.993], [-0.17, 0.993]] as P2[]]) put('front', p, BLACK, 0.012, 0.03);
  for (const y of [0.89, 0.915, 0.94, 0.965]) {
    for (const p of both([[0.2 + (y - 0.87) * 0.42, y], [0.414 + (y - 0.87) * 0.15, y], [0.414 + (y - 0.87) * 0.15, y + 0.007], [0.2 + (y - 0.87) * 0.42, y + 0.007]])) put('front', p, 0x4a4f53, 0.018, 0.05);
    put('front', rect(0, y, 0.23 + (y - 0.87) * 0.7, 0.007), 0x4a4f53, 0.018, 0.05);
  }
  put('front', disc(0, 0.931, 0.062), CHROME, 0.026, 0.03); put('front', disc(0, 0.931, 0.047), 0x33383d, 0.029, 0.03); put('front', rect(0, 0.931, 0.156, 0.026), CHROME, 0.032, 0.03);
  stick(lettering('NISSAN', 0.012, 0x33383d), 1, 0, 0.931, 0.036);
  put('front', round(rect(0, 0.79, 0.94, 0.05), 0.02), BLACK, 0.007, 0.03); put('front', rect(0, 0.79, 0.88, 0.008), 0x4a4f53, 0.011, 0.05);
  // lower bumper: dark opening with a mesh, black lip and a satin skid plate
  put('front', round([[-0.52, 0.45], [0.52, 0.45], [0.47, 0.7], [-0.47, 0.7]], 0.04), BLACK, 0.007, 0.03);
  for (let y = 0.47; y < 0.56; y += 0.022) put('front', rect(0, y, 0.92, 0.006), 0x4a4f53, 0.011, 0.05);
  for (let x = -0.44; x < 0.45; x += 0.04) put('front', rect(x, 0.51, 0.005, 0.1), 0x4a4f53, 0.011, 0.05);
  for (const g of band(1, 0.3, 0.425, 0.03, 1.8)) trim.push(paint(g, BLACK));
  put('front', round([[-0.36, 0.33], [0.36, 0.33], [0.42, 0.4], [-0.42, 0.4]], 0.02), SATIN, 0.036, 0.03);
  for (const g of band(-1, 0.42, 0.6, 0.028, -1.72)) trim.push(paint(g, BLACK));
  for (const g of lips(0.045, 0.014)) trim.push(paint(g, BLACK));
  for (const g of numberPlate('X TP')) trim.push(g.translate(0, 0.635, H + 0.016));
  // bonnet gap
  put('front', [[-0.74, 1.045], [0.74, 1.045], [0.74, 1.052], [-0.74, 1.052]], GAP, 0.003, 0.03);
  for (const s of [1, -1]) trim.push(paint(crest([[s * 0.785, 0.92], [s * 0.79, 1.5], [s * 0.77, 1.9], [s * 0.74, 2.05]], 0.0035), GAP), paint(crest([[s * 0.5, 1.05], [s * 0.47, 1.6], [s * 0.42, 2.0]], 0.003, 0.002), 0x1b1c1e), box(0.03, 0.012, 0.025, s * 0.3, at(1.2)[4] + 0.026, 1.2, BLACK));
  trim.push(cyl(0.004, 0.002, 0.3, 0, 0, 0, GAP, 5).rotateX(-0.6).translate(0, at(0.2)[4] + 0.13, 0.12));

  // ---- tail
  for (const s of [1, -1]) put('rear', rect(s * 0.2, 0.466, 0.12, 0.03), 0xd5dbdf, 0.04, 0.03);
  put('rear', round(rect(0, 0.965, 0.66, 0.05), 0.015), CHROME, 0.022, 0.03);
  put('rear', round([[-0.4, 0.78], [0.4, 0.78], [0.38, 0.95], [-0.38, 0.95]], 0.02), GAP, 0.006, 0.04);
  stick(numberPlate('X TP'), -1, 0, 0.862, 0.014); stick(lettering('X-TRAIL', 0.034, CHROME), -1, 0.56, 0.755, 0.012);
  put('rear', round([[-0.4, 0.43], [0.4, 0.43], [0.34, 0.5], [-0.34, 0.5]], 0.02), SATIN, 0.034, 0.03);
  put('rear', disc(0, 1.04, 0.042), CHROME, 0.012, 0.02); put('rear', disc(0, 1.04, 0.031), 0x6b7175, 0.015, 0.02); put('rear', rect(0, 1.04, 0.105, 0.014), CHROME, 0.018, 0.03);
  put('rear', [[-0.8, 0.7], [0.8, 0.7], [0.8, 0.708], [-0.8, 0.708]], GAP, 0.004, 0.03);
  body.push(plain(new RoundedBoxGeometry(1.2, 0.034, 0.18, 4, 0.014).translate(0, at(-1.95)[4] + 0.012, -1.98))); trim.push(box(0.3, 0.014, 0.012, 0, at(-1.95)[4] + 0.01, -2.068, RED));
  // inner structure hides daylight between the wheel arches
  trim.push(box(1.2, 0.46, H * 2 - 0.5, 0, 0.48, 0, GAP));
  cabin({ foot: 0.92, front: -0.34, rear: -1.18, back: -1.9, cloth: 0x303336, panel: 0x232528, roof: 0x5f5e5a });
  return done();
}
