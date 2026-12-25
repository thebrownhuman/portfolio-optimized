// What floats about: leaves falling from the trees and lying under them, fireflies at night
// and bits of pollen in the sun. All of it moves in the vertex shader.
import * as THREE from "three";
import { seeded } from "./noise";
import { BEAMS } from "./rays";
import { CLOUD_LIGHT, HEAD, THIN, patch, shared } from "./shaders";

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
        float land = landAt(spot.xz).x;
        spot.y = mix(from.y, land + .045 + seed.y * .03, fall);
        vec3 turn = vec3(seed.y * 1.2 - .6, seed.x * 40., seed.z * .8 - .4);
        turn += (1. - fall) * vec3(uTime * (1.4 + seed.y * 2.), uTime * (seed.z * 3. - 1.5), sin(uTime * 2.3 + seed.x * 9.) * .9);
        // The car's draught
        vec2 off = spot.xz - uCar.xz;
        float near = length(off);
        float draught = smoothstep(2.7, .9, near) * step(uCar.y - land, 2.) * step(.99, fall);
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
      THIN(0.8), CLOUD_LIGHT,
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

/** Slanted beams where the sun gets past the clouds. Strongest in low sun and in damp air */
export function buildShafts(count: number) {
  const r = seeded(37);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: HEAD + /* glsl */ `
      attribute vec4 seed;
      varying vec2 vUv, vOff; varying vec3 vGlow; varying float vNear, vSeed;
      void main() {
        vUv = position.xy;
        vSeed = seed.z * 17.;
        const vec2 box = vec2(84., 70.);
        // They wander with the clouds
        vec2 cell = seed.xy * box - uTime * vec2(.30, .17);
        vec2 at = cell + box * floor((uCar.xz - cell) / box + .5);
        vec2 rim = abs(at - uCar.xz) / box;
        float damp = clamp(mix(.30, 1., smoothstep(.8, .45, uSunDir.y)) + uWet * .7, 0., 1.);
        float open = smoothstep(.6, 1., cloudShade(at)) * smoothstep(.5, .38, max(rim.x, rim.y));
        vGlow = uSunColor * vec3(1., .84, .58) * .13 * damp * open * (.5 + seed.w * .5) * (1. - uNight) * (1. - max(uRain, uSnow)) * (1. - uAbove) * (.75 + .25 * sin(uTime * .4 + seed.z * 30.));
        vec3 foot = vec3(at.x, -.5, at.y);
        vec3 side = normalize(cross(uSunDir, cameraPosition - foot));
        vec3 p = foot + uSunDir * position.y * (17. + seed.z * 9.) + side * position.x * (.35 + seed.w * 1.1) * (1. + .35 * (1. - position.y));
        vec4 q = viewMatrix * vec4(p, 1.);
        vNear = -q.z;
        // How far from the car in the picture, in metres at the car's distance
        vec4 car = viewMatrix * vec4(uCar.x, uCar.y + .5, uCar.z, 1.);
        vOff = q.xy * (car.z / q.z) - car.xy;
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: HEAD + /* glsl */ `
      varying vec2 vUv, vOff; varying vec3 vGlow; varying float vNear, vSeed;
      void main() {
        // At the very edge the values can lie just outside, and pow makes nothing of negative numbers
        float a = pow(max(0., 1. - vUv.x * vUv.x), 2.) * smoothstep(0., .3, vUv.y) * pow(max(0., 1. - vUv.y), 1.3);
        a *= .55 + .9 * texture2D(uNoise, vec2(vUv.x * .09 + vSeed, uTime * .008 + vSeed)).r;
        // The paint of the car stays clear
        a *= smoothstep(1.5, 5., length(vOff));
        gl_FragColor = vec4(vGlow * a * smoothstep(5., 15., vNear), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** The wind itself: thin white lines that sweep past, some with a loop */
export function buildGusts(count: number) {
  const r = seeded(63);
  const steps = 44;
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    position.push(i / steps, -1, 0, i / steps, 1, 0);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: HEAD + /* glsl */ `
      attribute vec4 seed;
      varying float vAlong, vAcross, vHead, vShow;
      vec3 along(float s, float loop, vec4 k) {
        float turn = smoothstep(.40, .66, s) * 6.2831853 * loop, size = .7 + k.w * .5;
        float x = s * 15. + sin(turn) * size;
        return vec3(x * .916, 1.3 + k.z * 1.7 + sin(s * 7. + k.x * 6.) * .28 + (1. - cos(turn)) * size, x * .40 + sin(s * 5. + k.y * 6.) * .5);
      }
      void main() {
        float t = uTime * (.16 + seed.z * .07) + seed.x * 9.;
        vec4 k = fract(seed * 7.3 + floor(t) * vec4(.754877, .569840, .381966, .618034));
        vHead = fract(t) * 3.2;
        const vec2 box = vec2(62., 46.);
        vec2 cell = k.xy * box;
        vec2 at = cell + box * floor((uCar.xz - cell) / box + .5);
        vec2 rim = abs(at + vec2(7., 3.) - uCar.xz) / box;
        float loop = step(.5, k.w);
        vAlong = position.x; vAcross = position.y;
        vec3 p = along(position.x, loop, k) + vec3(at.x, 0., at.y);
        vec3 ahead = along(position.x + .01, loop, k) + vec3(at.x, 0., at.y) - p;
        vShow = smoothstep(.5, .4, max(rim.x, rim.y)) * (1. - max(uRain, uSnow)) * (1. - uAbove) * mix(.75, .15, uNight);
        p += normalize(cross(ahead, cameraPosition - p)) * position.y * .085 * (.35 + .65 * sin(3.1416 * position.x));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: HEAD + /* glsl */ `
      varying float vAlong, vAcross, vHead, vShow;
      void main() {
        float behind = vHead - vAlong;
        float a = smoothstep(0., .04, behind) * smoothstep(.62, .15, behind) * smoothstep(0., .12, vAlong) * smoothstep(1., .85, vAlong) * smoothstep(1., .5, abs(vAcross)) * vShow;
        if (a < .004) discard;
        gl_FragColor = vec4(1.2, 1.15, 1.08, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Dust and pollen that light up in the sunbeams, and at night fireflies among them, in a box that follows the car */
export function buildMotes(count: number) {
  const r = seeded(21);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: HEAD + BEAMS + /* glsl */ `
      attribute vec4 seed;
      varying vec2 vUv; varying vec3 vGlow;
      void main() {
        vUv = position.xy;
        // Two in five are fireflies
        float fly = uNight * step(fract(seed.x * 91.7), .4);
        const vec2 box = vec2(56., 44.);
        vec2 middle = uCar.xz;
        vec2 cell = seed.xy * box + vec2(sin(uTime * .31 + seed.z * 40.), cos(uTime * .27 + seed.w * 40.)) * 2.2 + uTime * vec2(.35, .12) * (1. - uNight);
        vec2 at = cell + box * floor((middle - cell) / box + .5);
        float green = texture2D(uField, areaUv(at)).r;
        float y = mix(.4 + seed.z * 5., .35 + seed.z * 1.7, fly) + sin(uTime * .9 + seed.w * 30.) * .3 + landAt(at).x;
        vec2 rim = abs(at - middle) / box;
        float show = smoothstep(.5, .4, max(rim.x, rim.y));
        float blink = pow(.5 + .5 * sin(uTime * (1.1 + seed.w * 1.4) + seed.x * 60.), 3.);
        vec3 spot = vec3(at.x, y, at.y);
        vec3 dust = uSunColor * (.018 + .42 * haze(spot) * beams(spot)) * cloudShade(at) * (1. - uRain) + lampLight(at) * .5;
        vGlow = mix(dust * (.4 + .6 * sin(uTime * (.7 + seed.w) + seed.z * 50.)), vec3(3.4, 3.1, .55) * (1. - max(max(uRain, uSnow), uCover) * .9) * blink * (.25 + green), fly) * show;
        vec4 p = viewMatrix * vec4(at.x, y, at.y, 1.);
        p.xy += position.xy * mix(.024, .085, fly) * (.7 + seed.w * .6);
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

/** Butterflies over the meadows by day, in a box that follows the car */
export function buildButterflies(count: number) {
  const r = seeded(77);
  const g = new THREE.InstancedBufferGeometry();
  // Two wings that share the body: x goes out to the sides, z along the body
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1, 0, 0, -1, -1, 0, -1, -1, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: HEAD + /* glsl */ `
      attribute vec4 seed;
      varying vec2 vWing; varying vec3 vTint, vGlow;
      vec2 path(vec2 s, float t) {
        return vec2(sin(t * .37 + s.x * 40.) * 4. + sin(t * 1.3 + s.y * 20.) * 1.1, cos(t * .31 + s.y * 40.) * 4. + cos(t * 1.1 + s.x * 20.) * 1.1);
      }
      void main() {
        const vec2 box = vec2(58., 46.);
        float t = uTime * (.8 + seed.z * .5) + seed.w * 90.;
        vec2 home = seed.xy * box;
        home += box * floor((uCar.xz - home) / box + .5);
        vec2 at = home + path(seed.xy, t), next = home + path(seed.xy, t + .1);
        vec2 rim = abs(home - uCar.xz) / box;
        float show = smoothstep(.5, .4, max(rim.x, rim.y)) * smoothstep(.25, .6, texture2D(uField, areaUv(home)).r) * (1. - smoothstep(.1, .4, uNight)) * (1. - smoothstep(.1, .4, max(uRain, max(uSnow, uCover))));
        // They flap in bursts and glide in between
        float flap = sin(uTime * 21. + seed.z * 60.) * mix(.25, 1., smoothstep(-.3, .3, sin(t * 1.7))) * 1.05 + .35;
        vec2 way = normalize(next - at + 1e-4), side = vec2(way.y, -way.x);
        float size = .25 * (.8 + seed.w * .5) * show;
        vec3 p = vec3(position.x * cos(flap), abs(position.x) * sin(flap), position.z) * size;
        vec3 world = vec3(at.x, landAt(at).x + .9 + seed.z * 1.1 + sin(t * 2.3) * .3 + abs(flap) * -.05, at.y) + vec3(side.x, 0., side.y) * p.x + vec3(0., 1., 0.) * p.y + vec3(way.x, 0., way.y) * p.z;
        vWing = vec2(abs(position.x), position.z);
        vTint = seed.x < .3 ? vec3(.95, .33, .04) : seed.x < .55 ? vec3(.98, .72, .10) : seed.x < .8 ? vec3(.93, .90, .84) : vec3(.12, .42, .85);
        vGlow = uSunColor * .3 * cloudShade(at) + .35;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: HEAD + /* glsl */ `
      varying vec2 vWing; varying vec3 vTint, vGlow;
      void main() {
        // A big front wing, a smaller round one behind, dark at the rim
        float front = length((vWing - vec2(.46, .38)) / vec2(.52, .5)), back = length((vWing - vec2(.36, -.42)) / vec2(.40, .46));
        float body = length(vWing / vec2(.07, .8));
        float d = min(min(front, back), body);
        if (d > 1.) discard;
        vec3 c = mix(vTint, vec3(.05, .03, .05), max(smoothstep(.72, .86, min(front, back)), step(body, 1.)));
        gl_FragColor = vec4(c * vGlow, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
