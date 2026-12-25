import { describe, expect, it } from "vitest";
import { newFlocks, stepFlock } from "../src/birds";
import { newDog, stepDog } from "../src/dog";
import { onHoop, throughHoop } from "../src/fire";
import { CRANE, DOG, FIRE, HOOP } from "../src/layout";
import { craning, keyed, pageAt, reach, stamping } from "../src/machines";
import { seeded } from "../src/noise";
import { StartLights } from "../src/startLights";
import { slack } from "../src/life";
import * as THREE from "three";

const STEP = 1 / 60;
const FAR = { x: 500, y: 0, z: 500 };

describe("birds", () => {
  const r = seeded(5);

  it("sit still until a car comes by", () => {
    const flocks = newFlocks(r);
    for (let i = 0; i < 600; i++) for (const f of flocks) expect(stepFlock(f, FAR, 0, false, STEP, r)).toBe(false);
    expect(flocks.flatMap((f) => f.birds).every((b) => b.air === null)).toBe(true);
  });

  it("scatter from a fast car, never two on one perch, and all come down again", () => {
    for (const f of newFlocks(r)) {
      const [x, y, z] = f.perches[0];
      expect(stepFlock(f, { x, y, z }, 12, false, STEP, r)).toBe(true);
      let highest = 0;
      for (let i = 0; i < 60 * 9; i++) {
        stepFlock(f, FAR, 0, false, STEP, r);
        highest = Math.max(highest, ...f.birds.map((b) => b.p.y - y));
        for (const b of f.birds) expect(Number.isFinite(b.p.x + b.p.y + b.p.z + b.heading)).toBe(true);
      }
      expect(highest).toBeGreaterThan(2);
      expect(new Set(f.birds.map((b) => b.perch)).size).toBe(f.birds.length);
      for (const b of f.birds) {
        expect(b.air).toBeNull();
        expect(b.p.distanceTo(new THREE.Vector3(...f.perches[b.perch]))).toBeLessThan(1e-6);
      }
    }
  });

  it("hear the horn, but not from the other end of the island", () => {
    const [f] = newFlocks(r);
    const [x, y, z] = f.perches[0];
    expect(stepFlock(f, { x: x + 60, y, z }, 0, true, STEP, r)).toBe(false);
    expect(stepFlock(f, { x: x + 12, y, z }, 0, true, STEP, r)).toBe(true);
  });
});

describe("dog", () => {
  it("is never run over, from any side and at any speed", () => {
    for (let a = 0; a < 6.28; a += 0.2) for (const speed of [4, 9, 15, 24]) for (const awake of [false, true]) {
      const d = newDog();
      const [vx, vz] = [Math.cos(a) * speed, Math.sin(a) * speed];
      const car = { x: DOG.x - Math.cos(a) * 45, z: DOG.z - Math.sin(a) * 45 };
      if (awake) d.up = 1;
      let closest = 99;
      for (let i = 0; i < (90 / speed) * 60; i++) {
        car.x += vx * STEP;
        car.z += vz * STEP;
        stepDog(d, car, vx, vz, false, STEP);
        closest = Math.min(closest, Math.hypot(d.x - car.x, d.z - car.z));
      }
      expect(closest, `from ${a.toFixed(1)} at ${speed}`).toBeGreaterThan(1.45);
    }
  });

  it("becomes a friend of a car that stops next to it, once per visit, and goes back to sleep", () => {
    const d = newDog();
    const car = { x: DOG.x + 5, z: DOG.z + 2 };
    const news: (string | null)[] = [];
    for (let i = 0; i < 60 * 8; i++) news.push(stepDog(d, car, 0, 0, false, STEP));
    expect(news.filter(Boolean)).toEqual(["bark", "friend"]);
    expect(d.up).toBe(1);
    expect(Math.hypot(d.x - car.x, d.z - car.z)).toBeGreaterThan(2.7);
    for (let i = 0; i < 60 * 14; i++) stepDog(d, FAR, 0, 0, false, STEP);
    expect(d.up).toBe(0);
    expect(Math.hypot(d.x - DOG.x, d.z - DOG.z)).toBeLessThan(0.5);
  });

  it("stays out of the fire", () => {
    const d = newDog();
    for (let i = 0; i < 60 * 40; i++) {
      stepDog(d, { x: FIRE.x + Math.cos(i / 90) * 4.5, z: FIRE.z + Math.sin(i / 90) * 4.5 }, 0, 0, false, STEP);
      expect(Math.hypot(d.x - FIRE.x, d.z - FIRE.z)).toBeGreaterThan(1.69);
    }
  });
});

