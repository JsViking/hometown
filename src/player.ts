import type { Collision } from './collision';
import type { Cars } from './cars';

/** Kerbs and first steps up to this height are walked over; cars are stopped by them. */
const STRIDE = 0.2;

/** The viewer on foot: a moving point at eye level, nothing is drawn. */
export class Player {
  x = 0; z = 0; y = 0; yaw = 0;
  /** Height of the feet as the eyes follow it: a kerb is a step, not a jump of the picture. */
  soft = 0;
  private onFloor = true;
  private vx = 0; private vz = 0; private vy = 0;

  /** `mx`, `mz` is the wanted direction in world space, length 0..1. */
  step(mx: number, mz: number, run: boolean, jump: boolean, dt: number, col: Collision, cars: Cars) {
    const top = run ? 6 : 2.1, k = Math.min(1, dt * (this.onFloor ? 11 : 2));
    this.vx += (mx * top - this.vx) * k; this.vz += (mz * top - this.vz) * k;
    if (jump && this.onFloor) { this.vy = 4.6; this.onFloor = false; }
    this.vy -= 13 * dt; this.y += this.vy * dt;
    const room = (x: number, z: number) => (col.room?.has(x, z) ? col.room : null), to = room(this.x + this.vx * dt, this.z + this.vz * dt) ?? col;
    const h = to.resolve(this.x + this.vx * dt, this.z + this.vz * dt, 0.32, Math.max(this.y, STRIDE));
    [this.x, this.z] = cars.pushOut(h.x, h.z, 0.3, this.y);
    // stay on the floor when it slopes down, fall when it ends
    const y = room(this.x, this.z)?.height(this.x, this.z, this.y) ?? col.height(this.x, this.z);
    if (this.y <= y || (this.onFloor && this.y - y < 0.3)) { this.y = y; this.vy = 0; this.onFloor = true; } else this.onFloor = false;
    this.soft += (this.y - this.soft) * Math.min(1, dt * (this.onFloor ? 13 : 60));
  }
}
