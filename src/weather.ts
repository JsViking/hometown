// Rain: how wet things are, puddles with rings and reflections, falling drops, drops on car windows and the wiped part of the windscreen.
// Everything hangs on a few numbers shared by all materials, so changing the weather compiles nothing.
import * as THREE from 'three/webgpu';
import { T, noiseTexture } from './util';

/** 0 dry .. 1 soaked: ground, walls, glass. Lags behind the rain. */
export const WET = T.uniform(0);
/** 0 no rain .. 1 steady rain. */
export const FALL = T.uniform(0);
/** 0 clear sky .. 1 overcast. */
export const OVERCAST = T.uniform(0);
/** Drops on glass; they go soon after the rain, long before the ground is dry. */
export const GLASS = T.uniform(0);
/** Wet ground steaming in the sun after the rain, 0..1. */
export const MIST = T.uniform(0);
/** How much a surface mirrors what is around it; the first pass keeps it for `reflections`. Zero wherever a material does not set it. */
export const MIRROR = T.property('float', 'Mirror');

const cellSeed = (c: any, k: number) => c.x.add(9000).toUint().mul(10007).add(c.y.add(9000).toUint()).add(k);

/** Grey sky with slow darker clouds, mixed into the clear one. */
export function overcast(clear: any) {
  const { vec2, vec3, vec4, mix, smoothstep, texture, time } = T, d = T.positionLocal.normalize(), up = d.y.max(0);
  const at = d.xz.div(up.add(0.22)).mul(0.085).add(vec2(time.mul(0.0006), time.mul(0.0004)));
  const n = texture(noiseTexture(), at).level(0).r.mul(0.6).add(texture(noiseTexture(), at.mul(2.7).add(0.31)).level(0).g.mul(0.4));
  const grey = mix(vec3(0.6, 0.66, 0.72), vec3(1.12, 1.18, 1.24), smoothstep(0.3, 0.72, n));
  const low = mix(vec3(0.92, 0.97, 1.02), grey, smoothstep(0, 0.35, up));
  return mix(vec4(clear), vec4(mix(vec3(0.3, 0.31, 0.31), low, smoothstep(-0.12, 0.02, d.y)), 1), OVERCAST);
}

/** Rings where drops hit the water, as slopes towards east and north. */
const rings = T.Fn(([w]: any[]) => {
  const { vec2, floor, fract, hash, sin, smoothstep, abs, time } = T, s = vec2(0).toVar();
  T.If(FALL.greaterThan(0.01), () => {
    for (const [scale, k] of [[3.7, 0], [5.3, 40009]] as const) {
      const q = w.mul(scale), c = floor(q), h = hash(cellSeed(c, k)), g = hash(cellSeed(c, k + 77)), t = fract(time.mul(1.25).add(h.mul(9)));
      const o = fract(q).sub(0.5).sub(vec2(h, g).sub(0.5).mul(0.45)), d = o.length().max(0.001), r = t.mul(0.4);
      s.addAssign(o.div(d).mul(sin(d.sub(r).mul(48))).mul(smoothstep(0.09, 0, abs(d.sub(r)))).mul(t.oneMinus()).mul(FALL).mul(0.3));
    }
  });
  return s;
});
export interface Skin { color: any; rough: any; slope: any }
/**
 * Asphalt in the rain. `low` 0..1 says where water gathers, `solid` where the surface is asphalt or paving at all.
 * Wet stone turns dark and smooth; in the puddles the grain disappears.
 */
