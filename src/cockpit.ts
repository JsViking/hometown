// What moves around the driver: instrument needles, the steering wheel, lamps, and mirrors that show the road behind.
import * as THREE from 'three/webgpu';
import { T, box, merge, paint } from './util';
import { BLACK, MIRRORS, SEAT } from './carkit';
import { LAYER } from './view';
import type { Shape } from './carbody';

/** Lamps of the car being driven: where it stands (x, z, sine and cosine of its turn), then how bright they are. */
export const LAMPS = { car: T.uniform(new THREE.Vector4(1e6, 0, 0, 1)), head: T.uniform(0), brake: T.uniform(0), reverse: T.uniform(0) };
/** Glow of the lamps, told apart by the colour and the place of the painted parts of a model. */
export function lampGlow() {
  const { positionGeometry: p, positionWorld: w, vec3, step, abs, vertexColor } = T, c = vertexColor().rgb, d = w.xz.sub(LAMPS.car.xy);
  const mine = step(abs(d.x.mul(LAMPS.car.w).sub(d.y.mul(LAMPS.car.z))), 1.04).mul(step(abs(d.x.mul(LAMPS.car.z).add(d.y.mul(LAMPS.car.w))), 2.7));
  const back = step(p.z, -1.2).mul(step(0.6, p.y)), high = step(1.25, p.y).mul(step(abs(p.x), 0.5)), red = step(0.3, c.r).mul(step(c.g, 0.02)).mul(back);
  const clear = step(0.68, c.r).mul(step(0.1, c.r.sub(c.g))).mul(step(0.4, c.g)).mul(back), bulb = step(1.2, p.z).mul(step(0.59, p.y)).max(step(0.05, p.z).mul(step(1.58, p.y))).mul(step(0.38, abs(p.x))).mul(step(0.7, c.r)).mul(step(c.r, c.b));
  return vec3(2.2, 0.01, 0.01).mul(red).mul(LAMPS.brake.add(LAMPS.head.mul(0.3).mul(high.oneMinus()))).add(vec3(3, 3, 2.8).mul(clear).mul(LAMPS.reverse)).add(vec3(6.5, 6.2, 5.4).mul(bulb).mul(LAMPS.head)).mul(mine);
}

/** The wheel around its own middle, facing the driver. */
export function steeringWheel() {
  const g: THREE.BufferGeometry[] = [paint(new THREE.TorusGeometry(0.187, 0.0145, 10, 44), BLACK), paint(new THREE.CylinderGeometry(0.06, 0.068, 0.045, 24).rotateX(Math.PI / 2).translate(0, -0.005, 0), 0x1b1c1f), paint(new THREE.CylinderGeometry(0.017, 0.017, 0.006, 18).rotateX(Math.PI / 2).translate(0, -0.005, -0.025), 0xa4a9ad)];
  g.push(box(0.27, 0.034, 0.018, 0, 0.002, 0.004, 0x1b1c1f), box(0.036, 0.15, 0.018, 0, -0.105, 0.004, 0x1b1c1f));
  return merge(g);
}
const COLUMN = new THREE.Matrix4(), TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.42), TURN = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1), AT = new THREE.Vector3();
/** Where the wheel of a car sits and how far it is turned; about 14 to 1 to the road wheels. */
export function column(sh: Shape, steer: number, frame: THREE.Matrix4) {
  const seat = SEAT.get(sh)!;
  return COLUMN.compose(AT.set(0.36, seat.y - 0.24, seat.foot - 0.66), TURN.setFromAxisAngle(Z, -steer * 14).premultiply(TILT), ONE).premultiply(frame);
}

