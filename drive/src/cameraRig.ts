// Fixed-angle chase camera: the world never spins, so signs always face the player
import * as THREE from "three";
import { LIGHTHOUSE, type Place } from "./layout";

export const YAW = 0.2;
export const PITCH = 0.7;
const DISTANCE = 31;
/** Speed opens the lens (degrees) and steps back a little. Both start at `from` and are complete at `to` m/s */
const FOV = 36;
const RUSH = { from: 12, to: 23, fov: 6, back: 0.08 };
/** Looks ahead by this many seconds of driving, at most `most` metres, and swings over to a new direction at `rate` */
const LEAD = { seconds: 0.36, most: 8, rate: 2 };
/** Spring that brings the picture back after a crash or a hard landing */
const KICK = { spring: 130, damping: 13, most: 9 };

/** Where to look, and how much closer to go, while parked at a place */
const FRAMING: Partial<Record<Place["kind"], [number, number, number, number]>> = {
  career: [0, 2.6, 1, 0.85],
  project: [0, 3, 0.2, 1.04],
  contact: [0, 1, 0.5, 0.72],
  about: [-1, 1.4, -0.5, 0.8],
  education: [1.5, 1, 0, 0.75],
  skills: [0, 1.6, -2, 0.9],
  bowling: [0, 0, -9, 1.25],
};