export function soaked(dry: Skin, w: any, low: any, solid: any) {
  const { mix, float, smoothstep, Fn } = T;
  // high places dry first, the hollows stay dark the longest
  const wet = smoothstep(0, 0.28, WET.sub(smoothstep(0.34, 0.72, low).oneMinus().mul(0.7))).mul(smoothstep(0, 0.12, WET)).mul(solid).toVar();
  const pool = smoothstep(0, 0.06, low.sub(mix(float(0.95), float(0.6), WET))).mul(smoothstep(0.05, 0.3, WET)).mul(solid).toVar();
  const close = smoothstep(28, 8, T.positionWorld.distance(T.cameraPosition));
  return {
    color: Fn(() => { MIRROR.assign(mix(float(0.3), float(1), pool).mul(wet)); return dry.color.mul(mix(float(1), float(0.72), mix(WET, wet, solid))).mul(mix(float(1), mix(float(0.66), float(0.42), pool), wet)); })(),
    rough: mix(dry.rough, mix(float(0.4), float(0.05), pool), wet),
    slope: dry.slope.mul(wet.mul(0.55).oneMinus()).mul(pool.oneMinus()).add(rings(w).mul(pool.mul(close))),
    shine: mix(float(0.15), float(1), wet),
  };
}
/** Plain darkening for what soaks up water: kerbs, sand, walls. */
export const damp = (k: number) => T.mix(T.float(1), T.float(k), WET);

/** What stands around the puddles, mirrored in them: follows the reflected ray across the picture. Costs nothing while it is dry. */
export function reflections(color: any, depth: any, facing: any, camera: THREE.PerspectiveCamera, glints: (p: any, n: any, eye: any, mirror: any) => any) {
  const { Fn, If, Loop, Break, vec2, vec3, vec4, float, uniform, screenUV, interleavedGradientNoise, screenCoordinate, smoothstep, mix, min } = T;
  const P = uniform(camera.projectionMatrix), I = uniform(camera.projectionMatrixInverse), W = uniform(camera.matrixWorld);
  const place = (uv: any, d: any) => { const v = I.mul(vec4(uv.x.mul(2).sub(1), uv.y.oneMinus().mul(2).sub(1), d, 1)); return v.xyz.div(v.w); };
  return Fn(() => {
    const uv = screenUV, out = color.sample(uv).toVar();
    If(WET.greaterThan(0.02), () => {
      const g = facing.sample(uv).level(0).toVar();
      If(g.a.greaterThan(0.02), () => {
        const from = place(uv, depth.sample(uv).level(0).r).toVar(), eye = from.normalize().toVar(), n = g.xyz.normalize();
        const ray = eye.reflect(n).toVar(), fresnel = eye.dot(n).negate().clamp(0, 1).oneMinus().pow(5).mul(0.95).add(0.03);
        const start = from.z.negate().mul(0.004).add(0.05), t = start.mul(interleavedGradientNoise(screenCoordinate.xy).mul(0.35).add(1)).toVar(), last = float(0).toVar(), found = float(0).toVar(), hit = vec2(0).toVar();
        const see = (at: any) => { const c = P.mul(vec4(at, 1)), q = c.xy.div(c.w); return vec2(q.x.mul(0.5).add(0.5), q.y.mul(-0.5).add(0.5)); };
        Loop(30, () => {
          const at = from.add(ray.mul(t)).toVar(), s = see(at).toVar();
          If(at.z.greaterThan(-0.1).or(s.x.lessThan(0)).or(s.x.greaterThan(1)).or(s.y.lessThan(0)).or(s.y.greaterThan(1)), () => { Break(); });
          const behind = place(s, depth.sample(s).level(0).r).z.sub(at.z);
          If(behind.greaterThan(0).and(behind.lessThan(t.sub(last).mul(1.6).add(0.15))), () => { found.assign(1); hit.assign(s); Break(); });
          last.assign(t); t.mulAssign(1.24);
        });
        If(found.greaterThan(0.5), () => {
          // close in on the exact place
          const a = last.toVar(), b = t.toVar();
          for (let i = 0; i < 5; i++) {
            const m = a.add(b).mul(0.5).toVar(), at = from.add(ray.mul(m)).toVar(), s = see(at).toVar(), under = place(s, depth.sample(s).level(0).r).z.greaterThan(at.z);
            hit.assign(s); a.assign(under.select(a, m)); b.assign(under.select(m, b));
          }
          const rim = min(min(hit.x, hit.x.oneMinus()).mul(8), min(hit.y, hit.y.oneMinus()).mul(8)).clamp(0, 1);
          const seen = color.sample(hit).level(0).rgb.min(vec3(4));
          out.assign(vec4(mix(out.rgb, seen, fresnel.mul(g.a).mul(rim).mul(smoothstep(0.02, 0.3, WET))), out.a));
        });
        out.assign(vec4(out.rgb.add(glints(W.mul(vec4(from, 1)).xyz, W.mul(vec4(n, 0)).xyz.normalize(), W.mul(vec4(0, 0, 0, 1)).xyz, g.a).mul(g.a.add(0.25).min(1))), out.a));
      });
    });
    return out;
  })();
}

