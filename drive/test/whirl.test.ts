import { describe, expect, it } from "vitest";
import { LEGACY, RING, ROAD_W, places, roundRectDistance, SCANNER } from "../src/layout";
import { REACH, airAt, routeAt } from "../src/whirl";

const out = { x: 0, y: 0, z: 0 };

describe("whirlwind", () => {
  it("goes round, pulls in along the ground and throws out higher up", () => {
    airAt(3, 0.5, 0, out);
    expect(out.z).toBeGreaterThan(4);
    expect(out.x).toBeLessThan(-1);
    airAt(3, 6, 0, out);
    expect(out.x).toBeGreaterThan(1);
  });

  it("lifts in the middle only, and not for ever", () => {
    expect(airAt(0.5, 0.5, 0, out).y).toBeGreaterThan(8);
    expect(airAt(5, 0.5, 0, out).y).toBeLessThan(1);
    expect(airAt(0.5, 9, 0, out).y).toBeLessThan(1);
  });

  it("leaves everything outside its reach alone", () => {
    airAt(REACH, 0.5, 0, out);
    expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(0);
  });

  it("keeps away from the road, the places to read and the legacy crates", () => {
    for (let i = 0; i < 400; i++) {
      const { x, z } = routeAt(i / 400);
      expect(roundRectDistance(x, z, RING) - ROAD_W / 2).toBeGreaterThan(2);
      for (const p of places) expect(Math.hypot(p.x - x, p.z - z), `${p.id} at ${x.toFixed()}, ${z.toFixed()}`).toBeGreaterThan(REACH + 3);
      for (const [lx, lz] of [...LEGACY, [SCANNER.x, SCANNER.z]]) expect(Math.hypot(lx - x, lz - z), `legacy at ${x.toFixed()}, ${z.toFixed()}`).toBeGreaterThan(REACH);
    }
  });
});
