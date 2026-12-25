// Every sound is synthesised: no audio files to download
import type { Sound } from "./props";

export class Sounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private engine: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; rumble: GainNode; tyres: GainNode; scrape: GainNode; rain: GainNode; gale: GainNode; waves: GainNode; hiss: GainNode; fall: GainNode; purl: GainNode } | null = null;
  private crickets: GainNode[] = [];
  /** Seconds until the next bird sings */
  private song = 2;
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
    this.engine = { a, b, filter, gain, rumble: loop(160, "lowpass"), tyres: loop(1700, "bandpass"), scrape: loop(3400, "bandpass"), rain: loop(1900, "highpass"), gale: loop(520, "bandpass"), waves: loop(420, "lowpass"), hiss: loop(2600, "bandpass"), fall: loop(900, "lowpass"), purl: loop(2100, "bandpass") };

    // Two crickets: a high tone that is chopped into chirps, and the chirps into groups
    this.crickets = [[4350, 17, 0.8, -0.6], [4720, 15, 0.57, 0.55]].map(([pitch, rate, group, side]) => {
      const voice = osc("sine");
      voice.frequency.value = pitch;
      const level = ctx.createGain();
      level.gain.value = 0;
      let last: AudioNode = voice;
      for (const [type, f] of [["sine", rate], ["square", group]] as const) {
        const chop = ctx.createGain();
        chop.gain.value = 0.5;
        const beat = osc(type);
        beat.frequency.value = f;
        const depth = ctx.createGain();
        depth.gain.value = 0.5;
        beat.connect(depth).connect(chop.gain);
        last.connect(chop);
        last = chop;
      }
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      last.connect(level).connect(pan).connect(this.out);
      return level;
    });
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.05);
  }

  rain(level: number) {
    if (this.ctx) this.engine?.rain.gain.setTargetAtTime(level * 0.055, this.ctx.currentTime, 0.4);
  }

  /** The island itself. All levels 0 to 1: how close the sea and the camp fire are, how dark and wet it is */
  around(sea: number, fire: number, night: number, wet: number, dt: number) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    // Waves roll in every seven seconds or so
    const swell = 0.45 + 0.35 * Math.sin(t * 0.9) + 0.2 * Math.sin(t * 0.53 + 2);
    this.engine.waves.gain.setTargetAtTime(sea * swell * 0.4, t, 0.5);
    this.engine.hiss.gain.setTargetAtTime(sea * swell * swell * 0.035, t, 0.4);
    const dry = 1 - wet;
    for (const c of this.crickets) c.gain.setTargetAtTime(night * dry * (1 - sea * 0.6) * 0.011, t, 0.8);
    if (Math.random() < dt * 11 * fire) this.burst(1400 + Math.random() * 3600, 4, 0.02 + Math.random() * 0.04, fire * fire * (0.15 + Math.random() * 0.35));
    this.song -= dt;
    if (this.song > 0) return;
    this.song = 1.6 + Math.random() * 4.5;
    if (night < 0.35 && wet < 0.3) this.bird(0.022 * (1 - sea * 0.7));
  }

  private bird(volume: number) {
    const pan = this.ctx!.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.out);
    const high = 2600 + Math.random() * 1500;
    const kind = Math.floor(Math.random() * 3);
    // A trill, a two-note call, or a phrase that falls
    if (kind === 0) for (let i = 0, n = 5 + Math.random() * 6; i < n; i++) this.tone("sine", high, high * 1.18, 0.055, volume, i * 0.075, pan);
    else if (kind === 1) for (const again of [0, 0.62]) {
      this.tone("sine", high * 1.1, high * 1.04, 0.16, volume, again, pan);
      this.tone("sine", high * 0.84, high * 0.8, 0.24, volume, again + 0.2, pan);
    } else for (let i = 0; i < 4; i++) this.tone("sine", high * (1.25 - i * 0.12), high * (1.02 - i * 0.12), 0.13 + i * 0.02, volume * (1 - i * 0.15), i * 0.17, pan);
  }

  /** Little bells: the snow globe was shaken */
  bells() {
    [1568, 2093, 1760, 2637, 2349, 3136].forEach((f, i) => {
      this.tone("sine", f, f, 0.9, 0.05, i * 0.11);
      this.tone("sine", f * 2.76, f * 2.76, 0.3, 0.012, i * 0.11);
    });
  }

  /** Oil and air rushing through the springs. power 0 to 1 */
  hop(power: number) {
    this.burst(900 + power * 500, 0.8, 0.22 + power * 0.12, 0.1 + power * 0.1, "highpass");
    this.tone("triangle", 70, 190 + power * 90, 0.2, 0.22 + power * 0.14);
  }

  /** The scanner at work: the knocking that everybody who lay in one knows */
  knock(n: number) {
    const f = [92, 92, 110, 92][n % 4];
    this.tone("square", f, f * 0.94, 0.075, 0.07);
    this.burst(f * 6, 3, 0.06, 0.16, "bandpass");
  }

  /** Two notes: up when all is well, down when it is not */
  result(well: boolean) {
    (well ? [784, 1175] : [523, 392]).forEach((f, i) => this.tone("sine", f, f, 0.32, 0.13, i * 0.17));
  }

  /** Two clicks of a camera */
  shutter() {
    this.burst(3200, 2, 0.05, 0.3);
    this.burst(2100, 2, 0.07, 0.26, "bandpass", 0.09);
  }

  /** Roar of the waterfall and babble of the brook, 0 to 1: how close they are */
  fresh(fall: number, brook: number) {
    if (!this.engine) return;
    const t = this.ctx!.currentTime;
    this.engine.fall.gain.setTargetAtTime(fall * fall * 0.2, t, 0.3);
    this.engine.purl.gain.setTargetAtTime((fall * fall * 0.03 + brook * brook * 0.022) * (0.75 + 0.25 * Math.sin(t * 5.3) * Math.sin(t * 3.1)), t, 0.12);
  }

  /** Howl of the whirlwind, 0 to 1 */
  gale(level: number) {
    if (this.ctx) this.engine?.gale.gain.setTargetAtTime(level * level * 0.5, this.ctx.currentTime, 0.25);
  }

  /** Quiet while the tab is hidden */
  pause(hidden: boolean) {
    if (hidden) this.ctx?.suspend();
    else this.ctx?.resume();
  }

  /** skid: how hard the tyres scrub, 0 to 1 */
  drive(speed: number, throttle: number, skid: number, grounded: boolean) {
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
    e.tyres.gain.setTargetAtTime(skid && 0.05 + skid * 0.1, t, 0.05);
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0, into: AudioNode = this.out) {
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
    o.connect(g).connect(into);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  private burst(frequency: number, q: number, length: number, volume: number, type: BiquadFilterType = "bandpass", delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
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
    } else if (sound === "metal") {
      for (const f of [740, 1630, 2890]) this.tone("triangle", f * k, f * k * 0.98, 0.22, v * 0.22);
      this.burst(2400 * k, 1.5, 0.07, v * 0.7);
    } else {
      this.tone("sine", 110 * k, 45, 0.25, v);
      this.burst(220, 1, 0.14, v * 0.7, "lowpass");
    }
  }

  /** Car against something solid: thump, crumpling panels, ringing metal. strength 0 to 1 */
  crash(strength: number, glass: boolean) {
    const v = 0.25 + strength * 0.65;
    this.tone("sine", 120, 32, 0.38, v);
    this.burst(260, 0.7, 0.24, v, "lowpass");
    const folds = 3 + Math.round(strength * 7);
    for (let i = 0; i < folds; i++) {
      const late = (i / folds) ** 1.4 * (0.1 + strength * 0.22);
      this.burst(900 + Math.random() * 2300, 1.4 + Math.random() * 3, 0.05 + Math.random() * 0.09, v * (0.75 - late * 1.5), "bandpass", late);
    }
    // Struck sheet metal: partials that do not form a chord
    const base = 210 + Math.random() * 90;
    [1, 2.76, 5.4, 8.93].forEach((r, i) => this.tone("triangle", base * r, base * r * 0.985, 0.5 / (i + 1), v * 0.17));
    if (glass) for (let i = 0; i < 16; i++) {
      const f = 2600 + Math.random() * 5200;
      this.tone("sine", f, f * 0.99, 0.05 + Math.random() * 0.12, 0.07 * Math.random() + 0.02, 0.03 + Math.random() ** 2 * 0.7);
    }
  }

  /** near: 1 right here, 0 far away */
  boom(near: number) {
    const v = 0.25 + near * 0.75;
    this.tone("sine", 95, 22, 1.1, v);
    this.burst(180, 0.5, 1.2, v, "lowpass");
    this.burst(900, 0.6, 0.3, v * 0.7);
    for (let i = 0; i < 9; i++) this.burst(500 + Math.random() * 1500, 2, 0.06, v * 0.25, "bandpass", 0.25 + Math.random() * 0.8);
  }

  /** near: 1 right here, 0 far away. The sound comes after the light, by `delay` seconds */
  thunder(near: number, delay: number) {
    const v = 0.2 + near * 0.6;
    if (near > 0.4) {
      this.burst(2600, 0.6, 0.12, v * 0.8, "highpass", delay);
      this.burst(1100, 0.7, 0.35, v * 0.8, "bandpass", delay + 0.03);
      this.tone("sine", 130, 26, 0.9, v, delay);
    }
    for (let i = 0; i < 6; i++) this.burst(70 + Math.random() * 130, 0.7, 1.1 + Math.random() * 1.5, v * (1 - i * 0.12), "lowpass", delay + i * (0.18 + Math.random() * 0.3));
  }

  /** Bodywork dragging along something, 0 to 1 */
  scrape(level: number) {
    if (this.ctx) this.engine?.scrape.gain.setTargetAtTime(level * 0.16, this.ctx.currentTime, 0.04);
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

  /** Two short barks. near: 0 = too far away to hear, 1 = next to the car */
  bark(near: number) {
    if (near <= 0) return;
    const k = 0.94 + Math.random() * 0.12;
    for (const late of [0, 0.28]) {
      this.tone("sawtooth", 520 * k, 210 * k, 0.11, 0.1 * near, late);
      this.tone("triangle", 390 * k, 170 * k, 0.13, 0.2 * near, late);
      this.burst(900 * k, 1.2, 0.09, 0.22 * near, "bandpass", late);
    }
  }

  /** A flock takes off */
  flutter(near: number) {
    if (near <= 0) return;
    for (let i = 0; i < 16; i++) this.burst(1500 + Math.random() * 1400, 0.9, 0.055, 0.13 * near * (1 - i / 18), "bandpass", i * 0.05 + Math.random() * 0.03);
  }

  /** Rubber stamp on paper */
  stamp(near: number) {
    if (near <= 0) return;
    this.tone("sine", 150, 70, 0.1, 0.2 * near);
    this.burst(700, 1.4, 0.06, 0.16 * near);
  }

  /** Start lights: a short one for each lamp, a long one to go */
  beep(go: boolean) {
    const f = go ? 1047 : 523;
    this.tone("square", f, f, go ? 0.6 : 0.16, 0.05);
    this.tone("sine", f, f, go ? 0.6 : 0.16, 0.12);
  }

  /** Through the ring of fire */
  whoosh() {
    this.burst(420, 0.6, 0.7, 0.6, "lowpass");
    this.burst(1300, 0.7, 0.45, 0.3);
  }
}
