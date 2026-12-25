import { describe, expect, it } from "vitest";
import { CRYSTALS, LANTERNS, MUSHROOMS } from "../src/glowing";
import { coast, freshWater, groundHeight, onRoad } from "../src/layout";
import { MOODS } from "../src/moods";
import { BEAMS, GLADES, RAYS } from "../src/rays";

describe("sunbeams", () => {
  it("stand over land", () => {
    for (const [x, z] of GLADES) expect(coast(x, z)).toBeLessThan(0);
  });

  it("know every glade", () => {
    expect(BEAMS.match(/d \+= [\d.]+ \* exp/g)).toHaveLength(GLADES.length);
    // GLSL ES takes no number without a point where a float is due
    expect(RAYS).not.toMatch(/undefined|NaN/);
  });

  it("show best when the sun is low", () => {
    expect(MOODS.dawn.rays).toBeGreaterThan(MOODS.day.rays);
    expect(MOODS.dusk.rays).toBeGreaterThan(MOODS.day.rays);
  });
});

describe("things that glow", () => {
  it("mushrooms and crystals grow on land, off the road", () => {
    for (const [x, z] of MUSHROOMS) {
      expect(coast(x, z)).toBeLessThan(-2);
      expect(onRoad(x, z)).toBe(false);
      expect(freshWater(x, z)[0]).toBeGreaterThan(0);
    }
    for (const [x, , z] of CRYSTALS) expect(onRoad(x, z)).toBe(false);
  });

  it("lanterns float where the pond is deep enough", () => {
    for (const [x, z] of LANTERNS) {
      const [away, level] = freshWater(x, z);
      expect(away).toBeLessThan(-0.4);
      expect(groundHeight(x, z)).toBeLessThan(level - 0.1);
    }
  });
});

describe("film grade", () => {
  it("tints shadows cool and highlights warm without changing how bright they are", () => {
    for (const { dark, bright } of Object.values(MOODS)) {
      expect(dark.b).toBeGreaterThan(dark.r);
      expect(bright.r).toBeGreaterThan(bright.b);
      for (const t of [dark, bright]) expect(Math.abs(0.299 * t.r + 0.587 * t.g + 0.114 * t.b - 1)).toBeLessThan(0.05);
    }
  });
});
