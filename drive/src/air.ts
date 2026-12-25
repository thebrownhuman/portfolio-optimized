// What floats about: leaves falling from the trees and lying under them, fireflies at night
// and bits of pollen in the sun. All of it moves in the vertex shader.
import * as THREE from "three";
import { seeded } from "./noise";
import { CLOUD_LIGHT, HEAD, patch, shared } from "./shaders";

export interface Crown { x: number; y: number; z: number; size: number; colors: string[] }

/** Leaves of every tree: some falling, most already on the ground, where the car whirls them up */
export function buildLeaves(crowns: Crown[], perTree: number) {
  const r = seeded(9);
  const count = crowns.length * perTree;
  const base = new THREE.BufferGeometry();
  // Two triangles folded along the middle
  base.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -1, 0.55, 0.16, 0.05, 0, 0, 1, 0, 0, -1, 0, 0, 1, -0.55, 0.16, 0.05], 3));
  base.setAttribute("normal", new THREE.Float32BufferAttribute([0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, -0.3, 1, 0, -0.3, 1, 0, -0.3, 1, 0], 3));
  const from = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const seed = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const color = new THREE.Color();
  const mesh = new THREE.InstancedMesh(base, patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), "leaves", {
    head: "varying vec2 vGround;\n",
    vertex: [
      ["#include <common>", `#include <common>
        attribute vec4 from, seed;
        mat3 tumble(vec3 a) {
          vec3 s = sin(a), c = cos(a);
          return mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x) * mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.);
        }`],
      ["#include <beginnormal_vertex>", `
        // seed.w > 0: falls again and again. Otherwise it lies on the ground
        float t = fract(uTime * seed.w + seed.x);
        float fall = seed.w > 0. ? min(1., t * 1.35) : 1.;
        vec3 spot = from.xyz;
        vec2 blow = windAt(from.xz);
        spot.xz += (blow * 4.5 + vec2(sin(t * 21. + seed.y * 6.), cos(t * 17. + seed.z * 6.)) * .55) * fall * step(0., seed.w - 1e-5);
        spot.y = mix(from.y, .045 + seed.y * .03, fall);
        vec3 turn = vec3(seed.y * 1.2 - .6, seed.x * 40., seed.z * .8 - .4);
        turn += (1. - fall) * vec3(uTime * (1.4 + seed.y * 2.), uTime * (seed.z * 3. - 1.5), sin(uTime * 2.3 + seed.x * 9.) * .9);
        // The car's draught
        vec2 off = spot.xz - uCar.xz;
        float near = length(off);
        float draught = smoothstep(2.7, .9, near) * step(uCar.y, 2.) * step(.99, fall);
        spot.xz += off / max(near, .05) * draught * (1.1 + seed.y);
        spot.y += draught * (.35 + seed.z * .9);
        turn += draught * vec3(6. * seed.y, 5. * seed.z, 4.);
        mat3 spin = tumble(turn);
        float size = from.w * smoothstep(0., .04, t + step(seed.w, 0.)) * smoothstep(1., .97, t * step(1e-5, seed.w));
        vec3 objectNormal = spin * normal;
        vGround = spot.xz;`],
      ["#include <begin_vertex>", "vec3 transformed = spin * position * size + spot;"],
      ["#include <defaultnormal_vertex>", "vec3 transformedNormal = normalMatrix * objectNormal;"],
      ["#include <project_vertex>", "vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);\ngl_Position = projectionMatrix * mvPosition;"],
      ["#include <worldpos_vertex>", "vec4 worldPosition = modelMatrix * vec4(transformed, 1.);"],
    ],
    fragment: [
      ["#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nif (normal.y < 0.) normal = -normal;\nvec3 nonPerturbedNormal = normal;"],
      CLOUD_LIGHT,
    ],
  }), count);
  crowns.forEach((c, k) => {
    for (let i = 0; i < perTree; i++) {
      const n = k * perTree + i;
      const falling = i < perTree * 0.28;
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * c.size * (falling ? 1.5 : 2.3);
      from.setXYZW(n, c.x + Math.cos(a) * d, c.y + r() * c.size * 0.6, c.z + Math.sin(a) * d, 0.075 + r() * 0.05);
      seed.setXYZW(n, r(), r(), r(), falling ? 0.05 + r() * 0.05 : 0);
      color.set(c.colors[Math.floor(r() * c.colors.length)]).multiplyScalar(0.75 + r() * 0.5);
      mesh.setColorAt(n, color);
    }
  });
  base.setAttribute("from", from);
  base.setAttribute("seed", seed);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Fireflies by night, pollen by day, in a box that follows the camera */
export function buildMotes(count: number) {
  const r = seeded(21);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: HEAD + /* glsl */ `
      attribute vec4 seed;
      varying vec2 vUv; varying vec3 vGlow;
      void main() {
        vUv = position.xy;
        const vec2 box = vec2(56., 44.);
        vec2 middle = uCar.xz;
        vec2 cell = seed.xy * box + vec2(sin(uTime * .31 + seed.z * 40.), cos(uTime * .27 + seed.w * 40.)) * 2.2 + uTime * vec2(.35, .12) * (1. - uNight);
        vec2 at = cell + box * floor((middle - cell) / box + .5);
        float green = texture2D(uField, areaUv(at)).r;
        float y = mix(.5 + seed.z * 4.5, .35 + seed.z * 1.7, uNight) + sin(uTime * .9 + seed.w * 30.) * .3;
        vec2 rim = abs(at - middle) / box;
        float show = smoothstep(.5, .4, max(rim.x, rim.y));
        float blink = pow(.5 + .5 * sin(uTime * (1.1 + seed.w * 1.4) + seed.x * 60.), 3.);
        vGlow = mix(vec3(1., .82, .5) * .07 * cloudShade(at), vec3(3.4, 3.1, .55) * (1. - uRain * .85) * blink * (.25 + green), uNight) * show;
        vec4 p = viewMatrix * vec4(at.x, y, at.y, 1.);
        p.xy += position.xy * mix(.022, .085, uNight) * (.7 + seed.w * .6);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: HEAD + /* glsl */ `
      varying vec2 vUv; varying vec3 vGlow;
      void main() {
        float d = length(vUv);
        gl_FragColor = vec4(vGlow * (smoothstep(1., 0., d) * .55 + smoothstep(.35, .1, d)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}
