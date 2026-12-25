// Light of the car's lamps on everything around: headlights with a cut-off, brake lights, the reversing lamp.
// It is one more term of the ambient light, so no material needs a lamp of its own. Walls and parked cars stop it: how far each direction is free is felt out on the plan.
import { T } from './util';
import { LAMPS } from './cockpit';
import { skyShare } from './light';
import { relief } from './relief';
import type { Car } from './cars';
import type { Collision } from './collision';

const RAYS = 33, WIDE = 0.72, FAR = 48; // rays across, tangent of the outermost one, metres
/** Free way in every direction, front and rear end of the car, height of the lamps, that of the land there, height of the tail lamps, strength. */
export const BEAM = { free: T.uniformArray(new Array(RAYS).fill(FAR), 'float'), half: T.uniform(2.3), y: T.uniform(0.7), land: T.uniform(0), rear: T.uniform(0.9), power: T.uniform(20) };

/** Headlights at a point; `n` is the way the surface faces. Without it the point is a drop in the air, its height counted from the land. */
export function headlight(p: any, n?: any) {
  const { vec3, float, smoothstep, exp, abs, max, Fn, If } = T;
  return Fn(() => {
    const out = float(0).toVar(), high = n ? p.y : p.y.add(BEAM.land), d = p.xz.sub(LAMPS.car.xy).toVar(), z = d.dot(LAMPS.car.zw).sub(BEAM.half).toVar(), x = d.x.mul(LAMPS.car.w).sub(d.y.mul(LAMPS.car.z)).toVar();
    If(LAMPS.head.greaterThan(0.01).and(z.greaterThan(0.05)).and(z.lessThan(FAR)).and(abs(x).lessThan(z.mul(WIDE).add(1.2))), () => {
      const y = high.sub(BEAM.y).toVar();
      for (const side of [-0.62, 0.62]) {
        const v = vec3(x.sub(side), y, z), l = v.length().toVar(), az = v.x.div(z.add(0.25)), el = y.div(z.add(0.25));
        // the dipped beam ends at a flat edge that rises towards the kerb
        const edge = az.negate().sub(0.02).clamp(0, 0.3).mul(0.26), cut = smoothstep(edge.add(0.012), edge.sub(0.022), el);
        const spread = exp(az.mul(az).mul(-5.2)), hot = exp(az.add(0.05).pow(2).mul(-26)).mul(smoothstep(-0.16, -0.02, el));
        const k = spread.mul(0.55).add(hot).mul(cut).mul(smoothstep(-0.75, -0.2, el)).div(l.mul(l).mul(0.012).add(1)).mul(smoothstep(FAR, FAR * 0.55, z)).toVar();
        if (n) {
          const world = vec3(v.x.mul(LAMPS.car.w).add(v.z.mul(LAMPS.car.z)), v.y, v.z.mul(LAMPS.car.w).sub(v.x.mul(LAMPS.car.z)));
          k.mulAssign(max(n.dot(world).negate().div(l), 0).sqrt());
        }
        out.addAssign(k);
      }
      const at = x.div(z.add(1)).div(WIDE).mul(0.5).add(0.5).clamp(0, 1).mul(RAYS - 1).toVar(), i = at.floor().toInt();
      // two lamps apart from each other leave a soft edge of the shadow
      const lit = (k: any) => { const f = BEAM.free.element(k); return smoothstep(f.add(0.9), f.add(0.35), z); };
      out.mulAssign(T.mix(lit(i), lit(i.add(1).min(RAYS - 1)), smoothstep(0, 1, at.fract())).mul(LAMPS.head));
    });
    return out;
  })();
}
/** Everything the lamps add to the light on a surface. */
export function lampLight() {
  const { positionWorld: p, normalWorld: n, vec3, float, exp, abs, smoothstep, Fn, If } = T;
  return Fn(() => {
    const out = vec3(0).toVar();
    If(LAMPS.head.add(LAMPS.brake).add(LAMPS.reverse).greaterThan(0.01), () => {
      const d = p.xz.sub(LAMPS.car.xy), behind = d.dot(LAMPS.car.zw).negate().sub(BEAM.half), z = behind.max(0).toVar(), x = d.x.mul(LAMPS.car.w).sub(d.y.mul(LAMPS.car.z)).clamp(-9, 9);
      out.addAssign(vec3(1, 0.93, 0.8).mul(headlight(p, n)).mul(BEAM.power));
      // a pool behind the car: red from the brakes, white while reversing
      const near = smoothstep(0, 0.7, behind).mul(exp(z.mul(-0.62))).mul(exp(x.mul(x).mul(float(-0.55).div(z.mul(0.5).add(1))))).mul(smoothstep(1.6, 0.6, abs(p.y.sub(BEAM.rear).add(0.2))));
      out.addAssign(vec3(1.5, 0.05, 0.03).mul(LAMPS.brake.add(LAMPS.head.mul(0.14))).add(vec3(1.5, 1.45, 1.3).mul(LAMPS.reverse)).mul(near));
      out.divAssign(skyShare().max(0.3)); // the shade of the yards is for daylight only
    });
    return out;
  })();
}

