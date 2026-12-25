// The dog at the camp. It sleeps by the fire, gets up when the car comes, says hello, and never gets run over.
import * as THREE from "three";
import { Batch, at, rod } from "./geo";
import { DOG, FIRE } from "./layout";

export interface Dog {
  x: number; z: number;
  heading: number;
  speed: number;
  /** 0 = asleep, 1 = on its feet */
  up: number;
  /** 0 to 1, how glad it is */
  glad: number;
  /** Seconds it stays awake, and seconds the car has been standing next to it */
  awake: number;
  company: number;
  steps: number;
}

export const newDog = (): Dog => ({ x: DOG.x, z: DOG.z, heading: 0.9, speed: 0, up: 0, glad: 0, awake: 0, company: 0, steps: 0 });

const FIRE_ROOM = 1.7;
const turnTo = (from: number, to: number, by: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-by, Math.min(by, d));
};

/** "friend": the car has stood still next to it for a while. "bark": it has just seen the car, or answers the horn */
export function stepDog(d: Dog, car: { x: number; z: number }, vx: number, vz: number, horn: boolean, dt: number): "friend" | "bark" | null {
  const [rx, rz] = [d.x - car.x, d.z - car.z];
  const near = Math.hypot(rx, rz);
  const speed = Math.hypot(vx, vz);
  let news: "friend" | "bark" | null = null;

  // Where the car passes it within the next second and a bit
  const t = speed > 0.5 ? Math.max(0, Math.min(1.3, (rx * vx + rz * vz) / (speed * speed))) : 0;
  let [mx, mz] = [rx - vx * t, rz - vz * t];
  const miss = Math.hypot(mx, mz);
  const danger = near < 2.7 || (miss < 3 && speed > 1.5 && near < speed * 1.3 + 3);

  if (near < 14 || (horn && near < 30)) {
    if (d.awake <= 0 || (horn && near < 30)) news = "bark";
    d.awake = 5;
  } else d.awake -= dt;

  let goal = 0;
  if (danger) {
    if (miss < 0.05) [mx, mz] = speed > 0.5 ? [-vz, vx] : [1, 0];
    const l = Math.hypot(mx, mz);
    [mx, mz] = [mx / l, mz / l];
    d.up = 1;
    d.heading = turnTo(d.heading, Math.atan2(mx, mz), dt * 25);
    d.speed = 8.5;
    d.x += mx * d.speed * dt;
    d.z += mz * d.speed * dt;
  } else {
    d.up = Math.max(0, Math.min(1, d.up + (d.awake > 0 || Math.hypot(d.x - DOG.x, d.z - DOG.z) > 0.4 ? dt * 2.2 : -dt * 0.9)));
    // Up to the car, but not further from its place than it likes to be
    let [gx, gz] = [DOG.x, DOG.z];
    if (d.awake > 0 && near < 14) {
      const far = Math.hypot(car.x - DOG.x, car.z - DOG.z);
      const reach = Math.max(0, Math.min(DOG.roam, far - 3.4));
      gx += ((car.x - DOG.x) / (far || 1)) * reach;
      gz += ((car.z - DOG.z) / (far || 1)) * reach;
    }
    const [dx, dz] = [gx - d.x, gz - d.z];
    const left = Math.hypot(dx, dz);
    if (d.up === 1 && left > 0.3) goal = Math.min(2.6, left * 2.5);
    d.speed += (goal - d.speed) * Math.min(1, dt * 8);
    if (goal) {
      d.heading = turnTo(d.heading, Math.atan2(dx, dz), dt * 7);
      d.x += (dx / left) * d.speed * dt;
      d.z += (dz / left) * d.speed * dt;
    } else if (d.up > 0.6 && near < 14) d.heading = turnTo(d.heading, Math.atan2(-rx, -rz), dt * 5);
  }
  // Round the fire, not through it
  const [fx, fz] = [d.x - FIRE.x, d.z - FIRE.z];
  const f = Math.hypot(fx, fz);
  if (f < FIRE_ROOM) {
    d.x = FIRE.x + (fx / (f || 1)) * FIRE_ROOM;
    d.z = FIRE.z + (fz / (f || 1)) * FIRE_ROOM;
  }
  d.steps += d.speed * dt;
  d.glad += ((near < 10 && !danger && d.up === 1 ? 1 : 0) - d.glad) * Math.min(1, dt * 3);
  const before = d.company;
  d.company = near < 7.5 && speed < 0.6 && d.up === 1 ? d.company + dt : 0;
  if (before < 1.5 && d.company >= 1.5) news = "friend";
  return news;
}

const COAT = "#d98a3d";
const PALE = "#fbe9cf";
const DARK = "#2a1c1c";

export class DogModel {
  readonly dog = newDog();
  private root = new THREE.Group();
  private body: THREE.Mesh;
  private head: THREE.Mesh;
  private tail: THREE.Mesh;
  private legs: THREE.Mesh[];
  /** Seconds since it barked */
  private bark = 9;

