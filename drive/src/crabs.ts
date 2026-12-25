// Crabs on the beach. They potter about near home, run from the car sideways, and dig in when it gets too close.
import * as THREE from "three";
import type { Site } from "./details";
import { Batch, at, blob, rod } from "./geo";
import { coast, groundHeight, inlandWater, outerCoast } from "./layout";
import { seeded } from "./noise";

interface Spot { x: number; z: number }

export interface Crab extends Spot {
  home: Spot;
  /** Direction it walks in, and the one its eyes point to */
  way: number;
  heading: number;
  side: 1 | -1;
  speed: number;
  /** Seconds until it thinks of something else */
  wait: number;
  /** 0 = out, 1 = dug in */
  hide: number;
  steps: number;
}

/** Little colonies along the beach: distance from the water line between 2.5 and 5.5 metres */
export const CRAB_HOMES: [number, number][] = (() => {
  const r = seeded(404);
  const homes: [number, number][] = [];
  for (const angle of [0.15, 0.62, 1.4, 2.0, 2.45, 2.95, 3.6, 4.25, 5.1, 5.75]) {
    for (let n = 0; n < 2; n++) {
      const a = angle + (r() - 0.5) * 0.07;
      const away = -2.5 - r() * 3;
      let d = 30;
      while (outerCoast(Math.cos(a) * d, Math.sin(a) * d) < away) d += 0.25;
      // Not where the river comes out
      if (inlandWater(Math.cos(a) * d, Math.sin(a) * d)[0] <= -20) homes.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
  }
  return homes;
})();

export const newCrab = (x: number, z: number, random: () => number): Crab => ({
  x, z, home: { x, z }, way: random() * 6.28, heading: random() * 6.28, side: random() < 0.5 ? 1 : -1, speed: 0, wait: random() * 3, hide: 0, steps: 0,
});

const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Returns true in the moment it starts to dig */
export function stepCrab(c: Crab, car: Spot, carSpeed: number, dt: number, random: () => number) {
  const [ax, az] = [c.x - car.x, c.z - car.z];
  const near = Math.hypot(ax, az);
  const scared = near < 3.5 || (near < 9 && carSpeed > 1.5);
  const before = c.hide;
  if (near < 2.4 || (c.hide > 0 && near < 8)) c.hide = Math.min(1, c.hide + dt * 5);
  else c.hide = Math.max(0, c.hide - dt * 0.7);
  if (c.hide > 0) {
    c.speed = 0;
    return before === 0;
  }

  const d = coast(c.x, c.z);
  if (scared) {
    // Away from the car, but neither into the sea nor up into the grass
    let [vx, vz] = [ax / (near || 1), az / (near || 1)];
    const e = 0.5;
    const [gx, gz] = [coast(c.x + e, c.z) - coast(c.x - e, c.z), coast(c.x, c.z + e) - coast(c.x, c.z - e)];
    const g = Math.hypot(gx, gz) || 1;
    const push = d > -1.6 ? -(d + 1.6) : d < -6.5 ? -(d + 6.5) : 0;
    vx += (gx / g) * THREE.MathUtils.clamp(push, -2, 2);
    vz += (gz / g) * THREE.MathUtils.clamp(push, -2, 2);
    c.way = Math.atan2(vx, vz);
    c.speed = 5.2;
    c.wait = 0.6;
  } else if ((c.wait -= dt) < 0) {
    const lost = Math.hypot(c.home.x - c.x, c.home.z - c.z) > 3.5;
    if (c.speed > 0 && !lost) {
      c.speed = 0;
      c.wait = 1 + random() * 4;
    } else {
      c.way = lost ? Math.atan2(c.home.x - c.x, c.home.z - c.z) + (random() - 0.5) * 0.6 : random() * 6.28;
      c.speed = lost ? 1 : 0.55;
      c.side = random() < 0.5 ? 1 : -1;
      c.wait = 0.6 + random() * 1.6;
    }
  }
  if (c.speed > 0) {
    c.x += Math.sin(c.way) * c.speed * dt;
    c.z += Math.cos(c.way) * c.speed * dt;
    c.steps += c.speed * dt;
    c.heading += angleTo(c.heading, c.way + (c.side * Math.PI) / 2) * Math.min(1, dt * 9);
  }
  return false;
}

const SHELL = "#d8432c";
const DARK = "#a92f22";

function bodyGeometry() {
  const b = new Batch();
  b.add(blob(0.2, 2), SHELL, at(0, 0.17, 0, 0, [1.25, 0.62, 0.95]));
  b.add(blob(0.17, 2), "#f0a27c", at(0, 0.13, 0.01, 0, [1.2, 0.5, 0.95]));
  for (const [x, z, r] of [[-0.09, -0.03, 0.03], [0.1, 0.02, 0.035], [0.01, -0.1, 0.028]]) b.add(blob(r, 1), DARK, at(x, 0.275, z, 0, [1, 0.5, 1]));
  for (const s of [-1, 1]) {
    b.add(rod([s * 0.06, 0.24, 0.13], [s * 0.075, 0.36, 0.17], 0.012, 5), SHELL);
    b.add(blob(0.034, 2), "#1c1418", at(s * 0.075, 0.375, 0.175));
    b.add(blob(0.011, 1), "#ffffff", at(s * 0.07, 0.39, 0.202));
    // Arm and claw: two fingers with a gap
    b.add(rod([s * 0.19, 0.17, 0.1], [s * 0.3, 0.2, 0.22], 0.026, 6), DARK);
    b.add(blob(0.075, 2), SHELL, at(s * 0.31, 0.21, 0.27, s * -0.5, [0.8, 0.75, 1.15]));
    b.add(blob(0.045, 1), SHELL, at(s * 0.3, 0.225, 0.37, s * -0.15, [0.5, 0.6, 1.5]));
    b.add(blob(0.04, 1), DARK, at(s * 0.245, 0.205, 0.35, s * -0.5, [0.45, 0.55, 1.35]));
  }
  return b.merged()[0];
}

/** Legs that are on the ground at the same time; the other half is its mirror image */
function legGeometry(mirror: 1 | -1) {
  const b = new Batch();
  for (const [i, z] of [-0.12, -0.04, 0.05].entries()) {
    const s = (i % 2 ? 1 : -1) * mirror;
    b.add(rod([s * 0.18, 0.15, z], [s * 0.33, 0.22, z * 1.7], 0.018, 5), SHELL);
    b.add(rod([s * 0.33, 0.22, z * 1.7], [s * 0.42, 0, z * 2.1], 0.014, 5), DARK);
  }
  return b.merged()[0];
}

export class Crabs {
  private random = seeded(11);
  private list = CRAB_HOMES.map(([x, z]) => newCrab(x, z, this.random));
  private body: THREE.InstancedMesh;
  private legs: THREE.InstancedMesh[];
  private pose = new THREE.Object3D();
  private rock = new THREE.Object3D();
  private m = new THREE.Matrix4();

  constructor(site: Site) {
    this.body = site.instanced(bodyGeometry(), this.list.length);
    this.legs = ([1, -1] as const).map((mirror) => site.instanced(legGeometry(mirror), this.list.length));
    this.pose.add(this.rock);
  }

  update(dt: number, car: THREE.Vector3, carSpeed: number, dig: (x: number, y: number, z: number) => void) {
    this.list.forEach((c, i) => {
      if (stepCrab(c, car, carSpeed, dt, this.random)) dig(c.x, groundHeight(c.x, c.z), c.z);
      const { pose, rock } = this;
      const running = Math.min(1, c.speed);
      pose.position.set(c.x, groundHeight(c.x, c.z) - c.hide * 0.6 + Math.abs(Math.sin(c.steps * 13)) * 0.025 * running, c.z);
      pose.rotation.y = c.heading;
      pose.scale.setScalar(1.25);
      rock.rotation.set(0, 0, Math.sin(c.steps * 13) * 0.06 * running);
      pose.updateMatrixWorld();
      this.body.setMatrixAt(i, rock.matrixWorld);
      this.legs.forEach((legs, k) => {
        const swing = c.steps * 13 + k * Math.PI;
        rock.rotation.set(Math.cos(swing) * 0.22 * running, 0, Math.sin(swing) * 0.2 * running);
        rock.updateMatrixWorld();
        legs.setMatrixAt(i, this.m.copy(rock.matrixWorld));
      });
    });
    for (const mesh of [this.body, ...this.legs]) mesh.instanceMatrix.needsUpdate = true;
  }
}