/** The lamps mirrored in a wet surface: a long streak on wet asphalt, a clear image in a puddle. All in world coordinates. */
export function lampGlints(p: any, n: any, eye: any, mirror: any) {
  const { vec3, float, max, smoothstep, mix, Fn, If } = T, { car, head, brake, reverse } = LAMPS;
  return Fn(() => {
    const out = vec3(0).toVar(), ahead = vec3(car.z, 0, car.w), left = vec3(car.w, 0, car.z.negate()), mid = vec3(car.x, 0, car.y);
    If(head.add(brake).add(reverse).greaterThan(0.01).and(p.xz.distance(car.xy).lessThan(60)), () => {
      const v = eye.sub(p).normalize().toVar(), a = mix(float(0.2), float(0.045), smoothstep(0.35, 0.9, mirror)).toVar(), a2 = a.mul(a).toVar(), nv = n.dot(v).max(0.12).toVar();
      const lamp = (x: number, y: any, front: boolean, light: any) => {
        const at = mid.add(left.mul(x)).add(ahead.mul(front ? BEAM.half : BEAM.half.negate())).add(vec3(0, y, 0)), d = at.sub(p).toVar(), r = d.length().toVar(), l = d.div(r).toVar();
        const h = l.add(v).normalize(), nh = n.dot(h).clamp(0, 1), D = a2.div(nh.mul(nh).mul(a2.sub(1)).add(1).pow(2).mul(Math.PI));
        const F = float(1).sub(v.dot(h).clamp(0, 1)).pow(5).mul(0.97).add(0.03), out0 = l.dot(ahead).mul(front ? -1 : 1);
        out.addAssign(light.mul(D.mul(F).div(nv.mul(4)).mul(smoothstep(0.05, 0.5, out0)).mul(smoothstep(0, 0.1, n.dot(l))).div(max(r.mul(r), 0.3)).min(5)));
      };
      If(head.greaterThan(0.01), () => { for (const x of [-0.62, 0.62]) lamp(x, BEAM.y, true, vec3(15, 14, 12).mul(head)); });
      const red = vec3(3.4, 0.05, 0.03).mul(brake.add(head.mul(0.3)));
      for (const x of [-0.72, 0.72]) lamp(x, BEAM.rear, false, red.add(vec3(2.6, 2.5, 2.3).mul(reverse)));
    });
    return out;
  })();
}

/** Tells the shaders where the lamps of the car are. */
export function place(c: Car) {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), half = c.shape.half;
  BEAM.half.value = half; BEAM.land.value = relief(c.x + s * half, c.z + k * half);
  BEAM.y.value = BEAM.land.value + c.y + 0.7 - Math.sin(c.dive) * half; BEAM.rear.value = relief(c.x - s * half, c.z - k * half) + c.y + 0.9 + Math.sin(c.dive) * half;
}
/** Feels out how far the light gets. */
export function aim(c: Car, list: Car[], col: Collision) {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), half = c.shape.half, ox = c.x + s * half, oz = c.z + k * half, a = BEAM.free.array as number[];
  const near = list.filter((q) => q !== c && Math.hypot(q.x - ox, q.z - oz) < FAR + 3 && (q.x - ox) * s + (q.z - oz) * k > -1);
  for (let i = 0; i < RAYS; i++) {
    const t = ((i / (RAYS - 1)) * 2 - 1) * WIDE, dx = (s + k * t) * FAR, dz = (k - s * t) * FAR;
    let f = col.ray(ox, oz, ox + dx, oz + dz, 1.99);
    for (const q of near) {
      // the car as a turned box
      const qs = Math.sin(q.yaw), qk = Math.cos(q.yaw), u0 = (ox - q.x) * qk - (oz - q.z) * qs, v0 = (ox - q.x) * qs + (oz - q.z) * qk, du = dx * qk - dz * qs, dv = dx * qs + dz * qk;
      let t0 = 0, t1 = f;
      for (const [o, d, h] of [[u0, du, q.shape.hw], [v0, dv, q.shape.half]]) {
        if (Math.abs(d) < 1e-6) { if (Math.abs(o) > h) t1 = -1; continue; }
        const m = (-h - o) / d, n = (h - o) / d; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n));
      }
      if (t0 < t1) f = Math.min(f, t0);
    }
    a[i] = f * FAR;
  }
}