/** The lighthouse is tall: close to it the camera bows down and steps back, to get all of it in */
const SIGHT = { ...LIGHTHOUSE, near: 14, off: 32, pitch: 0.24, back: 1.25 };

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 520);
  readonly focus = new THREE.Vector3();
  /** Something to watch that is not a place: where to look, and how much closer to go */
  show: [x: number, y: number, z: number, closer: number] | null = null;
  zoom = 1;
  /** Where it looks from: 0 = from the south */
  yaw = YAW;
  private pitch = PITCH;
  /** 0 to 1, how close the lighthouse is */
  private bow = 0;
  private distance = DISTANCE;
  private dragYaw = 0;
  private dragPitch = 0;
  private sinceDrag = 10;
  private shake = 0;
  private kick = new THREE.Vector3();
  private kickV = new THREE.Vector3();
  private lead = new THREE.Vector2();
  /** How tightly the picture follows the car. Slack after looking at a place, so it glides back */
  private follow = 5;
  private rush = 0;
  /** 1 on the start screen, 0 while playing */
  private intro = 1;
  private introTarget = 1;
  private goal = new THREE.Vector3();
  /** How far the picture is moved up, as a share of the screen height, so the place card does not cover the car */
  private lift = 0;

  constructor(canvas: HTMLCanvasElement, private calm: boolean) {
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY * 0.0009);
    }, { passive: false });
    let last: { x: number; y: number } | null = null;
    canvas.addEventListener("pointerdown", (e) => {
      last = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!last || !e.isPrimary) return;
      this.dragYaw = THREE.MathUtils.clamp(this.dragYaw - (e.clientX - last.x) * 0.005, -Math.PI, Math.PI);
      this.dragPitch = THREE.MathUtils.clamp(this.dragPitch + (e.clientY - last.y) * 0.004, -0.5, 0.7);
      this.sinceDrag = 0;
      last = { x: e.clientX, y: e.clientY };
    });
    for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => (last = null));
  }

  zoomBy(d: number) {
    this.zoom = THREE.MathUtils.clamp(this.zoom + d, 0.55, 1.8);
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  begin() {
    this.introTarget = 0;
    if (this.calm) this.intro = 0;
  }

  /** amount: how much the picture trembles. x, y, z: which way it is thrown, in m/s */
  bump(amount: number, x = 0, y = 0, z = 0) {
    if (this.calm) return;
    this.shake = Math.min(0.5, this.shake + amount);
    this.kickV.set(this.kickV.x + x, this.kickV.y + y, this.kickV.z + z).clampLength(0, KICK.most);
  }

  /** Jump instead of gliding, after a map trip */
  snap(p: THREE.Vector3) {
    this.focus.copy(p);
    this.lead.set(0, 0);
  }

  update(car: THREE.Vector3, velocity: { x: number; z: number }, place: Place | null, parked: boolean, time: number, dt: number) {
    const speed = Math.hypot(velocity.x, velocity.z);
    const moving = speed > 2;
    this.sinceDrag += dt;
    if (this.sinceDrag > 1.2 && moving) {
      this.dragYaw *= 1 - ease(2.2, dt);
      this.dragPitch *= 1 - ease(2.2, dt);
    }
    const at = place && parked ? FRAMING[place.kind] : undefined;
    const frame = at ? [place!.x + at[0], at[1], place!.z + at[2], at[3]] : this.show;
    const ahead = Math.min(LEAD.seconds, LEAD.most / Math.max(speed, 0.1));
    this.lead.x += (velocity.x * ahead - this.lead.x) * ease(LEAD.rate, dt);
    this.lead.y += (velocity.z * ahead - this.lead.y) * ease(LEAD.rate, dt);
    this.goal.set(car.x + this.lead.x, car.y * 0.6 + 0.6, car.z + this.lead.y);
    if (frame) this.goal.set(frame[0], frame[1], frame[2]);
    this.follow = frame ? 2.4 : this.follow + (9 - this.follow) * ease(1.2, dt);
    this.focus.lerp(this.goal, ease(this.follow, dt));
    this.rush += (THREE.MathUtils.smoothstep(speed, RUSH.from, RUSH.to) - this.rush) * ease(2.2, dt);

    // Portrait screens see less to the sides: step back
    const narrow = Math.max(1, Math.min(1.75, 1.15 / this.camera.aspect));
    this.bow += (1 - THREE.MathUtils.smoothstep(Math.hypot(car.x - SIGHT.x, car.z - SIGHT.z), SIGHT.near, SIGHT.off) - this.bow) * ease(1.6, dt);
    const far = DISTANCE * this.zoom * narrow * (1 + (SIGHT.back - 1) * this.bow) * (frame ? frame[3] : 1) * (1 + Math.min(0.11, speed * 0.009) + this.rush * RUSH.back);
    this.distance += (far - this.distance) * ease(2.5, dt);
    this.yaw = YAW + this.dragYaw;
    this.pitch = THREE.MathUtils.clamp(PITCH + (SIGHT.pitch - PITCH) * this.bow + this.dragPitch, 0.14, 1.45);

    if (this.intro !== this.introTarget) this.intro = Math.max(0, this.intro - dt / 1.8);
    const k = this.intro * this.intro * (3 - 2 * this.intro);
    const wide = this.camera.aspect > 1;
    const yaw = THREE.MathUtils.lerp(this.yaw, 0.3 + Math.sin(time * 0.15) * (this.calm ? 0 : 0.05), k);
    const pitch = THREE.MathUtils.lerp(this.pitch, wide ? 0.33 : 0.42, k);
    const distance = THREE.MathUtils.lerp(this.distance, wide ? 30 : 68, k);
    const tx = THREE.MathUtils.lerp(this.focus.x, wide ? -3.9 : 0, k);
    const ty = THREE.MathUtils.lerp(this.focus.y, wide ? 0.6 : -8, k);
    const tz = THREE.MathUtils.lerp(this.focus.z, 3, k);

    const small = innerHeight < 460 || this.camera.aspect < 0.8;
    this.lift += ((place && small ? 0.17 : 0) - this.lift) * ease(4, dt);
    const w = this.camera.aspect * 1000;
    if (this.lift > 0.001) this.camera.setViewOffset(w, 1000, 0, this.lift * 1000, w, 1000);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();

    this.shake *= 1 - ease(6, dt);
    const tremble = (rate: number) => (Math.sin(time * rate) + 0.6 * Math.sin(time * rate * 1.73 + rate)) * 0.65 * this.shake;
    // In small steps: a stiff spring blows up when the pictures come slowly
    for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 60) {
      const step = Math.min(left, 1 / 60);
      this.kickV.addScaledVector(this.kick, -KICK.spring * step).multiplyScalar(1 - KICK.damping * step);
      this.kick.addScaledVector(this.kickV, step);
    }
    const sx = tremble(53) + this.kick.x;
    const sy = tremble(41) + this.kick.y;
    const sz = this.kick.z;
    const flatDistance = Math.cos(pitch) * distance;
    this.camera.fov = FOV + this.rush * RUSH.fov * (1 - k);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(tx + Math.sin(yaw) * flatDistance + sx, ty + Math.sin(pitch) * distance + sy, tz + Math.cos(yaw) * flatDistance + sz);
    this.camera.lookAt(tx + sx, ty + sy, tz + sz);
    this.camera.rotateZ(tremble(37) * 0.02);
  }
}
