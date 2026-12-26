interface Seg { ax: number; az: number; bx: number; bz: number; h: number }
interface Disc { x: number; z: number; r: number }
/** Something to walk on: from `a` to `b` along its middle, `w` metres to each side, rising from ya to yb. */
interface Floor { ax: number; az: number; ux: number; uz: number; l: number; w: number; ya: number; yb: number }
/** A place with floors above each other, walked by its own rules. */
export interface Room { has(x: number, z: number): boolean; height(x: number, z: number, y: number): number; resolve(x: number, z: number, r: number, y: number): Hit }
export interface Hit { x: number; z: number; nx: number; nz: number; hit: boolean }

const CELL = 8;

/** Static 2D collision world: wall segments and discs in a hash grid. */
export class Collision {
  private segs = new Map<number, Seg[]>();
  private discs = new Map<number, Disc[]>();
  private floors: Floor[] = [];
  /** The stairwell one can go into. */
  room: Room | null = null;
  /** Height of the bare ground; set once the roads are known. */
  ground: (x: number, z: number) => number = () => 0;
  private key(cx: number, cz: number) { return (cx + 512) * 4096 + (cz + 512); }

  segment(ax: number, az: number, bx: number, bz: number, h: number) {
    const s = { ax, az, bx, bz, h };
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL / 2)));
    const seen = new Set<number>();
    for (let i = 0; i <= n; i++) {
      const k = this.key(Math.floor((ax + ((bx - ax) * i) / n) / CELL), Math.floor((az + ((bz - az) * i) / n) / CELL));
      if (seen.has(k)) continue;
      seen.add(k);
      (this.segs.get(k) ?? this.segs.set(k, []).get(k)!).push(s);
    }
    return s;
  }
  ring(pts: [number, number][], h: number) {
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; this.segment(p[0], p[1], q[0], q[1], h); });
  }
  box(x: number, z: number, hx: number, hz: number, yaw: number, h: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.ring(([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]] as const).map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]), h);
  }
  disc(x: number, z: number, r: number) {
    const k = this.key(Math.floor(x / CELL), Math.floor(z / CELL));
    (this.discs.get(k) ?? this.discs.set(k, []).get(k)!).push({ x, z, r });
  }

  floor(a: readonly [number, number], b: readonly [number, number], w: number, ya: number, yb = ya) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.floors.push({ ax: a[0], az: a[1], ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, l, w, ya, yb });
  }
  /** Height of the ground, a stair or a ramp at this point. */
  height(x: number, z: number) {
    let y = this.ground(x, z);
    for (const f of this.floors) {
      const dx = x - f.ax, dz = z - f.az, t = dx * f.ux + dz * f.uz;
      if (t >= 0 && t <= f.l && Math.abs(dx * f.uz - dz * f.ux) <= f.w) y = Math.max(y, f.ya + ((f.yb - f.ya) * t) / f.l);
    }
    return y;
  }

  /** Pushes a circle out of everything it overlaps. `y` is the height of its feet. */
  resolve(x: number, z: number, r: number, y = 0): Hit {
    const out: Hit = { x, z, nx: 0, nz: 0, hit: false };
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      const cx = Math.floor(out.x / CELL), cz = Math.floor(out.z / CELL);
      const push = (px: number, pz: number, rad: number) => {
        const dx = out.x - px, dz = out.z - pz, d = Math.hypot(dx, dz);
        if (d >= rad || d < 1e-6) return;
        out.x = px + (dx / d) * rad; out.z = pz + (dz / d) * rad;
        out.nx += dx / d; out.nz += dz / d; out.hit = moved = true;
      };
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const k = this.key(cx + i, cz + j);
        for (const s of this.segs.get(k) ?? []) {
          if (y >= s.h) continue;
          const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((out.x - s.ax) * dx + (out.z - s.az) * dz) / l2));
          push(s.ax + dx * t, s.az + dz * t, r);
        }
        for (const d of this.discs.get(k) ?? []) push(d.x, d.z, r + d.r);
      }
      if (!moved) break;
    }
    const n = Math.hypot(out.nx, out.nz);
    if (n > 0) { out.nx /= n; out.nz /= n; }
    return out;
  }

  /** Fraction (0..1) of the way from a to b before a wall taller than `y` blocks the view. */
  ray(ax: number, az: number, bx: number, bz: number, y: number) {
    let best = 1;
    const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / (CELL / 4)) || 1;
    const seen = new Set<number>();
    for (let i = 0; i <= n; i++) {
      const k = this.key(Math.floor((ax + (dx * i) / n) / CELL), Math.floor((az + (dz * i) / n) / CELL));
      if (seen.has(k)) continue;
      seen.add(k);
      for (const s of this.segs.get(k) ?? []) {
        if (y > s.h) continue;
        const ex = s.bx - s.ax, ez = s.bz - s.az, den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.ax - ax) * ez - (s.az - az) * ex) / den, u = ((s.ax - ax) * dz - (s.az - az) * dx) / den;
        if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
      }
    }
    return best;
  }
}
