// Shared shape of a car body: cross-sections swept along the car, with real wheel-arch cutouts.
/** One cross-section of the body: position along the car, floor, half width, belt line, roof line, roof half width. */
export type Station = [z: number, low: number, hw: number, belt: number, roof: number, rw: number];
export interface Shape { name: string; stations: Station[]; glassFrom: number; glassTo: number; pillars: number[]; wheel: number; axles: [number, number]; half: number; hw: number; /** How far the middle of the nose and of the tail stands out before their corners. */ bow?: [number, number] }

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
  const bx = hw * 0.955, ex = rw, dome = Math.min(1, Math.max(0, (0.34 - (roof - belt)) / 0.22)), top = roof + 0.025;
  // over the bonnet and the boot lid the outline is one arch from wing to wing, under the windows a wall and a roof
  const arc = (x: number, y: number): [number, number] => [x, y + (belt + (top - belt) * (1 - (x / bx) ** 3) - y) * dome], ey = arc(ex, roof - 0.05)[1], mix = (t: number): [number, number] => [bx + (ex - bx) * t, belt + (ey - belt) * t];
  const half: [number, number][] = [[hw * 0.86, low], [hw * 0.975, low + Math.min(0.05, h * 0.2)], [hw * 0.995, low + h * 0.36], [hw, low + h * 0.7], [bx, belt], mix(0.08), mix(0.9), [ex, ey], arc(rw * 0.93, roof - 0.014), arc(rw * 0.55, roof + 0.012), [0, top]];
  if (cut) for (let i = 0; i < 4; i++) half[i][1] = Math.max(half[i][1], arch);
  return half;
}
/** Corners of the detailed outline that are rounded: `n` points in each, one at the sill and one at the top besides. */
const CORNERS = 9;
/** Points between corners, so that long faces can be bent: before the edge of the roof, before the ridge of the bonnet and before the middle. */
const BETWEEN: Record<number, number> = { 6: 6, 8: 2, 9: 4 };
/** How many points the detailed outline has with `n` in each corner. */
export const outlinePoints = (n: number) => 2 + CORNERS * n + 12;
/** The corner at the foot of the side windows. */
export const WAIST = 5;
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** The right half of the detailed outline with rounded corners: x and y in turn, from the sill up. The side tucks in below, is widest under a shoulder line, and swells over the wheels. */
export function softProfile(sh: Shape, s: Station, n: number) {
  const [z, low, hw, belt, roof, rw] = s, h = belt - low, m = Math.min(1, h / 0.6);
  let arch = 0, haunch = 0;
  for (const a of sh.axles) {
    const R = sh.wheel + ARCH, d = Math.abs(z - a);
    if (d <= R) arch = Math.max(arch, sh.wheel + Math.sqrt(Math.max(0, R * R - d * d)));
    haunch = Math.max(haunch, 1 - ease((d - R) / 0.34));
  }
  const W = hw - (Math.abs(z) < sh.axles[1] ? 0.016 * (1 - haunch) : 0), bx = hw * 0.948, dome = Math.min(1, Math.max(0, (0.34 - (roof - belt)) / 0.22)), top = roof + 0.025;
  // over the bonnet and the boot lid one arch from wing to wing with a raised middle, under the windows a wall and a roof
  const arc = (x: number, y: number, up = 0): [number, number] => [x, y + (belt + (top - belt) * (1 - (x / bx) ** 3.2) + up - y) * dome];
  // the shoulder dies away towards the lamps
  const e = ease((sh.half - Math.abs(z)) / 0.42);
  const p: [number, number][] = [[hw * 0.86, low], [W * 0.958, low + Math.min(0.05, h * 0.2)], [W * 0.98, low + h * 0.3], [W, low + h * 0.66], [W * (0.985 + 0.008 * e), belt - (0.2 - 0.125 * e) * m], [hw * (0.968 - 0.003 * e), belt - (0.09 - 0.074 * e) * m], [bx, belt], arc(rw, roof - 0.05), arc(rw * 0.93, roof - 0.014), arc(rw * 0.62, roof + 0.01, 0.009), [0, top + 0.009 * dome]];
  const soft = [0.035, 0.14, 0.12, 0.07 - 0.056 * e, 0.07 - 0.05 * e, 0.016, 0.032, 0.05, 0.16 - 0.11 * dome], out = new Float64Array(outlinePoints(n) * 2);
  let k = 0;
  const add = (x: number, y: number) => { out[k++] = x; out[k++] = y; };
  const fill = (c: number, x: number, y: number) => { const m = BETWEEN[c] ?? 0, a = out[k - 2], b = out[k - 1]; for (let i = 1; i <= m; i++) add(a + ((x - a) * i) / (m + 1), b + ((y - b) * i) / (m + 1)); };
  add(p[0][0], p[0][1]);
  soft.forEach((r, c) => {
    const [x, y] = p[c + 1], a = p[c], b = p[c + 2], la = Math.hypot(a[0] - x, a[1] - y) || 1, lb = Math.hypot(b[0] - x, b[1] - y) || 1, ta = Math.min(0.46, r / la), tb = Math.min(0.46, r / lb);
    fill(c, x + (a[0] - x) * ta, y + (a[1] - y) * ta);
    for (let j = 0; j < n; j++) { const t = j / (n - 1), u = (1 - t) ** 2 * ta, v = t * t * tb; add(x + (a[0] - x) * u + (b[0] - x) * v, y + (a[1] - y) * u + (b[1] - y) * v); }
  });
  fill(9, p[10][0], p[10][1]); add(p[10][0], p[10][1]);
  for (let i = 0; i < 1 + 3 * n; i++) out[i * 2 + 1] = Math.max(out[i * 2 + 1], arch);
  return out;
}
/** Bends a finished car the way pressed panels are bent. Everything is laid out on a body that is straight across; seen from above a real one has a bowed nose and tail, curved screens and a cabin that narrows upwards to the rear. */
export function bend(sh: Shape) {
  const [front, rear] = sh.bow ?? [0.15, 0.085], H = sh.half, R = sh.wheel + ARCH, f0 = sh.axles[1] + R, r0 = -sh.axles[0] + R, belt = smooth(sh.stations), low = sh.glassTo - 0.75, back = sh.glassFrom + 0.75;
  return (x: number, y: number, z: number): [number, number] => {
    const u = Math.abs(x) / sh.hw, c = Math.min(1, u) ** 2.1, t = Math.min(1.05, Math.abs(z) / H);
    let q = z;
    if (z > f0) q -= front * ease((z - f0) / (H - f0)) * c; else if (z < -r0) q += rear * ease((-z - r0) / (H - r0)) * c;
    let w = x * (1 - 0.04 * t ** 5);
    if (u < 0.985) {
      const up = ease((y - belt(Math.max(sh.glassFrom, Math.min(sh.glassTo, z)))[3] - 0.02) / 0.36);
      if (up > 0) { q += up * c * (-0.085 * ease((z - low) / 0.6) + 0.06 * ease((back - z) / 0.6)); w *= 1 - 0.045 * up * ease((0.2 - z) / (H + 0.2)); }
    }
    return [w, q];
  };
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
