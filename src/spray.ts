// Water thrown up by the wheels: drops and sheets out of puddles, a fine mist behind the car on a wet road.
import * as THREE from 'three/webgpu';
import { T } from './util';
import { headlight } from './beam';
import { SHELTER, WET } from './weather';
import type { Car } from './cars';

const MAX = 1600;
interface Drop { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grow: number; alpha: number; age: number; life: number; drag: number; fall: number }

export class Spray {
  private drops: Drop[] = [];
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  private geo = new THREE.InstancedBufferGeometry();
  private mesh: THREE.Mesh;
  private inside = [false, false, false, false]; private owed = 0;

  /** `water` says how deep the puddle at a point is, 0..1; `level` how high the ground is. */
  constructor(scene: THREE.Scene, private water: (x: number, z: number) => number, private level: (x: number, z: number) => number) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo.setIndex(quad.index); for (const k of ['position', 'normal', 'uv']) this.geo.setAttribute(k, quad.attributes[k]);
    this.at.setUsage(THREE.DynamicDrawUsage); this.look.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('spot', this.at); this.geo.setAttribute('look', this.look); this.geo.instanceCount = 1;
    const { attribute, vec3, vec4, smoothstep, varying, cameraWorldMatrix: C, positionGeometry: g } = T, a = attribute('spot', 'vec4'), b = attribute('look', 'vec2');
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    const at = a.xyz.add(C.mul(vec4(1, 0, 0, 0)).xyz.mul(g.x.mul(a.w))).add(C.mul(vec4(0, 1, 0, 0)).xyz.mul(g.y.mul(a.w).mul(b.y)));
    m.positionNode = at;
    m.colorNode = vec3(0.62, 0.67, 0.71).add(vec3(1, 0.94, 0.84).mul(varying(headlight(a.xyz)).mul(1.6)));
    m.opacityNode = varying(b.x.mul(smoothstep(SHELTER.mul(0.8), SHELTER.add(0.6), a.xyz.distance(T.cameraPosition)))).mul(smoothstep(0.5, 0, T.uv().sub(0.5).length())).mul(smoothstep(-0.14, a.w.mul(0.45).sub(0.12), varying(at.y))); // clouds melt into the ground instead of being cut by it
    this.mesh = new THREE.Mesh(this.geo, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.userData.ground = true; this.mesh.visible = false;
    scene.add(this.mesh);
  }

  private add(d: Partial<Drop> & { x: number; y: number; z: number }) {
    if (this.drops.length < MAX) this.drops.push({ vx: 0, vy: 0, vz: 0, size: 0.04, grow: 0, alpha: 0.5, age: 0, life: 1, drag: 0.4, fall: 9.8, ...d });
  }

  /** Returns how hard the wheels hit a puddle in this step, 0 when none did. */
  update(dt: number, c: Car | null) {
    let hit = 0;
    if (c && WET.value > 0.1) {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = Math.hypot(c.vx, c.vz), w = c.shape.hw - 0.115, R = Math.random;
      c.shape.axles.forEach((a, i) => [-1, 1].forEach((o, j) => {
        const n = i * 2 + j, x = c.x + s * a + k * o * w, z = c.z + k * a - s * o * w, deep = v > 1.2 ? this.water(x, z) : 0, y = c.wheelY[n];
        const first = deep > 0.35 && !this.inside[n];
        this.inside[n] = deep > 0.35;
        const go = Math.min(1.4, v / 11), many = deep * go * dt * (i ? 900 : 620) + (first ? 34 * go : 0);
        if (first) hit = Math.max(hit, go * deep);
        for (let q = Math.floor(many + R()); q > 0; q--) {
          // outwards from the tyre, partly carried along
          const out = o * (0.7 + R() * 3.2) * go, up = (0.7 + R() * 2.6) * go, on = 0.15 + R() * 0.45, big = R() < 0.35;
          this.add({ x: x + k * o * 0.1 + (R() - 0.5) * 0.25, y: y + 0.03, z: z - s * o * 0.1 + (R() - 0.5) * 0.25, vx: c.vx * on + k * out, vy: up * (big ? 0.7 : 1), vz: c.vz * on - s * out,
            size: big ? 0.16 + R() * 0.2 : 0.009 + R() * R() * 0.034, grow: big ? 1.3 : 0, alpha: big ? 0.085 : 0.75, life: big ? 0.55 : 1.2, drag: big ? 1.6 : 0.4 });
        }
      }));
      this.owed += v > 5 ? (v - 5) * 5 * WET.value * dt : 0;
      for (; this.owed >= 1; this.owed--) {
        const o = R() < 0.5 ? -1 : 1, a = c.shape.axles[0] - 0.35, x = c.x + s * a + k * o * w * (0.7 + R() * 0.4), z = c.z + k * a - s * o * w * (0.7 + R() * 0.4), f = 0.3 + R() * 0.25;
        this.add({ x, y: c.y + 0.12 + R() * 0.2, z, vx: c.vx * f + (R() - 0.5), vy: 0.5 + R() * 0.7, vz: c.vz * f + (R() - 0.5), size: 0.3 + R() * 0.3, grow: 1.5, alpha: 0.02 + Math.min(0.055, v * 0.0032), life: 0.7 + R() * 0.5, drag: 2.2, fall: 1.1 });
      }
    } else this.inside.fill(false);
    let n = 0;
    for (const d of this.drops) {
      d.age += dt;
      const slow = Math.exp(-d.drag * dt);
      d.vx *= slow; d.vz *= slow; d.vy = d.vy * slow - d.fall * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.size += d.grow * dt;
      if (d.age >= d.life || d.y < this.level(d.x, d.z)) continue;
      this.at.setXYZW(n, d.x, d.y, d.z, d.size);
      this.look.setXY(n, d.alpha * Math.min(1, (1 - d.age / d.life) * 2), d.grow ? 1 : 1 + Math.min(2, Math.abs(d.vy) * 0.5));
      this.drops[n++] = d;
    }
    this.drops.length = n;
    this.mesh.visible = n > 0; this.geo.instanceCount = Math.max(1, n);
    if (n) this.at.needsUpdate = this.look.needsUpdate = true;
    return hit;
  }
  get count() { return this.drops.length; }
}
