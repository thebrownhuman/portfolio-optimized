// The whirlwind that wanders over the dunes and out to sea. It is drawn by the graphics card from
// one noise picture; here is only where it goes and what it does to whatever gets in its way.
import type RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { seeded } from "./noise";
import { SEA_LEVEL, coast, groundHeight } from "./layout";
import { HEAD, shared } from "./shaders";

/** Nothing further away than this is moved */
export const REACH = 7.5;
const HEIGHT = 13;
/** Metres per second along its way */
const PACE = 3.2;

const ROUTE = new THREE.CatmullRomCurve3(
  ([[-67, -20], [-69, 2], [-64, 26], [-54, 45], [-42, 60], [0, 67], [36, 63], [62, 50], [75, 26], [70, -8], [62, -34], [44, -56], [0, -57], [-44, -56], [-66, -44]] as const)
    .map(([x, z]) => new THREE.Vector3(x, 0, z)), true);

/** Spot on the way around the island, t from 0 to 1 */
export const routeAt = (t: number, out = new THREE.Vector3()) => ROUTE.getPointAt(t % 1, out);

interface Vec { x: number; y: number; z: number }

/** Speed of the air at a spot seen from the foot of the whirlwind */
export function airAt<T extends Vec>(x: number, y: number, z: number, out: T): T {
  const d = Math.max(0.05, Math.hypot(x, z));
  const near = Math.max(0, 1 - d / REACH);
  const round = 26 * near * near * Math.min(1, d / 1.6);
  // In along the ground, out again above
  const out_ = near * Math.min(1, d / 1.2) * THREE.MathUtils.clamp((y - 2.6) * 2.4, -6.5, 8);
  out.x = (-z * round + x * out_) / d;
  out.z = (x * round + z * out_) / d;
  out.y = 12 * Math.exp(-((d / 3.4) ** 4)) * THREE.MathUtils.clamp((7 - y) / 2, 0, 1) * Math.min(1, near * 8);
  return out;
}

const LIGHT = /* glsl */ `
  vec3 dustLight(vec2 p) { return uSunColor * .22 * cloudShade(p) + uAmbient * .36 + lampLight(p) * .5 + uNight * vec3(.10, .12, .24); }
  uniform float uSea;
  vec3 dustColor() { return mix(vec3(.60, .37, .22), vec3(.72, .84, .88), uSea); }
`;

