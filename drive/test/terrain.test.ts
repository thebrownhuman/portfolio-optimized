import { describe, expect, it } from "vitest";
import {
  BENCHES, BROOK, CHECKPOINTS, COFFEES, CRATES, FALLS, FIRE, freshWater, GLOBE, groundHeight, hills, LANTERNS, LEGACY, levelDistance, LOGS, POND, RING, roadDistance, roundRectDistance, SCANNER, SPAWN,
  bedHeight, places,
} from "../src/layout";
import { AREA, buildField, buildShape, CELL, grassDensity, GRID } from "../src/terrain";

const { position, normal, index } = buildShape();

describe("the surface of the island", () => {
  it("lies on the ground the car drives on", () => {
    let off = 0;
    for (let k = 0; k < position.length; k += 3 * 7) off = Math.max(off, Math.abs(position[k + 1] - groundHeight(position[k], position[k + 2])));
    expect(off).toBeLessThan(2e-3);
  });

  it("faces the sky", () => {
    let [long, flat, up] = [0, 1, Infinity];
    for (let k = 0; k < normal.length; k += 3) {
      long = Math.max(long, Math.abs(Math.hypot(normal[k], normal[k + 1], normal[k + 2]) - 1));
      flat = Math.min(flat, normal[k + 1]);
    }
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      up = Math.min(up, (position[b + 2] - position[a + 2]) * (position[c] - position[a]) - (position[b] - position[a]) * (position[c + 2] - position[a + 2]));
    }
    expect(long).toBeLessThan(1e-5);
    expect(flat).toBeGreaterThan(0.5);
    expect(up).toBeGreaterThan(0);
  });
});

describe("the hills", () => {
  const heights: number[] = [];
  for (let z = -60; z <= 60; z += 1) for (let x = -74; x <= 74; x += 1) heights.push(hills(x, z));

  it("give the land between the roads a shape, but no walls", () => {
    expect(Math.max(...heights)).toBeGreaterThan(1);
    expect(Math.max(...heights)).toBeLessThan(2.2);
    expect(heights.filter((h) => h > 0.15).length / heights.length).toBeGreaterThan(0.12);
    let steep = 0;
    for (let z = -60; z <= 60; z += 0.7) for (let x = -74; x <= 74; x += 0.7) steep = Math.max(steep, Math.abs(hills(x + 0.5, z) - hills(x, z)) * 2, Math.abs(hills(x, z + 0.5) - hills(x, z)) * 2);
    expect(steep).toBeLessThan(1);
  });

  it("never dig below the flat floor of the physics", () => {
    expect(Math.min(...heights)).toBe(0);
  });

  it("leave everything that is built on level ground", () => {
    const spots = [
      ...LANTERNS, ...CRATES, ...LEGACY, ...CHECKPOINTS, ...BENCHES.map(([x, z]) => [x, z]), ...LOGS.map(([x, z]) => [x, z]), ...COFFEES.filter(([, y]) => y < 1.5).map(([x, , z]) => [x, z]),
      ...[FIRE, GLOBE, SCANNER, SPAWN, ...places].map(({ x, z }) => [x, z]),
    ];
    for (const [x, z] of spots) for (const [dx, dz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) expect(hills(x + dx, z + dz), `${x}, ${z}`).toBe(0);
  });
});

describe("the pond and the brook", () => {
  it("hold their water: the banks stand above it all around", () => {
    for (let z = -29; z < -12; z += 0.25) for (let x = -37; x < -5.5; x += 0.25) {
      const [d, level] = freshWater(x, z);
      if (d > 0.5 && d < 0.9 && levelDistance(x, z) > 0.8) expect(groundHeight(x, z), `${x}, ${z}`).toBeGreaterThan(level);
    }
  });

  it("are deep enough to see and shallow enough to drive through", () => {
    for (const [x, z, , level] of [[POND.x, POND.z, 0, POND.level], ...BROOK.slice(1, -1)]) {
      expect(level - groundHeight(x, z)).toBeGreaterThan(0.1);
      expect(level - groundHeight(x, z)).toBeLessThan(0.5);
    }
  });

  it("flow downhill, off the roads", () => {
    for (let i = 1; i < BROOK.length; i++) expect(BROOK[i][3]).toBeLessThan(BROOK[i - 1][3]);
    for (const [x, z, half] of BROOK) expect(roadDistance(x, z)).toBeGreaterThan(half);
    expect(roundRectDistance(FALLS.x, FALLS.z, RING)).toBeLessThan(-6);
  });

  it("have no grass in them", () => {
    expect(grassDensity(POND.x, POND.z)).toBe(0);
    for (const [x, z] of BROOK) expect(grassDensity(x, z)).toBe(0);
  });

  it("lie on the bare island, not on a dune", () => {
    for (const [x, z] of BROOK) expect(bedHeight(x, z)).toBe(0);
  });
});

describe("the net of the ground", () => {
  it("has a corner every half metre", () => {
    expect(position.length).toBe(GRID.w * GRID.h * 3);
    expect(position[3] - position[0]).toBe(CELL);
    expect(position[GRID.w * 3 + 2] - position[2]).toBe(CELL);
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
