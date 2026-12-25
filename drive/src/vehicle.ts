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
/**
 * Drift: hand brake and steering together let the tail out. `wide` is the angle at full lock (radians), `in` and `out`
 * the seconds until the tail is loose and until it holds again.
 * `carry` is the push that keeps a drift on the gas going (m/s2)
 */
const DRIFT = { from: 5, wide: 0.68, in: 0.12, out: 0.75, grip: [0.75, 0.82], side: [0.3, 0.6], back: 14000, calm: 3200, after: 0.8, carry: 4.5 };
/** Weight moves when the car speeds up, slows down or turns: how high its centre feels (metres), and the most it takes (m/s2) */
const LEAN = { roll: 0.24, pitch: 0.6, most: 14, quick: 0.2 };
/** What a crash does to the car: spin in rad/s per m/s lost, forwards and sideways, the most of it, and how much it lifts */
const RECOIL = { pitch: 0.17, roll: 0.05, most: 2.4, lift: 0.07 };
/** Tyres stick out further than the body, so walls meet them first: radius and height of their bumpers */
const BUMPER = { r: 0.22, y: -0.12, out: 0.95 };
/** Hop: how long a full crouch takes, how deep it goes, and the upward speed after a tap and on top of that after a full crouch */
const HOP = { time: 0.5, depth: 0.17, tap: 2.9, full: 2.9 };

