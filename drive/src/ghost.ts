// The best lap so far, driven again next to you by a car made of light
import * as THREE from "three";
import { HEAD, shared } from "./shaders";

/** Seconds between two samples */
const EVERY = 0.1;
/** Numbers per sample: position and rotation */
const SIZE = 7;
/** Nobody wants to race a lap longer than this, and it would fill the storage */
const LONGEST = 180;

interface Spot { x: number; y: number; z: number }
interface Turn extends Spot { w: number }

export class LapTape {
  private now: number[] = [];
  private kept: number[] = [];

  constructor(saved: string | null) {
    try {
      const list: unknown = JSON.parse(saved || "[]");
      if (Array.isArray(list) && list.length % SIZE === 0 && list.every(Number.isFinite)) this.kept = list as number[];
    } catch { /* not ours */ }
  }

  get ready() {
    return this.kept.length > SIZE;
  }

  /** Call at every step. time: seconds since the start line, null when no lap is running */
  record(time: number | null, p: Spot, q: Turn) {
    const count = this.now.length / SIZE;
    if (time === null || time < (count - 1) * EVERY) this.now = [];
    if (time === null || time > LONGEST || time < (this.now.length / SIZE) * EVERY - 1e-6) return;
    const cm = (n: number) => Math.round(n * 100) / 100;
    const fine = (n: number) => Math.round(n * 1000) / 1000;
    this.now.push(cm(p.x), cm(p.y), cm(p.z), fine(q.x), fine(q.y), fine(q.z), fine(q.w));
  }

  /** The lap that just ended is the one to race from now on. Returns what to store, or null if it was too long */
  keep(): string | null {
    if (this.now.length >= (LONGEST / EVERY) * SIZE) return null;
    this.kept = this.now;
    this.now = [];
    return JSON.stringify(this.kept);
  }

  /** Where the ghost is at this time. Returns false once it has finished */
  at(time: number, p: Spot, q: Turn) {
    const i = Math.floor(time / EVERY) * SIZE;
    const k = this.kept;
    if (time < 0 || i + SIZE * 2 > k.length) return false;
    const f = time / EVERY - i / SIZE;
    const mix = (n: number, sign = 1) => k[i + n] + (k[i + SIZE + n] * sign - k[i + n]) * f;
    p.x = mix(0);
    p.y = mix(1);
    p.z = mix(2);
    // q and -q are the same turn: take the short way
    const s = k[i + 3] * k[i + 10] + k[i + 4] * k[i + 11] + k[i + 5] * k[i + 12] + k[i + 6] * k[i + 13] < 0 ? -1 : 1;
    const [x, y, z, w] = [mix(3, s), mix(4, s), mix(5, s), mix(6, s)];
    const length = Math.hypot(x, y, z, w) || 1;
    q.x = x / length;
    q.y = y / length;
    q.z = z / length;
    q.w = w / length;
    return true;
  }

  /** Seconds behind (+) or ahead (-) of the kept lap at this spot, null when it cannot be compared */
  gap(x: number, z: number, vx: number, vz: number, time: number): number | null {
    const k = this.kept;
    let best = 10 ** 2;
    let gap: number | null = null;
    // The start and the finish are the same place, so look around the current time only
    const from = Math.max(0, Math.floor((time - 12) / EVERY));
    const to = Math.min(k.length / SIZE - 1, Math.ceil((time + 12) / EVERY));
    for (let i = from; i < to; i++) {
      const a = i * SIZE;
      const [ax, az, dx, dz] = [k[a], k[a + 2], k[a + SIZE] - k[a], k[a + SIZE + 2] - k[a + 2]];
      const f = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = (ax + dx * f - x) ** 2 + (az + dz * f - z) ** 2;
      if (d >= best || dx * vx + dz * vz <= 0) continue;
      best = d;
      gap = time - (i + f) * EVERY;
    }
    return gap;
  }
}

export class GhostCar {
  readonly group = new THREE.Group();
  private show = { value: 0 };

  constructor(body: THREE.BufferGeometry) {
    const uniforms = { ...shared, uShow: this.show };
    const vertexShader = HEAD + /* glsl */ `
      varying vec3 vN, vP;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        vP = p.xyz; vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`;
    // First only its depth, so that you see the outside and not everything behind it as well
    const solid = new THREE.Mesh(body, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: "void main() { gl_FragColor = vec4(0.); }", transparent: true, colorWrite: false }));
    const light = new THREE.Mesh(body, new THREE.ShaderMaterial({
      uniforms, vertexShader, transparent: true, depthWrite: false,
      fragmentShader: HEAD + /* glsl */ `
        uniform float uShow;
        varying vec3 vN, vP;
        void main() {
          float rim = pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vP))), 2.2);
          float lines = .5 + .5 * sin(vP.y * 46. - uTime * 5.);
          vec3 c = mix(vec3(.05, .55, .95), vec3(.75, 1.7, 1.9), rim) * mix(1.15, .8, uNight);
          gl_FragColor = vec4(c, (.12 + .08 * lines + .75 * rim) * uShow);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    solid.renderOrder = 5;
    light.renderOrder = 6;
    this.group.add(solid, light);
    this.group.visible = false;
  }

  /** time: seconds since the start line, null when no lap is running */
  update(time: number | null, tape: LapTape, car: THREE.Vector3) {
    const { position, quaternion } = this.group;
    this.group.visible = time !== null && tape.ready && tape.at(time, position, quaternion);
    if (!this.group.visible) return;
    // Out of the way when you drive through it
    this.show.value = THREE.MathUtils.smoothstep(position.distanceTo(car), 1.8, 4.5);
    this.group.visible = this.show.value > 0.01;
  }
}
