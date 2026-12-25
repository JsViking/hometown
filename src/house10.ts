// House 10 к1, set out by hand from street panoramas (used as reference only): two wings with entrances in shallow recesses, four on the yard side, four on the street side and one in the outer corner.
import { town, isCarRoad, lineDist, inside, type P2 } from './map';
import { Face } from './places';

const O = town.buildings.find((b) => b.num === '10 к1')!.outer;
const wall = (i: number) => new Face(O[i], O[(i + 1) % O.length]);
/** How far a lobby stands to the right of its stairwell: on the street side it covers the window on the right, on the yard side the one on the left. */
const SHIFT = { yard: 0, street: 1.9, corner: 2.4 };
/** Lobbies here are deeper than those of 2 к1: they begin inside the recess. */
export const LOBBY_DEPTH = 5;
type Side = keyof typeof SHIFT;
/** Entrances: the wall and the place of the stairwell's middle along it, seen from outside. */
const DOORS = [...[2, 7, 12, 17].map((i) => [i, 'yard'] as const), ...[31, 36, 41, 46].map((i) => [i, 'street'] as const), [26, 'corner'] as const]
  .map(([i, side]) => { const w = wall(i); return { w, s: w.L / 2 + SHIFT[side] - (side === 'corner' ? 0.2 * w.L : 0) }; });
/** An office door on the street side, metres along the wall. */
export const OFFICE_10 = { s: 41.6, color: 0x7a3226 };
const STREET = wall(24), OFFICE_S = STREET.L - OFFICE_10.s;

/** What stands in each bay of a wall that starts at `p`; the letters are those of buildings.ts. */
export function walls10(p: P2, L: number): { pat: string; side: Side; shift: number } {
  const starts = (i: number) => Math.hypot(p[0] - O[i][0], p[1] - O[i][1]) < 0.1;
  const side: Side = starts(26) ? 'corner' : [31, 36, 41, 46].some(starts) ? 'street' : 'yard';
  const pat = starts(24) ? 'LLLAAALLLLAAALLLLAAALLLLAAALLA' : L > 100 ? 'LLLAAALLLLAAALLLLAAALLLLAAALLL'
    : starts(26) ? '_S' : starts(28) ? 'N_' : starts(25) || starts(27) ? '__' : L < 3 ? '_' : L > 11.5 && L < 13.5 ? '____' : L > 9 && L < 11 ? 'ASA' : 'A'.repeat(Math.max(1, Math.round(L / 3.4)));
  return { pat, side, shift: SHIFT[side] };
}

/** Metres from a wall to the kerb in front of it. */
function kerb(w: Face, s: number) {
  for (let o = 1; o < 30; o += 0.1) { const [x, z] = w.at(s, o); if (town.roads.some((r) => isCarRoad(r) && lineDist(x, z, r.pts) < r.width / 2)) return o; }
  return 6;
}
const path = (w: Face, s0: number, s1: number, from = 0.5): P2[] => [w.at(s0, from), w.at(s1, from), w.at(s1, kerb(w, s1)), w.at(s0, kerb(w, s0))];
const fronts = DOORS.map(({ w, s }) => w.quad(s - 6, s + 5, -0.5, LOBBY_DEPTH + 3));
const paths = [...DOORS.map(({ w, s }) => path(w, s - 2.1, s + 2.3)), path(STREET, OFFICE_S - 0.8, OFFICE_S + 0.8)];
/** Pavement along the drive on the street side. */
const pavement = (() => {
  const a: P2 = [-331.37, -140.93], b: P2 = [-269.69, -210.85], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  return ([[1, 3.15], [L - 9, 3.15], [L - 9, 5.2], [1, 5.2]] as const).map(([s, o]): P2 => [a[0] + u[0] * s - u[1] * o, a[1] + u[1] * s + u[0] * o]);
})();

export const GROUND_10 = {
  walks: [...DOORS.map(({ w, s }) => w.quad(s - 4.3, s + 2.5, 0.3, LOBBY_DEPTH + 1.6)), ...paths, pavement],
  noTrees: [...fronts, ...paths, pavement, STREET.quad(OFFICE_S - 3, OFFICE_S + 3, 0, 7)],
  porch: (x: number, z: number) => fronts.some((p) => inside(x, z, p)) || inside(x, z, STREET.quad(OFFICE_S - 2.5, OFFICE_S + 2.5, 0, 6)),
  /** No parked cars or lamps across the paths. */
  own: (() => { const gaps = [...DOORS, { w: STREET, s: OFFICE_S }].map(({ w, s }) => w.quad(s - 3.5, s + 3.5, 0, kerb(w, s) + 3.4)); return (x: number, z: number) => gaps.some((p) => inside(x, z, p)); })(),
};
