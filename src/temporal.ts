// A steady picture: every frame looks through slightly different points of the pixels, and the frames are gathered into one.
// Leaves, fences, wires and far windows stop shimmering, and the grain of shadows, sun shafts and reflections melts away.
import * as THREE from 'three/webgpu';
import { T } from './util';

const TURNS = 16;
const PHASE = T.uniform(0);
/** Dither that changes from frame to frame while frames are gathered, and stands still otherwise. */
export const grain = () => T.interleavedGradientNoise(T.screenCoordinate.xy.add(PHASE.mul(5.588238)));

const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
const SPOTS = Array.from({ length: TURNS }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
const state = {} as any, quad = new THREE.QuadMesh(new THREE.NodeMaterial());
const target = (w = 1, h = 1) => { const t = new THREE.RenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType }); t.texture.generateMipmaps = false; return t; };

/** What moves with the driver: its place now and one frame ago, and half its size. */
export interface Ride { frame: THREE.Matrix4; half: THREE.Vector3; id: unknown }

export class Steady extends (THREE.Node as any) {
  static get type() { return 'Steady'; }
  /** Average brightness of the picture, which the eye gets used to; one texel. */
  readonly level: any;
  private old = target(); private now = target(); private dim = target(); private lit = target();
  private oldMap = T.texture(this.old.texture); private dimMap = T.texture(this.dim.texture);
  private back = T.uniform(new THREE.Matrix4()); private here = T.uniform(new THREE.Matrix4());
  private rideBack = T.uniform(new THREE.Matrix4()); private toRide = T.uniform(new THREE.Matrix4()); private size = T.uniform(new THREE.Vector3());
  private start = T.uniform(1); private pace = T.uniform(1);
  private viewThen = new THREE.Matrix4(); private lensThen = new THREE.Matrix4(); private rideThen = new THREE.Matrix4(); private rideId: unknown = null;
  private lens = new THREE.Matrix4(); private shift = new THREE.Matrix4(); private spot = new THREE.Vector2();
  private turn = 0; private ride: Ride | null = null; private seen = 0; private restart = true;
  private resolve = new THREE.NodeMaterial(); private meter = new THREE.NodeMaterial(); private out: any;

