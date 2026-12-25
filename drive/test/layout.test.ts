import { describe, expect, it } from "vitest";
import { jobs, links, projects } from "../src/content";
import { CHECKPOINTS, COFFEES, DUNES, GLOBE, LANDS, PIER, SPAWN, STREETS, coast, groundHeight, nearestRoad, onRing, onRoad, places } from "../src/layout";

describe("layout", () => {
  it("has one place for every job, project and link", () => {
    const count = (kind: string) => places.filter((p) => p.kind === kind).length;
    expect(count("career")).toBe(jobs.length);
    expect(count("project")).toBe(projects.length);
    expect(count("contact")).toBe(links.length);
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
  });

  it("keeps every place and coffee on the island", () => {
    for (const p of places) expect(coast(p.x, p.z)).toBeLessThan(-5);
    for (const [x, , z] of COFFEES) expect(coast(x, z)).toBeLessThan(-2);
  });

  it("keeps places far enough apart to stop at one at a time", () => {
    for (const a of places) for (const b of places)
      if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} / ${b.id}`).toBeGreaterThan(7);
  });

  it("starts on a road and laps on the ring", () => {
    expect(onRoad(SPAWN.x, SPAWN.z)).toBe(true);
    for (const [x, z] of CHECKPOINTS) expect(onRing(x, z), `${x},${z}`).toBe(true);
  });
});

describe("dunes and logs", () => {
  it("keeps the snow globe clear of roads and places", () => {
    expect(onRoad(GLOBE.x, GLOBE.z)).toBe(false);
    expect(nearestRoad(GLOBE.x, GLOBE.z)).toSatisfy((r: { x: number; z: number }) => Math.hypot(r.x - GLOBE.x, r.z - GLOBE.z) > 2.5);
    for (const p of places) expect(Math.hypot(p.x - GLOBE.x, p.z - GLOBE.z)).toBeGreaterThan(6);
  });

  it("never bury a place or block a road", () => {
    for (const [x, z, r] of DUNES) {
      expect(coast(x, z), `${x},${z}`).toBeLessThan(-r * 0.5);
      for (const p of places) expect(Math.hypot(p.x - x, p.z - z) - r, `${p.id} / ${x},${z}`).toBeGreaterThan(2.5);
      for (let a = 0; a < 6.28; a += 0.2) expect(onRoad(x + Math.cos(a) * r, z + Math.sin(a) * r), `${x},${z}`).toBe(false);
    }
  });
});

it("nearestRoad always answers with a spot on a road", () => {
  for (let x = -80; x <= 80; x += 10) for (let z = -70; z <= 70; z += 10) {
    const spot = nearestRoad(x, z);
    expect(onRoad(spot.x, spot.z), `${x},${z}`).toBe(true);
  }
});

describe("coast", () => {
  it("leaves the solid middle of the island dry", () => {
    for (let a = 0; a < 6.28; a += 0.02) {
      // The physics expects land up to six metres inside the plain outline
      const [x, z] = [Math.max(-70, Math.min(70, Math.cos(a) * 99)), Math.max(-56, Math.min(56, Math.sin(a) * 99))];
      const inCorner = Math.abs(x) > 48 && Math.abs(z) > 34;
      if (!inCorner) expect(coast(x, z), `${x},${z}`).toBeLessThan(0.1);
    }
  });

  it("keeps the roads well away from the water", () => {
    for (const [cx, cz, hx, hz] of STREETS) for (const sx of [-1, 1]) for (const sz of [-1, 1]) expect(coast(cx + sx * hx, cz + sz * hz)).toBeLessThan(-8);
    for (const [x, z] of CHECKPOINTS) expect(coast(x, z)).toBeLessThan(-10);
  });

  it("starts the pier on land and ends it at sea", () => {
    expect(groundHeight(PIER.x, PIER.from)).toBeCloseTo(0);
    expect(groundHeight(PIER.x, PIER.to)).toBeLessThan(-3);
  });

  it("lets a car wade to the palm islet", () => {
    const [x, z] = LANDS[1];
    let deepest = 0;
    for (let t = 0; t <= 1; t += 0.01) deepest = Math.min(deepest, groundHeight(-48 + (x + 48) * t, 34 + (z - 34) * t));
    expect(deepest).toBeLessThan(-0.75);
    expect(deepest).toBeGreaterThan(-1.35);
  });
});
