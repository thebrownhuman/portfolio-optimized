import { expect, it } from "vitest";
import { LapTimer } from "../src/lap";
import { CHECKPOINTS } from "../src/layout";

const lap = (order: number[], t = new LapTimer(CHECKPOINTS, 6)) => {
  const results = order.map((i) => t.update(...CHECKPOINTS[i], 1));
  return { t, results };
};

it("counts a full lap in either direction", () => {
  const forward = lap([0, 1, 2, 3, 4, 5, 6, 7, 0]);
  expect(forward.results.at(-1)).toBe(8);
  expect(forward.t.best).toBe(8);
  const backward = lap([0, 7, 6, 5, 4, 3, 2, 1, 0]);
  expect(backward.results.at(-1)).toBe(8);
});

it("does not count a shortcut", () => {
  expect(lap([0, 1, 4, 0]).results.every((r) => r === null)).toBe(true);
  expect(lap([0, 1, 0]).results.every((r) => r === null)).toBe(true);
});

it("keeps the best time and starts the next lap at once", () => {
  const t = new LapTimer(CHECKPOINTS, 6, 5);
  const { results } = lap([0, 1, 2, 3, 4, 5, 6, 7, 0], t);
  expect(results.at(-1)).toBe(8);
  expect(t.best).toBe(5);
  expect(t.running).toBe(true);
  expect(t.time).toBe(0);
});
