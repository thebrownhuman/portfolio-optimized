// What the ground is made of at every spot, as a grid of numbers the shaders read:
// grass density, distance to the road, distance to the stone paths, distance to fresh water.
// And a second grid with the shape of the land: how far the sea is, the dirt tracks, the river's flow.
import { BARE, coast, DUNES, FLOOR, freshWater, groundHeight, inlandWater, outerCoast, pathDistance, places, roadDistance, roundRectDistance, trailDistance } from "./layout";
import { halves, Noise, noisePixels, smoothstep, turbulencePixels } from "./noise";

/** Half size of the area covered by the grid and by the tyre tracks */
export const AREA = { hx: 108, hz: 102 };
/** Cells of the grid */
export const FIELD = { w: 576, h: 544 };
/** Side of the noise picture */
export const NOISE = 256;
/** Side of the picture with turbulence, cracks and pebbles */
export const TURBULENCE = 512;

const noise = new Noise(11);

/** 0 = bare earth, 1 = thick grass */
export function grassDensity(x: number, z: number, d0 = coast(x, z), trail = trailDistance(x, z)) {
  const inland = -d0;
  if (inland < 5) return 0;
  const patches = noise.fbm(x / 17 + 40, z / 17 + 40, 4);
  let d = smoothstep(0.33, 0.49, patches);
  if (!d) return 0;
  const ragged = (noise.value(x / 1.7, z / 1.7) - 0.5) * 1.6;
  d *= smoothstep(6, 13, inland + ragged * 2);
  d *= smoothstep(0.5, 1.9, roadDistance(x, z) + ragged * 0.6);
  d *= smoothstep(0.0, 0.8, pathDistance(x, z) + ragged * 0.3);
  // Between the two ruts of a dirt track some of it is left
  d *= Math.max(smoothstep(1.5, 2.6, trail + ragged * 0.4), 0.62 * smoothstep(0.5, 0.2, trail + ragged * 0.12));
  if (!d) return 0;
  for (const [bx, bz, hx, hz] of BARE) d *= smoothstep(0, 1.6, roundRectDistance(x - bx, z - bz, { hx, hz, r: Math.min(hx, hz) * 0.6 }) + ragged * 0.4);
  for (const p of places) d *= smoothstep(2.6, 4, Math.hypot(x - p.x, z - p.z) + ragged * 0.3);
  d *= smoothstep(0, 0.5, freshWater(x, z)[0] + ragged * 0.2);
  for (const [dx, dz, r] of DUNES) d *= smoothstep(r * 0.55, r * 1.1, Math.hypot(x - dx, z - dz) + ragged);
  return d;
}

/** Corners of the ground net are this far apart, in metres */
export const CELL = 0.5;
/** Corners of the ground net, from west to east and from north to south */
export const GRID = { w: Math.round((2 * FLOOR.hx) / CELL) + 1, h: Math.round((2 * FLOOR.hz) / CELL) + 1 };

/** Four numbers for each corner of the net: distance to the water's edge, distance to the middle of a dirt track,
 *  and which way a river runs there (nothing at sea) */
export function buildShore() {
  const { w, h } = GRID;
  const out = new Float32Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k += 4) {
      const [x, z] = [i * CELL - FLOOR.hx, j * CELL - FLOOR.hz];
      const [inland, fx, fz] = inlandWater(x, z);
      const river = inland > -20 ? smoothstep(3, -5, outerCoast(x, z)) : 0;
      out[k] = coast(x, z, inland);
      out[k + 1] = trailDistance(x, z);
      out[k + 2] = fx * river;
      out[k + 3] = fz * river;
    }
  }
  return out;
}
type Shore = ReturnType<typeof buildShore>;

