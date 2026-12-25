import { describe, expect, it } from "vitest";
import { groundHeight, SPAWN } from "../src/layout";
import { AREA, buildField, buildShape, grassDensity } from "../src/terrain";

describe("the surface of the island", () => {
  const { position, normal, index } = buildShape(6);

  it("lies on the ground the car drives on", () => {
    for (let k = 0; k < position.length; k += 3) expect(position[k + 1]).toBeCloseTo(groundHeight(position[k], position[k + 2]), 4);
  });

  it("faces the sky", () => {
    for (let k = 0; k < normal.length; k += 3) {
      expect(Math.hypot(normal[k], normal[k + 1], normal[k + 2])).toBeCloseTo(1, 5);
      expect(normal[k + 1]).toBeGreaterThan(0.5);
    }
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const up = (position[b + 2] - position[a + 2]) * (position[c] - position[a]) - (position[b] - position[a]) * (position[c + 2] - position[a + 2]);
      expect(up).toBeGreaterThan(0);
    }
  });
});

describe("the grid the shaders read", () => {
  it("holds the same numbers as asking spot by spot", () => {
    const [w, h] = [24, 20];
    const field = buildField(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = ((i + 0.5) / w) * 2 * AREA.hx - AREA.hx;
        const z = ((j + 0.5) / h) * 2 * AREA.hz - AREA.hz;
        expect(field[(j * w + i) * 4]).toBeCloseTo(grassDensity(x, z), 5);
      }
    }
  });

  it("has no grass on the road where the car starts", () => {
    expect(grassDensity(SPAWN.x, SPAWN.z)).toBe(0);
  });
});
