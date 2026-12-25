import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DUNES, duneBall } from "../src/layout";
import { GRAVITY, NO_INPUT, RIDE_HEIGHT, Vehicle, type DriveInput } from "../src/vehicle";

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

  it("leans out of a corner, squats and dives, but never much", () => {
    const tilt = () => {
      const { x, y, z, w } = car.body.rotation();
      return { nose: 2 * (w * x - y * z), side: 2 * (x * y + w * z) };
    };
    const seen = { squat: 0, dive: 0, lean: 0 };
    run(1, { throttle: 1 }, () => (seen.squat = Math.min(seen.squat, tilt().nose)));
    run(2, { throttle: 1 });
    run(0.8, { throttle: -1 }, () => (seen.dive = Math.max(seen.dive, tilt().nose)));
    run(3, { throttle: 1 });
    run(1, { throttle: 1, steer: 1 }, () => (seen.lean = Math.max(seen.lean, Math.acos(car.upright()))));
    for (const angle of [-seen.squat, seen.dive, seen.lean]) {
      expect(angle).toBeGreaterThan(0.05);
      expect(angle).toBeLessThan(0.16);
    }
  });

  it.each([[1, false], [-1, false], [1, true], [-1, true]])("holds a drift for as long as the hand brake is pulled (steer %i, boost %s)", (steer, boost) => {
    run(4, { throttle: 1, boost });
    const from = Math.hypot(car.body.linvel().x, car.body.linvel().z);
    run(0.6, { throttle: 1, boost, steer, brake: true });
    let [least, most] = [9, 0];
    run(1.2, { throttle: 1, boost, steer, brake: true }, () => {
      least = Math.min(least, car.slip * steer);
      most = Math.max(most, car.slip * steer);
    });
    expect(least).toBeGreaterThan(0.5);
    expect(most).toBeLessThan(0.85);
    expect(Math.hypot(car.body.linvel().x, car.body.linvel().z)).toBeGreaterThan(from * 0.7);
    // Let go: it glides back into line, without swinging over to the other side
    let over = 0;
    run(1.2, { throttle: 1, boost }, () => (over = Math.max(over, -car.slip * steer)));
    expect(Math.abs(car.slip)).toBeLessThan(0.05);
    expect(over).toBeLessThan(0.15);
    expect(car.speed).toBeGreaterThan(from * 0.7);
  });

  it("swings from one drift into the other", () => {
    run(4, { throttle: 1, boost: true });
    run(0.9, { throttle: 1, boost: true, steer: 1, brake: true });
    expect(car.slip).toBeGreaterThan(0.5);
    run(1, { throttle: 1, boost: true, steer: -1, brake: true });
    expect(car.slip).toBeLessThan(-0.5);
    expect(car.upright()).toBeGreaterThan(0.95);
  });

  it("the hand brake stops the car when it goes straight, even with the foot down", () => {
    run(3, { throttle: 1 });
    run(1.6, { throttle: 1, brake: true });
    expect(Math.abs(car.speed)).toBeLessThan(0.5);
  });

  /** Drives at a wall. angle 0 = straight into it. Passes hits on to recoil() like the game does */
  const wall = (angle: number, speed: number, seconds: number) => {
    world.createCollider(RAPIER.ColliderDesc.cuboid(80, 2, 0.5).setTranslation(0, 2, 8));
    car.place(0, angle ? 1 : -2, angle);
    run(0.4);
    car.body.setLinvel({ x: Math.sin(angle) * speed, y: 0, z: Math.cos(angle) * speed }, true);
    const seen = { upright: 1, back: 0, nose: 0, touched: false, height: 0 };
    let last = car.body.linvel();
    let since = 1;
    run(seconds, { throttle: 1, boost: speed > 14 }, () => {
      const v = car.body.linvel();
      const { x, y, z, w } = car.body.rotation();
      seen.touched ||= car.touches().some((t) => t.solid);
      since += 1 / 60;
      if (Math.hypot(v.x - last.x, v.z - last.z) > 2.4 && since > 0.25) {
        since = 0;
        car.recoil(v.x - last.x, v.z - last.z);
      }
      last = car.body.linvel();
      seen.upright = Math.min(seen.upright, car.upright());
      seen.back = Math.min(seen.back, v.z);
      seen.nose = Math.max(seen.nose, 2 * (w * x - y * z));
      seen.height = Math.max(seen.height, car.body.translation().y);
    });
    return seen;
  };

  it.each([[35, 14], [35, 23], [50, 14], [50, 23], [63, 14], [63, 23], [80, 23]])("glances off a wall at %i degrees and %i m/s, and drives on along it", (degrees, speed) => {
    const angle = (degrees * Math.PI) / 180;
    const { upright, touched, height } = wall(angle, speed, 1.5);
    expect(touched).toBe(true);
    expect(upright).toBeGreaterThan(0.95);
    expect(height).toBeLessThan(RIDE_HEIGHT + 0.3);
    expect(car.body.linvel().x).toBeGreaterThan(Math.sin(angle) * speed * 0.8);
  });

  it.each([15, 22, 28, 35, 42, 60, 75])("does not climb a wall it keeps pushing against (%i degrees)", (degrees) => {
    for (const speed of [10, 15, 20]) {
      expect(wall((degrees * Math.PI) / 180, speed, 4).upright).toBeGreaterThan(0.9);
    }
  });

  it.each([14, 23])("bounces off a wall it hits head-on at %i m/s, nose down", (speed) => {
    const { upright, back, nose } = wall(0, speed, 0.9);
    expect(back).toBeLessThan(-1);
    expect(back).toBeGreaterThan(-7);
    expect(nose).toBeGreaterThan(0.04);
    expect(upright).toBeGreaterThan(0.95);
  });

  it("does not take the ground, a log or a dune for a crash", () => {
    const log = RAPIER.ColliderDesc.capsule(3, 0.32).setTranslation(0, 0, 10);
    world.createCollider(log.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }));
    car.place(0, 0, 0, RIDE_HEIGHT + 1.5);
    run(1.2, {}, () => expect(car.touches()).toHaveLength(0));
    run(2, { throttle: 1 }, () => expect(car.touches()).toHaveLength(0));
    expect(car.body.translation().z).toBeGreaterThan(10);
  });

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