/** Drops nearer than this are not drawn: the inside of the car stays dry. */
export const SHELTER = T.uniform(0.5);
/** 1 while looking from the driver's seat: the glass clears and the cabin is lit a little. */
export const SEATED = T.uniform(0);
/** How far the falling drops lean, from the wind and from driving. */
export const LEAN = T.uniform(new THREE.Vector3(0.1, 0, 0.05));
/** Falling streaks around the camera and small splashes on the ground. */
export function rainfall(ground: { road(p: any): any }, kerb: number, lamps: (p: any) => any) {
  const { hash, instanceIndex, positionGeometry: g, cameraPosition: cam, vec2, vec3, float, mod, floor, fract, time, smoothstep, sin, varying, abs, mix } = T;
  const seed = (k: number) => hash(instanceIndex.add(k));
  const make = (count: number, position: any, opacity: any, still: boolean) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    m.positionNode = position; m.colorNode = vec3(0.86, 0.92, 0.98); m.opacityNode = opacity;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m) as THREE.Mesh & { count: number };
    mesh.count = count; mesh.frustumCulled = false; mesh.userData.ground = true; mesh.userData.still = still; mesh.renderOrder = 3;
    return mesh;
  };
  const SIZE = vec3(26, 15, 26), dir = vec3(LEAN.x, -1, LEAN.z).normalize(), speed = seed(3).mul(2).add(8.5);
  const home = vec3(seed(11), seed(50021), seed(90001)).mul(SIZE).add(dir.mul(time.mul(speed)));
  const at = mod(home.sub(cam), SIZE).sub(SIZE.mul(0.5)).add(cam), to = at.sub(cam), far = to.length();
  const right = dir.cross(to.div(far.max(0.01))).normalize(), wide = far.mul(0.0011).max(0.0032);
  const alpha = varying(smoothstep(13, 6, far).mul(smoothstep(SHELTER, SHELTER.add(0.7), to.xz.length())).mul(T.step(seed(777), FALL)).mul(0.3));
  const streaks = make(9000, at.add(right.mul(g.x.mul(wide))).add(dir.mul(g.y.mul(0.42))), alpha.mul(varying(lamps(at)).mul(2.2).add(1)).mul(abs(T.uv().y.sub(0.5)).mul(2).oneMinus()), true);

  const WIDE = 24, clock = time.mul(2.6).add(seed(5).mul(31)), t = fract(clock), turn = instanceIndex.add(floor(clock).toUint().mod(211).mul(4001));
  const spot = mod(vec2(hash(turn), hash(turn.add(900001))).mul(WIDE).sub(cam.xz), WIDE).sub(WIDE / 2).add(cam.xz), away = spot.sub(cam.xz), l = away.length().max(0.01), side = vec2(away.y, away.x.negate()).div(l);
  const y = mix(float(0), float(-kerb), smoothstep(0.45, 0.55, ground.road(spot))), w = t.mul(0.04).add(0.018), h = sin(t.mul(3.14159)).mul(0.03).add(0.004);
  const crown = make(2600, vec3(spot.x.add(side.x.mul(g.x.mul(w))), y.add(g.y.add(0.5).mul(h)).add(0.006), spot.y.add(side.y.mul(g.x.mul(w)))),
    varying(smoothstep(12, 5, l).mul(smoothstep(SHELTER, SHELTER.add(0.7), l)).mul(t.oneMinus()).mul(T.step(seed(778), FALL)).mul(0.42)).mul(smoothstep(0.5, 0.05, T.uv().sub(0.5).length())), false);
  return [streaks, crown];
}

