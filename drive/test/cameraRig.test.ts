import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { CameraRig } from "../src/cameraRig";

beforeAll(() => {
  (globalThis as { innerHeight?: number }).innerHeight = 900;
});

const canvas = { addEventListener() {} } as unknown as HTMLCanvasElement;

/** Follows a car that drives off to the south, and says where the picture ends up */
function follow(speed: number, seconds: number, { calm = false, hz = 60, bump = false } = {}) {
  const rig = new CameraRig(canvas, calm);
  rig.resize(1.8);
  rig.begin();
  const car = new THREE.Vector3(0, 0.67, 0);
  rig.snap(car);
  let time = 0;
  const go = (s: number, each?: () => void) => {
    for (let i = 0; i < s * hz; i++) {
      car.z += speed / hz;
      rig.update(car, { x: 0, z: speed }, null, false, (time += 1 / hz), 1 / hz);
      each?.();
    }
  };
  go(seconds);
  if (bump) rig.bump(0, 0, 0, 7);
  return { rig, car, go };
}

describe("driving camera", () => {
  it("looks ahead of the car, further when it goes faster, but keeps it in the picture", () => {
    const [slow, fast] = [8, 23].map((v) => {
      const { rig, car } = follow(v, 6);
      return rig.focus.z - car.z;
    });
    expect(slow).toBeGreaterThan(0.8);
    expect(fast).toBeGreaterThan(slow + 1.5);
    expect(fast).toBeLessThan(7);
  });

  it("opens the lens at speed and closes it again", () => {
    expect(follow(0, 3).rig.camera.fov).toBeCloseTo(36, 1);
    expect(follow(10, 5).rig.camera.fov).toBeCloseTo(36, 1);
    expect(follow(23, 5).rig.camera.fov).toBeGreaterThan(41);
  });

  it("shows the same thing at 60 and at 240 pictures a second", () => {
    const [a, b] = [60, 240].map((hz) => {
      const { rig, car } = follow(20, 3, { hz });
      return [rig.focus.z - car.z, rig.camera.position.z - car.z];
    });
    expect(Math.abs(a[0] - b[0])).toBeLessThan(0.35);
    expect(Math.abs(a[1] - b[1])).toBeLessThan(0.35);
  });

  it.each([60, 20, 8])("is thrown forward by a crash and settles within a second (%i Hz)", (hz) => {
    const still = follow(0, 4, { hz }).rig.camera.position.z;
    const { rig, go } = follow(0, 4, { hz, bump: true });
    let far = 0;
    go(1, () => (far = Math.max(far, Math.abs(rig.camera.position.z - still))));
    expect(far).toBeGreaterThan(0.1);
    expect(far).toBeLessThan(1);
    expect(Math.abs(rig.camera.position.z - still)).toBeLessThan(0.05);
  });

  it("does not jerk for visitors who ask for reduced motion", () => {
    const still = follow(0, 4, { calm: true }).rig.camera.position.z;
    const { rig, go } = follow(0, 4, { calm: true, bump: true });
    go(0.2, () => expect(rig.camera.position.z).toBeCloseTo(still, 3));
  });
});