  constructor(group: THREE.Group, material: THREE.Material) {
    const ball = (b: Batch, r: [number, number, number], hex: string, x: number, y: number, z: number, rx = 0) => b.add(new THREE.SphereGeometry(1, 14, 10), hex, at(x, y, z, 0, r, rx));
    const mesh = (b: Batch) => {
      const m = new THREE.Mesh(b.merged()[0], material);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const body = new Batch();
    ball(body, [0.2, 0.2, 0.34], COAT, 0, 0, -0.14);
    ball(body, [0.225, 0.24, 0.3], COAT, 0, 0.02, 0.18);
    ball(body, [0.17, 0.2, 0.2], PALE, 0, -0.03, 0.3);
    ball(body, [0.15, 0.13, 0.36], PALE, 0, -0.1, -0.02);
    ball(body, [0.13, 0.2, 0.15], COAT, 0, 0.19, 0.36, 0.5);
    // Red scarf
    body.add(new THREE.TorusGeometry(0.155, 0.045, 8, 18), "#d3303f", at(0, 0.2, 0.38, 0, 1, Math.PI / 2 - 0.75));
    body.add(new THREE.ConeGeometry(0.11, 0.2, 3), "#d3303f", at(0, 0.03, 0.5, 0, [1, 1, 0.3], Math.PI - 0.35));

    const head = new Batch();
    ball(head, [0.185, 0.175, 0.19], COAT, 0, 0.05, 0.06);
    ball(head, [0.095, 0.08, 0.15], PALE, 0, -0.005, 0.25);
    ball(head, [0.12, 0.09, 0.1], PALE, 0, -0.03, 0.13);
    ball(head, [0.035, 0.03, 0.03], DARK, 0, 0.045, 0.39);
    for (const s of [-1, 1]) {
      ball(head, [0.024, 0.03, 0.02], DARK, s * 0.085, 0.09, 0.225);
      ball(head, [0.03, 0.022, 0.015], PALE, s * 0.085, 0.145, 0.205);
      head.add(new THREE.ConeGeometry(0.085, 0.2, 4), COAT, at(s * 0.12, 0.25, 0.0, s * 0.3, [1, 1, 0.55], -0.12, -s * 0.18));
      head.add(new THREE.ConeGeometry(0.05, 0.13, 4), "#f3b9a0", at(s * 0.12, 0.235, 0.03, s * 0.3, [1, 1, 0.4], -0.12, -s * 0.18));
    }

    // Tail curled over the back
    const tail = new Batch();
    const curl = Array.from({ length: 7 }, (_, i): [number, number, number] => { const a = i * 0.42; return [0, Math.sin(a) * 0.19, -0.16 + Math.cos(a) * 0.16]; });
    for (let i = 0; i < 6; i++) tail.add(rod(curl[i], curl[i + 1], 0.075 - i * 0.005, 8), i > 3 ? PALE : COAT).add(new THREE.SphereGeometry(0.075 - i * 0.005, 8, 6), i > 3 ? PALE : COAT, at(...curl[i + 1]));

    this.body = mesh(body);
    this.head = mesh(head);
    this.head.position.set(0, 0.33, 0.44);
    this.tail = mesh(tail);
    this.tail.position.set(0, 0.12, -0.42);
    this.body.add(this.head, this.tail);
    const leg = new Batch();
    leg.add(new THREE.CylinderGeometry(0.075, 0.052, 0.4, 9), COAT, at(0, -0.17, 0));
    ball(leg, [0.066, 0.05, 0.095], PALE, 0, -0.37, 0.025);
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
      const m = mesh(leg);
      m.position.set(sx * 0.125, -0.08, sz > 0 ? 0.27 : -0.3);
      this.body.add(m);
      return m;
    });
    this.root.add(this.body);
    this.root.scale.setScalar(1.45);
    group.add(this.root);
  }

  update(time: number, dt: number, car: THREE.Vector3, vx: number, vz: number, horn: boolean) {
    const d = this.dog;
    const news = stepDog(d, car, vx, vz, horn, dt);
    this.bark = news ? 0 : this.bark + dt;
    const { lerp, smoothstep } = THREE.MathUtils;
    const up = smoothstep(d.up, 0, 1);
    const run = Math.min(1, d.speed / 2);
    const beat = d.steps * 5.2;
    this.root.position.set(d.x, 0, d.z);
    this.root.rotation.y = d.heading;
    // Breathing while it sleeps, trotting when it walks, a hop with every bark
    const breath = Math.sin(time * 2.1) * (1 - up);
    const yap = Math.max(0, Math.sin(Math.min(1, this.bark / 0.2) * Math.PI)) + Math.max(0, Math.sin(THREE.MathUtils.clamp((this.bark - 0.28) / 0.2, 0, 1) * Math.PI));
    this.body.position.y = lerp(0.2, 0.47, up) + Math.abs(Math.sin(beat)) * 0.05 * run + yap * 0.05;
    this.body.rotation.x = -yap * 0.1;
    this.body.scale.set(1 + breath * 0.03, 1 + breath * 0.035, 1);
    this.head.position.y = lerp(0.03, 0.33, up);
    this.head.position.z = lerp(0.5, 0.44, up);
    this.head.rotation.set(lerp(0.12, -0.05, up) - yap * 0.45, lerp(0.35, Math.sin(time * 0.9) * 0.12, up), d.glad * Math.sin(time * 1.3) * 0.16 * (1 - run));
    this.tail.rotation.set(lerp(-1.1, 0, up), 0, 0);
    this.tail.rotation.y = d.glad * Math.sin(time * 17) * 0.75;
    this.legs.forEach((leg, i) => {
      const front = i < 2;
      const swing = Math.sin(beat + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.75 * run;
      leg.rotation.x = lerp(front ? -1.45 : 1.35, swing, up);
    });
    return news;
  }
}