/** The wipers of the car that is being driven, in its own coordinates: roots of the two blades (x), their height, length and the slope of the screen. */
export const WIPER = { on: T.uniform(0), car: T.uniform(new THREE.Vector2()), roots: T.uniform(new THREE.Vector2()), low: T.uniform(1), reach: T.uniform(0.6), rise: T.uniform(0.5), phase: T.uniform(0) };
export const SWEEP = 1.5;
/** Drops on windows: x how much of the pixel a drop covers, y its light. They come and go; the wipers clear their part of the windscreen. */
export const glassDrops = () => T.Fn(() => {
  const { vec2, float, floor, fract, hash, smoothstep, step, abs, mix, time, positionGeometry: p, normalGeometry: n, If, atan, acos } = T, out = vec2(0).toVar();
  If(GLASS.greaterThan(0.05), () => {
    const side = step(0.6, abs(n.x)), uv = mix(vec2(p.x, p.y.mul(1.7)), vec2(p.z, p.y), side), fresh = float(1).toVar();
    If(WIPER.on.greaterThan(0.5).and(side.lessThan(0.5)).and(p.z.greaterThan(0)).and(T.positionWorld.xz.distance(WIPER.car).lessThan(2.6)), () => {
      for (const root of [WIPER.roots.x, WIPER.roots.y]) {
        const q = vec2(p.x.sub(root), p.y.sub(WIPER.low).div(WIPER.rise)), r = q.length(), a = atan(q.y, q.x.negate());
        If(r.lessThan(WIPER.reach).and(r.greaterThan(0.06)).and(a.greaterThan(0)).and(a.lessThan(SWEEP)), () => {
          const pass = acos(float(1).sub(a.mul(2 / SWEEP)).clamp(-1, 1)).div(Math.PI * 2);
          fresh.assign(fresh.min(fract(WIPER.phase.sub(pass)).min(fract(WIPER.phase.add(pass))).mul(0.6)));
        });
      }
    });
    for (const [size, rate, k, slide] of [[0.011, 0.5, 0, 0], [0.024, 0.3, 51001, 1]] as const) {
      const q = uv.div(size), lane = hash(floor(q.x).add(9000).toUint().add(k)), run = slide ? time.mul(lane.mul(lane).mul(2.2)).mul(side) : float(0);
      const f = vec2(q.x, q.y.add(run)), c = floor(f), h = hash(cellSeed(c, k)), g = hash(cellSeed(c, k + 13)), e = hash(cellSeed(c, k + 29));
      const life = fract(time.mul(rate).mul(h.mul(0.6).add(0.4)).add(g.mul(7))), R = e.mul(0.26).add(0.14).mul(smoothstep(0, 0.12, life)).mul(smoothstep(1, 0.75, life)).max(0.001);
      const o = fract(f).sub(0.5).sub(vec2(g, e).sub(0.5).mul(0.4)), m = smoothstep(1, 0.7, o.length().div(R)).mul(step(h, GLASS.mul(0.7))).mul(step(e.mul(0.98), fresh));
      out.assign(mix(out, vec2(1, smoothstep(0.35, -0.9, o.y.div(R))), m));
    }
    out.x.mulAssign(smoothstep(11, 4, T.positionWorld.distance(T.cameraPosition)).mul(step(0.4, T.vertexColor().g).mul(0.8).oneMinus())); // lamps stay clear
  });
  return out;
})();