export class Vehicle {
  readonly body: RAPIER.RigidBody;
  /** Forward speed in m/s, negative in reverse */
  speed = 0;
  steering = 0;
  grounded = 0;
  sliding = false;
  /** How hard the tyres scrub over the ground, 0 to 1 */
  skid = 0;
  /** 0 = dry road, 1 = fresh snow */
  slick = 0;
  /** Upward speed gained by a hop in this very step, otherwise 0 */
  hopped = 0;
  /** 0 = tyres hold, 1 = tail fully loose */
  loose = 0;
  /** Angle between where the car points and where it goes, in radians. Positive: the tail is out to the right */
  slip = 0;
  /** Speed over the ground, whichever way the car points */
  private pace = 0;
  private crouch = 0;
  private lastV = { x: 0, y: 0, z: 0 };
  private push = { side: 0, ahead: 0 };
  private controller: RAPIER.DynamicRayCastVehicleController;
  private shell: RAPIER.Collider[];
  private tyres: RAPIER.Collider[];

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
    const smooth = (c: RAPIER.ColliderDesc, friction: number) => world.createCollider(c.setDensity(0).setFriction(friction).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0.2).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max), this.body);
    this.shell = [lower, cabin].map((c) => smooth(c, 0.15));
    this.tyres = WHEELS.map(([wx, wz]) => smooth(RAPIER.ColliderDesc.ball(BUMPER.r).setTranslation(Math.sign(wx) * (BUMPER.out - BUMPER.r), BUMPER.y, wz), 0.1));

    this.controller = world.createVehicleController(this.body);
    this.controller.indexUpAxis = 1;
    this.controller.setIndexForwardAxis = 2;
    WHEELS.forEach(([wx, wz], i) => {
      this.controller.addWheel({ x: wx, y: HARD_Y, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, REST, WHEEL_RADIUS);
      this.controller.setWheelSuspensionStiffness(i, 23);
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
    this.steering = this.crouch = this.loose = this.slip = 0;
    this.lastV = { x: 0, y: 0, z: 0 };
    this.push = { side: 0, ahead: 0 };
  }

  /** Call once per physics step, before world.step() */
  update(input: DriveInput) {
    const c = this.controller;
    const v = this.speed;
    const top = input.boost ? BOOST_SPEED : TOP_SPEED;

    // Less lock at speed: full lock at 80 km/h would roll a real one too
    const lock = 0.62 / (1 + Math.max(0, Math.abs(v) - 3) * 0.17);
    this.steering += (-input.steer * lock - this.steering) * 0.18;

    // The tail lets go fast and takes hold again slowly, so a drift ends in a glide and not in a jerk
    const drifting = input.brake && v > 0 && this.pace > DRIFT.from && (Math.abs(input.steer) > 0.25 || Math.abs(this.slip) > 0.2);
    this.loose = drifting ? Math.min(1, this.loose + DT / DRIFT.in) : Math.max(0, this.loose - DT / DRIFT.out);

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
    // Hand brake: in a drift the engine keeps pushing, otherwise it is cut
    if (input.brake && !drifting) force = 0;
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

    // With a wheel in the air it holds less. Full grip would let the car push itself up a wall and over
    const hold = this.grounded < 4 ? 0.45 : 1;
    for (let i = 0; i < 4; i++) {
      const rear = i > 1;
      c.setWheelSuspensionRestLength(i, REST - HOP.depth * this.crouch);
      c.setWheelSteering(i, rear ? 0 : this.steering);
      c.setWheelEngineForce(i, force / 4);
      c.setWheelBrake(i, (input.brake ? (drifting ? 3 : rear ? 18 : 11) : brake) * (1 - 0.5 * this.slick));
      // Hand brake lets the tail slide out. In snow it wanders by itself, and more so under power
      const loose = this.slick * (rear ? SNOW.rear + SNOW.power * Math.abs(input.throttle) : SNOW.front);
      // The front keeps its hold until the car is really sideways
      const free = rear ? this.loose : this.loose ** 2;
      // Grip hardly follows the load: leaning must look heavy, not throw the car into a spin
      const even = Math.max(0.5, Math.min(2.2, (MASS * -GRAVITY.y) / 4 / Math.max(1, c.wheelSuspensionForce(i) ?? 1)));
      c.setWheelFrictionSlip(i, 2.6 * hold * even * (1 - DRIFT.grip[+rear] * free) * (1 - loose));
      c.setWheelSideFrictionStiffness(i, 0.9 * (1 - DRIFT.side[+rear] * free) * (1 - SNOW.side * loose));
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
    this.pace = Math.hypot(lv.x, lv.z);
    const across = lv.x * fz - lv.z * fx;
    this.sliding = this.grounded > 1 && Math.abs(across) > 2.4;
    this.skid = this.grounded < 2 ? 0 : Math.min(1, Math.max(0, (Math.abs(across) - 1.6) / 8, input.brake ? (this.pace - 3) / 14 : 0));

    // Weight transfer: the body leans out of a corner, squats when it pulls away, dives when it brakes
    const ax = (lv.x - this.lastV.x) / DT;
    const az = (lv.z - this.lastV.z) / DT;
    this.lastV = lv;
    const most = (a: number) => Math.max(-LEAN.most, Math.min(LEAN.most, a));
    this.push.side += (most(ax * fz - az * fx) - this.push.side) * LEAN.quick;
    this.push.ahead += (most(ax * fx + az * fz) - this.push.ahead) * LEAN.quick;
    if (this.grounded > 1) {
      const roll = this.push.side * LEAN.roll * MASS * DT;
      const pitch = -this.push.ahead * LEAN.pitch * MASS * DT;
      this.body.applyTorqueImpulse({ x: fz * pitch + fx * roll, y: 0, z: -fx * pitch + fz * roll }, true);
    }

    // A good driver steers against a slide before it becomes a spin
    const before = this.slip;
    this.slip = this.pace > 1 && this.speed > 0 ? Math.atan2(across, lv.x * fx + lv.z * fz) : 0;
    if (this.grounded < 2 || this.pace < 3 || this.speed < 0) return;
    const over = this.slip - Math.max(-SNOW.wide, Math.min(SNOW.wide, this.slip));
    if (over) this.yaw((1 - this.loose) * (over * SNOW.back - this.body.angvel().y * SNOW.calm));
    if (this.loose > 0) {
      // Loose wheels cannot pass on what the engine gives, so a drift on the gas would die at once
      const gain = (DRIFT.carry * this.loose * Math.max(0, input.throttle) * DT) / this.pace;
      if (gain && this.pace < top) this.body.setLinvel({ x: lv.x * (1 + gain), y: lv.y, z: lv.z * (1 + gain) }, true);
      const target = input.steer * DRIFT.wide * (drifting ? 1 : this.loose * DRIFT.after);
      const rate = Math.max(-6, Math.min(6, (this.slip - before) / DT));
      this.yaw(Math.min(1, this.loose * 3) * ((this.slip - target) * DRIFT.back + rate * DRIFT.calm));
    }
  }

  private yaw(torque: number) {
    this.body.applyTorqueImpulse({ x: 0, y: torque * DT, z: 0 }, true);
  }

  /** A hit changed the speed by dx, dz (m/s): the car tips over its bumper and its wheels leave the ground for a moment */
  recoil(dx: number, dz: number) {
    const h = this.heading();
    const cap = (a: number) => Math.max(-RECOIL.most, Math.min(RECOIL.most, a));
    const pitch = cap(-(dx * Math.sin(h) + dz * Math.cos(h)) * RECOIL.pitch);
    const roll = cap((dx * Math.cos(h) - dz * Math.sin(h)) * RECOIL.roll);
    this.body.setAngvel({ x: Math.cos(h) * pitch + Math.sin(h) * roll, y: this.body.angvel().y, z: Math.cos(h) * roll - Math.sin(h) * pitch }, true);
    const v = this.body.linvel();
    const lift = Math.min(1.4, Math.hypot(dx, dz) * RECOIL.lift);
    this.body.setLinvel({ x: v.x, y: v.y + lift, z: v.z }, true);
    // Tyres let go for a moment, so the car swings round to where it is thrown and slides along a wall
    this.loose = Math.max(this.loose, Math.min(1, Math.hypot(dx, dz) / 8));
    return lift;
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

  /** Where the bodywork, or the side of a tyre, touches something right now. solid: a thing that cannot move */
  touches() {
    const found: { x: number; y: number; z: number; solid: boolean }[] = [];
    // What a tyre rolls over is no crash: only count what it meets higher up
    const low = this.body.translation().y + BUMPER.y - 0.08;
    for (const mine of [...this.shell, ...this.tyres]) {
      this.world.contactPairsWith(mine, (other) => {
        const solid = other.parent()?.isFixed() ?? true;
        this.world.contactPair(mine, other, (m) => {
          for (let i = 0; i < m.numSolverContacts(); i++) {
            const p = m.solverContactPoint(i);
            if (p && (p.y > low || this.shell.includes(mine))) found.push({ x: p.x, y: p.y, z: p.z, solid });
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
