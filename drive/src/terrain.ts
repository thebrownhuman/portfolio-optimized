// What the ground is made of at every spot, as a grid of numbers the shaders read:
// grass density, distance to the road, distance to the stone paths, distance to fresh water.
import { BARE, coast, DUNES, FLOOR, freshWater, groundHeight, pathDistance, places, roadDistance, roundRectDistance } from "./layout";
import { halves, Noise, noisePixels, smoothstep, turbulencePixels } from "./noise";

/** Half size of the area covered by the grid and by the tyre tracks */
export const AREA = { hx: 96, hz: 80 };
/** Cells of the grid */
export const FIELD = { w: 512, h: 430 };
/** Side of the noise picture */
export const NOISE = 256;
/** Side of the picture with turbulence, cracks and pebbles */
export const TURBULENCE = 512;

const noise = new Noise(11);

/** 0 = bare earth, 1 = thick grass */
export function grassDensity(x: number, z: number) {
  const inland = -coast(x, z);
  if (inland < 5) return 0;
  const patches = noise.fbm(x / 17 + 40, z / 17 + 40, 4);
  let d = smoothstep(0.33, 0.49, patches);
  if (!d) return 0;
  const ragged = (noise.value(x / 1.7, z / 1.7) - 0.5) * 1.6;
  d *= smoothstep(6, 13, inland + ragged * 2);
  d *= smoothstep(0.5, 1.9, roadDistance(x, z) + ragged * 0.6);
  d *= smoothstep(0.0, 0.8, pathDistance(x, z) + ragged * 0.3);
  if (!d) return 0;
  for (const [bx, bz, hx, hz] of BARE) d *= smoothstep(0, 1.6, roundRectDistance(x - bx, z - bz, { hx, hz, r: Math.min(hx, hz) * 0.6 }) + ragged * 0.4);
  for (const p of places) d *= smoothstep(2.6, 4, Math.hypot(x - p.x, z - p.z) + ragged * 0.3);
  d *= smoothstep(0, 0.5, freshWater(x, z)[0] + ragged * 0.2);
  for (const [dx, dz, r] of DUNES) d *= smoothstep(r * 0.55, r * 1.1, Math.hypot(x - dx, z - dz) + ragged);
  return d;
}

/** Four numbers per cell, row by row from the north-west corner */
export function buildField(width: number, height: number) {
  const out = new Float32Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = ((i + 0.5) / width) * 2 * AREA.hx - AREA.hx;
      const z = ((j + 0.5) / height) * 2 * AREA.hz - AREA.hz;
      const k = (j * width + i) * 4;
      out[k] = grassDensity(x, z);
      out[k + 1] = Math.min(20, roadDistance(x, z));
      out[k + 2] = Math.min(20, pathDistance(x, z));
      out[k + 3] = Math.min(20, freshWater(x, z)[0]);
    }
  }
  return out;
}

/** Corners of the ground net are this far apart, in metres */
export const CELL = 0.5;
/** Corners of the ground net, from west to east and from north to south */
export const GRID = { w: Math.round((2 * FLOOR.hx) / CELL) + 1, h: Math.round((2 * FLOOR.hz) / CELL) + 1 };

/** The surface as triangles: a net with square holes, each cut from its south-west to its north-east corner */
export function buildShape() {
  const { w, h } = GRID;
  const position = new Float32Array(w * h * 3);
  const normal = new Float32Array(position.length);
  const index = new Uint32Array((w - 1) * (h - 1) * 6);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k += 3) {
      const [x, z] = [i * CELL - FLOOR.hx, j * CELL - FLOOR.hz];
      position[k] = x;
      // In steps the half-size numbers of the shaders can hold, so both draw the very same ground
      position[k + 1] = Math.round(groundHeight(x, z) * 512) / 512;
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

/** How loose the ground is: 0 on roads, slabs and yards, 1 where wheels sink in */
export function looseness(x: number, z: number) {
  const d = coast(x, z);
  if (d > 12) return 0;
  let near = Math.min(roadDistance(x, z), pathDistance(x, z));
  for (const [bx, bz, hx, hz] of BARE) near = Math.min(near, roundRectDistance(x - bx, z - bz, { hx, hz, r: 0 }));
  for (const p of places) near = Math.min(near, Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2) - 3.4);
  return smoothstep(0.05, 0.9, near);
}

/** Four half-size numbers for each corner of the net: height, slope to the east, slope to the south, looseness */
export function buildLift({ position, normal }: ReturnType<typeof buildShape>) {
  const out = new Float32Array((position.length / 3) * 4);
  for (let k = 0, i = 0; k < position.length; k += 3, i += 4) {
    out[i] = position[k + 1];
    out[i + 1] = normal[k];
    out[i + 2] = normal[k + 2];
    out[i + 3] = looseness(position[k], position[k + 2]);
  }
  return halves(out);
}

/** Everything about the land that takes long to work out and needs no graphics */
export function buildLand() {
  const shape = buildShape();
  return { field: halves(buildField(FIELD.w, FIELD.h)), noise: noisePixels(NOISE), turbulence: turbulencePixels(TURBULENCE), shape, lift: buildLift(shape) };
}
export type Land = ReturnType<typeof buildLand>;
