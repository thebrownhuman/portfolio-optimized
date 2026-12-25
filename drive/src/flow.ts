// Which way the water runs: from the foot of the fall through the pond, down the brook, around
// its stones and into the culvert. Worked out like real flow that does not swirl: water neither
// piles up nor gets lost, so it hurries where the bed is narrow and idles in the wide pond.
import { BROOK, FALLS, STONES, freshWater } from "./layout";

/** North-west corner, cells and size of a cell in metres */
export const FLOW = { x: -36, z: -27, w: 136, h: 64, cell: 0.25 };
/** Where the falling water hits the pond */
export const FOOT = { x: FALLS.x, z: FALLS.z + 1.5 };
/** Cubic metres a second per metre of depth. The brook, about 1.5 m wide, then runs at about 1 m/s */
const RATE = 1.5;
const ROUNDS = 900;

export function flowCell(x: number, z: number) {
  return Math.floor((z - FLOW.z) / FLOW.cell) * FLOW.w + Math.floor((x - FLOW.x) / FLOW.cell);
}

/** Four numbers per cell, row by row from the north-west: speed east, speed south, water level, distance to land or stone */
export function solveFlow() {
  const { x: x0, z: z0, w, h, cell } = FLOW;
  const out = new Float32Array(w * h * 4);
  const wet = new Uint8Array(w * h);
  const push = new Float32Array(w * h);
  const [endX, endZ] = BROOK[BROOK.length - 1];
  const from: number[] = [];
  const to: number[] = [];
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      const [x, z] = [x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell];
      let [d, level] = freshWater(x, z);
      for (const [sx, sz, r] of STONES) d = Math.max(d, r - Math.hypot(x - sx, z - sz));
      out[k * 4 + 2] = level;
      out[k * 4 + 3] = d;
      if (d > 0 || !i || !j || i === w - 1 || j === h - 1) continue;
      wet[k] = 1;
      if (Math.hypot(x - FOOT.x, (z - FOOT.z) * 2) < FALLS.half) from.push(k);
      if (Math.hypot(x - endX, z - endZ) < 0.55) to.push(k);
    }
  }
  for (const k of from) push[k] = RATE / (from.length * cell);
  for (const k of to) push[k] = -RATE / (to.length * cell);

  // Height of the pressure hill the water runs down, by over-relaxation
  const hill = new Float64Array(w * h);
  const around = [-1, 1, -w, w];
  for (let n = 0; n < ROUNDS; n++) {
    for (let k = w; k < w * (h - 1); k++) {
      if (!wet[k]) continue;
      let sum = push[k];
      let sides = 0;
      for (const a of around) if (wet[k + a]) { sum += hill[k + a]; sides++; }
      if (sides) hill[k] += 1.93 * (sum / sides - hill[k]);
    }
  }
  const drop = (k: number, a: number) => (wet[k + a] ? hill[k] - hill[k + a] : 0);
  for (let k = w; k < w * (h - 1); k++) {
    if (!wet[k]) continue;
    out[k * 4] = (drop(k, 1) - drop(k, -1)) / 2;
    out[k * 4 + 1] = (drop(k, w) - drop(k, -w)) / 2;
  }

  // Reading between two cells must not slow the water at the bank, so land takes over the speed next to it
  for (let ring = 0; ring < 2; ring++) {
    const known = wet.slice();
    for (let k = w; k < w * (h - 1); k++) {
      if (known[k]) continue;
      const near = around.filter((a) => known[k + a]);
      if (!near.length) continue;
      for (const c of [0, 1]) out[k * 4 + c] = near.reduce((sum, a) => sum + out[(k + a) * 4 + c], 0) / near.length;
      wet[k] = 1;
    }
  }
  return out;
}
