// All sounds are synthesised, so there is nothing to download.
import type { Car } from './cars';

export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode; private cabin!: BiquadFilterNode;
  private crank: OscillatorNode[] = []; private engine!: GainNode; private tone!: BiquadFilterNode;
  private roll!: GainNode; private rollTone!: BiquadFilterNode; private wind!: GainNode; private skid!: GainNode; private horn!: GainNode; private rain!: GainNode; private drum!: GainNode;
  private noise!: AudioBuffer;
  private hall?: AudioNode; private motor!: GainNode; private motorTone!: BiquadFilterNode; private hum: OscillatorNode[] = []; private walked = 0; private foot = 0;
  muted = localStorage.getItem('muted') === '1';

  /** Browsers allow sound only after a click, so this runs from the start button. */
  start() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const c = (this.ctx = new AudioContext());
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 1;
    this.cabin = this.filter('lowpass', 18000, 0.5);
    const limit = c.createDynamicsCompressor();
    this.cabin.connect(this.out).connect(limit).connect(c.destination);

    // a four-cylinder engine fires twice per turn, so even harmonics of the crank dominate
    const re = new Float32Array(15), im = new Float32Array([0, 0.16, 1, 0.12, 0.62, 0.1, 0.4, 0.07, 0.24, 0.05, 0.15, 0.03, 0.1, 0.02, 0.06]);
    const wave = c.createPeriodicWave(re, im);
    this.engine = this.gain(0); this.tone = this.filter('lowpass', 400, 0.8);
    this.tone.connect(this.engine).connect(this.cabin);
    for (const detune of [-5, 6]) {
      const o = c.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = 13; o.detune.value = detune;
      o.connect(this.tone); o.start(); this.crank.push(o);
    }
    this.roll = this.gain(0); this.rollTone = this.filter('lowpass', 300, 0.4); this.loop().connect(this.rollTone).connect(this.roll).connect(this.cabin);
    this.wind = this.gain(0); this.loop().connect(this.filter('bandpass', 700, 0.5)).connect(this.wind).connect(this.cabin);
    this.skid = this.gain(0); this.loop().connect(this.filter('bandpass', 950, 5)).connect(this.skid).connect(this.cabin);
    // rain: a soft hiss all around, and a dull patter on the roof heard inside the car
    this.rain = this.gain(0); this.loop().connect(this.filter('highpass', 900, 0.3)).connect(this.filter('lowpass', 6500, 0.3)).connect(this.rain).connect(this.cabin);
    this.drum = this.gain(0); this.loop().connect(this.filter('bandpass', 420, 0.6)).connect(this.drum).connect(this.cabin);
    this.horn = this.gain(0); const hf = this.filter('lowpass', 2600, 0.6); hf.connect(this.horn).connect(this.cabin);
    for (const f of [415, 498]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hf); o.start(); }
    // the stairwell: bare walls answer for more than a second
    const n = Math.floor(c.sampleRate * 1.5), ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let low = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; low += ((Math.random() * 2 - 1) - low) * (0.75 - 0.5 * Math.min(1, t)); q[i] = low * Math.exp(-t * 4.6) * (t < 0.012 ? 0.2 : 1); } }
    const echo = c.createConvolver(), wet = this.gain(0.75), hall = this.gain(1); echo.buffer = ir; hall.connect(this.cabin); hall.connect(echo).connect(wet).connect(this.cabin); this.hall = hall;
    // the winch of a lift: a low hum with the hiss of the ropes
    this.motor = this.gain(0); this.motorTone = this.filter('lowpass', 320, 0.7); this.motorTone.connect(this.motor).connect(hall);
    for (const f of [50, 100.6, 151]) { const o = c.createOscillator(), g = this.gain(f === 50 ? 0.5 : f < 110 ? 0.3 : 0.12); o.type = f === 50 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.connect(g).connect(this.motorTone); o.start(); this.hum.push(o); }
    this.loop().connect(this.gain(0.22)).connect(this.motorTone);
    document.addEventListener('visibilitychange', () => { void (document.hidden ? c.suspend() : c.resume()); });
  }
  private gain(v: number) { const g = this.ctx!.createGain(); g.gain.value = v; return g; }
  private filter(type: BiquadFilterType, f: number, q: number) { const b = this.ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  private loop() { const s = this.ctx!.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, Math.random()); return s; }

  toggle() {
    this.muted = !this.muted; localStorage.setItem('muted', this.muted ? '1' : '0');
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.03);
    return this.muted;
  }

  /** A short knock: suspension over a kerb, or metal when `hard`. */
  private knock(power: number, hard: boolean) {
    const c = this.ctx!, t = c.currentTime, v = Math.min(1, power);
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = this.filter(hard ? 'bandpass' : 'lowpass', hard ? 900 : 190, hard ? 0.7 : 0.9), g = this.gain(0);
    g.gain.setValueAtTime(v * (hard ? 0.5 : 0.75), t); g.gain.exponentialRampToValueAtTime(0.001, t + (hard ? 0.35 : 0.16));
    s.connect(f).connect(g).connect(this.cabin); s.start(t, Math.random()); s.stop(t + 0.4);
    const o = c.createOscillator(), og = this.gain(0);
    o.frequency.setValueAtTime(hard ? 130 : 78, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    og.gain.setValueAtTime(v * 0.45, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(og).connect(this.cabin); o.start(t); o.stop(t + 0.22);
  }

  /** Noise that swells and dies: wings beating, water against the wheel arches. */
  private burst(volume: number, type: BiquadFilterType, f: number, long: number, beat = 0) {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), g = this.gain(0);
    s.buffer = this.noise; s.connect(this.filter(type, f, 0.6)).connect(g).connect(this.cabin);
    if (beat) for (let i = 0; i < long * beat; i++) { const u = i / beat; g.gain.setValueAtTime(volume * (1 - u / long), t + u); g.gain.linearRampToValueAtTime(0, t + u + 0.6 / beat); }
    else { g.gain.linearRampToValueAtTime(volume, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + long); }
    s.start(t, Math.random()); s.stop(t + long + 0.1);
  }
  /** A short mew: a voice that rises and falls while the mouth opens and closes. */
  meow() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + 0.05, L = 0.62, o = c.createOscillator(), g = this.gain(0), a = this.filter('bandpass', 900, 2.2), b = this.filter('bandpass', 2300, 3.5), k = this.gain(0.5);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.17); o.frequency.linearRampToValueAtTime(690, t + 0.36); o.frequency.linearRampToValueAtTime(430, t + L);
    a.frequency.setValueAtTime(700, t); a.frequency.linearRampToValueAtTime(1500, t + 0.2); a.frequency.linearRampToValueAtTime(750, t + L);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.17, t + 0.09); g.gain.linearRampToValueAtTime(0.13, t + 0.34); g.gain.linearRampToValueAtTime(0, t + L);
    o.connect(a).connect(g); o.connect(b).connect(k).connect(g); g.connect(this.cabin); o.start(t); o.stop(t + L + 0.05);
  }
  /** Purring: soft low noise beating 25 times a second, stronger on the way out than on the way in. */
  purr() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), beat = this.gain(0.5), g = this.gain(0), o = c.createOscillator(), d = this.gain(0.5);
    s.buffer = this.noise; s.loop = true; o.frequency.value = 25; o.connect(d).connect(beat.gain); s.connect(this.filter('lowpass', 260, 1.2)).connect(beat).connect(g).connect(this.cabin);
    for (let i = 0; i < 4; i++) { const u = t + i * 1.4; g.gain.setTargetAtTime(0.55, u, 0.12); g.gain.setTargetAtTime(0.3, u + 0.75, 0.1); } g.gain.setTargetAtTime(0, t + 5.4, 0.18);
    s.start(t); o.start(t); s.stop(t + 6.3); o.stop(t + 6.3);
  }
  /** One stroke of filtered noise in the stairwell. */
  private tap(volume: number, type: BiquadFilterType, f: number, long: number, after = 0, q = 0.8) {
    const c = this.ctx!, t = c.currentTime + after, s = c.createBufferSource(), g = this.gain(0); s.buffer = this.noise; s.connect(this.filter(type, f, q)).connect(g).connect(this.hall!);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + Math.min(0.02, long * 0.1)); g.gain.exponentialRampToValueAtTime(0.0008, t + long); s.start(t, Math.random()); s.stop(t + long + 0.05);
  }
  private tone_(f: number, volume: number, long: number, after = 0) { const c = this.ctx!, t = c.currentTime + after, o = c.createOscillator(), g = this.gain(0); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + long); o.connect(g).connect(this.hall!); o.start(t); o.stop(t + long + 0.05); }
  /** What happens in the stairwell; `k` falls with the distance. */
  indoors(what: string, k: number) {
    if (!this.ctx || k < 0.02) return;
    if (what === 'open') { this.tone_(1950, 0.03 * k, 0.5); this.tap(0.25 * k, 'bandpass', 1500, 0.07, 0.02, 2); this.tap(0.05 * k, 'bandpass', 620, 0.8, 0.1, 9); }
    else if (what === 'slam') { this.tap(0.9 * k, 'lowpass', 210, 0.3); this.tap(0.4 * k, 'bandpass', 900, 0.16, 0.01, 1); this.tone_(74, 0.35 * k, 0.25); this.tap(0.2 * k, 'bandpass', 2400, 0.05, 0.09, 3); }
    else if (what === 'press') this.tap(0.14 * k, 'bandpass', 2600, 0.03, 0, 2);
    else if (what === 'doors') { this.tap(0.17 * k, 'bandpass', 480, 1.5, 0, 0.8); this.tap(0.2 * k, 'bandpass', 1300, 0.05, 0, 2); }
    else if (what === 'shut') { this.tap(0.35 * k, 'lowpass', 340, 0.14); this.tap(0.12 * k, 'bandpass', 1700, 0.05, 0.03, 2); }
    else if (what === 'start') this.tap(0.35 * k, 'lowpass', 160, 0.25);
    else if (what === 'arrive') { this.tap(0.25 * k, 'lowpass', 180, 0.25); this.tone_(784, 0.07 * k, 0.9, 0.1); this.tone_(659, 0.06 * k, 1.1, 0.42); }
  }
  /** Every frame: metres walked on the floor, and how fast and how near the lift is. */
  stairwell(walked: number, run: boolean, inCabin: boolean, speed: number, near: number) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    this.motor.gain.setTargetAtTime(speed > 0.02 ? near * (0.05 + speed * 0.09) : 0, t, 0.12); this.hum.forEach((o, i) => o.frequency.setTargetAtTime([50, 100.6, 151][i] * (0.55 + speed * 0.42), t, 0.1)); this.motorTone.frequency.setTargetAtTime(inCabin ? 260 : 420, t, 0.1);
    this.walked += walked; if (this.walked < (run ? 1.15 : 0.72)) return; this.walked = 0; this.foot++;
    const v = (run ? 0.42 : 0.24) * (0.85 + Math.random() * 0.3); this.tap(v, 'lowpass', (inCabin ? 170 : 300) + (this.foot % 2) * 40, 0.09); this.tap(v * 0.35, 'bandpass', 1700 + Math.random() * 700, 0.045, 0.012, 1.2); if (Math.random() < 0.3) this.tap(v * 0.12, 'highpass', 3500, 0.09, 0.03);
  }
  private splashed = 0; private sing = 4;
  wings(k: number) { if (this.ctx && k > 0.02) this.burst(0.3 * k, 'bandpass', 1500, 1.1, 13); }
  splash(k: number) { const t = this.ctx?.currentTime ?? 0; if (!this.ctx || k < 0.08 || t - this.splashed < 0.12) return; this.splashed = t; this.burst(Math.min(0.42, k * 0.42), 'lowpass', 1300 + k * 1500, 0.5); }
  /** Sparrows in the bushes, heard on foot in dry weather. */
  birdsong(dt: number, k: number) {
    if (!this.ctx || (this.sing -= dt) > 0) return;
    this.sing = 1.2 + Math.random() * 5;
    if (k < 0.05) return;
    const c = this.ctx, side = c.createStereoPanner(), n = 1 + Math.floor(Math.random() * 5), f = 3000 + Math.random() * 1500, v = (0.008 + Math.random() * 0.018) * k;
    side.pan.value = Math.random() * 1.6 - 0.8; side.connect(this.cabin);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + 0.05 + i * (0.13 + Math.random() * 0.06), o = c.createOscillator(), g = this.gain(0);
      o.frequency.setValueAtTime(f * 1.15, t); o.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.5), t + 0.07);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.015); g.gain.linearRampToValueAtTime(0, t + 0.085);
      o.connect(g).connect(side); o.start(t); o.stop(t + 0.1);
    }
  }

  update(car: Car | null, speed: number, grass: boolean, inside: boolean, horn: boolean, rain = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime, set = (p: AudioParam, v: number, k = 0.04) => p.setTargetAtTime(v, t, k), v = Math.abs(speed);
    const rpm = car ? car.rpm : 800, gas = car ? car.gas : 0;
    for (const o of this.crank) set(o.frequency, rpm / 60, 0.03);
    set(this.tone.frequency, 190 + rpm * 0.09 + gas * 650 + gas * rpm * 0.1);
    set(this.engine.gain, car ? 0.07 + gas * 0.11 + (rpm / 6000) * 0.07 : 0, car ? 0.06 : 0.15);
    set(this.rollTone.frequency, grass ? 220 : 260 + v * 22 + rain * 700);
    set(this.roll.gain, car ? Math.min(0.3, v * (grass ? 0.034 : 0.013 + rain * 0.006)) : 0);
    set(this.wind.gain, car ? Math.min(0.14, (v / 40) ** 2 * 0.2) : 0);
    set(this.skid.gain, car && !grass ? Math.min(0.5, car.skid * 0.5) : 0, 0.03);
    set(this.horn.gain, car && horn ? 0.11 : 0, 0.01);
    set(this.rain.gain, rain * (inside && car ? 0.05 : 0.055), 0.3); set(this.drum.gain, inside && car ? rain * 0.13 : 0, 0.1);
    set(this.cabin.frequency, inside && car ? 1700 : 18000);
    if (!car) return;
    if (car.jolt > 0.25) this.knock(car.jolt * 0.6, false);
    if (car.hit > 0.7) this.knock(car.hit / 7, true);
  }
}
