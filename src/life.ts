// Small life of the yards: swings, roundabouts and seesaws that move, pigeons, sparrows and crows.
import * as THREE from 'three/webgpu';
import { town, inPlay, centroid, rng, inside, type P2 } from './map';
import { box, cyl, instanced, merge, paint, painted } from './util';
import { carousel, equipment, seesawBeam, swingSeat, SWING_HIGH } from './play';
import { FALL } from './weather';
import type { Collision } from './collision';
import type { Ground } from './ground';

type Kind = 'swing' | 'round' | 'seesaw';
const toys: { kind: Kind; m: THREE.Matrix4; seat: number }[] = [];
/** Remembers a thing that moves; `buildProps` sets up only its standing part. */
export const moving = (kind: Kind, m: THREE.Matrix4, seat = 0xc8352b) => { toys.push({ kind, m, seat }); };

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const LEAN = 0.19; // of a seesaw at rest
interface Part { mesh: THREE.InstancedMesh; i: number; m: THREE.Matrix4; axis: THREE.Vector3; pivot: number; toy: Toy; k: number }
/** Angle and speed; a swing has two of them, one for each seat. */
interface Toy { kind: Kind; x: number; z: number; a: number[]; v: number[]; wait: number }

class Toys {
  private parts: Part[] = []; readonly list: Toy[] = [];
  private r = rng(5150); private a = new THREE.Matrix4(); private b = new THREE.Matrix4();
  constructor(scene: THREE.Scene) {
    const groups = new Map<string, { geo: () => THREE.BufferGeometry; items: Omit<Part, 'mesh' | 'i'>[] }>();
    for (const { kind, m, seat } of toys) {
      const toy: Toy = { kind, x: m.elements[12], z: m.elements[14], a: [0, 0], v: [0, 0], wait: this.r() * 25 };
      this.list.push(toy);
      const add = (key: string, geo: () => THREE.BufferGeometry, axis: THREE.Vector3, pivot: number, k = 0) => (groups.get(key) ?? groups.set(key, { geo, items: [] }).get(key)!).items.push({ m, axis, pivot, toy, k });
      if (kind === 'swing') for (const k of [0, 1]) add(`swing${k}${seat}`, () => swingSeat(k === 1, seat), X, SWING_HIGH, k);
      else if (kind === 'round') add('round', carousel, Y, 0); else { toy.a[0] = this.r() < 0.5 ? LEAN : -LEAN; add('seesaw', seesawBeam, Z, 0.61); }
    }
    for (const { geo, items } of groups.values()) {
      const mesh = instanced(geo(), equipment(), items.map((q) => q.m));
      mesh.boundingSphere!.radius += 2; scene.add(mesh);
      items.forEach((q, i) => this.parts.push({ ...q, mesh, i }));
    }
    for (const p of this.parts) this.put(p);
  }
  private put({ mesh, i, m, axis, pivot, toy, k }: Part) {
    this.a.makeTranslation(0, pivot, 0).multiply(this.b.makeRotationAxis(axis, toy.a[k])).multiply(this.b.makeTranslation(0, -pivot, 0));
    mesh.setMatrixAt(i, this.a.premultiply(m)); mesh.instanceMatrix.needsUpdate = true;
  }
  near(x: number, z: number, max = 2.9) { let best: Toy | null = null; for (const t of this.list) { const d = Math.hypot(t.x - x, t.z - z); if (d < max) { max = d; best = t; } } return best; }
  push(t: Toy) {
    if (t.kind === 'swing') { t.v[0] += 1.5; t.v[1] += 1.1; } else if (t.kind === 'round') t.v[0] = Math.min(5, t.v[0] + 2.2); else t.v[0] = t.a[0] > 0 ? -1.5 : 1.5;
  }
  update(dt: number, time: number, x: number, z: number) {
    const near = (t: Toy) => Math.hypot(t.x - x, t.z - z) < 130;
    for (const t of this.list) {
      if (!near(t)) continue;
      // now and then somebody has just jumped off
      if ((t.wait -= dt) < 0) { t.wait = 35 + this.r() * 60; if (t.kind === 'swing') t.v[this.r() < 0.5 ? 0 : 1] += 0.9 + this.r() * 0.9; else if (t.kind === 'round') t.v[0] += 0.5 + this.r(); }
      for (let left = dt; left > 0; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        if (t.kind === 'swing') for (const k of [0, 1]) {
          const wind = (0.05 + FALL.value * 0.09) * Math.sin(time * 0.9 + t.x + k * 2) * Math.sin(time * 0.23 + t.z);
          t.v[k] += (-9.81 / (SWING_HIGH - 0.52) * Math.sin(t.a[k]) + wind - t.v[k] * 0.1) * h; t.a[k] += t.v[k] * h;
        } else if (t.kind === 'round') { t.v[0] -= Math.sign(t.v[0]) * Math.min(Math.abs(t.v[0]), (0.09 + Math.abs(t.v[0]) * 0.14) * h); t.a[0] += t.v[0] * h; }
        else {
          // whichever end is heavier goes down on its tyre and bounces a little
          t.v[0] += (t.a[0] > 0 ? 1 : -1) * 1.6 * h; t.a[0] += t.v[0] * h;
          if (Math.abs(t.a[0]) > LEAN) { t.a[0] = Math.sign(t.a[0]) * LEAN; t.v[0] *= Math.abs(t.v[0]) > 0.12 ? -0.35 : 0; }
        }
      }
    }
    for (const p of this.parts) if (near(p.toy)) this.put(p);
  }
}

