// Snowfall: flakes in the air, how much of the island is white, and how it melts. What snow
// looks like on things is `snowOn` and `buried` in shaders.ts, which every material uses.
import * as THREE from "three";
import { seeded } from "./noise";
import { HEAD, shared } from "./shaders";

/** 0 = clear, 1 = thick flakes. It snows in every other night; in the nights between it thunders */
export function snowAt(hour: number) {
  if (Math.floor(hour) % 2) return 0;
  const t = hour % 1;
  return Math.min(THREE.MathUtils.smoothstep(t, 0.7, 0.73), 1 - THREE.MathUtils.smoothstep(t, 0.87, 0.9));
}

/** How much of the ground is white a moment later: it settles fast, lasts through the night and melts by day */
export function coverAfter(cover: number, snow: number, night: number, dt: number) {
  if (snow > 0.05) return Math.min(1, cover + (snow * dt) / 24);
  return Math.max(0, cover - dt / (night > 0.5 ? 900 : 75));
}

/** Seconds of snow that one shake of the globe brings */
const SHAKEN = 80;

const FLAKES = /* glsl */ `
attribute vec4 seed;
varying vec3 vLight; varying vec2 vUv; varying float vSoft;
void main() {
  const vec3 box = vec3(60., 26., 52.);
  float fall = uTime * (1.7 + seed.w * 1.5);
  float y = box.y * (1. - fract(seed.y + fall / box.y));
  // The wind carries them along, and each one swings from side to side on its own
  float swing = uTime * (.8 + seed.z) + seed.x * 40.;
  vec2 cell = seed.xz * box.xz + uTime * vec2(1.7, .7) + vec2(sin(swing), cos(swing * .8)) * (.25 + .5 * seed.w);
  vec2 at = cell + box.xz * floor((uCar.xz - cell) / box.xz + .5);
  vec3 p = vec3(at.x, y, at.y);
  float away = distance(cameraPosition, p);
  float size = (.035 + .06 * seed.w * seed.w) * step(fract(seed.x * 17.3 + seed.z * 5.1), uSnow);
  vUv = position.xy;
  // Flakes right in front of the camera are out of focus
  vSoft = smoothstep(9., 2., away);
  size *= 1. + vSoft * 1.5;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  p += (right * position.x + up * position.y) * size;
  vLight = uLow * .55 + uAmbient * .5 + uSunColor * .16 + lampLight(at) * .7 * smoothstep(8., 1., y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FLAKE = /* glsl */ `
varying vec3 vLight; varying vec2 vUv; varying float vSoft;
void main() {
  float r = length(vUv);
  float a = smoothstep(1., mix(.45, .0, vSoft), r) * mix(.95, .28, vSoft);
  if (a < .01) discard;
  gl_FragColor = vec4(vLight, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Snow {
  readonly mesh: THREE.Mesh;
  private geometry = new THREE.InstancedBufferGeometry();
  private left = 0;
  /** Snow that somebody asked for, 0 to 1 */
  extra = 0;

  constructor(private count: number) {
    this.geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, seeded(63)), 4));
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, vertexShader: HEAD + FLAKES, fragmentShader: HEAD + FLAKE,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  setShare(share: number) {
    this.geometry.instanceCount = Math.floor(this.count * share);
  }

  /** The globe was shaken */
  start() {
    this.left = SHAKEN;
  }

  /** falling: how hard it snows now. Returns how much meltwater there is, 0 to 1 */
  update(falling: number, night: number, dt: number) {
    this.left = Math.max(0, this.left - dt);
    this.extra = THREE.MathUtils.clamp(this.extra + (this.left > 0 ? dt / 3 : -dt / 6), 0, 1);
    const cover = coverAfter(shared.uCover.value, falling, night, dt);
    const melting = cover < shared.uCover.value && night < 0.5;
    shared.uCover.value = cover;
    shared.uSnow.value = falling;
    this.mesh.visible = falling > 0.01 && shared.uAbove.value < 0.5;
    return melting ? 0.85 * THREE.MathUtils.smoothstep(cover, 0, 0.35) : 0;
  }
}
