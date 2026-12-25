import { describe, expect, it } from "vitest";
import { LEVELS, Pace, startLevel } from "../src/quality";

const feed = (pace: Pace, ms: number, frames = 90) => {
  let changed = false;
  for (let i = 0; i < frames; i++) changed = pace.tick(ms) || changed;
  return changed;
};

describe("quality", () => {
  it("only ever drops effects on the way down", () => {
    for (const key of ["post", "shade", "penumbra", "mirror", "relief", "rays"] as const) {
      const on = LEVELS.map((l) => l[key]);
      expect(on[0]).toBe(true);
      expect(on.at(-1)).toBe(false);
      expect(on.lastIndexOf(true)).toBeLessThan(on.indexOf(false));
    }
  });

  it("guesses a level from the graphics chip", () => {
    expect(startLevel("ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU Direct3D11)", false)).toBe(0);
    expect(startLevel("ANGLE (Intel, Intel(R) UHD Graphics Direct3D11)", false)).toBe(3);
    expect(startLevel("Google SwiftShader", false)).toBe(LEVELS.length - 1);
  });

  it("stays put while the game is smooth", () => {
    const pace = new Pace(0);
    expect(feed(pace, 16, 900)).toBe(false);
    expect(pace.level).toBe(0);
  });

  it("steps down while each step helps", () => {
    const pace = new Pace(0);
    feed(pace, 60);
    feed(pace, 40);
    feed(pace, 18);
    expect(pace.level).toBe(2);
  });

  it("goes back up when drawing less changes nothing", () => {
    const pace = new Pace(1);
    feed(pace, 33);
    expect(pace.level).toBe(2);
    feed(pace, 33, 900);
    expect(pace.level).toBe(1);
  });

  it("ignores pauses", () => {
    const pace = new Pace(0);
    expect(feed(pace, 900, 500)).toBe(false);
  });
});
