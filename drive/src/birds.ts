// Birds that sit about on the signs and on the road. They fly up when the car comes too fast or
// somebody uses the horn, circle a few times and settle down again.
import * as THREE from "three";
import { ARCH_Z, BILLBOARD_Z, BOOKS, CROSS_Z, LINK_Z, PROJECT_X, RING } from "./layout";
import { seeded } from "./noise";
import { rod, tint } from "./geo";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Vec3 = [number, number, number];

export interface Bird {
  /** Where it sits, or will sit after this flight, and where it came from: numbers of perches */
  perch: number;
  from: number;
  /** Seconds in the air. Below zero it has not noticed yet; null: it sits */
  air: number | null;
  /** This flight: how long, how often round, first direction, how wide and how high */
  length: number;
  turns: number;
  start: number;
  wide: number;
  high: number;
  p: THREE.Vector3;
  heading: number;
  climb: number;
  /** Seconds until it does something, and how far it is through a hop or a peck */
  wait: number;
  hop: number;
}

export interface Flock { perches: Vec3[]; ground: boolean; birds: Bird[] }

/** Along the top edge of something: middle, width, how many could sit there and how many do */
const row = (x: number, y: number, z: number, width: number, places: number, birds: number) => ({
  perches: Array.from({ length: places }, (_, i): Vec3 => [x + (i / (places - 1) - 0.5) * width, y, z]), ground: false, birds,
});

const HOMES: { perches: Vec3[]; ground: boolean; birds: number }[] = [
  row(PROJECT_X[0], 9.8, BILLBOARD_Z, 10, 8, 4),
  row(PROJECT_X[2], 9.8, BILLBOARD_Z, 10, 9, 6),
  row(PROJECT_X[3], 9.8, BILLBOARD_Z, 10, 8, 3),
  row(-RING.hx, 7.4, ARCH_Z[1], 9, 8, 5),
  row(-23, 4.95, -11, 5.6, 6, 3),
  row(23, 7.3, -16.2, 5.4, 6, 3),
  row(BOOKS.x + 6.6, 2.9, BOOKS.z + 0.6, 3.8, 5, 2),
  // On the road ahead of where the player starts, and between the link blocks on the boardwalk
  { perches: [[15, 0, 8.6], [16.4, 0, 11.6], [17.2, 0, 9.4], [18.5, 0, 10.8], [19.4, 0, 8.2], [20.3, 0, 12], [21.6, 0, 9.9], [22.4, 0, 11.3], [23.6, 0, 8.8]].map(([x, y, z]): Vec3 => [x, y, z - 10 + CROSS_Z]), ground: true, birds: 7 },
  { perches: [[4.4, 0.05, 42.6], [5.6, 0.05, 44.2], [6.9, 0.05, 43], [7.6, 0.05, 45.1], [5.1, 0.05, 45.8], [6.4, 0.05, 41.6]].map(([x, y, z]): Vec3 => [x, y, z - 42 + LINK_Z]), ground: true, birds: 4 },
];

export function newFlocks(random: () => number): Flock[] {
  return HOMES.map(({ perches, ground, birds }) => {
    const free = perches.map((_, i) => i);
    return {
      perches, ground,
      birds: Array.from({ length: birds }, () => {
        const [perch] = free.splice(Math.floor(random() * free.length), 1);
        return { perch, from: perch, air: null, length: 1, turns: 0, start: 0, wide: 0, high: 0, p: new THREE.Vector3(...perches[perch]), heading: random() * 6.28, climb: 0, wait: random() * 3, hop: 0 };
      }),
    };
  });
}

/** Where a bird is, `u` of the way through its flight */
function along(b: Bird, { perches }: Flock, u: number, out: THREE.Vector3) {
  const [ax, ay, az] = perches[b.from];
  const [bx, by, bz] = perches[b.perch];
  const s = u * u * (3 - 2 * u);
  const [up, a] = [Math.sin(Math.PI * u), b.start + b.turns * Math.PI * 2 * u];
  return out.set(ax + (bx - ax) * s + Math.cos(a) * up * b.wide, ay + (by - ay) * s + up * b.high, az + (bz - az) * s + Math.sin(a) * up * b.wide);
}

const before = new THREE.Vector3();

/** Returns true in the moment some of them take off */
export function stepFlock(flock: Flock, car: { x: number; y: number; z: number }, speed: number, horn: boolean, dt: number, random: () => number) {
  let startled = false;
  for (const b of flock.birds) {
    if (b.air !== null) {
      b.air += dt;
      if (b.air < 0) continue;
      const u = Math.min(1, b.air / b.length);
      before.copy(b.p);
      along(b, flock, u, b.p);
      const [dx, dz] = [b.p.x - before.x, b.p.z - before.z];
      if (Math.hypot(dx, dz) > 1e-4) b.heading = Math.atan2(dx, dz);
      b.climb = (b.p.y - before.y) / dt;
      if (u === 1) b.air = null;
      continue;
    }
    const [ax, az] = [b.p.x - car.x, b.p.z - car.z];
    const near = Math.hypot(ax, az, (b.p.y - car.y) * 0.6);
    if (near < 3.4 || (near < 10 && speed > 3) || (horn && near < 26)) {
      const free = flock.perches.map((_, i) => i).filter((i) => flock.birds.every((o) => o.perch !== i));
      b.from = b.perch;
      if (free.length) b.perch = free[Math.floor(random() * free.length)];
      // The closest ones go first, and all of them away from the car
      b.air = -(near * 0.03 + random() * 0.18);
      b.length = 4.6 + random() * 3;
      b.turns = (random() < 0.5 ? -1 : 1) * (0.8 + random() * 0.7);
      b.start = Math.atan2(az, ax) + (random() - 0.5) * 0.9;
      b.wide = 5 + random() * 4;
      b.high = (flock.ground ? 6.5 : 3) + random() * 2.5;
      b.hop = 0;
      startled = true;
      continue;
    }
    b.hop = Math.max(0, b.hop - dt * 4);
    if ((b.wait -= dt) < 0) {
      b.wait = 0.4 + random() * (flock.ground ? 1.4 : 3.5);
      b.hop = 1;
      if (random() < 0.6) b.heading += (random() - 0.5) * 2.4;
    }
  }
  return startled;
}