// ---- birds, a pigeon's size, looking towards +z
const GREY = 0x7d8790, DARK = 0x4a5058, NECK = 0x3f5a55, LEG = 0xb0574a;
const egg = (rx: number, ry: number, rz: number, x: number, y: number, z: number, c: number, tilt = 0) => paint(new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).rotateX(tilt).translate(x, y, z), c);
const tail = (y: number, z: number, wide: number, tilt: number) => box(wide, 0.012, 0.13, 0, 0, 0, DARK).rotateX(tilt).translate(0, y, z);
const bodyGeo = () => merge([egg(0.058, 0.06, 0.115, 0, 0.13, 0, GREY, -0.25), egg(0.037, 0.045, 0.041, 0, 0.165, 0.08, 0x5b4a63, 0.35), egg(0.031, 0.042, 0.034, 0, 0.193, 0.093, NECK, 0.35), tail(0.108, -0.155, 0.055, 0.2),
  ...[-1, 1].flatMap((s) => [egg(0.016, 0.042, 0.105, s * 0.052, 0.138, -0.025, 0x99a2a9, -0.2), ...[-0.035, -0.075].map((z) => box(0.004, 0.05, 0.011, 0, 0, 0, DARK).rotateX(0.5).translate(s * 0.0665, 0.13, z)), egg(0.012, 0.014, 0.07, s * 0.034, 0.122, -0.125, DARK, -0.12), box(0.007, 0.075, 0.007, s * 0.024, 0.038, 0.012, LEG), box(0.03, 0.005, 0.04, s * 0.024, 0.004, 0.022, LEG)])]);
const headGeo = () => merge([egg(0.026, 0.027, 0.032, 0, 0.222, 0.105, 0x59646e), paint(new THREE.ConeGeometry(0.008, 0.03, 5).rotateX(Math.PI / 2).translate(0, 0.217, 0.146), 0x2c2c2c), ...[-1, 1].map((s) => egg(0.005, 0.006, 0.006, s * 0.024, 0.228, 0.115, 0xd0702a)), ...[-1, 1].map((s) => egg(0.003, 0.0035, 0.0035, s * 0.0272, 0.228, 0.1155, 0x101010)), egg(0.008, 0.005, 0.007, 0, 0.226, 0.134, 0xd9d6d0)]);
const flyGeo = () => merge([egg(0.052, 0.05, 0.125, 0, 0, 0, GREY), egg(0.034, 0.036, 0.05, 0, 0.012, 0.115, NECK), egg(0.025, 0.026, 0.032, 0, 0.022, 0.16, 0x59646e), paint(new THREE.ConeGeometry(0.008, 0.03, 5).rotateX(Math.PI / 2).translate(0, 0.018, 0.2), 0x2c2c2c), tail(0.002, -0.165, 0.11, 0.05)]);
/** The left wing from the shoulder outwards along +x. */
const wingGeo = () => {
  const s = new THREE.Shape(([[0, 0.055], [0.13, 0.075], [0.24, 0.03], [0.34, -0.06], [0.25, -0.055], [0.14, -0.075], [0, -0.07]] as P2[]).map(([x, z]) => new THREE.Vector2(x, z)));
  const g = paint(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), 0x9aa3aa), p = g.attributes.position, c = g.attributes.color, d = new THREE.Color(DARK);
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < -0.05 || p.getX(i) > 0.23) c.setXYZ(i, d.r, d.g, d.b);
  return g;
};

