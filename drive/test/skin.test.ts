import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { at, box, cyl, rod, tint } from "../src/geo";
import { STUFF, stuffOf } from "../src/skin";
import { C } from "../src/palette";

const rows = (g: THREE.BufferGeometry, name: string) => {
  const { array, count, itemSize } = g.attributes[name];
  return Array.from({ length: count }, (_, i) => Array.from(array.slice(i * itemSize, (i + 1) * itemSize)));
};
/** Metres to the nearest edge */
const toEdge = ([x, y, hx, hy]: number[]) => Math.min(hx - Math.abs(x), hy - Math.abs(y));

describe("skin", () => {
  it("knows wood, stone and metal by their colour, and takes the rest for paint", () => {
    expect([C.wood, "#A59D9C", C.metal, C.coral].map(stuffOf)).toEqual(["wood", "stone", "metal", "paint"]);
    const kinds = rows(tint(box(1, 1, 1), C.wood), "skin").map((s) => Math.floor(s[3]));
    expect(new Set(kinds)).toEqual(new Set([STUFF.wood]));
  });

  it("runs the grain along a plank, also when it is turned and made longer", () => {
    const g = tint(box(1, 0.1, 0.3), C.wood, at(3, 1, 2, 0.7, [4, 1, 1], 0.3));
    const skins = rows(g, "skin");
    const long = skins.filter((s) => s[2] === 0);
    expect(Math.max(...long.map((s) => s[0]))).toBeCloseTo(2, 4);
    expect(Math.max(...long.map((s) => Math.abs(s[1])))).toBeCloseTo(0.15, 4);
    // Two sawn ends of two triangles
    expect(skins.length - long.length).toBe(12);
  });

  it("puts every corner of a box on its edges, with the true size of the face", () => {
    const g = tint(box(2, 1, 0.5), C.coral, at(0, 0, 0, 1.1));
    const edges = rows(g, "edge");
    for (const e of edges) expect(toEdge(e)).toBeCloseTo(0, 5);
    expect(Math.max(...edges.map((e) => Math.max(e[2], e[3])))).toBeCloseTo(1, 5);
    expect(Math.min(...edges.map((e) => Math.min(e[2], e[3])))).toBeCloseTo(0.25, 5);
  });

  it("measures poles from their two ends and lids from their rim", () => {
    const g = tint(cyl(0.3, 0.3, 4, 8), C.wood);
    const p = g.attributes.position;
    const [skins, edges] = [rows(g, "skin"), rows(g, "edge")];
    edges.forEach((e, i) => {
      const middle = Math.hypot(p.getX(i), p.getZ(i)) < 0.01;
      expect(toEdge(e)).toBeCloseTo(middle ? 0.3 : 0, 4);
      expect(Math.abs(skins[i][0])).toBeLessThanOrEqual(2.0001);
    });
    const slanted = tint(rod([0, 0, 0], [3, 3, 0], 0.1), C.wood);
    expect(Math.max(...rows(slanted, "skin").map((s) => s[0]))).toBeCloseTo(Math.hypot(3, 3) / 2, 3);
  });

  it("gives round shapes a grain but no edges", () => {
    const g = tint(new THREE.SphereGeometry(1, 8, 6), C.rock);
    expect(rows(g, "edge").every((e) => e.every((v) => v === 0))).toBe(true);
    expect(rows(g, "skin").every((s) => s.every(Number.isFinite))).toBe(true);
  });
});