const TINTS = ["#f7f2ea", "#ffd24a", "#7fd0c4", "#f7f2ea", "#ff9a7a"];

export class Birds {
  readonly flocks: Flock[];
  private random = seeded(808);
  private bodies: THREE.InstancedMesh;
  private wings: THREE.InstancedMesh;

  constructor(group: THREE.Group, material: THREE.Material) {
    this.flocks = newFlocks(this.random);
    const count = this.flocks.reduce((n, f) => n + f.birds.length, 0);
    const ball = (r: Vec3, hex: string, x: number, y: number, z: number, tilt = 0) =>
      tint(new THREE.SphereGeometry(1, 10, 8), hex, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)), new THREE.Vector3(...r)));
    const body = mergeGeometries([
      ball([0.13, 0.14, 0.25], "#ffffff", 0, 0.24, 0, -0.35),
      ball([0.1, 0.1, 0.11], "#f2ece2", 0, 0.42, 0.17),
      tint(new THREE.ConeGeometry(0.035, 0.12, 6), "#e07b28", new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.41, 0.31)),
      tint(new THREE.BoxGeometry(0.13, 0.02, 0.26), "#8f8a94", new THREE.Matrix4().makeRotationX(0.3).setPosition(0, 0.2, -0.32)),
      ...[-1, 1].flatMap((s) => [ball([0.018, 0.018, 0.018], "#1a1420", s * 0.085, 0.45, 0.22), tint(rod([s * 0.05, 0.14, 0], [s * 0.05, 0, 0.02], 0.012, 4), "#c8662a")]),
    ])!;
    // A wing points along +x: broad at the shoulder, dark at the tip
    const wing = new THREE.BufferGeometry();
    wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.14, 0.3, 0.02, 0.15, 0, 0, -0.16, 0.3, 0.02, 0.15, 0.3, 0.02, -0.14, 0, 0, -0.16, 0.3, 0.02, 0.15, 0.62, 0, -0.1, 0.3, 0.02, -0.14], 3));
    wing.setAttribute("color", new THREE.Float32BufferAttribute([0, 1, 0, 1, 1, 0, 1, 2, 1].flatMap((k) => { const v = [0.75, 0.5, 0.12][k]; return [v, v, v * 1.05]; }), 3));
    wing.computeVertexNormals();
    this.bodies = new THREE.InstancedMesh(body, material, count);
    this.wings = new THREE.InstancedMesh(wing, material, count * 2);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      c.set(TINTS[Math.floor(this.random() * TINTS.length)]);
      this.bodies.setColorAt(i, c);
      this.wings.setColorAt(i * 2, c);
      this.wings.setColorAt(i * 2 + 1, c);
    }
    for (const mesh of [this.bodies, this.wings]) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  }

  /** took(x, z) is called for every flock that takes off */
  update(time: number, dt: number, car: THREE.Vector3, speed: number, horn: boolean, took: (x: number, z: number) => void) {
    if (dt <= 0) return;
    let i = 0;
    for (const flock of this.flocks) {
      if (stepFlock(flock, car, speed, horn, dt, this.random)) took(flock.birds[0].p.x, flock.birds[0].p.z);
      for (const b of flock.birds) this.draw(i++, b, flock.ground, time);
    }
    this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
  }

  private draw(i: number, b: Bird, ground: boolean, time: number) {
    const flying = b.air !== null && b.air >= 0;
    const jump = Math.sin(b.hop * Math.PI);
    spot.copy(b.p);
    if (flying) turn.set(-THREE.MathUtils.clamp(b.climb * 0.09, -0.5, 0.6) + 0.15, b.heading, Math.sign(b.turns) * -0.35);
    // On the ground they peck, on a sign they hop
    else if (ground) turn.set(jump * 1.05, b.heading, 0);
    else {
      turn.set(0, b.heading, 0);
      spot.y += jump * 0.13;
    }
    body.compose(spot, q.setFromEuler(turn), size);
    this.bodies.setMatrixAt(i, body);
    // Hard work on the way up, long glides on the way down
    const effort = b.climb > -0.6 ? 1 : 0.25;
    const beat = Math.sin(time * 24 + i * 1.7) * 0.95 * effort + 0.18;
    for (const s of [0, 1]) {
      const side = s ? -1 : 1;
      if (flying) turn.set(0, 0, s ? Math.PI - beat : beat);
      else turn.set(-1.15, side * 1.42, s ? Math.PI : 0);
      wing.compose(joint.set(side * 0.1, 0.32, 0.06), q.setFromEuler(turn), one);
      this.wings.setMatrixAt(i * 2 + s, wing.premultiply(body));
    }
  }
}

const [body, wing] = [new THREE.Matrix4(), new THREE.Matrix4()];
const [spot, joint, one] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
const size = new THREE.Vector3(1.25, 1.25, 1.25);
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const q = new THREE.Quaternion();
