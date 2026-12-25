import { describe, expect, it } from "vitest";
import { GOALS, Goals, PAINTS } from "../src/goals";

describe("goals", () => {
  it("reaches a simple goal once", () => {
    const goals = new Goals(null);
    expect(goals.note("lap")?.id).toBe("lap");
    expect(goals.note("lap")).toBeNull();
    expect(goals.count).toBe(1);
  });

  it("counts different things only once", () => {
    const goals = new Goals(null);
    const { of } = GOALS.find((g) => g.id === "coffee")!;
    for (let i = 0; i < of! - 1; i++) expect(goals.note("coffee", String(i))).toBeNull();
    expect(goals.note("coffee", "0")).toBeNull();
    expect(goals.progress("coffee")).toBe(of! - 1);
    expect(goals.note("coffee", String(of! - 1))?.id).toBe("coffee");
  });

  it("goes on where the last visit stopped", () => {
    const goals = new Goals(null);
    goals.note("lap");
    goals.note("coffee", "3");
    const next = new Goals(goals.save());
    expect(next.reached("lap")).toBe(true);
    expect(next.count).toBe(1);
    expect(next.has("coffee", "3")).toBe(true);
    expect(next.has("coffee", "4")).toBe(false);
  });

  it("starts over when what was saved makes no sense", () => {
    for (const bad of ["", "null", "7", "[1", '{"done":3}', '{"done":["nothing"],"items":{"coffee":5}}']) expect(new Goals(bad).count).toBe(0);
  });

  it("hands out paint as goals are reached, the last one for all of them", () => {
    const goals = new Goals(null);
    expect(PAINTS.filter((p) => goals.owns(p))).toEqual([PAINTS[0]]);
    expect(PAINTS.at(-1)!.goals).toBe(GOALS.length);
    for (const g of GOALS) for (let i = 0; i < (g.of ?? 1); i++) goals.note(g.id, String(i));
    expect(goals.count).toBe(GOALS.length);
    expect(PAINTS.every((p) => goals.owns(p))).toBe(true);
  });
});