/** Two of those numbers at any spot, blended between the corners */
function shoreAt(shore: Shore, x: number, z: number) {
  const { w, h } = GRID;
  const [u, v] = [(x + FLOOR.hx) / CELL, (z + FLOOR.hz) / CELL];
  const [i, j] = [Math.min(w - 2, Math.floor(u)), Math.min(h - 2, Math.floor(v))];
  const [s, t] = [u - i, v - j];
  const k = (j * w + i) * 4;
  const mix = (o: number) => (shore[k + o] * (1 - s) + shore[k + 4 + o] * s) * (1 - t) + (shore[k + w * 4 + o] * (1 - s) + shore[k + w * 4 + 4 + o] * s) * t;
  return [mix(0), mix(1)];
}

/** Four numbers per cell, row by row from the north-west corner */
export function buildField(width: number, height: number, shore = buildShore()) {
  const out = new Float32Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = ((i + 0.5) / width) * 2 * AREA.hx - AREA.hx;
      const z = ((j + 0.5) / height) * 2 * AREA.hz - AREA.hz;
      const k = (j * width + i) * 4;
      const [d, trail] = shoreAt(shore, x, z);
      out[k] = grassDensity(x, z, d, trail);
      // The asphalt ends where a bridge begins
      out[k + 1] = Math.min(20, Math.max(roadDistance(x, z), (d + 1.7) * 0.7));
      out[k + 2] = Math.min(20, pathDistance(x, z));
      out[k + 3] = Math.min(20, freshWater(x, z)[0]);
    }
  }
  return out;
}

/** The surface as triangles: a net with square holes, each cut from its south-west to its north-east corner */
export function buildShape(shore = buildShore()) {
  const { w, h } = GRID;
  const position = new Float32Array(w * h * 3);
  const normal = new Float32Array(position.length);
  const index = new Uint32Array((w - 1) * (h - 1) * 6);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k += 3) {
      const [x, z] = [i * CELL - FLOOR.hx, j * CELL - FLOOR.hz];
      position[k] = x;
      // In steps the half-size numbers of the shaders can hold, so both draw the very same ground
      position[k + 1] = Math.round(groundHeight(x, z, shore[(j * w + i) * 4]) * 512) / 512;
      position[k + 2] = z;
    }
  }
  const height = (i: number, j: number) => position[(Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))) * 3 + 1];
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k += 3) {
      const [sx, sz] = [height(i - 1, j) - height(i + 1, j), height(i, j - 1) - height(i, j + 1)];
      const length = Math.sqrt(sx * sx + 4 * CELL * CELL + sz * sz);
      normal[k] = sx / length;
      normal[k + 1] = (2 * CELL) / length;
      normal[k + 2] = sz / length;
    }
  }
  for (let j = 0, k = 0; j + 1 < h; j++) {
    for (let i = 0; i + 1 < w; i++, k += 6) {
      const a = j * w + i;
      const b = a + w;
      index[k] = a;
      index[k + 1] = index[k + 3] = b;
      index[k + 2] = index[k + 5] = a + 1;
      index[k + 4] = b + 1;
    }
  }
  return { position, normal, index };
}

type Shape = ReturnType<typeof buildShape>;

/** Squares of the net that count as one piece for the physics, and how many of them there are */
const STEP = 4;
const TILES = { w: (GRID.w - 1) / STEP, h: (GRID.h - 1) / STEP };

