// All sounds are synthesised, so there is nothing to download.
import type { Car } from './cars';

export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode; private cabin!: BiquadFilterNode;
  private crank: OscillatorNode[] = []; private engine!: GainNode; private tone!: BiquadFilterNode;
  private roll!: GainNode; private rollTone!: BiquadFilterNode; private wind!: GainNode; private skid!: GainNode; private horn!: GainNode; private rain!: GainNode; private drum!: GainNode;
  private noise!: AudioBuffer;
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
