import { describe, expect, it } from "vitest";
import { FLOW, FOOT, flowCell, solveFlow } from "../src/flow";
import { BROOK, POND, STONES, freshWater, groundHeight } from "../src/layout";

const flow = solveFlow();
const at = (x: number, z: number) => {
  const k = flowCell(x, z) * 4;
  return { x: flow[k], z: flow[k + 1], level: flow[k + 2], d: flow[k + 3], speed: Math.hypot(flow[k], flow[k + 1]) };
};

describe("flow of the brook", () => {
  it("runs down the brook, along its bed", () => {
    for (let i = 2; i < BROOK.length - 1; i++) {
      const [ax, az] = BROOK[i - 1];
      const [bx, bz] = BROOK[i];
      const here = at((ax + bx) / 2, (az + bz) / 2);
      const along = Math.hypot(bx - ax, bz - az);
      expect((here.x * (bx - ax) + here.z * (bz - az)) / along / here.speed).toBeGreaterThan(0.8);
      expect(here.speed).toBeGreaterThan(0.5);
      expect(here.speed).toBeLessThan(2.5);
    }
  });

  it("carries the same water through every cross-section", () => {
    const through = (x: number) => {
      let sum = 0;
      for (let z = FLOW.z + 0.3; z < FLOW.z + FLOW.h * FLOW.cell - 0.3; z += FLOW.cell) if (at(x, z).d <= 0) sum += at(x, z).x * FLOW.cell;
      return sum;
    };
    for (const x of [-20, -17, -12, -8]) expect(through(x)).toBeCloseTo(1.5, 1);
  });

  it("idles in the pond and splits around stones", () => {
    expect(at(POND.x - 4, POND.z).speed).toBeLessThan(0.2);
    expect(at(FOOT.x, FOOT.z).d).toBeLessThan(0);
    for (const [x, z] of STONES) expect(at(x, z).d).toBeGreaterThan(0);
  });

  it("stands above its bed and never runs uphill", () => {
    for (let i = 0; i < BROOK.length; i++) {
      expect(groundHeight(BROOK[i][0], BROOK[i][1])).toBeLessThan(BROOK[i][3] - 0.05);
      if (i) expect(BROOK[i][3]).toBeLessThanOrEqual(BROOK[i - 1][3]);
    }
  });
});

describe("banks", () => {
  it("hold the water in", () => {
    const { x, z, w, h, cell } = FLOW;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const [px, pz] = [x + (i + 0.5) * cell, z + (j + 0.5) * cell];
        const [d, level] = freshWater(px, pz);
        // The last metre is the mouth of the culvert
        if (px < -4.4 && d > 0.3 && d < 0.6) expect(groundHeight(px, pz), `${px} ${pz}`).toBeGreaterThan(level);
      }
    }
  });
});
