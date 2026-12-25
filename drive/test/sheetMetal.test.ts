import { beforeEach, describe, expect, it } from "vitest";
import { MAX_DENT, SheetMetal } from "../src/sheetMetal";

/** Flat 2 x 2 m plate in the xy plane made of small loose triangles, facing +z */
function plate(n = 20) {
  const position: number[] = [];
  const normal: number[] = [];
  const s = 2 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const [x, y] = [-1 + i * s, -1 + j * s];
    position.push(x, y, 0, x + s, y, 0, x + s, y + s, 0, x, y, 0, x + s, y + s, 0, x, y + s, 0);
    for (let k = 0; k < 6; k++) normal.push(0, 0, 1);
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal) };
}

let metal: SheetMetal;
let shape: ReturnType<typeof plate>;
let before: Float32Array;

beforeEach(() => {
  shape = plate();
  before = shape.position.slice();
  metal = new SheetMetal(shape.position, shape.normal);
});

const depthAt = (x: number, y: number) => {
  let best = Infinity;
  let depth = 0;
  for (let i = 0; i < before.length; i += 3) {
    const d = Math.hypot(before[i] - x, before[i + 1] - y);
    if (d < best) [best, depth] = [d, -shape.position[i + 2]];
  }
  return depth;
};

describe("sheet metal", () => {
  it("is pushed in where it was hit and nowhere else", () => {
    metal.dent([0, 0, 0], [0, 0, -1], 0.15, 0.5);
    expect(depthAt(0, 0)).toBeGreaterThan(0.08);
    expect(depthAt(0.9, 0.9)).toBeCloseTo(0, 9);
  });

  it("never tears: corners that shared a spot still share it", () => {
    metal.dent([0.1, 0.2, 0], [0.3, 0, -1], 0.2, 0.6);
    const seen = new Map<string, string>();
    for (let i = 0; i < before.length; i += 3) {
      const was = `${before[i].toFixed(4)},${before[i + 1].toFixed(4)}`;
      const now = [...shape.position.slice(i, i + 3)].map((v) => v.toFixed(4)).join();
      expect(seen.get(was) ?? now).toBe(now);
      seen.set(was, now);
    }
  });

  it("cannot be pushed in without end", () => {
    for (let i = 0; i < 40; i++) metal.dent([0, 0, 0], [0, 0, -1], 0.2, 0.5);
    expect(depthAt(0, 0)).toBeLessThanOrEqual(MAX_DENT + 1e-6);
  });

  it("turns its normals with the bend, all of length one", () => {
    metal.dent([0, 0, 0], [0, 0, -1], 0.2, 0.6);
    let bent = 0;
    for (let i = 0; i < shape.normal.length; i += 3) {
      const [x, y, z] = shape.normal.slice(i, i + 3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 4);
      if (z < 0.98) bent++;
    }
    expect(bent).toBeGreaterThan(20);
  });

  it("wears the paint near the hit, and is good as new after a repair", () => {
    metal.dent([0, 0, 0], [0, 0, -1], 0.2, 0.6);
    expect(Math.max(...metal.wear)).toBeGreaterThan(0.5);
    metal.repair();
    expect([...shape.position]).toEqual([...before]);
    expect(Math.max(...metal.wear)).toBe(0);
    expect(shape.normal[2]).toBe(1);
  });
});
