// The camp fire: flames, embers and smoke, all moved by the graphics card
import * as THREE from "three";
import { seeded } from "./noise";
import { FIRE } from "./layout";
import { HEAD, shared } from "./shaders";

const PUFFS = 9;
const EMBERS = 26;

/** seed.w: 0 = the flames, 1 = smoke, 2 = an ember */
const VERTEX = /* glsl */ `
attribute vec4 seed;
varying vec2 vUv; varying float vKind, vAge, vSeed; varying vec3 vLight;
void main() {
  vUv = position.xy; vKind = seed.w; vSeed = seed.x * 7.;
  vec3 foot = vec3(${FIRE.x.toFixed(2)}, .12, ${FIRE.z.toFixed(2)});
  vec2 wind = windAt(foot.xz);
  vec3 p = foot;
  vec2 size = vec2(.78, 1.15);
  vAge = 0.;
  if (seed.w < .5) p.y += size.y * .93;
  else if (seed.w < 1.5) {
    vAge = fract(uTime * .13 + seed.x);
    p += vec3(wind.x * 3.4 * vAge * vAge + sin(uTime * .7 + seed.y * 20.) * .3 * vAge, 1.5 + vAge * 5.2, wind.y * 3.4 * vAge * vAge);
    size = vec2(.35 + vAge * 1.5);
  } else {
    vAge = fract(uTime * (.3 + seed.y * .35) + seed.x);
    vec2 drift = vec2(sin(uTime * 2.1 + seed.y * 30.), cos(uTime * 1.7 + seed.z * 30.)) * .35 * vAge;
    p += vec3((seed.y - .5) * .7 + drift.x + wind.x * vAge * 1.6, .4 + vAge * (2.2 + seed.z * 1.8), (seed.z - .5) * .7 + drift.y + wind.y * vAge * 1.6);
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

export function buildFire() {
  const r = seeded(5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const kinds = [...Array<number>(PUFFS).fill(1), 0, ...Array<number>(EMBERS).fill(2)];
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from(kinds.flatMap((kind, i) => [kind === 1 ? i / PUFFS : r(), r(), r(), kind])), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthWrite: false, vertexShader: HEAD + VERTEX, fragmentShader: HEAD + FRAGMENT }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
