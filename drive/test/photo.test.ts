import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { LOOKS, orbitAt } from "../src/photo";

const flat = () => 0;

describe("photo camera", () => {
  it("circles the car at the distance asked for", () => {
    const at = orbitAt({ yaw: Math.PI / 2, pitch: 0.3, distance: 10 }, new Vector3(5, 1, 5), flat, new Vector3());
    expect(at.distanceTo(new Vector3(5, 1, 5))).toBeCloseTo(10, 5);
    expect(at.x).toBeGreaterThan(14);
    expect(at.z).toBeCloseTo(5, 5);
  });

  it("stays above the ground and within reach", () => {
    const orbit = { yaw: 0, pitch: -9, distance: 900 };
    const at = orbitAt(orbit, new Vector3(0, 1, 0), () => 3, new Vector3());
    expect(at.y).toBeGreaterThan(3);
    expect(orbit.distance).toBeLessThan(60);
    expect(orbit.pitch).toBeGreaterThan(-0.5);
    orbit.distance = 0;
    orbitAt(orbit, new Vector3(), flat, at);
    expect(orbit.distance).toBeGreaterThan(2);
  });

  it("starts with a look that changes nothing", () => {
    expect(LOOKS[0]).toMatchObject({ tint: [1, 1, 1], mono: 0, fade: 0, contrast: 0 });
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
  });
});