/** Lowest and highest corner of a square of the net, `size` cells wide */
function span(position: Float32Array, i: number, j: number, size: number) {
  let [low, high] = [Infinity, -Infinity];
  for (let b = 0; b <= size; b++) for (let a = 0; a <= size; a++) {
    const y = position[((j + b) * GRID.w + i + a) * 3 + 1];
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return [low, high];
}

/** The flat land cut into rectangles, the largest first: [x, z, half width x, half depth z]. Hills lie on top of them */
export function flatParts({ position }: Shape) {
  const { w, h } = TILES;
  const free = new Uint8Array(w * h);
  let left = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) left += free[j * w + i] = +(span(position, i * STEP, j * STEP, STEP)[0] >= 0);
  const parts: [number, number, number, number][] = [];
  const up = new Uint16Array(w + 1);
  while (left > 0) {
    // Largest rectangle under the skyline of every row
    let [best, x, z, wide, deep] = [0, 0, 0, 0, 0];
    up.fill(0);
    for (let j = 0; j < h; j++) {
      const open: [from: number, high: number][] = [];
      for (let i = 0; i <= w; i++) {
        up[i] = i < w && free[j * w + i] ? up[i] + 1 : 0;
        let from = i;
        while (open.length && open[open.length - 1][1] >= up[i]) {
          const [start, high] = open.pop()!;
          if (high * (i - start) > best) [best, x, z, wide, deep] = [high * (i - start), start, j - high + 1, i - start, high];
          from = start;
        }
        open.push([from, up[i]]);
      }
    }
    for (let j = z; j < z + deep; j++) free.fill(0, j * w + x, j * w + x + wide);
    left -= best;
    const tile = STEP * CELL;
    parts.push([(x + wide / 2) * tile - FLOOR.hx, (z + deep / 2) * tile - FLOOR.hz, (wide * tile) / 2, (deep * tile) / 2]);
  }
  return parts;
}

/** Everything else as triangles: hills as fine as they are drawn, banks and beaches a little coarser, the deep sea coarse */
export function meshParts({ position }: Shape) {
  const corner = new Int32Array(GRID.w * GRID.h).fill(-1);
  const points: number[] = [];
  const index: number[] = [];
  const add = (i: number, j: number) => {
    const k = j * GRID.w + i;
    if (corner[k] < 0) {
      corner[k] = points.length / 3;
      points.push(position[k * 3], position[k * 3 + 1], position[k * 3 + 2]);
    }
    index.push(corner[k]);
  };
  const square = (i: number, j: number, s: number) => {
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) add(i + a * s, j + b * s);
  };
  for (let j = 0; j + 1 < GRID.h; j += STEP) for (let i = 0; i + 1 < GRID.w; i += STEP) {
    const [low, high] = span(position, i, j, STEP);
    const size = high < -1.6 ? STEP : high > 0.004 ? 1 : 2;
    if (low >= 0 && size > 1) continue;
    for (let b = 0; b < STEP; b += size) for (let a = 0; a < STEP; a += size) {
      const [under, over] = span(position, i + a, j + b, size);
      if (under < 0 || over > 0.004) square(i + a, j + b, size);
    }
  }
  return { points: new Float32Array(points), index: new Uint32Array(index) };
}

/** How loose the ground is: 0 on roads, slabs and yards, 1 where wheels sink in */
export function looseness(x: number, z: number, d = coast(x, z), trail = trailDistance(x, z)) {
  if (d > 12) return 0;
  let near = Math.min(roadDistance(x, z), pathDistance(x, z));
  for (const [bx, bz, hx, hz] of BARE) near = Math.min(near, roundRectDistance(x - bx, z - bz, { hx, hz, r: 0 }));
  for (const p of places) near = Math.min(near, Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2) - 3.4);
  // Wheels have packed the dirt tracks hard
  return smoothstep(0.05, 0.9, near) * (1 - 0.7 * smoothstep(1.9, 1.2, trail));
}

/** Four half-size numbers for each corner of the net: height, slope to the east, slope to the south, looseness */
export function buildLift({ position, normal }: ReturnType<typeof buildShape>, shore: Shore) {
  const out = new Float32Array((position.length / 3) * 4);
  for (let k = 0, i = 0; k < position.length; k += 3, i += 4) {
    out[i] = position[k + 1];
    out[i + 1] = normal[k];
    out[i + 2] = normal[k + 2];
    out[i + 3] = looseness(position[k], position[k + 2], shore[i], shore[i + 1]);
  }
  return halves(out);
}

/** Everything about the land that takes long to work out and needs no graphics */
export function buildLand() {
  const shore = buildShore();
  const shape = buildShape(shore);
  return {
    field: halves(buildField(FIELD.w, FIELD.h, shore)), shore: halves(shore), noise: noisePixels(NOISE), turbulence: turbulencePixels(TURBULENCE), shape, lift: buildLift(shape, shore),
  };
}
export type Land = ReturnType<typeof buildLand>;