interface Look { ink: string; dim: string; ring: string; needle: number; top: number; revs: number; red: number; speedLeft: boolean; screen: string }
const PLAIN: Look = { ink: '#eeeeea', dim: '#9b9c9a', ring: '#5d6265', needle: 0xff4a1c, top: 200, revs: 7, red: 6, speedLeft: false, screen: '#d8dfd2' };
const LOOKS: Record<string, Partial<Look>> = {
  'Nissan X-Trail': { ring: '#a9afb3', top: 220, revs: 8, red: 6.5, needle: 0xff5a14, screen: '#ff9a3c' },
  'BMW': { ring: '#26282a', top: 240, revs: 7, red: 6.2, needle: 0xff3d10, speedLeft: true, screen: '#ff8a2a' },
  'УАЗ': { ink: '#e4e6d8', ring: '#1b1c1d', top: 140, revs: 6, red: 4.5, needle: 0xe8e4d8 },
  'Kia Carnival': { ring: '#8b9196', top: 220, revs: 7, red: 6.5, needle: 0xffffff, screen: '#cfe4ff' },
  'Volkswagen Passat': { ink: '#8fc0ff', dim: '#4d78b8', ring: '#8b9196', top: 260, revs: 7, red: 6.2, needle: 0xff2414, screen: '#ff4030' },
};
/** Size of the instrument panel in metres, and of its picture. */
const W = 0.31, H = 0.125, PX = 1024, PY = 413, DIAL = 0.081, FROM = (225 * Math.PI) / 180, SWEEP = (270 * Math.PI) / 180;

export interface Readings { kmh: number; rpm: number; gear: number; lights: boolean; handbrake: boolean }

