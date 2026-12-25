// Showers: streaks in the air and small rings where drops hit the ground. What rain does to
// the ground (dark, shiny, puddles with rings) is in ground.ts, the grey sky in environment.ts.
import * as THREE from "three";
import { seeded } from "./noise";
import { HEAD, shared } from "./shaders";

/** When it rains, as shares of the day: starts, full, still full, over. The one at night comes every other night, see snow.ts */
const SHOWERS = [[0.2, 0.225, 0.3, 0.33], [0.725, 0.745, 0.83, 0.86]];

/** 0 = dry, 1 = pouring */
export function rainAt(hour: number) {
  const t = hour % 1;
  let most = 0;
  for (const [a, b, c, d] of Math.floor(hour) % 2 ? SHOWERS : SHOWERS.slice(0, 1)) most = Math.max(most, Math.min(THREE.MathUtils.smoothstep(t, a, b), 1 - THREE.MathUtils.smoothstep(t, c, d)));
  return most;
}

/** The rainbow that stands in the east when the shower at noon is over, 0 to 1 */
export function rainbowAt(hour: number) {
  const t = hour % 1;
  return THREE.MathUtils.smoothstep(t, 0.29, 0.325) * (1 - THREE.MathUtils.smoothstep(t, 0.37, 0.41));
}

const quad = (count: number, seed: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, seeded(seed)), 4));
  return g;
};

const STREAKS = /* glsl */ `
attribute vec4 seed;
varying vec3 vLight; varying vec2 vUv;
void main() {
  vUv = position.xy;
  const vec3 box = vec3(58., 25., 50.);
  const vec3 fall = vec3(-.17, -1., .06);
  float speed = 25. + seed.w * 9.;
  float y = box.y * (1. - fract(seed.y + uTime * speed / box.y));
  // Drops keep their slant, so the place they started from decides where they are
  vec2 cell = seed.xz * box.xz + fall.xz * (box.y - y);
  vec2 at = cell + box.xz * floor((uCar.xz - cell) / box.xz + .5);
  vec3 p = vec3(at.x, y, at.y);
  vec3 axis = normalize(fall);
  vec3 side = normalize(cross(axis, cameraPosition - p));
  p += side * position.x * (.013 + .009 * seed.w) - axis * position.y * (.7 + .8 * seed.w);
  vLight = (uLow * .75 + uAmbient * .35 + lampLight(at) * .35 * smoothstep(7., 1., y)) * step(fract(seed.x * 17.3) * .98 + .01, uRain);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const STREAK = /* glsl */ `
varying vec3 vLight; varying vec2 vUv;
void main() {
  float a = (1. - vUv.x * vUv.x) * smoothstep(0., .25, vUv.y) * (1. - vUv.y) * .62;
  gl_FragColor = vec4(vLight, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RINGS = /* glsl */ `
attribute vec4 seed;
varying vec3 vLight; varying vec2 vUv; varying float vAge;
void main() {
  vUv = vec2(position.x, position.y * 2. - 1.);
  const vec2 box = vec2(50., 40.);
  float turn = uTime * (2.2 + seed.w) + seed.z * 9.;
  float n = floor(turn);
  vAge = fract(turn);
  vec2 cell = vec2(random(seed.xy + n * .37), random(seed.yx + n * .73)) * box;
  vec2 at = cell + box * floor((uCar.xz - cell) / box + .5);
  vec2 q = at + vUv * (.10 + .14 * seed.w);
  vLight = (uLow * .5 + uAmbient * .3 + lampLight(at) * .7) * step(seed.x, uRain) * step(shoreAt(at).x, 3.);
  gl_Position = projectionMatrix * viewMatrix * vec4(q.x, .04, q.y, 1.);
}`;

const RING = /* glsl */ `
varying vec3 vLight; varying vec2 vUv; varying float vAge;
void main() {
  float r = length(vUv);
  float a = smoothstep(.22, .0, abs(r - .15 - vAge * .65)) * (1. - vAge) * .55 + smoothstep(.3, 0., r) * smoothstep(.25, 0., vAge);
  gl_FragColor = vec4(vLight, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Rain {
  readonly group = new THREE.Group();
  private parts: { geometry: THREE.InstancedBufferGeometry; count: number }[] = [];

  constructor(streaks: number, rings: number) {
    for (const [count, seed, vertex, fragment] of [[streaks, 31, STREAKS, STREAK], [rings, 32, RINGS, RING]] as const) {
      const geometry = quad(count, seed);
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: HEAD + vertex, fragmentShader: HEAD + fragment }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
      this.parts.push({ geometry, count });
    }
  }

  setShare(share: number) {
    for (const { geometry, count } of this.parts) geometry.instanceCount = Math.floor(count * share);
  }

  /** The ground gets wet within seconds and takes its time to dry. thaw: water from melting snow */
  update(rain: number, thaw: number, dt: number) {
    shared.uRain.value = rain;
    const wet = shared.uWet;
    const soak = Math.max(rain, thaw);
    wet.value = soak > wet.value ? Math.min(soak, wet.value + dt / 7) : Math.max(soak, wet.value - dt / 45);
    this.group.visible = rain > 0.01 && shared.uAbove.value < 0.5;
  }
}