  constructor(private picture: any, private depth: any, private camera: THREE.PerspectiveCamera, private busy: any) {
    super('vec4');
    (this as any).updateBeforeType = (THREE as any).NodeUpdateType.FRAME;
    this.out = T.passTexture(this, this.now.texture); this.level = T.passTexture(this, this.lit.texture);
  }
  getTextureNode() { return this.out; }
  /** Forget everything gathered: the view has jumped. */
  fresh() { this.restart = true; }
  /** Call right before the picture is drawn, and `end` right after. */
  begin(renderer: THREE.WebGPURenderer, ride: Ride | null) {
    const { camera } = this, { x, y } = renderer.getDrawingBufferSize(this.spot), [a, b] = SPOTS[(this.turn = (this.turn + 1) % TURNS)];
    this.lens.copy(camera.projectionMatrix); this.ride = ride; PHASE.value = this.turn;
    camera.projectionMatrix.premultiply(this.shift.makeTranslation((2 * a) / x, (2 * b) / y, 0));
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  end() { this.camera.projectionMatrix.copy(this.lens); this.camera.projectionMatrixInverse.copy(this.lens).invert(); }

  updateBefore({ renderer }: any) {
    const from = this.picture.renderTarget, { width: w, height: h } = from, { camera, ride } = this;
    const time = performance.now(), dt = Math.min(0.2, (time - this.seen) / 1000); this.seen = time;
    if (this.now.width !== w || this.now.height !== h) { this.now.setSize(w, h); this.old.setSize(w, h); this.restart = true; }
    // everything relative to the eye, so far corners of the map lose no precision
    const view = camera.matrixWorldInverse, world = camera.matrixWorld;
    if (this.restart) { this.viewThen.copy(view); this.lensThen.copy(this.lens); this.rideId = null; }
    this.here.value.copy(this.lens);
    this.back.value.copy(this.lensThen).multiply(this.viewThen).multiply(world);
    if (ride) {
      const out = this.toRide.value.copy(ride.frame).invert().multiply(world);
      this.rideBack.value.copy(this.lensThen).multiply(this.viewThen).multiply(ride.id === this.rideId ? this.rideThen : ride.frame).multiply(out);
      this.size.value.copy(ride.half); this.rideThen.copy(ride.frame);
    } else this.size.value.setScalar(-1);
    this.rideId = ride?.id ?? null;
    this.start.value = this.restart ? 1 : 0; this.pace.value = this.restart ? 1 : 1 - Math.exp(-dt * 1.4); this.restart = false;
    [this.old, this.now] = [this.now, this.old]; [this.dim, this.lit] = [this.lit, this.dim];
    this.oldMap.value = this.old.texture; this.out.value = this.now.texture; this.dimMap.value = this.dim.texture; this.level.value = this.lit.texture;

    (THREE.RendererUtils as any).resetRendererState(renderer, state);
    quad.material = this.resolve; renderer.setRenderTarget(this.now); quad.render(renderer);
    quad.material = this.meter; renderer.setRenderTarget(this.lit); quad.render(renderer);
    renderer.setRenderTarget(null);
    (THREE.RendererUtils as any).restoreRendererState(renderer, state);
    this.viewThen.copy(view); this.lensThen.copy(this.lens);
  }

  setup(builder: any) {
    this.picture.build(builder); this.depth.build(builder);
    const { Fn, If, vec2, vec3, vec4, float, ivec2, uv, uniform, max, min, mix, abs, smoothstep, floor } = T, unlens = uniform(this.camera.projectionMatrixInverse);
    const safe = (c: any) => c.rgb.max(0).min(400);
    // bright points count for less, otherwise a single glint outweighs everything around it
    const soft = (c: any) => c.div(max(c.r, max(c.g, c.b)).add(1)), hard = (c: any) => c.div(max(c.r, max(c.g, c.b)).oneMinus().max(0.002));
    const see = (m: any, p: any) => { const c = m.mul(vec4(p, 1)), q = c.xy.div(c.w); return vec3(q.x.mul(0.5).add(0.5), q.y.mul(-0.5).add(0.5), c.w); };
    // sharper than plain smoothing between texels, so the picture does not blur a little with every frame
    const crisp = (map: any, at: any, size: any) => {
      const p = at.mul(size).toVar(), c = floor(p.sub(0.5)).add(0.5).toVar(), f = p.sub(c).toVar(), g = f.mul(f), k = g.mul(f);
      const w0 = g.sub(k.add(f).mul(0.5)).toVar(), w3 = k.sub(g).mul(0.5).toVar(), w1 = k.mul(1.5).sub(g.mul(2.5)).add(1), w12 = vec2(1).sub(w0).sub(w3).toVar(), o = vec2(1).sub(w0).sub(w1).sub(w3).div(w12);
      const m = c.add(o).div(size).toVar(), a = c.sub(1).div(size).toVar(), z = c.add(2).div(size).toVar(), take = (x: any, y: any) => soft(safe(map.sample(vec2(x, y)).level(0)));
      const k0 = w12.x.mul(w0.y), k1 = w0.x.mul(w12.y), k2 = w12.x.mul(w12.y), k3 = w3.x.mul(w12.y), k4 = w12.x.mul(w3.y);
      return take(m.x, a.y).mul(k0).add(take(a.x, m.y).mul(k1)).add(take(m.x, m.y).mul(k2)).add(take(z.x, m.y).mul(k3)).add(take(m.x, z.y).mul(k4)).div(k0.add(k1).add(k2).add(k3).add(k4)).clamp(0, 0.998);
    };
    this.resolve.name = 'Steady';
    this.resolve.fragmentNode = Fn(() => {
      const size = vec2(this.picture.size()).toVar(), at = uv().toVar(), px = floor(at.mul(size)).toVar(), last = size.sub(1).toVar();
      const now = soft(safe(this.picture.load(ivec2(px)))).toVar(), sum = now.toVar(), sq = now.mul(now).toVar(), lo = now.toVar(), hi = now.toVar();
      // the nearest thing around decides the movement, so outlines move together with what they belong to
      const near = this.depth.load(ivec2(px)).r.toVar(), where = px.toVar();
      for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
        const q = px.add(vec2(x, y)).clamp(vec2(0), last).toVar(), c = soft(safe(this.picture.load(ivec2(q)))).toVar(), d = this.depth.load(ivec2(q)).r.toVar();
        sum.addAssign(c); sq.addAssign(c.mul(c)); lo.assign(min(lo, c)); hi.assign(max(hi, c));
        If(d.lessThan(near), () => { near.assign(d); where.assign(q); });
      }
      const g = where.add(0.5).div(size), v = unlens.mul(vec4(g.x.mul(2).sub(1), g.y.oneMinus().mul(2).sub(1), near, 1)), p = v.xyz.div(v.w).toVar();
      const inRide = this.toRide.mul(vec4(p, 1)).xyz.sub(vec3(0, this.size.y, 0)).abs().lessThanEqual(this.size).all();
      const then = inRide.select(see(this.rideBack, p), see(this.back, p)).toVar(), move = then.xy.sub(see(this.here, p).xy).toVar(), from = at.add(move).toVar();
      const kept = this.oldMap.sample(from).level(0).a, there = from.greaterThanEqual(0).all().and(from.lessThanEqual(1).all()).and(this.start.lessThan(0.5));
      const pace = move.mul(size).length().toVar(), mean = sum.div(9).toVar(), wide = sq.div(9).sub(mean.mul(mean)).max(0).sqrt().toVar();
      const out = now.toVar();
      If(there, () => {
        const past = crisp(this.oldMap, from, size).toVar(), room = wide.mul(mix(float(1.5), float(0.9), smoothstep(0, 12, pace)));
        const a = max(lo, mean.sub(room)), b = min(hi, mean.add(room)), mid = a.add(b).mul(0.5), half = b.sub(a).mul(0.5).add(1e-4);
        const off = past.sub(mid).toVar(), far = abs(off).div(half).toVar(), k = max(far.x, max(far.y, far.z)).max(1);
        past.assign(mid.add(off.div(k)));
        // whatever stood in front a moment ago leaves nothing behind
        const gone = smoothstep(0.08, 0.3, then.z.sub(kept).div(then.z.max(0.1)));
        const w = float(0.07).add(smoothstep(0, 40, pace).mul(0.1)).add(gone.mul(0.45)).add(this.busy).min(1);
        out.assign(mix(past, now, w));
      });
      return vec4(hard(out.clamp(0, 0.998)), p.z.negate().min(6e4));
    })();
    this.meter.name = 'Meter';
    this.meter.fragmentNode = Fn(() => {
      const sum = float(0).toVar(), all = float(0).toVar(), N = 14;
      T.Loop(N * N, ({ i }: any) => {
        // the middle of the picture matters most
        const q = vec2(float(i.mod(N)).add(0.5), float(i.div(N)).add(0.5)).div(N).toVar(), d = q.sub(0.5).length(), w = smoothstep(0.75, 0.1, d).add(0.15);
        const c = safe(this.picture.sample(q).level(0));
        sum.addAssign(T.log2(T.luminance(c).clamp(0.004, 6)).mul(w)); all.addAssign(w);
      });
      return vec4(mix(this.dimMap.load(ivec2(0)).r, sum.div(all), this.pace), 0, 0, 1);
    })();
    const ctx = T.context(builder.getSharedContext()); (this.resolve as any).contextNode = ctx; (this.meter as any).contextNode = ctx;
    return this.out;
  }
  dispose() { super.dispose(); for (const t of [this.old, this.now, this.dim, this.lit]) t.dispose(); this.resolve.dispose(); this.meter.dispose(); }
}