const FUNNEL = /* glsl */ `
attribute float shell;
varying vec2 vUv; varying float vShell, vRim, vSide; varying vec3 vLight;
void main() {
  float a = position.x * 6.2831853, h = position.y;
  vUv = position.xy; vShell = shell;
  float r = (.42 + 3.6 * pow(h, 1.35)) * mix(1., .58, shell) * (1. + .1 * sin(h * 11. - uTime * 6. + a * 2.));
  vec2 lean = vec2(sin(uTime * .9 + h * 2.7), cos(uTime * .7 + h * 2.2)) * h * 1.5;
  vec4 p = modelMatrix * vec4(cos(a) * r + lean.x, h * ${HEIGHT.toFixed(1)}, sin(a) * r + lean.y, 1.);
  // Seen edge on there is more dust in the way, but no hard outline
  vec3 look = normalize(cameraPosition - p.xyz);
  vec3 out_ = normalize(vec3(cos(a), -.25, sin(a)));
  vRim = abs(dot(out_, look));
  vSide = dot(out_, uSunDir);
  vLight = dustLight(p.xz);
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

const FUNNEL_DUST = /* glsl */ `
uniform float uPower;
varying vec2 vUv; varying float vShell, vRim, vSide; varying vec3 vLight;
void main() {
  float u = vUv.x, h = vUv.y, t = uTime * (1. + vShell * .5);
  // Long streaks that wind their way up
  float n = texture2D(uNoise, vec2(u - t * .85 + h * 1.1, h * 1.5 - t * .22)).r * .62
          + texture2D(uNoise, vec2(u * 2. - t * 1.6 + h * 2.2, h * 4.2 - t * .5)).g * .38;
  float a = mix(.30, 1., smoothstep(.38, .62, n + (1. - h) * .08)) * smoothstep(0., .03, h) * smoothstep(1., .4, h + (n - .5) * .5) * smoothstep(.02, .55, vRim);
  a *= uPower * mix(.58, .72, vShell);
  if (a < .004) discard;
  gl_FragColor = vec4(dustColor() * vLight * (.30 + 1.05 * n) * (.86 + .34 * vSide), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** seed.w: below .45 a puff of dust at the foot, above it something light that got carried along */
const BITS = /* glsl */ `
attribute vec4 seed;
uniform float uPower;
varying vec2 vUv; varying float vPuff, vFade, vSeed; varying vec3 vColor;
void main() {
  vUv = position.xy; vSeed = seed.z * 9.;
  vPuff = step(seed.w, .45);
  float h = vPuff > .5 ? seed.y * .05 : fract(seed.y + uTime * (.08 + seed.z * .12));
  float r = vPuff > .5 ? .5 + seed.z * 3.3 : (.8 + 3.6 * pow(h, 1.35)) * (.8 + seed.z * .7);
  float a = seed.x * 6.2831853 + uTime * (vPuff > .5 ? 5.5 / (1. + r * .5) : 5. - h * 2.4);
  vec2 lean = vec2(sin(uTime * .9 + h * 2.7), cos(uTime * .7 + h * 2.2)) * h * 1.5;
  vec4 p = modelMatrix * vec4(cos(a) * r + lean.x, .15 + h * ${HEIGHT.toFixed(1)}, sin(a) * r + lean.y, 1.);
  float size = vPuff > .5 ? .7 + seed.y * 1.3 : .05 + seed.y * .08;
  vFade = uPower * (vPuff > .5 ? smoothstep(4.2, 1.2, r) * .5 : smoothstep(0., .1, h) * smoothstep(1., .75, h));
  vec3 bit = mix(vec3(.30, .16, .07), vec3(.25, .36, .06), step(.72, seed.w));
  vColor = mix(mix(bit, dustColor(), uSea), dustColor(), vPuff) * dustLight(p.xz);
  p = viewMatrix * p;
  float turn = vPuff > .5 ? 0. : uTime * (4. + seed.x * 6.);
  p.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * vec2(1., vPuff > .5 ? .7 : .55) * size;
  gl_Position = projectionMatrix * p;
}`;

const BITS_DUST = /* glsl */ `
varying vec2 vUv; varying float vPuff, vFade, vSeed; varying vec3 vColor;
void main() {
  float d = length(vUv);
  float n = texture2D(uNoise, vUv * .16 + vSeed).r;
  float a = mix(step(d, 1.), smoothstep(1., .05, d + (n - .5) * 1.1), vPuff) * vFade;
  if (a < .004) discard;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Whirl {
  readonly group = new THREE.Group();
  /** 0 = gone, 1 = in full swing */
  power = 0;
  private way = 0.93;
  private uniforms = { ...shared, uPower: { value: 0 }, uSea: { value: 0 } };
  private air = { x: 0, y: 0, z: 0 };
  private drops = 0;

  constructor() {
    const [around, up] = [30, 22];
    const position: number[] = [];
    const shell: number[] = [];
    const index: number[] = [];
    for (const s of [1, 0]) {
      const first = shell.length;
      for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) {
        position.push(i / around, j / up, 0);
        shell.push(s);
        if (i === around || j === up) continue;
        const k = first + j * (around + 1) + i;
        index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    }
    const funnel = new THREE.BufferGeometry();
    funnel.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    funnel.setAttribute("shell", new THREE.Float32BufferAttribute(shell, 1));
    funnel.setIndex(index);

    const r = seeded(77);
    const bits = new THREE.InstancedBufferGeometry();
    bits.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    bits.setIndex([0, 1, 2, 0, 2, 3]);
    bits.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: 90 * 4 }, r), 4));

    for (const [geometry, vertexShader, fragmentShader] of [[bits, BITS, BITS_DUST], [funnel, FUNNEL, FUNNEL_DUST]] as const) {
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: HEAD + LIGHT + vertexShader, fragmentShader: HEAD + LIGHT + fragmentShader,
      }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
    }
  }

  /** Returns true when it whips up water that should be seen */
  update(dt: number, rain: number) {
    // Rain washes the dust out of the air
    this.power = THREE.MathUtils.clamp(this.power + (rain > 0.25 ? -dt : dt) * 0.3, 0, 1);
    this.way = (this.way + (dt * PACE) / ROUTE.getLength()) % 1;
    const at = routeAt(this.way, this.group.position);
    const sea = THREE.MathUtils.smoothstep(coast(at.x, at.z), -1, 5);
    at.y = Math.max(groundHeight(at.x, at.z), SEA_LEVEL);
    this.uniforms.uPower.value = this.power;
    this.uniforms.uSea.value = sea;
    this.group.visible = this.power > 0.01;
    shared.uWhirl.value.set(at.x, at.z, this.power);
    if (sea < 0.5 || this.power < 0.5 || (this.drops += dt) < 0.3) return false;
    this.drops = 0;
    return true;
  }

  /** Takes a body along. grip: how well the air gets hold of it. Returns 0 to 1, how deep inside it is */
  carry(body: RAPIER.RigidBody, grip: number, dt: number) {
    const p = body.translation();
    const at = this.group.position;
    const [x, y, z] = [p.x - at.x, p.y - at.y, p.z - at.z];
    const d = Math.hypot(x, z);
    if (d >= REACH || this.power < 0.05 || y > HEIGHT) return 0;
    const air = airAt(x, y, z, this.air);
    const k = this.power * (1 - Math.exp(-grip * dt));
    const v = body.linvel();
    body.setLinvel({ x: v.x + (air.x - v.x) * k, y: v.y + Math.max(0, air.y - v.y) * k, z: v.z + (air.z - v.z) * k }, true);
    const inside = this.power * THREE.MathUtils.smoothstep(REACH - d, REACH - 4, REACH - 1);
    const w = body.angvel();
    body.setAngvel({ x: w.x, y: w.y + (-4.5 - w.y) * k * inside, z: w.z }, true);
    return inside;
  }
}
