// Every sound is synthesised: no audio files to download
import type { Sound } from "./props";

export class Sounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private engine: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; rumble: GainNode; tyres: GainNode } | null = null;
  private lastHit = 0;
  muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  /** Browsers only allow sound after a click or key press */
  start() {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext());
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.6;
    const limiter = ctx.createDynamicsCompressor();
    this.out.connect(limiter).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const osc = (type: OscillatorType) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.start();
      return o;
    };
    const a = osc("sawtooth");
    const b = osc("square");
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const half = ctx.createGain();
    half.gain.value = 0.5;
    a.connect(filter);
    b.connect(half).connect(filter);
    filter.connect(gain).connect(this.out);

    const loop = (frequency: number, type: BiquadFilterType) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.out);
      src.start();
      return g;
    };
    this.engine = { a, b, filter, gain, rumble: loop(160, "lowpass"), tyres: loop(1700, "bandpass") };
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.05);
  }

  /** Quiet while the tab is hidden */
  pause(hidden: boolean) {
    if (hidden) this.ctx?.suspend();
    else this.ctx?.resume();
  }

  drive(speed: number, throttle: number, sliding: boolean, grounded: boolean) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const e = this.engine;
    const v = Math.abs(speed);
    // Four short gears: the pitch climbs, drops, climbs
    const gear = Math.min(3, Math.floor(v / 5.5));
    const rev = 0.25 + ((v - gear * 5.5) / 5.5) * 0.6 + Math.abs(throttle) * 0.18;
    const f = 38 + rev * 58 + gear * 7;
    e.a.frequency.setTargetAtTime(f, t, 0.06);
    e.b.frequency.setTargetAtTime(f / 2, t, 0.06);
    e.filter.frequency.setTargetAtTime(190 + rev * 420 + Math.abs(throttle) * 260, t, 0.08);
    e.gain.gain.setTargetAtTime(0.09 + Math.abs(throttle) * 0.08, t, 0.1);
    e.rumble.gain.setTargetAtTime(grounded ? Math.min(0.3, v * 0.016) : 0, t, 0.08);
    e.tyres.gain.setTargetAtTime(sliding && grounded ? 0.09 : 0, t, 0.05);
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  private burst(frequency: number, q: number, length: number, volume: number, type: BiquadFilterType = "bandpass") {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + length);
  }

  /** strength 0 to 1 */
  hit(sound: Sound, strength: number) {
    const now = performance.now();
    if (!this.ctx || now - this.lastHit < 35) return;
    this.lastHit = now;
    const v = 0.12 + strength * 0.5;
    const k = 0.85 + Math.random() * 0.3;
    if (sound === "wood") {
      this.burst(420 * k, 3, 0.16, v);
      this.tone("triangle", 190 * k, 90, 0.14, v * 0.8);
    } else if (sound === "brick") this.burst(1100 * k, 1.6, 0.1, v * 0.8);
    else if (sound === "pin") {
      this.tone("triangle", 880 * k, 520, 0.12, v * 0.6);
      this.burst(1500 * k, 4, 0.08, v * 0.7);
    } else if (sound === "plastic") {
      this.tone("sine", 260 * k, 120, 0.13, v * 0.8);
      this.burst(700 * k, 2, 0.07, v * 0.5);
    } else {
      this.tone("sine", 110 * k, 45, 0.25, v);
      this.burst(220, 1, 0.14, v * 0.7, "lowpass");
    }
  }

  horn() {
    for (const f of [392, 494]) {
      this.tone("square", f, f * 0.995, 0.16, 0.09);
      this.tone("square", f, f * 0.995, 0.34, 0.09, 0.2);
    }
  }

  coffee(n: number) {
    [0, 4, 7, 12].forEach((s, i) => this.tone("triangle", 440 * 2 ** ((s + n) / 12), 440 * 2 ** ((s + n) / 12), 0.25, 0.2, i * 0.07));
  }

  win() {
    [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => this.tone("triangle", 523 * 2 ** (s / 12), 523 * 2 ** (s / 12), 0.3, 0.22, i * 0.1));
  }

  splash() {
    this.burst(900, 0.6, 0.8, 0.7);
    this.burst(300, 0.6, 0.5, 0.6, "lowpass");
  }

  tick() {
    this.tone("sine", 660, 880, 0.09, 0.1);
  }
}