describe("machines", () => {
  it("bend the arm so that the hand is where it should be", () => {
    for (const [r, h] of [[1.7, 0.4], [1.7, 1.25], [1, 0], [2.2, 0.5]]) {
      const [s, e] = reach(r, h, 1.25, 1.2);
      expect(Math.cos(s) * 1.25 + Math.cos(s + e) * 1.2).toBeCloseTo(r, 5);
      expect(Math.sin(s) * 1.25 + Math.sin(s + e) * 1.2).toBeCloseTo(h, 5);
    }
  });

  it("stamp over the sheet, while the belt stands still", () => {
    for (let t = 0; t < 30; t += 0.01) {
      const [a, b] = [stamping(t), stamping(t + 0.01)];
      expect(b.belt).toBeGreaterThanOrEqual(a.belt - 1e-9);
      if (b.stamped === a.stamped) continue;
      expect(b.turn).toBeCloseTo(0, 5);
      expect(b.hand).toBeLessThan(0.03);
      expect(b.belt - a.belt).toBeCloseTo(0, 9);
      // The sheet under the stamp is the next one that has no stamp yet
      expect(Math.round(b.belt)).toBe(a.stamped);
    }
  });

  it("carry the crate high over everything between its two stands", () => {
    let last = craning(0);
    for (let t = 0.02; t < 60; t += 0.02) {
      const now = craning(t);
      expect(Math.abs(now.angle - last.angle)).toBeLessThan(0.02);
      expect(now.height).toBeGreaterThanOrEqual(CRANE.stand - 1e-9);
      if (!CRANE.stands.some((s) => Math.abs(s - now.angle) < 0.02)) expect(now.height).toBeGreaterThan(3.8);
      last = now;
    }
  });

  it("follow their keys", () => {
    expect([-1, 0, 0.5, 1, 9].map((u) => keyed([[0, 2], [1, 4]], u))).toEqual([2, 2, 3, 4, 4]);
  });

  it("turn a page from one side to the other, above the book all the way", () => {
    expect(pageAt(1, 0)[0]).toBeGreaterThan(1.2);
    expect(pageAt(1, 1)[0]).toBeLessThan(-1.2);
    for (let u = 0; u <= 1; u += 0.05) for (let s = 0; s <= 1; s += 0.1) expect(pageAt(s, u)[1]).toBeGreaterThan(-0.02);
  });
});

describe("start lights", () => {
  const run = (l: StartLights, seconds: number, here = true, still = true) => Array.from({ length: Math.round(seconds * 60) }, () => l.update(here, still, STEP)).filter(Boolean);

  it("count in a waiting car once per visit", () => {
    const l = new StartLights();
    expect(run(l, 8)).toEqual(["red", "red", "red", "red", "red", "go"]);
    expect(run(l, 8)).toEqual([]);
    run(l, 1, false);
    expect(run(l, 8)).toHaveLength(6);
  });

  it("start over after a false start", () => {
    const l = new StartLights();
    expect(run(l, 2)).toEqual(["red", "red"]);
    run(l, 0.1, true, false);
    expect(l.red).toBe(0);
    expect(run(l, 8)).toHaveLength(6);
  });
});

describe("ring of fire", () => {
  const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  it("knows a jump through it from a jump past it", () => {
    expect(throughHoop(p(HOOP.x - 0.3, HOOP.y, HOOP.z), p(HOOP.x + 0.3, HOOP.y, HOOP.z))).toBe(true);
    expect(throughHoop(p(HOOP.x - 0.3, HOOP.y + HOOP.r + 0.5, HOOP.z), p(HOOP.x + 0.3, HOOP.y + HOOP.r + 0.5, HOOP.z))).toBe(false);
    expect(throughHoop(p(HOOP.x - 0.6, HOOP.y, HOOP.z), p(HOOP.x - 0.3, HOOP.y, HOOP.z))).toBe(false);
    expect(throughHoop(p(HOOP.x - 30, HOOP.y, HOOP.z), p(HOOP.x + 30, HOOP.y, HOOP.z)), "travelling over the map").toBe(false);
  });

  it("is round", () => {
    for (let a = 0; a < 6; a += 0.5) {
      const [x, y, z] = onHoop(a, HOOP.r);
      expect(Math.hypot(x - HOOP.x, y - HOOP.y, z - HOOP.z)).toBeCloseTo(HOOP.r, 5);
    }
  });
});

it("a slack line hangs between its hooks", () => {
  const line = slack([0, 5, 0], [10, 5, 0], 0.8, 10);
  expect(line[0]).toEqual([0, 5, 0]);
  expect(line[10]).toEqual([10, 5, 0]);
  expect(line[5][1]).toBeCloseTo(4.2);
});
