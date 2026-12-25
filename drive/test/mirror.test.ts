import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Mirror } from "../src/mirror";

const WATER = { x: 3, z: -8, hx: 5, hz: 3 };
const LEVEL = 0.4;

function eye(target = new THREE.Vector3(0, 0, -4)) {
  const camera = new THREE.PerspectiveCamera(36, 1.7, 0.5, 400);
  camera.position.set(4, 20, 20);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

describe("mirror on the pond", () => {
  it("shows at every spot of the water what a ray bounced there would hit", () => {
    const mirror = new Mirror(WATER, LEVEL);
    const camera = eye();
    expect(mirror.aim(camera)).toBe(true);
    for (const [x, z] of [[3, -8], [-1.5, -10], [7, -5.5]]) {
      const spot = new THREE.Vector3(x, LEVEL, z);
      const ray = spot.clone().sub(camera.position).normalize();
      ray.y = -ray.y;
      const hit = spot.clone().addScaledVector(ray, 7);
      const uv = spot.clone().applyMatrix4(mirror.uniforms.uMirrorMatrix.value);
      const drawn = hit.project(mirror.camera);
      expect(drawn.x * 0.5 + 0.5).toBeCloseTo(uv.x, 4);
      expect(drawn.y * 0.5 + 0.5).toBeCloseTo(uv.y, 4);
      for (const v of [uv.x, uv.y]) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
      expect(drawn.z).toBeGreaterThan(-1);
      expect(drawn.z).toBeLessThan(1);
    }
  });

  it("cuts off what lies under the water", () => {
    const mirror = new Mirror(WATER, LEVEL);
    mirror.aim(eye());
    expect(new THREE.Vector3(3, LEVEL - 0.3, -8).project(mirror.camera).z).toBeLessThan(-1);
    expect(new THREE.Vector3(3, LEVEL + 0.3, -8).project(mirror.camera).z).toBeGreaterThan(-1);
  });

  it("does nothing while the water is out of sight", () => {
    expect(new Mirror(WATER, LEVEL).aim(eye(new THREE.Vector3(60, 0, 40)))).toBe(false);
  });
});
