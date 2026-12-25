// What the ground is made of at every spot, as a grid of numbers the shaders read:
// grass density, distance to the road, distance to the stone paths, wear.
import { BARE, DUNES, ISLAND, pathDistance, places, roadDistance, roundRectDistance } from "./layout";
import { Noise, smoothstep } from "./noise";

/** Half size of the area covered by the grid and by the tyre tracks */
export const AREA = { hx: 88, hz: 74 };

const noise = new Noise(11);

/** 0 = bare earth, 1 = thick grass */
export function grassDensity(x: number, z: number) {
  const inland = -roundRectDistance(x, z, ISLAND);
  if (inland < 5) return 0;
  const patches = noise.fbm(x / 17 + 40, z / 17 + 40, 4);
  let d = smoothstep(0.38, 0.56, patches);
  const ragged = (noise.value(x / 1.7, z / 1.7) - 0.5) * 1.6;
  d *= smoothstep(6, 13, inland + ragged * 2);
  d *= smoothstep(0.5, 1.9, roadDistance(x, z) + ragged * 0.6);
  d *= smoothstep(0.0, 0.8, pathDistance(x, z) + ragged * 0.3);
  for (const [bx, bz, hx, hz] of BARE) d *= smoothstep(0, 1.6, roundRectDistance(x - bx, z - bz, { hx, hz, r: Math.min(hx, hz) * 0.6 }) + ragged * 0.4);
  for (const p of places) d *= smoothstep(2.6, 4, Math.hypot(x - p.x, z - p.z) + ragged * 0.3);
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
      out[k + 3] = noise.fbm(x / 9 + 90, z / 9 + 90, 3);
    }
  }
  return out;
}
