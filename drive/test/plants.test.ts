import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { seeded } from "../src/noise";
import { poissonDisk } from "../src/poisson";
import { barkGeometry, growTree } from "../src/tree";

describe("Poisson disk sampling", () => {
  const gap = 3;
  const spots = poissonDisk(30, 20, gap, seeded(4));

  it("keeps every two spots apart", () => {
    let near = Infinity;
    spots.forEach(([x, z], i) => spots.slice(i + 1).forEach(([a, b]) => (near = Math.min(near, Math.hypot(a - x, b - z)))));
    expect(near).toBeGreaterThanOrEqual(gap);
  });

  it("stays inside and leaves no holes", () => {
    expect(spots.every(([x, z]) => Math.abs(x) <= 30 && Math.abs(z) <= 20)).toBe(true);
    for (let x = -28; x <= 28; x += 2) for (let z = -18; z <= 18; z += 2) {
      expect(Math.min(...spots.map(([a, b]) => Math.hypot(a - x, b - z)))).toBeLessThan(gap * 1.5);
    }
  });

  it("gives the same spots for the same seed", () => {
    expect(poissonDisk(30, 20, gap, seeded(4))).toEqual(spots);
  });
});

describe("fractal trees", () => {
  const plan = { trunk: 2.4, radius: 0.24, forks: [4, 3, 2], spread: 0.7, shrink: 0.62, rise: 0.2 };
  const tree = growTree(seeded(9), plan);

  it("splits by the same rule in every generation", () => {
    const count = [0, 1, 2, 3].map((level) => tree.branches.filter((b) => b.level === level).length);
    expect(count).toEqual([1, 4, 12, 24]);
    expect(tree.twigs).toHaveLength(24);
  });

  it("starts every branch at the end of another, and never makes it thicker", () => {
    const ends = tree.branches.map((b) => b.points[b.points.length - 1]);
    for (const b of tree.branches.slice(1)) {
      const parent = tree.branches[ends.findIndex((e) => e.distanceTo(b.points[0]) < 1e-9)];
      expect(parent.level).toBe(b.level - 1);
      expect(b.radii[0]).toBeLessThanOrEqual(parent.radii[parent.radii.length - 1]);
    }
  });

  it("carries its leaves up in the air, all around the trunk", () => {
    expect(Math.min(...tree.twigs.map((t) => t.at.y))).toBeGreaterThan(1.8);
    const middle = tree.twigs.reduce((sum, t) => sum.add(t.at), new THREE.Vector3()).divideScalar(tree.twigs.length);
    expect(Math.hypot(middle.x, middle.z)).toBeLessThan(0.9);
  });

  it("wraps the branches in bark that faces outwards", () => {
    const g = barkGeometry(tree);
    const { position, normal } = g.attributes;
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(position, i));
    const face = b.sub(a).cross(c.sub(a));
    expect(face.dot(new THREE.Vector3().fromBufferAttribute(normal, 0))).toBeGreaterThan(0);
    expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
  });
});
