// Repeatable randomness: a seeded generator and value noise. No three.js here, so the
// terrain can be tested in Node.

/** Repeatable random numbers, so the island looks the same on every visit */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise between 0 and 1 on a lattice that repeats every `period` cells (a power of two, at most 256) */
export class Noise {
  private order = new Uint8Array(256);
  private values = new Float32Array(256);

  constructor(seed: number) {
    const r = seeded(seed);
    for (let i = 0; i < 256; i++) {
      this.order[i] = i;
      this.values[i] = r();
    }
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
  }

  private hash(i: number, j: number, mask: number) {
    return this.order[(this.order[i & mask] + (j & mask)) & 255];
  }

  value(x: number, y: number, period = 256) {
    const m = period - 1;
    const i = Math.floor(x);
    const j = Math.floor(y);
    let u = x - i;
    let v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const at = this.values;
    const a = at[this.hash(i, j, m)];
    const b = at[this.hash(i + 1, j, m)];
    const c = at[this.hash(i, j + 1, m)];
    const d = at[this.hash(i + 1, j + 1, m)];
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  }

  /** Several layers of value noise, each finer and weaker than the last */
  fbm(x: number, y: number, octaves: number, period = 256) {
    let sum = 0;
    let total = 0;
    let weight = 1;
    for (let o = 0; o < octaves; o++) {
      sum += this.value(x, y, Math.min(256, period)) * weight;
      total += weight;
      weight *= 0.5;
      x *= 2;
      y *= 2;
      period *= 2;
    }
    return sum / total;
  }

  /** Distance to the closest of one random point per cell */
  cell(x: number, y: number, period = 256) {
    const m = period - 1;
    const i = Math.floor(x);
    const j = Math.floor(y);
    let best = 9;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const h = this.hash(i + di, j + dj, m);
        const px = i + di + this.values[h] - x;
        const py = j + dj + this.values[(h * 7 + 13) & 255] - y;
        best = Math.min(best, px * px + py * py);
      }
    }
    return Math.min(1, Math.sqrt(best));
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export { smooth as smoothstep };

/** Pixels of a square picture that tiles: soft clouds, finer clouds, cells, grain */
export function noisePixels(size: number) {
  const n = new Noise(7);
  const channels = [0, 1, 2, 3].map(() => new Float32Array(size * size));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const [u, v] = [x / size, y / size];
      channels[0][i] = n.fbm(u * 8, v * 8, 5, 8);
      channels[1][i] = n.fbm(u * 32 + 0.5, v * 32 + 0.5, 3, 32);
      channels[2][i] = n.cell(u * 16, v * 16, 16);
      channels[3][i] = n.value(u * 128, v * 128, 128);
    }
  }
  const out = new Uint8Array(size * size * 4);
  channels.forEach((channel, c) => {
    // Use the full range, so shader thresholds mean something
    let low = Infinity;
    let high = -Infinity;
    for (const v of channel) {
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    for (let i = 0; i < channel.length; i++) out[i * 4 + c] = ((channel[i] - low) / (high - low)) * 255;
  });
  return out;
}
