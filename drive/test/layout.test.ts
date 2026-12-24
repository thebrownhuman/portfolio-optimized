import { describe, expect, it } from "vitest";
import { jobs, links, projects } from "../src/content";
import { CHECKPOINTS, COFFEES, DUNES, ISLAND, SPAWN, nearestRoad, onRing, onRoad, places, roundRectDistance } from "../src/layout";

describe("layout", () => {
  it("has one place for every job, project and link", () => {
    const count = (kind: string) => places.filter((p) => p.kind === kind).length;
    expect(count("career")).toBe(jobs.length);
    expect(count("project")).toBe(projects.length);
    expect(count("contact")).toBe(links.length);
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
  });

  it("keeps every place and coffee on the island", () => {
    for (const p of places) expect(roundRectDistance(p.x, p.z, ISLAND)).toBeLessThan(-5);
    for (const [x, , z] of COFFEES) expect(roundRectDistance(x, z, ISLAND)).toBeLessThan(-2);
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
  it("never bury a place or block a road", () => {
    for (const [x, z, r] of DUNES) {
      expect(roundRectDistance(x, z, ISLAND), `${x},${z}`).toBeLessThan(-r * 0.5);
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
