// Lap timer for the ring road. Works in either direction; every checkpoint must be passed
// in order, so cutting through the middle does not count.
export class LapTimer {
  running = false;
  time = 0;
  best: number | null;
  private next = 0;
  private direction: 0 | 1 | -1 = 0;
  private passed = 0;

  constructor(private points: [number, number][], private radius: number, best: number | null = null) {
    this.best = best;
  }

  /** Returns the lap time in seconds when a lap is finished, otherwise null */
  update(x: number, z: number, dt: number): number | null {
    if (this.running) this.time += dt;
    const n = this.points.length;
    const at = this.points.findIndex(([px, pz]) => Math.hypot(x - px, z - pz) < this.radius);
    if (at < 0) return null;

    if (!this.running) {
      if (at === 0) this.start();
      return null;
    }
    if (this.passed === 0) {
      // First checkpoint after the line decides the direction
      if (at === 0) return null;
      if (at !== 1 && at !== n - 1) return this.cancel();
      this.direction = at === 1 ? 1 : -1;
      this.passed = 1;
      this.next = (at + this.direction + n) % n;
      return null;
    }
    if (at !== this.next) return null;
    this.passed++;
    this.next = (at + this.direction + n) % n;
    if (at !== 0) return null;

    const lap = this.time;
    if (this.best === null || lap < this.best) this.best = lap;
    this.start();
    return lap;
  }

  cancel(): null {
    this.running = false;
    this.time = 0;
    this.passed = 0;
    this.direction = 0;
    return null;
  }

  private start() {
    this.cancel();
    this.running = true;
  }
}
