// Shared shape of a car body: cross-sections swept along the car, with real wheel-arch cutouts.
/** One cross-section of the body: position along the car, floor, half width, belt line, roof line, roof half width. */
export type Station = [z: number, low: number, hw: number, belt: number, roof: number, rw: number];
export interface Shape { name: string; stations: Station[]; glassFrom: number; glassTo: number; pillars: number[]; wheel: number; axles: [number, number]; half: number; hw: number }

/** Body outline from sill to roof centre, right half. Quads between points 5-6 are side glass, 8-10 the screens. */
export function section(sh: Shape, s: Station) {
  const half = profile(sh, s);
  return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])].map(([x, y]) => [x, y, s[0]]);
}
/** The right half of the outline alone, from the sill up. */
export function profile(sh: Shape, s: Station, cut = true) {
  const [z, low, hw, belt, roof, rw] = s, h = belt - low;
  let arch = 0;
  for (const a of sh.axles) {
    const R = sh.wheel + ARCH, d = Math.abs(z - a);
    if (d <= R) arch = Math.max(arch, sh.wheel + Math.sqrt(Math.max(0, R * R - d * d)));
  }
  const bx = hw * 0.955, ex = rw, dome = Math.min(1, Math.max(0, (0.26 - (roof - belt)) / 0.13)), top = roof + 0.025;
  // over the bonnet and the boot lid the outline is one arch from wing to wing, under the windows a wall and a roof
  const arc = (x: number, y: number): [number, number] => [x, y + (belt + (top - belt) * (1 - (x / bx) ** 3) - y) * dome], ey = arc(ex, roof - 0.05)[1], mix = (t: number): [number, number] => [bx + (ex - bx) * t, belt + (ey - belt) * t];
  const half: [number, number][] = [[hw * 0.86, low], [hw * 0.975, low + Math.min(0.05, h * 0.2)], [hw * 0.995, low + h * 0.36], [hw, low + h * 0.7], [bx, belt], mix(0.08), mix(0.9), [ex, ey], arc(rw * 0.93, roof - 0.014), arc(rw * 0.55, roof + 0.012), [0, top]];
  if (cut) for (let i = 0; i < 4; i++) half[i][1] = Math.max(half[i][1], arch);
  return half;
}
/** How far from each corner of the outline its rounding begins: sill, side, waist, shoulder under the windows, edge of the roof and the roof itself. */
const SOFT: [number, number][] = [[1, 0.035], [2, 0.12], [3, 0.14], [4, 0.032], [7, 0.032], [8, 0.05], [9, 0.16]];
/** The same outline with rounded corners, `n` points in each: x and y in turn, from the sill up. */
export function softProfile(sh: Shape, s: Station, n: number) {
  let arch = 0;
  for (const a of sh.axles) { const R = sh.wheel + ARCH, d = Math.abs(s[0] - a); if (d <= R) arch = Math.max(arch, sh.wheel + Math.sqrt(Math.max(0, R * R - d * d))); }
  const p = profile(sh, s, false), out = new Float64Array((2 + SOFT.length * n) * 2);
  let k = 0;
  const add = (x: number, y: number) => { out[k++] = x; out[k++] = y; };
  add(p[0][0], p[0][1]);
  SOFT.forEach(([i, r], c) => {
    const [x, y] = p[i], a = p[c ? SOFT[c - 1][0] : 0], b = p[c + 1 < SOFT.length ? SOFT[c + 1][0] : 10], la = Math.hypot(a[0] - x, a[1] - y) || 1, lb = Math.hypot(b[0] - x, b[1] - y) || 1, ta = Math.min(0.46, r / la), tb = Math.min(0.46, r / lb);
    for (let j = 0; j < n; j++) { const t = j / (n - 1), u = (1 - t) ** 2 * ta, v = t * t * tb; add(x + (a[0] - x) * u + (b[0] - x) * v, y + (a[1] - y) * u + (b[1] - y) * v); }
  });
  add(p[10][0], p[10][1]);
  for (let i = 0; i < 1 + 3 * n; i++) out[i * 2 + 1] = Math.max(out[i * 2 + 1], arch);
  return out;
}
export const ARCH = 0.055;
/** Height of the roof. */
export const roofOf = (sh: Shape) => Math.max(...sh.stations.map((s) => s[4]));

/** Monotone cubic through the hand-placed stations: smooth curves without bulges. */
export function smooth(st: Station[]) {
  const n = st.length, slope = (i: number, k: number) => (st[i + 1][k] - st[i][k]) / (st[i + 1][0] - st[i][0]);
  const tan = st.map((_, i) => st[0].map((__, k) => {
    if (i === 0) return slope(0, k);
    if (i === n - 1) return slope(n - 2, k);
    const a = slope(i - 1, k), b = slope(i, k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  return (z: number): Station => {
    let i = 0;
    while (i < n - 2 && st[i + 1][0] < z) i++;
    const h = st[i + 1][0] - st[i][0], t = Math.max(0, Math.min(1, (z - st[i][0]) / h)), t2 = t * t, t3 = t2 * t;
    return st[i].map((v, k) => (k === 0 ? z : (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * tan[i][k] + (3 * t2 - 2 * t3) * st[i + 1][k] + (t3 - t2) * h * tan[i + 1][k])) as Station;
  };
}
