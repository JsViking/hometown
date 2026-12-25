// The air itself: shafts of sunlight between the leaves and houses, the glow of the headlights in the rain, and haze that lies low and thins with height.
import * as THREE from 'three/webgpu';
import { T } from './util';
import { BEAM, headlight } from './beam';
import { LAMPS } from './cockpit';
import { EVENING } from './hour';
import { SUN_DIR } from './foliage';
import { FALL, MIST, OVERCAST } from './weather';

/** Strength of the sun shafts, of the glow in the rain, and of the low haze. */
export const AIR = { sun: T.uniform(0.0046), lamps: T.uniform(0.03), haze: T.uniform(0.00016) };
const REACH = 75;

/** Share of the haze on the way to a surface: thicker with distance, thicker near the ground, thickest while the wet ground steams after rain. */
export function hazeFactor(amount: any) {
  const { positionView, positionWorld, exp, float } = T, d = positionView.length(), a = d.mul(amount).mul(MIST.mul(0.25).add(1));
  const low = d.mul(AIR.haze).mul(MIST.mul(1.1).add(1)).mul(OVERCAST.mul(0.7).oneMinus()).mul(exp(positionWorld.y.max(0).mul(-0.022)));
  return float(1).sub(exp(a.mul(a).add(low).negate()));
}

interface Lights { lights: { shadow?: THREE.LightShadow | null }[] }
export class Shafts {
  private maps: any[]; private frames: any[];
  constructor(private csm: Lights) {
    // the shadow maps do not exist before the first picture is drawn
    const empty = new THREE.DepthTexture(1, 1); empty.compareFunction = THREE.LessEqualCompare;
    this.maps = [0, 1, 2].map(() => T.texture(empty)); this.frames = [0, 1, 2].map(() => T.uniform(new THREE.Matrix4()));
  }
  /** Takes over the shadow maps as they are now. */
  update() {
    this.csm.lights.forEach((l, i) => { const s = l.shadow, d = s?.map?.depthTexture; if (!s || !d) return; this.maps[i].value = d; this.frames[i].value.copy(s.matrix); });
  }
  /** Light scattered towards the eye along each line of sight, as one number. */
  node(depth: any, camera: THREE.PerspectiveCamera, steps: number) {
    const { Fn, If, Loop, vec3, vec4, float, uv, uniform, ivec2, interleavedGradientNoise, screenCoordinate, step } = T;
    const I = uniform(camera.projectionMatrixInverse), W = uniform(camera.matrixWorld), sun = uniform(SUN_DIR);
    return Fn(() => {
      const at = uv(), v = I.mul(vec4(at.x.mul(2).sub(1), at.y.oneMinus().mul(2).sub(1), depth.sample(at).level(0).r, 1)), p = v.xyz.div(v.w);
      const eye = W.mul(vec4(0, 0, 0, 1)).xyz.toVar(), way = W.mul(vec4(p, 1)).xyz.sub(eye).toVar(), l = way.length().toVar(), dir = way.div(l).toVar(), far = l.min(REACH).toVar();
      const dither = interleavedGradientNoise(screenCoordinate.xy).toVar(), out = float(0).toVar(), clear = OVERCAST.oneMinus().toVar();
      If(clear.greaterThan(0.02), () => {
        const sum = float(0).toVar(), last = float(0).toVar();
        Loop(steps, ({ i }: any) => {
          // short steps near the eye, long ones far away
          const k = float(i).add(dither).add(0.5).div(steps).min(1), t = k.mul(k.mul(0.7).add(0.3)).mul(far).toVar(), q = eye.add(dir.mul(t)).toVar(), lit = float(1).toVar(), done = float(0).toVar();
          this.maps.forEach((map, n) => If(done.lessThan(0.5), () => {
            const c = this.frames[n].mul(vec4(q, 1)).xyz.toVar(), s = vec3(c.x, c.y.oneMinus(), c.z).toVar();
            If(s.x.greaterThan(0.01).and(s.x.lessThan(0.99)).and(s.y.greaterThan(0.01)).and(s.y.lessThan(0.99)).and(s.z.lessThan(1)), () => {
              lit.assign(step(s.z.sub(0.0004), T.texture(map).load(ivec2(s.xy.mul(2048))).r)); done.assign(1);
            });
          }));
          sum.addAssign(lit.mul(t.sub(last)).mul(T.exp(q.y.max(0).mul(-0.018)))); last.assign(t);
        });
        // drops and dust send most of the light onwards, some of it to every side
        const c = dir.dot(sun), g = 0.62, ahead = float((1 - g * g) * 0.5).div(float(1 + g * g).sub(c.mul(2 * g)).pow(1.5));
        // thick air stops getting brighter, so looking at the sun does not wash everything out
        // and beams only show against shade: in the open the haze alone is enough
        const open = sum.div(last.max(0.1)).clamp(0, 1), most = 0.052, raw = sum.mul(ahead.add(0.07)).mul(AIR.sun).mul(MIST.mul(0.9).add(1)).mul(T.smoothstep(1, 0.72, open).mul(0.85).add(0.15));
        out.assign(float(1).sub(T.exp(raw.div(-most))).mul(most).mul(clear));
      });
      If(FALL.mul(LAMPS.head).greaterThan(0.02), () => {
        const sum = float(0).toVar(), long = l.min(34).toVar(), n = 12;
        Loop(n, ({ i }: any) => {
          const t = float(i).add(dither).div(n).mul(long), q = eye.add(dir.mul(t));
          sum.addAssign(headlight(vec3(q.x, q.y.sub(BEAM.land), q.z)));
        });
        out.addAssign(sum.mul(long).div(n).mul(AIR.lamps).mul(FALL));
      });
      return out;
    })();
  }
  /** Colour of that light. */
  readonly tint = T.mix((EVENING ? T.vec3(6.2, 4.1, 2.3) : T.vec3(5.2, 4.6, 3.7)), T.vec3(1, 0.94, 0.82), OVERCAST);
}