/** Instruments and mirrors of whichever car is being driven, shown from the driver's seat only. */
export class Cockpit {
  /** Looks back from the car; starts behind it, so the car itself is not in the picture. */
  readonly rear = new THREE.PerspectiveCamera(33, 3, 2.6, 900);
  readonly target = new THREE.RenderTarget(768, 256, { type: THREE.HalfFloatType, samples: 4 });
  private face: THREE.InstancedMesh; private needles: THREE.InstancedMesh; private glass: THREE.InstancedMesh;
  private canvas = document.createElement('canvas'); private picture: THREE.CanvasTexture;
  private look = PLAIN; private shape: Shape | null = null; private drawn = '';
  private back = T.uniform(new THREE.Matrix4()); private frame = T.uniform(new THREE.Matrix4());
  private m = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    this.canvas.width = PX; this.canvas.height = PY;
    this.picture = new THREE.CanvasTexture(this.canvas);
    this.picture.colorSpace = THREE.SRGBColorSpace; this.picture.anisotropy = 8;
    this.target.texture.name = 'output'; this.target.depthTexture = new THREE.DepthTexture(768, 256);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.InstancedMesh(g, m, 1);
      o.frustumCulled = false; o.visible = false; o.layers.set(LAYER.detail); scene.add(o); return o;
    };
    const dials = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }); dials.colorNode = T.texture(this.picture).rgb.mul(1.35);
    const hands = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }); hands.colorNode = T.uniform(new THREE.Color()); this.tint = hands.colorNode;
    // the reflected line of sight is looked up in the picture of the road behind; `facing` is the mirror's normal in the car
    const mirrors = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }), n = this.frame.mul(T.vec4(T.attribute('facing', 'vec3'), 0)).xyz;
    const ray = T.positionWorld.sub(T.cameraPosition).normalize().reflect(T.varying(n).normalize()), c = this.back.mul(T.vec4(ray, 0)), at = c.xy.div(c.w.max(0.01));
    mirrors.colorNode = T.texture(this.target.texture, T.vec2(at.x.mul(0.5).add(0.5), at.y.mul(-0.5).add(0.5)).clamp(0.002, 0.998)).rgb.mul(T.vec3(0.86, 0.9, 0.92));
    const quad = (k: number, facing: boolean) => { const g = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ...(facing ? [['facing', 3] as const] : [])] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(k * 6 * size), size)); return g; };
    this.face = mesh(quad(1, false), dials); this.needles = mesh(quad(2, false), hands); this.glass = mesh(quad(3, true), mirrors);
  }
  private tint: any;

  get on() { return this.face.visible; }
  /** The car has changed: fits everything to it again. */
  refit(sh: Shape) { if (this.shape === sh) { this.shape = null; if (this.on) this.show(sh); } }
  /** Fits everything to a car, or hides it. */
  show(sh: Shape | null) {
    const seat = sh && SEAT.get(sh);
    this.face.visible = this.needles.visible = this.glass.visible = !!seat;
    if (!sh || !seat || sh === this.shape) return;
    this.shape = sh; this.drawn = '';
    this.look = { ...PLAIN, ...Object.entries(LOOKS).find(([name]) => sh.name?.startsWith(name))?.[1] };
    this.tint.value.setHex(this.look.needle).multiplyScalar(1.7);
    const p = this.face.geometry.attributes.position as THREE.BufferAttribute, uv = this.face.geometry.attributes.uv as THREE.BufferAttribute;
    [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => { p.setXYZ(i, ...this.spot((a * W) / 2, (b * H) / 2, 0)); uv.setXY(i, a / 2 + 0.5, b / 2 + 0.5); });
    p.needsUpdate = uv.needsUpdate = true;
    // each mirror is set so that its middle shows the driver what lies straight behind; the outer ones are bent a little for a wider view
    const g = this.glass.geometry, pos = g.attributes.position as THREE.BufferAttribute, facing = g.attributes.facing as THREE.BufferAttribute, eye = new THREE.Vector3(0.36, seat.y, seat.eye ?? seat.foot - 0.92), n = new THREE.Vector3(), q = new THREE.Vector3();
    const list = [{ x: 0, y: seat.mirror[0], z: seat.mirror[1] - 0.0165, w: 0.224, h: 0.058, out: 0, bend: 0.25, skew: 0 }, ...(MIRRORS.get(sh) ?? []).map((k) => ({ ...k, out: Math.sign(k.x) * 0.16, bend: 0.85 }))];
    let i = 0;
    for (const k of list.slice(0, 3)) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      n.set(k.out, -0.045, -1).normalize().add(q.set(k.x, k.y, k.z).sub(eye).negate().normalize()).normalize();
      pos.setXYZ(i, k.x + (a * k.w) / 2, k.y + (b * k.h) / 2, k.z + ((k.skew ?? 0) * a * k.w) / 2);
      facing.setXYZ(i++, n.x + a * k.w * 0.5 * k.bend, n.y + b * k.h * 0.5 * k.bend, n.z);
    }
    pos.needsUpdate = facing.needsUpdate = true;
  }
  /** A point of the instrument panel in the car: right and up as the driver sees it, and towards the driver. */
  private spot(right: number, up: number, near: number): [number, number, number] {
    const seat = SEAT.get(this.shape!)!;
    return [0.36 - right, seat.y - 0.195 + up * 0.9 + near * 0.436, seat.foot - 0.52 + up * 0.436 - near * 0.9];
  }
  update(r: Readings) {
    if (!this.on) return;
    const { top, revs, speedLeft } = this.look, p = this.needles.geometry.attributes.position as THREE.BufferAttribute;
    let i = 0;
    for (const [share, x] of [[r.kmh / top, speedLeft ? -DIAL : DIAL], [r.rpm / 1000 / revs, speedLeft ? DIAL : -DIAL]]) {
      const a = FROM - SWEEP * Math.min(1.02, Math.max(0, share)), c = Math.cos(a), s = Math.sin(a);
      for (const [l, e] of [[-0.012, -1], [0.047, -0.35], [0.047, 0.35], [-0.012, -1], [0.047, 0.35], [-0.012, 1]]) p.setXYZ(i++, ...this.spot(x + c * l - s * e * 0.0016, s * l + c * e * 0.0016, 0.004));
    }
    p.needsUpdate = true;
    const now = new Date(), time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, key = [r.gear, r.lights, r.handbrake, time].join();
    if (key !== this.drawn) { this.drawn = key; this.draw(r, time); }
  }
  /** Moves everything with the car and turns the rear camera after it. */
  place(frame: THREE.Matrix4, x: number, y: number, z: number, yaw: number, half: number) {
    if (!this.on) return;
    for (const o of [this.face, this.needles, this.glass]) { o.setMatrixAt(0, frame); o.instanceMatrix.needsUpdate = true; }
    this.frame.value.copy(frame);
    const c = this.rear;
    c.position.set(x, y + 1.3, z); c.near = half + 0.25; c.up.set(0, 1, 0);
    c.lookAt(x - Math.sin(yaw), y + 1.3 - 0.06, z - Math.cos(yaw)); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.back.value.multiplyMatrices(c.projectionMatrix, this.m.extractRotation(c.matrixWorldInverse));
  }
  private draw(r: Readings, time: string) {
    const g = this.canvas.getContext('2d')!, l = this.look, k = PX / W, cy = PY / 2;
    g.fillStyle = '#08090a'; g.fillRect(0, 0, PX, PY); g.textAlign = 'center'; g.textBaseline = 'middle';
    const dial = (x: number, max: number, big: number, small: number, label: (v: number) => string, unit: string, red = Infinity) => {
      const cx = PX / 2 + x * k, R = 0.056 * k, at = (v: number) => FROM - (SWEEP * v) / max;
      const line = (v: number, r0: number, r1: number, w: number, c: string) => { const a = at(v); g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0 * R, cy - Math.sin(a) * r0 * R); g.lineTo(cx + Math.cos(a) * r1 * R, cy - Math.sin(a) * r1 * R); g.stroke(); };
      g.fillStyle = '#0e0f11'; g.beginPath(); g.arc(cx, cy, R * 1.04, 0, 7); g.fill(); g.strokeStyle = l.ring; g.lineWidth = 7; g.stroke();
      if (red < max) { g.strokeStyle = '#d3201a'; g.lineWidth = 12; g.beginPath(); g.arc(cx, cy, R * 0.94, -at(red), -at(max)); g.stroke(); }
      for (let v = 0; v <= max + 1e-6; v += small) line(v, 0.9, 0.98, 3, v >= red ? '#ff5a4a' : l.dim);
      for (let v = 0; v <= max + 1e-6; v += big) { const a = at(v); line(v, 0.85, 0.98, 6, v >= red ? '#ff5a4a' : l.ink); g.fillStyle = l.ink; g.font = '600 25px system-ui'; g.fillText(label(v), cx + Math.cos(a) * R * 0.68, cy - Math.sin(a) * R * 0.68); }
      g.fillStyle = l.dim; g.font = '500 20px system-ui'; g.fillText(unit, cx, cy + R * 0.42);
      g.fillStyle = '#1c1d1f'; g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.fill();
    };
    dial(l.speedLeft ? -DIAL : DIAL, l.top, 20, 10, (v) => (v % 40 && l.top > 200 ? '' : String(v)), 'км/ч');
    dial(l.speedLeft ? DIAL : -DIAL, l.revs, 1, 0.5, String, '×1000', l.red);
    // between the dials: gear, clock and warning lamps
    g.fillStyle = l.screen; g.font = '700 64px system-ui'; g.fillText(r.gear < 0 ? 'R' : 'D', PX / 2, cy - 30); g.font = '600 30px system-ui'; g.fillText(time, PX / 2, cy + 45);
    g.font = '700 26px system-ui'; g.fillStyle = r.lights ? '#3fdc5a' : '#16201a'; g.fillText('≡D', PX / 2 - 32, cy + 125); g.fillStyle = r.handbrake ? '#ff3528' : '#241615'; g.fillText('(P)', PX / 2 + 32, cy + 125);
    this.picture.needsUpdate = true;
  }
}
