import { describe, expect, it } from "vitest";
import { jobs, links, projects } from "../src/content";
import {
  BRIDGES, CHECKPOINTS, COFFEES, DUNES, EYOT, GLOBE, LANDS, LANTERNS, LOOKOUT, NORTH, PIER, RING, SOUTH, SPAWN, STREETS, TRAILS, coast, deckHeight, floorHeight, groundHeight, inlandWater, nearestRoad,
  onRing, onRoad, outerCoast, places,
} from "../src/layout";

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

it("nearestRoad always answers with a dry spot on a road, and not on a bridge", () => {
  for (let x = -80; x <= 80; x += 10) for (let z = -80; z <= 80; z += 10) {
    const spot = nearestRoad(x, z);
    expect(onRoad(spot.x, spot.z), `${x},${z}`).toBe(true);
    expect(coast(spot.x, spot.z), `${x},${z}`).toBeLessThan(-2);
    expect(deckHeight(spot.x, spot.z), `${x},${z}`).toBe(null);
  }
});

describe("coast", () => {
  it("keeps the roads well away from the sea", () => {
    for (const [cx, cz, hx, hz] of STREETS) for (const sx of [-1, 1]) for (const sz of [-1, 1]) expect(outerCoast(cx + sx * hx, cz + sz * hz)).toBeLessThan(-8);
    for (const [x, z] of CHECKPOINTS) expect(coast(x, z)).toBeLessThan(-10);
  });

  it("starts the pier on land and ends it at sea", () => {
    expect(groundHeight(PIER.x, PIER.from)).toBeCloseTo(0);
    expect(groundHeight(PIER.x, PIER.to)).toBeLessThan(-3);
  });

  it("lets a car wade to the palm islet", () => {
    const [x, z] = LANDS[1];
    let deepest = 0;
    expect(coast(-70, 52)).toBeLessThan(-2);
    for (let t = 0; t <= 1; t += 0.01) deepest = Math.min(deepest, groundHeight(-70 + (x + 70) * t, 52 + (z - 52) * t));
    expect(deepest).toBeLessThan(-0.75);
    expect(deepest).toBeGreaterThan(-1.35);
  });
});

describe("the river", () => {
  const FORD: [number, number] = [15, 28.5];
  /** Too deep for a car: the water would stop it */
  const DEEP = -1.35;

  it("parts the island: nobody gets from north to south with dry wheels but over a bridge", () => {
    for (let x = -84; x <= 84; x += 1) {
      let deepest = 0;
      for (let z = 0; z <= 50; z += 0.25) deepest = Math.min(deepest, groundHeight(x, z));
      if (Math.abs(x - EYOT[0]) > 5) expect(deepest, `at x ${x}`).toBeLessThan(-1);
    }
  });

  it("carries every road on a bridge that ends on land", () => {
    for (const b of BRIDGES) for (const e of [-1, 1]) for (const s of [-1, 0, 1]) {
      const [along, off] = [(e * b.length) / 2, s * b.half];
      const [x, z] = [b.x + Math.sin(b.turn) * along + Math.cos(b.turn) * off, b.z + Math.cos(b.turn) * along - Math.sin(b.turn) * off];
      expect(groundHeight(x, z), `end of the bridge at ${b.x}, ${b.z}`).toBeGreaterThan(-0.02);
    }
    for (const x of [-RING.hx, 0, RING.hx]) for (const side of [-3, 0, 3]) for (let z = NORTH + 16; z < SOUTH - 16; z += 0.25)
      expect(floorHeight(x + side, z), `${x + side}, ${z}`).toBeGreaterThan(-0.02);
  });

  it("humps its bridges gently", () => {
    for (const b of BRIDGES) {
      expect(deckHeight(b.x, b.z)).toBeCloseTo(0.05 + b.rise);
      expect((4 * b.rise) / b.length).toBeLessThan(0.17);
    }
  });

  it("lets the dirt tracks cross on a bridge, or at the ford", () => {
    for (const way of TRAILS) for (const [x, z] of way) {
      const y = floorHeight(x, z);
      if (Math.hypot(x - FORD[0], z - FORD[1]) < 10) expect(y, `ford at ${x}, ${z}`).toBeGreaterThan(DEEP);
      else expect(y, `${x}, ${z}`).toBeGreaterThan(-0.12);
    }
  });

  it("flows, and stays away from what stands on land", () => {
    const [d, x, z] = inlandWater(-23, 25);
    expect(d).toBeGreaterThan(5);
    expect(Math.hypot(x, z)).toBeCloseTo(1);
    for (const p of places) expect(inlandWater(p.x, p.z)[0], p.id).toBeLessThan(-4);
    for (const [lx, lz] of LANTERNS) expect(coast(lx, lz), `${lx}, ${lz}`).toBeLessThan(0);
  });

  it("has a hill to look at it from", () => {
    expect(groundHeight(LOOKOUT.x, LOOKOUT.z)).toBeGreaterThan(4.5);
    let steepest = 0;
    for (let d = 0; d < 20; d += 0.5) steepest = Math.max(steepest, groundHeight(LOOKOUT.x - d, LOOKOUT.z) - groundHeight(LOOKOUT.x - d - 0.5, LOOKOUT.z));
    expect(steepest / 0.5).toBeLessThan(0.7);
  });
});
