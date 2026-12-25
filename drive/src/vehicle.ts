// Off-roader physics: a box on four suspension rays with long, soft travel and four-wheel
// drive. No three.js here, so it can be tested in Node.
import RAPIER from "@dimforge/rapier3d-compat";

export interface DriveInput {
  /** -1 (reverse) to 1 (forward) */
  throttle: number;
  /** -1 (left) to 1 (right) */
  steer: number;
  brake: boolean;
  boost: boolean;
  /** Held: the suspension crouches. Let go: the car hops */
  hop: boolean;
}

export const NO_INPUT: DriveInput = { throttle: 0, steer: 0, brake: false, boost: false, hop: false };

export const WHEEL_RADIUS = 0.44;
export const WHEEL_WIDTH = 0.36;
const REST = 0.42;
const HARD_Y = 0.06;
/** Body origin above the ground when standing still */
export const RIDE_HEIGHT = 0.672;
/** Local wheel positions: front left, front right, rear left, rear right */
export const WHEELS: [number, number][] = [[0.78, 1.05], [-0.78, 1.05], [0.78, -1.05], [-0.78, -1.05]];

/** A little heavier than real, so jumps feel snappy at this scale */
export const GRAVITY = { x: 0, y: -14, z: 0 };
const MASS = 420;
const TOP_SPEED = 14;
const BOOST_SPEED = 24;
const REVERSE_SPEED = 7;
const DT = 1 / 60;
/** Fresh snow: how much of its hold each end loses, how wide the tail may swing (radians), and how firmly it is caught */
const SNOW = { front: 0.55, rear: 0.68, power: 0.04, side: 0.7, wide: 0.24, back: 18000, calm: 2700 };
/** Hop: how long a full crouch takes, how deep it goes, and the upward speed after a tap and on top of that after a full crouch */
const HOP = { time: 0.5, depth: 0.17, tap: 2.9, full: 2.9 };

export class Vehicle {
  readonly body: RAPIER.RigidBody;
  /** Forward speed in m/s, negative in reverse */
  speed = 0;
  steering = 0;
  grounded = 0;
  sliding = false;
  /** 0 = dry ground, 1 = fresh snow */
  slick = 0;
  /** Upward speed gained by a hop in this very step, otherwise 0 */
  hopped = 0;
  private crouch = 0;
  private controller: RAPIER.DynamicRayCastVehicleController;
  private shell: RAPIER.Collider[];

  constructor(private world: RAPIER.World, x: number, z: number, heading: number) {
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setCanSleep(false)
        .setCcdEnabled(true)
        .setLinearDamping(0.05)
        .setAngularDamping(0.8)
        .setAdditionalMassProperties(MASS, { x: 0, y: -0.3, z: 0 }, { x: 330, y: 380, z: 190 }, { x: 0, y: 0, z: 0, w: 1 })
    );
    const lower = RAPIER.ColliderDesc.roundCuboid(0.68, 0.24, 1.44, 0.08).setTranslation(0, 0.26, 0);
    const cabin = RAPIER.ColliderDesc.roundCuboid(0.56, 0.3, 0.8, 0.08).setTranslation(0, 0.9, -0.4);
    this.shell = [lower, cabin].map((c) => world.createCollider(c.setDensity(0).setFriction(0.3).setRestitution(0.15), this.body));

    this.controller = world.createVehicleController(this.body);
    this.controller.indexUpAxis = 1;
    this.controller.setIndexForwardAxis = 2;
    WHEELS.forEach(([wx, wz], i) => {
      this.controller.addWheel({ x: wx, y: HARD_Y, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, REST, WHEEL_RADIUS);
      this.controller.setWheelSuspensionStiffness(i, 26);
      this.controller.setWheelSuspensionCompression(i, 2.0);
      this.controller.setWheelSuspensionRelaxation(i, 2.8);
      this.controller.setWheelMaxSuspensionTravel(i, 0.38);
      this.controller.setWheelMaxSuspensionForce(i, 14000);
    });
    this.place(x, z, heading);
  }

  /** Put the vehicle on its wheels at a spot, standing still */
  place(x: number, z: number, heading: number, y = RIDE_HEIGHT + 0.25) {
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steering = this.crouch = 0;
  }

