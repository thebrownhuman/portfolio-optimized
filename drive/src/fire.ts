// The camp fire and the ring of fire behind the ramp: flames, embers and smoke, all moved by the graphics card
import * as THREE from "three";
import { seeded } from "./noise";
import { FIRE, HOOP } from "./layout";
import { HEAD, shared } from "./shaders";

const PUFFS = 9;
const EMBERS = 26;

/** Set when somebody flies through the ring: 1 and falling */
export const flare = { value: 0 };

/** seed.w: 0 = the flames, 1 = smoke, 2 = an ember. foot: where it burns, and how big */
const VERTEX = /* glsl */ `
uniform float uFlare;
attribute vec4 seed, foot;
varying vec2 vUv; varying float vKind, vAge, vSeed; varying vec3 vLight;
void main() {
  vUv = position.xy; vKind = seed.w; vSeed = seed.x * 7.;
  vec2 wind = windAt(foot.xz);
  vec3 p = foot.xyz;
  float big = foot.w * (1. + uFlare * 1.3 * step(foot.w, .9));
  vec2 size = vec2(.78, 1.15) * big;
  vAge = 0.;
  if (seed.w < .5) p.y += size.y * .93;
  else if (seed.w < 1.5) {
    vAge = fract(uTime * .13 + seed.x);
    p += vec3(wind.x * 3.4 * vAge * vAge + sin(uTime * .7 + seed.y * 20.) * .3 * vAge, 1.5 + vAge * 5.2, wind.y * 3.4 * vAge * vAge);
    size = vec2(.35 + vAge * 1.5);
  } else {
    vAge = fract(uTime * (.3 + seed.y * .35) + seed.x);
    vec2 drift = vec2(sin(uTime * 2.1 + seed.y * 30.), cos(uTime * 1.7 + seed.z * 30.)) * .35 * vAge;
    p += vec3((seed.y - .5) * .7 + drift.x + wind.x * vAge * 1.6, .4 + vAge * (2.2 + seed.z * 1.8), (seed.z - .5) * .7 + drift.y + wind.y * vAge * 1.6) * big;
    size = vec2(.022 + seed.z * .02);
  }
  vLight = uSunColor * .2 + uAmbient * .34 + vec3(1.3, .5, .15) * (1. - vAge) * (1. - vAge) * (.2 + uNight * .5);
  vec4 q = viewMatrix * vec4(p, 1.);
  // Flames stand up straight, whatever the camera does; the rest faces it
  vec3 up = seed.w < .5 ? normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz) : vec3(0., 1., 0.);
  q.xyz += vec3(1., 0., 0.) * position.x * size.x + up * position.y * size.y;
  gl_Position = projectionMatrix * q;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv; varying float vKind, vAge, vSeed; varying vec3 vLight;
void main() {
  vec4 color;
  if (vKind < .5) {
    float h = vUv.y * .5 + .5, t = uTime;
    // Two layers of noise that race upwards at their own speed tear the flames apart
    float n = texture2D(uNoise, vec2(vUv.x * .22 + vSeed, h * .20 - t * .42)).r * .6 + texture2D(uNoise, vec2(vUv.x * .5 - t * .05, h * .42 - t * .78)).g * .4;
    float x = vUv.x + (texture2D(uNoise, vec2(.3, h * .15 - t * .3)).r - .5) * .9 * h;
    float body = 1. - abs(x) / mix(.92, .12, pow(h, .8)) - h * .35;
    float f = clamp(body * 1.15 + (n - .5) * (1.1 + h * 1.6), 0., 1.) * smoothstep(0., .07, h) * mix(1., .45, uRain * step(.35, h));
    vec3 c = mix(vec3(1.7, .16, .02), vec3(4.6, 1.35, .16), smoothstep(.12, .45, f));
    c = mix(c, vec3(7., 4.4, 1.5), smoothstep(.45, .95, f));
    color = vec4(c * mix(.62, 1., uNight), smoothstep(.04, .22, f));
  } else if (vKind < 1.5) {
    float d = length(vUv);
    float n = texture2D(uNoise, vUv * .14 + vSeed + uTime * .012).r;
    float a = smoothstep(1., .1, d + (n - .5) * 1.3) * smoothstep(0., .12, vAge) * pow(1. - vAge, 1.6) * mix(.2, .42, uRain);
    color = vec4(vec3(.42, .38, .37) * vLight, a);
  } else color = vec4(vec3(6., 2.1, .4) * (1. - vAge), step(length(vUv), 1.) * (1. - uRain) * step(vAge, .9));
  if (color.a < .004) discard;
  gl_FragColor = color;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

type Tongue = [x: number, y: number, z: number, size: number, kind: number, turn?: number];

function burn(tongues: Tongue[], seed: number) {
  const r = seeded(seed);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from(tongues.flatMap(([, , , , kind, turn]) => [turn ?? r(), r(), r(), kind])), 4));
  g.setAttribute("foot", new THREE.InstancedBufferAttribute(Float32Array.from(tongues.flatMap(([x, y, z, size]) => [x, y, z, size])), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, uFlare: flare }, transparent: true, depthWrite: false, vertexShader: HEAD + VERTEX, fragmentShader: HEAD + FRAGMENT }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

export function buildFire() {
  const here = (kind: number, turn?: number): Tongue => [FIRE.x, 0.12, FIRE.z, 1, kind, turn];
  return burn([...Array.from({ length: PUFFS }, (_, i) => here(1, i / PUFFS)), here(0), ...Array.from({ length: EMBERS }, () => here(2))], 5);
}

/** A point of the ring of fire, `a` radians from the side that faces south */
export const onHoop = (a: number, r = HOOP.r): [number, number, number] =>
  [HOOP.x - Math.sin(HOOP.turn) * Math.cos(a) * r, HOOP.y + Math.sin(a) * r, HOOP.z + Math.cos(HOOP.turn) * Math.cos(a) * r];

export function buildHoopFire() {
  const list: Tongue[] = [];
  for (let i = 0; i < 40; i++) {
    const [x, y, z] = onHoop((i / 40) * Math.PI * 2);
    list.push([x, y - 0.06, z, 0.4 + (i % 3) * 0.05, 0]);
    if (i % 2) list.push([x, y - 0.3, z, 0.6, 2]);
  }
  return burn(list, 6);
}

/** Did the car go through the ring on its way from a to b? */
export function throughHoop(a: THREE.Vector3Like, b: THREE.Vector3Like) {
  const side = (p: THREE.Vector3Like) => (p.x - HOOP.x) * Math.cos(HOOP.turn) + (p.z - HOOP.z) * Math.sin(HOOP.turn);
  const [from, to] = [side(a), side(b)];
  // More than a few metres in one step is a trip by map, not a jump
  if (from * to > 0 || from === to || Math.abs(from - to) > 4) return false;
  const k = from / (from - to);
  return Math.hypot(a.x + (b.x - a.x) * k - HOOP.x, a.y + (b.y - a.y) * k - HOOP.y, a.z + (b.z - a.z) * k - HOOP.z) < HOOP.r;
}
