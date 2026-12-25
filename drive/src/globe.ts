// A snow globe as tall as the car. Bump into it and it snows, inside and outside.
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import type { Site } from "./details";
import { Batch, at, blob, box, cyl } from "./geo";
import { GLOBE } from "./layout";
import { C } from "./palette";
import { HEAD, shared, surface } from "./shaders";
import { canvasTexture, panel, write } from "./text";

const R = 1.25;
const MIDDLE = 1.72;

/** The island in small: white ground, two firs, and the 4x4 */
function inside() {
  const b = new Batch();
  b.add(blob(1.12, 4), "#e9f0ff", at(0, MIDDLE - 1.22, 0, 0, [0.94, 0.62, 0.94]));
  for (const [x, z, s] of [[-0.48, -0.2, 1], [-0.12, -0.55, 0.78], [0.55, -0.4, 0.62]]) {
    b.add(cyl(0.05 * s, 0.06 * s, 0.24 * s, 8), C.wood, at(x, 1.16, z));
    for (let i = 0; i < 3; i++) {
      const y = 1.3 + i * 0.2 * s;
      b.add(new THREE.ConeGeometry((0.32 - i * 0.075) * s, 0.36 * s, 12), "#2f6b46", at(x, y + 0.1 * s, z));
      b.add(new THREE.ConeGeometry((0.23 - i * 0.055) * s, 0.2 * s, 12), "#eef4ff", at(x, y + 0.19 * s, z));
    }
  }
  const car = (x: number, y: number, z: number) => at(0.2 + x, 1.27 + y, 0.32 + z);
  b.add(box(0.62, 0.15, 0.3), C.yellow, car(0, 0.1, 0));
  b.add(box(0.36, 0.14, 0.27), C.yellow, car(-0.08, 0.24, 0));
  b.add(box(0.3, 0.1, 0.285), "#26303c", car(-0.08, 0.24, 0));
  b.add(box(0.37, 0.03, 0.28), "#eef4ff", car(-0.08, 0.325, 0));
  for (const wx of [-0.2, 0.2]) for (const wz of [-0.15, 0.15]) b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14).rotateX(Math.PI / 2), "#1d1a20", car(wx, 0.03, wz));
  return b.merged()[0];
}

function base() {
  const b = new Batch();
  b.add(cyl(1.32, 1.42, 0.24, 40), C.wood, at(0, 0.12, 0));
  b.add(cyl(1.08, 1.28, 0.4, 40), C.woodLight, at(0, 0.43, 0));
  for (const [y, r] of [[0.26, 1.33], [0.64, 1.07]]) b.add(new THREE.TorusGeometry(r, 0.045, 8, 48).rotateX(Math.PI / 2), "#d8a23a", at(0, y, 0));
  return b.merged()[0];
}

const GLASS = /* glsl */ `
uniform float uShake;
varying vec3 vLocal, vN, vW;
void main() {
  vec3 view = normalize(vW - cameraPosition), n = normalize(vN);
  float rim = pow(1. - max(dot(-view, n), 0.), 3.);
  // Flakes: points in a few shells, one behind the other, that turn while they sink
  float snow = 0.;
  vec3 p = vLocal;
  for (float i = 0.; i < 6.; i++) {
    p += view * .3;
    if (length(p) > ${(R * 0.97).toFixed(2)}) continue;
    float turn = uShake * uTime * (.5 + .2 * i) + i * 1.7;
    vec3 q = p;
    q.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q.xz;
    q.y += uTime * mix(.09, .34, uShake);
    q = q * 5.2 + i * 3.1;
    vec3 id = floor(q), f = fract(q) - .5;
    float a = random(id.xy + id.z * 7.3), b = random(id.yz + id.x * 3.7), c = random(id.zx + id.y * 5.9);
    f -= (vec3(a, b, c) - .5) * .6;
    snow += smoothstep(.15, .07, length(f)) * step(a, mix(.22, .75, uShake)) * step(-.75, p.y);
  }
  vec3 bounce = reflect(view, n);
  vec3 light = uAmbient * .8 + uSunColor * .22 + lampLight(vW.xz);
  vec3 mirror = skyColor(bounce) * (.10 + .9 * rim) + uSunColor * (pow(max(dot(bounce, uSunDir), 0.), 420.) * 5. + pow(max(dot(bounce, uSunDir), 0.), 40.) * .08);
  // A window that is not there, as in every drawing of a glass ball
  float pane = smoothstep(.62, .66, dot(n, normalize(vec3(-.45, .62, .62)))) * smoothstep(.012, .03, abs(dot(n, normalize(vec3(.8, .1, .55))) - .12)) * .10;
  snow = min(snow, 1.);
  gl_FragColor = vec4(mix(mirror + light * (pane + .03), light, snow * .9), clamp(.07 + rim * .8 + snow * .9 + pane + dot(mirror, vec3(.15)), 0., 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class SnowGlobe {
  private group = new THREE.Group();
  private stir = { value: 0 };
  private since = 99;

  constructor(site: Site) {
    const paint = surface({}, 0.25);
    const body = new THREE.Mesh(base(), paint);
    const island = new THREE.Mesh(inside(), surface({}, 0));
    const glass = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.ShaderMaterial({
      uniforms: { ...shared, uShake: this.stir }, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vLocal, vN, vW;
        void main() { vLocal = position; vN = mat3(modelMatrix) * normal; vec4 q = modelMatrix * vec4(position, 1.); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
      fragmentShader: HEAD + GLASS,
    }));
    glass.position.y = MIDDLE;
    glass.renderOrder = 4;
    const plate = panel(1.25, 0.24, canvasTexture(500, 96, (ctx, w, h) => {
      ctx.fillStyle = "#d8a23a";
      ctx.fillRect(0, 0, w, h);
      write(ctx, "Bump for snow", w / 2, h / 2 + 2, 58, C.ink, w * 0.92, 800);
    }));
    plate.position.set(0, 0.43, 1.23);
    plate.rotation.x = -0.46;
    for (const mesh of [body, island]) mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(body, island, glass, plate);
    this.group.position.set(GLOBE.x, 0, GLOBE.z);
    site.group.add(this.group);
    site.fixed(RAPIER.ColliderDesc.cylinder(1.5, 1.4), GLOBE.x, 1.5, GLOBE.z);
    site.lamps.push({ x: GLOBE.x, z: GLOBE.z, reach: 7, color: "#9cc4ff", power: 1.5 });
  }

  /** Returns true if this bump set it off */
  bump() {
    if (this.since < 3) return false;
    this.since = 0;
    return true;
  }

  update(dt: number) {
    this.since += dt;
    const t = this.since;
    this.stir.value = Math.max(shared.uSnow.value * 0.6, Math.exp(-t * 0.12));
    const wobble = t < 5 ? Math.exp(-t * 1.5) * 0.13 : 0;
    this.group.rotation.set(Math.sin(t * 12) * wobble * 0.6, 0, Math.sin(t * 10 + 0.6) * wobble);
  }
}
