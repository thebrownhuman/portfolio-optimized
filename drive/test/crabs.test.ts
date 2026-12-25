import { describe, expect, it } from "vitest";
import { CRAB_HOMES, newCrab, stepCrab } from "../src/crabs";
import { PIER, coast } from "../src/layout";
import { seeded } from "../src/noise";

const far = { x: 0, z: 0 };

describe("crabs", () => {
  it("live on the beach", () => {
    expect(CRAB_HOMES.length).toBeGreaterThan(12);
    for (const [x, z] of CRAB_HOMES) {
      expect(coast(x, z)).toBeLessThan(-1);
      expect(coast(x, z)).toBeGreaterThan(-8);
      expect(z < 0 || Math.abs(x - PIER.x) > 11, `clear of the pier at ${x.toFixed()}, ${z.toFixed()}`).toBe(true);
    }
  });

  it("stay on the sand and near home when nobody is around", () => {
    const random = seeded(1);
    for (const [x, z] of CRAB_HOMES) {
      const crab = newCrab(x, z, random);
      for (let i = 0; i < 60 * 40; i++) stepCrab(crab, far, 0, 1 / 60, random);
      expect(Math.hypot(crab.x - x, crab.z - z)).toBeLessThan(9);
      expect(coast(crab.x, crab.z)).toBeLessThan(0.5);
      expect(crab.hide).toBe(0);
    }
  });

  it("run from the car, dig in when it gets too close, and come out again", () => {
    const random = seeded(2);
    const [x, z] = CRAB_HOMES[0];
    const crab = newCrab(x, z, random);
    const car = { x: x + 5, z };
    for (let i = 0; i < 40; i++) stepCrab(crab, car, 8, 1 / 60, random);
    expect(Math.hypot(crab.x - car.x, crab.z - car.z)).toBeGreaterThan(6);
    for (let i = 0; i < 60; i++) stepCrab(crab, { x: crab.x + 0.5, z: crab.z }, 8, 1 / 60, random);
    expect(crab.hide).toBe(1);
    for (let i = 0; i < 60 * 8; i++) stepCrab(crab, far, 0, 1 / 60, random);
    expect(crab.hide).toBe(0);
  });
});