interface Parts { sun: THREE.DirectionalLight; haze: THREE.HemisphereLight; scene: THREE.Scene; renderer: { toneMappingExposure: number }; fog: { away: any; sun: any; amount: any }; skylight: { up: any; down: any; sheen: any }; bounce: any; edge: any; meshes: THREE.Object3D[]; sky(): void; cloudy(k: number): void }
/** Turns the light, the haze and the sky from a clear day to rain and back. */
export class Weather {
  /** Where things are going: 1 rain, 0 clear. */
  goal = 0;
  private sky = 0; private shown = 0;
  private apply: (k: number) => void;

  constructor(private p: Parts) {
    const { sun, haze, scene, renderer, fog, skylight } = p, set: ((k: number) => void)[] = [];
    const num = (get: () => number, put: (v: number) => void, rain: number) => { const a = get(); set.push((k) => put(a + (rain - a) * k)); };
    const tint = (c: THREE.Color, r: number, g: number, b: number) => { const a = c.clone(), z = new THREE.Color(r, g, b); set.push((k) => c.lerpColors(a, z, k)); };
    num(() => sun.intensity, (v) => (sun.intensity = v), 0.55); tint(sun.color, 0.8, 0.9, 1);
    num(() => haze.intensity, (v) => (haze.intensity = v), 0.85); tint(haze.color, 0.78, 0.86, 0.95); tint(haze.groundColor, 0.2, 0.2, 0.19);
    num(() => scene.environmentIntensity, (v) => (scene.environmentIntensity = v), 0.75);
    num(() => renderer.toneMappingExposure, (v) => (renderer.toneMappingExposure = v), 0.64);
    num(() => fog.amount.value, (v) => (fog.amount.value = v), 0.0034); tint(fog.away.value, 0.72, 0.77, 0.82); tint(fog.sun.value, 0.76, 0.8, 0.84);
    num(() => p.bounce.value, (v) => (p.bounce.value = v), 0.25); num(() => p.edge.value, (v) => (p.edge.value = v), 0.02);
    tint(skylight.up.value, 0.5, 0.58, 0.63); tint(skylight.down.value, 0.27, 0.34, 0.31); tint(skylight.sheen.value, 0.006, 0.007, 0.008);
    this.apply = (k) => { set.forEach((f) => f(k)); p.cloudy(k); };
    p.meshes.forEach((m) => (m.visible = false));
  }
  get raining() { return this.goal > 0; }
  set(rain: boolean, now = false) {
    this.goal = rain ? 1 : 0;
    if (now) { this.sky = FALL.value = WET.value = GLASS.value = this.goal; MIST.value = 0; this.show(true); }
  }
  /** Clouds draw in within seconds, the ground takes longer to get wet and longer still to dry. */
  update(dt: number) {
    const go = (v: number, to: number, up: number, down: number) => (v < to ? Math.min(to, v + dt / up) : Math.max(to, v - dt / down)), g = this.goal;
    this.sky = go(this.sky, g, 5, 7);
    FALL.value = go(FALL.value, this.sky > 0.55 ? g : 0, 5, 3);
    WET.value = go(WET.value, FALL.value > 0.2 ? 1 : 0, 14, 210); GLASS.value = go(GLASS.value, FALL.value > 0.2 ? 1 : 0, 10, 28);
    MIST.value = go(MIST.value, WET.value * (1 - this.sky), 12, 12);
    this.show(false);
  }
  private show(whole: boolean) {
    for (const m of this.p.meshes) m.visible = FALL.value > 0.01;
    if (this.sky === this.shown) return;
    const k = this.sky * this.sky * (3 - 2 * this.sky); OVERCAST.value = k; this.apply(k);
    // the map of the sky used for reflections is redrawn in steps
    if (whole || this.sky === this.goal || Math.floor(this.sky * 8) !== Math.floor(this.shown * 8)) this.p.sky();
    this.shown = this.sky;
  }
}
