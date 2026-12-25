import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DUNES, duneBall } from "../src/layout";
import { GRAVITY, NO_INPUT, Vehicle, type DriveInput } from "../src/vehicle";

let world: RAPIER.World;
let car: Vehicle;

const run = (seconds: number, input: Partial<DriveInput> = {}, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    car.update({ ...NO_INPUT, ...input });
    world.step();
    each?.();
  }
};

beforeAll(() => RAPIER.init());

beforeEach(() => {
  world = new RAPIER.World(GRAVITY);
  world.createCollider(RAPIER.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0));
  car = new Vehicle(world, 0, 0, 0);
  run(1);
});

describe("off-roader", () => {
  it("rests on all wheels, level and still", () => {
    expect(car.grounded).toBe(4);
    expect(car.upright()).toBeGreaterThan(0.999);
    const before = car.body.translation();
    run(3);
    const after = car.body.translation();
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.02);
    expect(Math.abs(after.y - before.y)).toBeLessThan(0.01);
  });

  it("drives forward briskly and respects its top speed", () => {
    run(2, { throttle: 1 });
    expect(car.speed).toBeGreaterThan(8);
    expect(car.body.translation().z).toBeGreaterThan(8);
    run(8, { throttle: 1 });
    expect(car.speed).toBeGreaterThan(11);
    expect(car.speed).toBeLessThan(15);
  });

  it("boost is clearly faster, and speed comes back down after it", () => {
    run(5, { throttle: 1, boost: true });
    expect(car.speed).toBeGreaterThan(17);
    run(4, { throttle: 1 });
    expect(car.speed).toBeLessThan(15.5);
  });

  it("steers the way it is told", () => {
    run(1, { throttle: 1 });
    run(0.8, { throttle: 1, steer: 1 });
    // Facing south, right is west: heading goes negative
    expect(car.heading()).toBeLessThan(-0.4);
    expect(car.body.translation().x).toBeLessThan(0);
  });

  it("stops with the brake key and by pulling back, then reverses", () => {
    run(3, { throttle: 1 });
    run(2, { brake: true });
    expect(Math.abs(car.speed)).toBeLessThan(0.5);
    run(3, { throttle: 1 });
    run(1.6, { throttle: -1 });
    expect(car.speed).toBeLessThan(1);
    run(2, { throttle: -1 });
    expect(car.speed).toBeLessThan(-3);
    expect(car.speed).toBeGreaterThan(-8.5);
  });

  it.each([[1, false], [-1, false], [1, true], [-1, true]])(
    "stays on its wheels in a full-lock turn at top speed (steer %i, boost %s)",
    (steer, boost) => {
      run(5, { throttle: 1, boost });
      let lowest = 1;
      run(4, { throttle: 1, boost, steer }, () => (lowest = Math.min(lowest, car.upright())));
      expect(lowest).toBeGreaterThan(0.85);
    }
  );

  it("stays on its wheels in a hand-brake slide", () => {
    run(5, { throttle: 1, boost: true });
    let lowest = 1;
    let slid = false;
    run(2, { brake: true, steer: 1 }, () => {
      lowest = Math.min(lowest, car.upright());
      slid ||= car.sliding;
    });
    expect(slid).toBe(true);
    expect(lowest).toBeGreaterThan(0.8);
  });

  it.each(DUNES.map((d) => [d[2], d[3]]))("climbs and jumps a dune (radius %d, height %d) without rolling", (r, h) => {
    const ball = duneBall(r, h);
    world.createCollider(RAPIER.ColliderDesc.ball(ball).setTranslation(1, h - ball, 30));
    let lowest = 1;
    let highest = 0;
    run(7, { throttle: 1, boost: true }, () => {
      lowest = Math.min(lowest, car.upright());
      highest = Math.max(highest, car.body.translation().y);
    });
    expect(highest).toBeGreaterThan(h);
    expect(lowest).toBeGreaterThan(0.6);
    expect(car.body.translation().z).toBeGreaterThan(40);
  });

  it("swings its tail in snow without spinning, and needs more room to stop", () => {
    const drift = () => {
      const { x, z } = car.body.linvel();
      const a = Math.atan2(x, z) - car.heading();
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    };
    const [dry, snow] = [0, 1].map((slick) => {
      car.slick = slick;
      car.place(0, 0, 0);
      run(1);
      run(2, { throttle: 1 });
      let widest = 0;
      run(4, { throttle: 0.7, steer: 1 }, () => (widest = Math.max(widest, drift())));
      run(1.5, { throttle: 0.7 });
      expect(drift()).toBeLessThan(0.05);
      car.place(0, 0, 0);
      run(1);
      run(2, { throttle: 1 });
      const from = car.body.translation().z;
      run(4, { brake: true });
      expect(Math.abs(car.speed)).toBeLessThan(0.3);
      return { widest, stop: car.body.translation().z - from };
    });
    expect(dry.widest).toBeLessThan(0.12);
    expect(snow.widest).toBeGreaterThan(0.2);
    expect(snow.widest).toBeLessThan(0.45);
    expect(snow.stop).toBeGreaterThan(dry.stop * 1.1);
  });

  it("crosses logs", () => {
    for (let i = 0; i < 4; i++) {
      const log = RAPIER.ColliderDesc.capsule(3, 0.32).setTranslation(0, 0, 10 + i * 3.5);
      world.createCollider(log.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }));
    }
    run(6, { throttle: 1 });
    expect(car.body.translation().z).toBeGreaterThan(25);
    expect(car.upright()).toBeGreaterThan(0.95);
  });

  it("place() puts a flipped vehicle back on its wheels", () => {
    car.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
    run(1);
    expect(car.upright()).toBeLessThan(0);
    car.place(5, 5, Math.PI / 2);
    run(1);
    expect(car.upright()).toBeGreaterThan(0.99);
    expect(car.heading()).toBeCloseTo(Math.PI / 2, 1);
  });

  /** Holds the hop key, lets go, and returns how far the body rose above where it stood */
  const hop = (seconds: number) => {
    run(1.5);
    const stand = car.body.translation().y;
    run(seconds, { hop: true });
    let top = 0;
    run(1.4, {}, () => (top = Math.max(top, car.body.translation().y - stand)));
    return top;
  };

  it("crouches while hop is held, and jumps higher the longer it was", () => {
    const stand = car.body.translation().y;
    run(0.6, { hop: true });
    expect(car.body.translation().y).toBeLessThan(stand - 0.06);
    run(1.4);
    const [tap, full] = [hop(0.05), hop(0.7)];
    expect(tap).toBeGreaterThan(0.25);
    expect(full).toBeGreaterThan(tap + 0.4);
    expect(full).toBeLessThan(2);
    run(1.5);
    expect(car.grounded).toBe(4);
    expect(car.upright()).toBeGreaterThan(0.99);
  });

  it("cannot hop again in the air", () => {
    car.place(0, 0, 0, 6);
    run(0.2, { hop: true });
    const falling = car.body.linvel().y;
    run(1 / 60);
    expect(car.body.linvel().y).toBeLessThan(falling);
    expect(car.hopped).toBe(0);
  });
});
