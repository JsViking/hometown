// Water marks set by hand: below window sills, at drain pipes, under air conditioners. Each one is a thin sheet with its own streaks.
import * as THREE from 'three/webgpu';
import type { Face } from './places';
import { T, noiseTexture } from './util';
import { WEAR } from './wear';
import { LAYER } from './view';

export class Stains {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private look: number[] = [];
  /** Runs down from `y`, `h` metres long and `w` wide. `ends` puts the water at both sides, as below a sill, not in the middle. `rust` is 0..1. */
  add(f: Face, s: number, y: number, w: number, h: number, o: number, ends = false, rust = 0) {
    const seed = Math.abs(Math.sin(s * 12.9 + y * 78.2 + f.yaw * 37.7) * 437.58) % 1;
    for (const [a, b] of [[-0.5, 0], [-0.5, 1], [0.5, 1], [-0.5, 0], [0.5, 1], [0.5, 0]]) {
      const [x, z] = f.at(s + a * w, o);
      this.pos.push(x, y - b * h, z); this.nor.push(f.n[0], 0, f.n[1]); this.uv.push(a * w, b); this.look.push(seed, w, ends ? 1 : 0, rust);
    }
  }
  build(scene: THREE.Scene) {
    if (!this.pos.length) return;
    const { attribute, uv, texture, vec2, vec3, mix, smoothstep, abs } = T, g = new THREE.BufferGeometry();
    for (const [k, v, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['look', this.look, 4]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), q = uv(), l = attribute('look', 'vec4'), side = abs(q.x).div(l.y).mul(2);
    const fine = texture(noiseTexture(16), vec2(q.x.mul(0.33).add(l.x.mul(5)), q.y.mul(0.02).add(l.x))).g, long = texture(noiseTexture(16), vec2(q.x.mul(0.21).add(l.x.mul(3)), 0.4)).b;
    const where = mix(smoothstep(1, 0.35, side), smoothstep(0.45, 0.85, side).mul(smoothstep(1, 0.93, side)).add(0.22), l.z);
    m.colorNode = mix(vec3(0.075, 0.068, 0.055), vec3(0.2, 0.075, 0.025), l.w);
    m.opacityNode = smoothstep(0.42, 0.75, fine).mul(where).mul(smoothstep(long.mul(0.9).add(0.15), 0, q.y)).mul(smoothstep(0, 0.02, q.y)).mul(0.62).mul(WEAR).clamp(0, 0.75);
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.layers.set(LAYER.detail); scene.add(mesh);
  }
}
