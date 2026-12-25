// Thunderstorms: a bolt that is different every time, the light it throws over the island and
// the thunder that follows. How the bolt lights up things is in shaders.ts (uBolt).
import * as THREE from "three";
import type { Sounds } from "./audio";
import { HEAD, shared } from "./shaders";
import { RIDE_HEIGHT } from "./vehicle";

const STEPS = 26;
const HEIGHT = 64;
/** Main bolt first, then side branches: [height where it leaves the main bolt, its length], as shares */
const BRANCHES = [[1, 1], [0.72, 0.4], [0.5, 0.34], [0.3, 0.2], [0.86, 0.3]];

const BOLT = /* glsl */ `
attribute vec4 part;
uniform float uSeed;
varying float vSide, vEnd;
float rough(float t, float k) {
  float a = t * k, i = floor(a);
  return mix(random(vec2(i, uSeed + k)), random(vec2(i + 1., uSeed + k)), fract(a)) - .5;
}
/** Where the bolt is at a height, 0 on the ground */
vec3 middle(float t) {
  float loose = min(1., t * 7.);
  return vec3(rough(t, 5.) * 15. + rough(t, 17.) * 4.2 + rough(t, 47.) * 1.3, t * ${HEIGHT.toFixed(1)}, rough(t + 9., 5.) * 9. + rough(t + 9., 17.) * 3.) * vec3(loose, 1., loose);
}
vec3 along(float share) {
  if (part.z > .99) return middle(share);
  float t = part.z - share * part.w;
  float turn = uSeed * 31. + part.z * 40.;
  return middle(part.z) + vec3(cos(turn) * share * part.w * 34., (t - part.z) * ${HEIGHT.toFixed(1)}, sin(turn) * share * part.w * 20.)
    + vec3(rough(t + part.z, 23.) * 3., 0., rough(t + part.z, 31.) * 3.) * min(1., share * 5.);
}
void main() {
  vec3 foot = vec3(uBolt.x, -.4, uBolt.y);
  vec3 p = foot + along(part.x), next = foot + along(part.x + .012);
  vec3 side = normalize(cross(next - p, cameraPosition - p));
  float far = distance(cameraPosition, p);
  vSide = part.y;
  vEnd = part.z > .99 ? 1. : 1. - part.x;
  float wide = (part.z > .99 ? .20 : .09 * (1.2 - part.x)) * max(1., far * .022);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + side * part.y * wide, 1.);
}`;

const GLOW = /* glsl */ `
varying float vSide, vEnd;
void main() {
  float core = pow(max(0., 1. - vSide * vSide), 3.);
  gl_FragColor = vec4(vec3(7., 9., 16.) * core * vEnd * min(1., uBolt.z * 1.6), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Storm {
  readonly mesh: THREE.Mesh;
  /** 0 to 1: how much the whole sky lights up now */
  flash = 0;
  private due = 4;
  private again = 0;
  private power = 0;
  private seed = { value: 0 };

  /** calm: the visitor asked for reduced motion, so there is thunder but no flashing */
  constructor(private sounds: Sounds, private calm: boolean) {
    const part: number[] = [];
    const index: number[] = [];
    for (const [from, length] of BRANCHES) {
      for (let i = 0; i <= STEPS; i++) {
        const k = part.length / 4;
        for (const s of [-1, 1]) part.push(i / STEPS, s, from, length);
        if (i < STEPS) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("part", new THREE.Float32BufferAttribute(part, 4));
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((part.length / 4) * 3), 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...shared, uSeed: this.seed }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: HEAD + BOLT, fragmentShader: HEAD + GLOW,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /** A bolt that comes down here. power 1 = close by, less = somewhere behind the clouds */
  strike(x: number, z: number, power = 1) {
    if (this.calm) return;
    this.seed.value = Math.random() * 60;
    this.power = this.flash = power;
    this.again = 0.13;
    shared.uBolt.value.set(x, z, power);
  }

  /** Returns where a bolt hit the ground close to the car, if one just did */
  update(dt: number, rain: number, car: THREE.Vector3, ahead: number) {
    // Two pulses at most, then dark: never a flicker
    if (this.again > 0 && (this.again -= dt) <= 0) this.flash = Math.max(this.flash, this.power * 0.8);
    this.flash = this.flash < 0.004 ? 0 : this.flash * Math.exp(-dt * 7.5);
    shared.uBolt.value.z = this.power === 1 ? this.flash : 0;
    this.mesh.visible = shared.uBolt.value.z > 0.05;

    if (rain < 0.6 || (this.due -= dt) > 0) return null;
    this.due = 4.5 + Math.random() * 6;
    if (Math.random() < 0.5) {
      const away = 0.5 + Math.random() * 0.5;
      this.strike(0, 0, 0.45 * (1.2 - away));
      this.sounds.thunder(0.35 * (1.3 - away), 0.5 + away * 1.7);
      return null;
    }
    // On top of a dune the car is the highest thing around
    if (car.y > RIDE_HEIGHT + 0.7) {
      this.strike(car.x, car.z);
      this.sounds.thunder(1, 0);
      return { x: car.x, z: car.z };
    }
    // Otherwise somewhere the driver can see it, but not on the car
    const a = ahead + (Math.random() - 0.5) * 1.5;
    const d = 11 + Math.random() * 20;
    const at = { x: car.x - Math.sin(a) * d, z: car.z - Math.cos(a) * d };
    this.strike(at.x, at.z);
    this.sounds.thunder(1 - d / 60, d / 160);
    return this.calm ? null : at;
  }
}