interface Bird { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; air: boolean; t: number; wait: number; peck: number; walk: number; gx: number; gz: number; phase: number; flap: number; from: THREE.Vector3; to: THREE.Vector3; time: number; rise: number; delay: number }
interface Flock { x: number; z: number; home: P2; size: number; tint: THREE.Color[]; hop: boolean; birds: Bird[]; calm: number; /** Circling high up instead of living on the ground. */ sky?: { r: number; y: number; v: number; a: number } }

class Birds {
  readonly flocks: Flock[] = [];
  private r = rng(909); private meshes: THREE.InstancedMesh[];
  private m = new THREE.Matrix4(); private n = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(scene: THREE.Scene, private col: Collision, private ground: Ground) {
    const r = this.r, spots: P2[] = [];
    // around playgrounds and by the bus stops
    const by = (x: number, z: number, d0: number, d1: number) => { for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = d0 + r() * (d1 - d0), X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (this.free(X, Z, 1.6) && spots.every((s) => Math.hypot(s[0] - X, s[1] - Z) > 14)) { spots.push([X, Z]); return; } } };
    by(-22, 14, 4, 16);
    for (const a of town.areas) if (a.kind === 'playground') { const [x, z] = centroid(a.pts); if (inPlay(x, z, -5)) by(x, z, 6, 16); }
    for (const [x, z] of town.stops) if (inPlay(x, z, -5)) by(x, z, 5, 14);
    const color = (...c: number[]) => c.map((h) => new THREE.Color(h));
    spots.slice(0, 26).forEach(([x, z], i) => {
      const kind = i === 0 ? 0 : [0, 1, 0, 2][i % 4], hop = kind === 1;
      const f: Flock = { x, z, home: [x, z], size: kind === 0 ? 1 : hop ? 0.52 : 1.4, hop, calm: 0, birds: [], tint: kind === 0 ? color(0xffffff, 0xffffff, 0xd8dde2, 0x8f8a88, 0xf5e9de) : hop ? color(0xffc58e, 0xe8b284, 0xd9b795) : color(0x3a3a40, 0x46464c) };
      for (let k = (kind === 2 ? 2 : 6) + Math.floor(r() * (kind === 2 ? 2 : 5)); k > 0; k--) { const a = r() * 6.283, d = Math.sqrt(r()) * 2.6; f.birds.push(this.bird(x + Math.sin(a) * d, z + Math.cos(a) * d)); }
      this.flocks.push(f);
    });
    for (const [x, z, R, y, v, n, tint, size] of [[-85, -25, 52, 60, 11, 16, color(0xffffff, 0xd8dde2, 0xf5e9de), 1], [-60, 120, 40, 52, 7, 2, color(0x3a3a40), 1.45], [-190, -250, 60, 64, 7.5, 3, color(0x3a3a40), 1.45], [-215, -420, 48, 88, 11, 12, color(0xffffff, 0xd8dde2), 1]] as const)
      this.flocks.push({ x, z, home: [x, z], size, tint: [...tint], hop: false, calm: 0, sky: { r: R, y, v, a: r() * 6 }, birds: Array.from({ length: n }, () => { const b = this.bird(x, z); b.air = true; b.gx = (r() - 0.5) * 9; b.gz = (r() - 0.5) * 9; b.rise = (r() - 0.5) * 4; return b; }) });
    const count = this.flocks.reduce((s, f) => s + f.birds.length, 0), mat = painted(0.7, 0, THREE.DoubleSide), right = wingGeo().scale(-1, 1, 1);
    this.meshes = [bodyGeo(), headGeo(), flyGeo(), wingGeo(), right].map((g, i) => {
      const mesh = new THREE.InstancedMesh(g, mat, count);
      mesh.setColorAt(0, new THREE.Color()); mesh.castShadow = i !== 1; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      return mesh;
    });
  }
  private bird(x: number, z: number): Bird { const r = this.r; return { x, z, y: 0, yaw: r() * 6.283, pitch: 0, bank: 0, air: false, t: 0, wait: r() * 3, peck: 0, walk: 0, gx: x, gz: z, phase: r() * 9, flap: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), time: 1, rise: 0, delay: 0 }; }
  /** Open ground, not a carriageway. */
  private free(x: number, z: number, room: number) { return inPlay(x, z, -3) && !this.col.resolve(x, z, room).hit && !(this.ground.sample(x, z, 0) > 128 && this.ground.sample(x, z, 1) < 128) && !town.buildings.some((b) => Math.abs(b.outer[0][0] - x) < 130 && Math.abs(b.outer[0][1] - z) < 130 && inside(x, z, b.outer)); }

  /** Somebody came too close: the flock takes off for another free place in sight. Returns true when it goes. */
  private startle(f: Flock, tx: number, tz: number) {
    const r = this.r;
    let best: P2 | null = null, score = Infinity;
    for (let i = 0; i < 40; i++) {
      const a = r() * 6.283, d = 13 + r() * 26, x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d, away = Math.hypot(x - tx, z - tz);
      if (away < 14 || !this.free(x, z, 1.4) || this.col.ray(f.x, f.z, x, z, 4) < 1) continue;
      const s = Math.hypot(x - f.home[0], z - f.home[1]) * 0.5 - away * 0.2;
      if (s < score) { score = s; best = [x, z]; }
    }
    if (!best) return false;
    const l = Math.hypot(best[0] - f.x, best[1] - f.z);
    for (const b of f.birds) {
      if (b.air) continue;
      const a = r() * 6.283, d = Math.sqrt(r()) * 2.4;
      let x = best[0] + Math.sin(a) * d, z = best[1] + Math.cos(a) * d;
      if (!this.free(x, z, 0.3)) [x, z] = best;
      b.from.set(b.x, b.y, b.z); b.to.set(x, this.ground.level(x, z), z); b.t = 0; b.delay = r() * 0.45; b.time = 1.5 + l / 8.5 + r() * 0.5; b.rise = 2.2 + l * 0.11 + r() * 1.4; b.air = true; b.peck = 0;
    }
    [f.x, f.z] = best; f.calm = 2.5;
    return true;
  }

  /** `threat`: whoever moves about, with the distance the birds keep. Returns how loud wings are heard, 0..1. */
  update(dt: number, time: number, eye: THREE.Vector3, threat: { x: number; z: number; far: number }) {
    const r = this.r, [body, head, fly, left, right] = this.meshes, tint = [0, 0, 0, 0, 0];
    let loud = 0;
    const put = (i: number, m: THREE.Matrix4, c: THREE.Color) => { const k = this.meshes[i]; k.setMatrixAt(tint[i], m); k.setColorAt(tint[i]++, c); };
    for (const f of this.flocks) {
      const seen = Math.hypot(f.x - eye.x, f.z - eye.z);
      if (seen > (f.sky ? 420 : 120)) continue;
      f.calm -= dt;
      if (!f.sky && f.calm < 0) {
        const d = Math.min(...f.birds.map((b) => Math.hypot(b.x - threat.x, b.z - threat.z)));
        if (d < threat.far && this.startle(f, threat.x, threat.z)) loud = Math.max(loud, 1 - seen / 45);
      }
      if (f.sky) f.sky.a += (f.sky.v / f.sky.r) * dt;
      f.birds.forEach((b, i) => {
        if (f.sky) this.circle(f, b, time); else if (b.air) this.flight(b, dt); else this.stroll(f, b, dt);
        const c = f.tint[i % f.tint.length], k = f.size;
        this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.pitch, b.yaw, b.bank)), this.s.set(k, k, k));
        if (b.air && b.delay <= 0) {
          put(2, this.m, c);
          const up = b.flap;
          for (const [j, s] of [[3, 1], [4, -1]] as const) put(j, this.n.makeRotationZ(s * up).setPosition(s * 0.035, 0.03, 0.02).premultiply(this.m), c);
          return;
        }
        put(0, this.m, c);
        // the head stays behind while the body walks on, then jerks forward
        const jerk = b.walk > 0 ? ((b.walk * 2.4 + b.phase) % 1 < 0.7 ? 0.018 : -0.012) : 0;
        put(1, this.n.makeRotationX(b.peck * 0.5).setPosition(0, -b.peck * 0.075, jerk + b.peck * 0.02).premultiply(this.m), c);
      });
    }
    [body, head, fly, left, right].forEach((m, i) => { m.count = tint[i]; m.visible = tint[i] > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    return loud;
  }
  private stroll(f: Flock, b: Bird, dt: number) {
    const r = this.r, dx = b.gx - b.x, dz = b.gz - b.z, d = Math.hypot(dx, dz);
    b.wait -= dt; b.bank = 0;
    let bow = 0;
    if (b.wait > 0) { b.walk = 0; b.phase += dt; bow = Math.max(0, Math.sin(b.phase * 5)) ** 3 * (Math.sin(b.phase * 0.7) > -0.2 ? 1 : 0); }
    else if (d < 0.06) {
      b.wait = 0.6 + r() * (FALL.value > 0.3 ? 9 : 4);
      for (let i = 0; i < 6; i++) { const a = r() * 6.283, l = Math.sqrt(r()) * 2.8, x = f.x + Math.sin(a) * l, z = f.z + Math.cos(a) * l; if (this.free(x, z, 0.25)) { b.gx = x; b.gz = z; break; } }
    } else {
      const want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)), go = (f.hop ? 0.9 : 0.42) * Math.max(0, Math.cos(turn)) * dt;
      b.yaw += turn * Math.min(1, dt * 5); b.x += Math.sin(b.yaw) * Math.min(go, d); b.z += Math.cos(b.yaw) * Math.min(go, d); b.walk += dt;
    }
    b.peck += (bow - b.peck) * Math.min(1, dt * 18); b.pitch = b.peck * 0.62;
    b.y = this.ground.level(b.x, b.z) + 0.005 + (f.hop && b.walk > 0 ? Math.abs(Math.sin(b.walk * 11)) * 0.045 : 0);
  }
  private flight(b: Bird, dt: number) {
    if ((b.delay -= dt) > 0) return;
    b.t = Math.min(1, b.t + dt / b.time);
    const t = b.t, e = t < 0.2 ? t * t * 2.78 : t > 0.8 ? 1 - (1 - t) ** 2 * 2.78 : 0.111 + (t - 0.2) * 1.2967, x = b.x, z = b.z, y = b.y;
    const bend = Math.sin(t * Math.PI) * (b.phase % 2 < 1 ? 1.6 : -1.6), dx = b.to.x - b.from.x, dz = b.to.z - b.from.z, l = Math.hypot(dx, dz) || 1;
    b.x = b.from.x + dx * e - (dz / l) * bend; b.z = b.from.z + dz * e + (dx / l) * bend;
    b.y = b.from.y + (b.to.y - b.from.y) * e + b.rise * Math.sin(Math.PI * t ** 0.8) + 0.12 * Math.min(1, (1 - t) * 8, t * 8);
    const run = Math.hypot(b.x - x, b.z - z);
    if (run > 1e-4) { const want = Math.atan2(b.x - x, b.z - z), turn = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)); b.yaw += turn * Math.min(1, dt * 9); b.bank += (-turn * 0.5 - b.bank) * Math.min(1, dt * 6); b.pitch += (Math.max(-0.7, Math.min(0.4, -Math.atan2(b.y - y, run) * 0.7 - Math.max(0, t - 0.8) * 2)) - b.pitch) * Math.min(1, dt * 8); }
    b.phase += dt; b.flap = Math.sin(b.phase * (t > 0.8 ? 62 : 48)) * 0.95 + 0.15;
    if (t >= 1) { b.air = false; b.gx = b.x; b.gz = b.z; b.wait = 0.5 + this.r(); b.walk = 0; b.pitch = b.bank = 0; }
  }
  private circle(f: Flock, b: Bird, time: number) {
    const { a, r, y, v } = f.sky!, R = r + 14 * Math.sin(a * 0.37) + b.gx, q = a + b.gz / r;
    b.x = f.home[0] + Math.sin(q) * R; b.z = f.home[1] + Math.cos(q) * R * 0.8; b.y = y + b.rise + Math.sin(a * 0.6) * 5 + Math.sin(time * 0.8 + b.phase) * 0.4;
    b.yaw = Math.atan2(Math.cos(q), -Math.sin(q) * 0.8); b.bank = -0.32; b.pitch = 0;
    const crow = f.size > 1.2, glide = Math.sin(time * 0.45 + b.phase) > (crow ? 0.1 : 0.55);
    b.flap = glide ? 0.12 : Math.sin(time * (crow ? 17 : 38) + b.phase * 5) * 0.75; b.delay = 0; void v;
  }
}

export class Life {
  private toys: Toys; readonly birds: Birds; private time = 0;
  constructor(scene: THREE.Scene, col: Collision, ground: Ground) { this.toys = new Toys(scene); this.birds = new Birds(scene, col, ground); }
  /** The nearest thing on a playground that can be pushed, with what to say about it. */
  near(x: number, z: number) { const t = this.toys.near(x, z); return t && { toy: t, text: { swing: 'E — качнуть качели', round: 'E — крутануть карусель', seesaw: 'E — качнуть качалку' }[t.kind], push: () => this.toys.push(t) }; }
  update(dt: number, eye: THREE.Vector3, threat: { x: number; z: number; far: number }) {
    this.time += dt;
    this.toys.update(dt, this.time, eye.x, eye.z);
    return this.birds.update(dt, this.time, eye, threat);
  }
}
