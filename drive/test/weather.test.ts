import { describe, expect, it } from "vitest";
import { rainAt } from "../src/rain";
import { coverAfter, snowAt } from "../src/snow";

/** Lets it snow (or not) for some seconds */
function wait(cover: number, snow: number, night: number, seconds: number) {
  for (let i = 0; i < seconds * 10; i++) cover = coverAfter(cover, snow, night, 0.1);
  return cover;
}

describe("weather", () => {
  it("snows in one night and thunders in the next", () => {
    expect(snowAt(0.8)).toBe(1);
    expect(rainAt(0.8)).toBe(0);
    expect(snowAt(1.8)).toBe(0);
    expect(rainAt(1.8)).toBe(1);
    expect(snowAt(2.8)).toBe(1);
  });

  it("rains at noon on every day, and never rains and snows at once", () => {
    for (const day of [0, 1, 2]) expect(rainAt(day + 0.26)).toBe(1);
    for (let t = 0; t < 4; t += 0.005) expect(Math.min(rainAt(t), snowAt(t))).toBe(0);
  });

  it("covers the island within half a minute", () => {
    expect(wait(0, 1, 1, 10)).toBeGreaterThan(0.2);
    expect(wait(0, 1, 1, 30)).toBe(1);
  });

  it("keeps the snow through the night and melts it by day", () => {
    expect(wait(1, 0, 1, 60)).toBeGreaterThan(0.85);
    expect(wait(1, 0, 0, 30)).toBeGreaterThan(0.4);
    expect(wait(1, 0, 0, 100)).toBe(0);
  });
});
