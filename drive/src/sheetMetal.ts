// Bends a triangle soup where it is hit. Works on plain arrays, so it can be tested in Node.

type Vec3 = [number, number, number];

/** Metal is never pushed further than this from where it was made, in metres */
export const MAX_DENT = 0.3;
/** Faces meeting at a sharper angle than this keep their edge */
const CREASE = Math.cos(0.7);

/** Cheap repeatable crumple pattern, about -1 to 1 */
const crumple = (x: number, y: number, z: number) => Math.sin(x * 13.1 + y * 7.7) * Math.sin(y * 11.3 - z * 9.1) * Math.sin(z * 14.7 + x * 5.3) * 1.6;

export class SheetMetal {
  /** Per corner: 0 = fresh paint, 1 = scraped to the metal */
  readonly wear: Float32Array;
  private made: { position: Float32Array; normal: Float32Array };
  /** Corners in the same group share one normal */
  private group: Uint32Array;
  private sums: Float32Array;

  constructor(private position: Float32Array, private normal: Float32Array) {
    this.wear = new Float32Array(position.length / 3);
    this.made = { position: position.slice(), normal: normal.slice() };
    this.group = new Uint32Array(this.wear.length);

    const spots = new Map<string, number[]>();
    const firsts: number[] = [];
    for (let i = 0; i < this.wear.length; i++) {
      const [x, y, z] = [i * 3, i * 3 + 1, i * 3 + 2];
      const key = `${Math.round(position[x] * 2000)},${Math.round(position[y] * 2000)},${Math.round(position[z] * 2000)}`;
      const near = spots.get(key) ?? [];
      if (!near.length) spots.set(key, near);
      let g = near.find((k) => {
        const f = firsts[k] * 3;
        return normal[f] * normal[x] + normal[f + 1] * normal[y] + normal[f + 2] * normal[z] > CREASE;
      });
      if (g === undefined) {
        g = firsts.length;
        firsts.push(i);
        near.push(g);
      }
      this.group[i] = g;
    }
    this.sums = new Float32Array(firsts.length * 3);
  }

  /** Push the metal around `point` along `push` (any length). Depth and radius in metres */
  dent(point: Vec3, push: Vec3, depth: number, radius: number) {
    const { position: p, made } = this;
    const length = Math.hypot(...push) || 1;
    const [dx, dy, dz] = push.map((v) => v / length);
    for (let i = 0; i < p.length; i += 3) {
      const d2 = (p[i] - point[0]) ** 2 + (p[i + 1] - point[1]) ** 2 + (p[i + 2] - point[2]) ** 2;
      const near = 1 - d2 / (radius * radius);
      if (near <= 0) continue;
      const [ox, oy, oz] = [made.position[i], made.position[i + 1], made.position[i + 2]];
      const fold = crumple(ox, oy, oz);
      const k = depth * near * near * (0.8 + 0.35 * fold);
      let mx = p[i] + dx * k - ox + near * depth * fold * 0.16;
      let my = p[i + 1] + dy * k - oy - near * depth * fold * 0.2;
      let mz = p[i + 2] + dz * k - oz + near * depth * fold * 0.12;
      const far = Math.hypot(mx, my, mz);
      if (far > MAX_DENT) {
        const s = MAX_DENT / far;
        [mx, my, mz] = [mx * s, my * s, mz * s];
      }
      p[i] = ox + mx;
      p[i + 1] = oy + my;
      p[i + 2] = oz + mz;
      this.wear[i / 3] = Math.min(1, this.wear[i / 3] + near * near * (0.15 + depth * 5));
    }
    this.shade();
  }

  repair() {
    this.position.set(this.made.position);
    this.normal.set(this.made.normal);
    this.wear.fill(0);
  }

  /** Normals from the bent faces, smoothed inside each group */
  private shade() {
    const { position: p, normal: n, group, sums, made } = this;
    sums.fill(0);
    // Runs over every corner of the car while the crash is on screen: no lists, no calls
    for (let i = 0; i < p.length; i += 9) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const ax = p[i + 3] - x, ay = p[i + 4] - y, az = p[i + 5] - z;
      const bx = p[i + 6] - x, by = p[i + 7] - y, bz = p[i + 8] - z;
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (let k = i / 3; k < i / 3 + 3; k++) {
        const g = group[k] * 3;
        sums[g] += cx;
        sums[g + 1] += cy;
        sums[g + 2] += cz;
      }
    }
    for (let i = 0; i < group.length; i++) {
      const g = group[i] * 3, k = i * 3;
      const moved = p[k] !== made.position[k] || p[k + 1] !== made.position[k + 1] || p[k + 2] !== made.position[k + 2];
      if (!moved) continue;
      const length = Math.sqrt(sums[g] ** 2 + sums[g + 1] ** 2 + sums[g + 2] ** 2);
      if (length < 1e-9) continue;
      n[k] = sums[g] / length;
      n[k + 1] = sums[g + 1] / length;
      n[k + 2] = sums[g + 2] / length;
    }
  }
}