  /** Call once per physics step, before world.step() */
  update(input: DriveInput) {
    const c = this.controller;
    const v = this.speed;
    const top = input.boost ? BOOST_SPEED : TOP_SPEED;

    // Less lock at speed: full lock at 80 km/h would roll a real one too
    const lock = 0.62 / (1 + Math.max(0, Math.abs(v) - 3) * 0.17);
    this.steering += (-input.steer * lock - this.steering) * 0.18;

    let force = 0;
    let brake = 0;
    if (input.throttle > 0) {
      if (v < -0.5) brake = 20;
      else if (v < top) force = input.throttle * (input.boost ? 6200 : 4000) * (1 - Math.max(0, v / top) ** 3);
    } else if (input.throttle < 0) {
      if (v > 0.5) brake = 20;
      else if (v > -REVERSE_SPEED) force = input.throttle * 2600;
    } else {
      brake = 2.2;
    }
    // Above the current top speed (boost just released): ease down
    if (v > top + 0.5 && brake === 0) brake = 2.5;

    this.hopped = 0;
    if (input.hop) this.crouch = Math.min(1, Math.max(0.01, this.crouch + DT / HOP.time));
    else if (this.crouch) {
      if (this.grounded > 1) {
        this.hopped = HOP.tap + HOP.full * this.crouch;
        const { x, y, z } = this.body.linvel();
        this.body.setLinvel({ x, y: Math.max(0, y) + this.hopped, z }, true);
      }
      this.crouch = 0;
    }

    for (let i = 0; i < 4; i++) {
      const rear = i > 1;
      c.setWheelSuspensionRestLength(i, REST - HOP.depth * this.crouch);
      c.setWheelSteering(i, rear ? 0 : this.steering);
      c.setWheelEngineForce(i, force / 4);
      c.setWheelBrake(i, (input.brake ? (rear ? 18 : 5) : brake) * (1 - 0.5 * this.slick));
      // Hand brake lets the tail slide out. In snow it wanders by itself, and more so under power
      const loose = this.slick * (rear ? SNOW.rear + SNOW.power * Math.abs(input.throttle) : SNOW.front);
      c.setWheelFrictionSlip(i, (input.brake && rear ? 1.0 : 2.6) * (1 - loose));
      c.setWheelSideFrictionStiffness(i, (input.brake && rear ? 0.35 : 0.9) * (1 - SNOW.side * loose));
    }
    c.updateVehicle(DT, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, (col) => col.parent()?.handle !== this.body.handle);

    this.grounded = 0;
    for (let i = 0; i < 4; i++) if (c.wheelIsInContact(i)) this.grounded++;

    const q = this.body.rotation();
    const lv = this.body.linvel();
    const fx = 2 * (q.x * q.z + q.w * q.y);
    const fy = 2 * (q.y * q.z - q.w * q.x);
    const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    this.speed = lv.x * fx + lv.y * fy + lv.z * fz;
    const side = Math.hypot(lv.x, lv.z) ** 2 - (lv.x * fx + lv.z * fz) ** 2;
    this.sliding = this.grounded > 1 && side > 6;

    // A good driver steers against a slide before it becomes a spin
    if (this.slick > 0 && this.grounded > 1 && this.speed > 3) {
      const drift = Math.asin(Math.max(-1, Math.min(1, (lv.x * fz - lv.z * fx) / Math.hypot(lv.x, lv.z))));
      const over = drift - Math.max(-SNOW.wide, Math.min(SNOW.wide, drift));
      if (over) this.body.applyTorqueImpulse({ x: 0, y: this.slick * (over * SNOW.back - this.body.angvel().y * SNOW.calm) * DT, z: 0 }, true);
    }
  }

  /** Heading in radians: 0 = south (+z), PI / 2 = east (+x) */
  heading() {
    const q = this.body.rotation();
    return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
  }

  /** 1 = upright, 0 = on its side, -1 = on its roof */
  upright() {
    const q = this.body.rotation();
    return 1 - 2 * (q.x * q.x + q.z * q.z);
  }

  /** Where a wheel touches the ground, if it does */
  contact(i: number) {
    return this.controller.wheelIsInContact(i) ? this.controller.wheelContactPoint(i) : null;
  }

  /** Where the bodywork (not the wheels) touches something right now. solid: a thing that cannot move */
  touches() {
    const found: { x: number; y: number; z: number; solid: boolean }[] = [];
    for (const mine of this.shell) {
      this.world.contactPairsWith(mine, (other) => {
        const solid = other.parent()?.isFixed() ?? true;
        this.world.contactPair(mine, other, (m) => {
          for (let i = 0; i < m.numSolverContacts(); i++) {
            const p = m.solverContactPoint(i);
            if (p) found.push({ x: p.x, y: p.y, z: p.z, solid });
          }
        });
      });
    }
    return found;
  }

  /** Suspension length of a wheel, for drawing it */
  wheelY(i: number) {
    return HARD_Y - (this.controller.wheelSuspensionLength(i) ?? REST);
  }

  dispose() {
    this.world.removeVehicleController(this.controller);
  }
}
