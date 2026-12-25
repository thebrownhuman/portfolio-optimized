// The rock face north of the camp and the water that jumps off it: a wall of boulders with moss
// on their shoulders, two sheets of falling water, drops, mist and a rainbow in the mist.
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Site } from "./details";
import { FOOT } from "./flow";
import type { Foliage } from "./foliage";
import { at, crag, rock } from "./geo";
import { FALLS, POND, groundHeight } from "./layout";
import { Noise, seeded, smoothstep } from "./noise";
import { HEAD, shared } from "./shaders";

const GRAVITY = 9.8;
/** Seconds from the lip to the pond, and how fast the water leaves the lip so that it lands at FOOT */
export const DROP = Math.sqrt((2 * (FALLS.top - POND.level)) / GRAVITY);
const LEAP = (FOOT.z - FALLS.z) / DROP;
/** The water is drawn from this many seconds before the lip */
const RUN_UP = 0.62;

/** Middle of the sheet, t seconds after the lip */
export function fallAt(t: number) {
  return { y: FALLS.top - (t > 0 ? (GRAVITY / 2) * t * t : 0), z: FALLS.z + LEAP * t };
}

/** How high the rocks reach at x */
const crest = (x: number) => {
  const off = Math.abs(x - FALLS.x - 0.4);
  return FALLS.top + 0.75 - 2.9 * smoothstep(2.2, 6, off);
};

function buildCliff({ statics, fixed }: Site, foliage: Foliage) {
  const r = seeded(404);
  const patches = new Noise(31);
  const stones = ["#8a7a74", "#9b8577", "#8f7f78", "#75686a"];
  const mossy = new THREE.Color("#5d7a2a");
  const color = new THREE.Color();
  const lay = (make: typeof rock, x: number, y: number, z: number, s: [number, number, number], damp = 0) => {
    const g = make(r, stones[Math.floor(r() * stones.length)], at(x, y, z, make === crag ? (r() - 0.5) * 0.9 : r() * 6, s, (r() - 0.5) * (make === crag ? 0.16 : 0.5)));
    const { position, normal, color: paint } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      color.fromBufferAttribute(paint, i).multiplyScalar(1 - 0.45 * Math.max(damp, smoothstep(1.9, 0.9, Math.abs(px - FALLS.x)) * 0.8));
      // Moss lies on what faces the sky, in patches
      const moss = smoothstep(0.45, 0.8, normal.getY(i)) * smoothstep(0.4, 0.55, patches.fbm(px * 0.9 + 7, pz * 0.9 + py * 0.6, 2)) * (1 - damp);
      color.lerp(mossy, moss * 0.85);
      paint.setXYZ(i, color.r, color.g, color.b);
    }
    statics.addTinted(g);
  };

  for (const [row, back, share] of [[0, 0, 1], [1, 1.35, 0.88]]) {
    for (let x = -34.6 + row * 0.5; x < -22.6; x += 1.02) {
      const top = crest(x) * share;
      const base = groundHeight(x, FALLS.z - 0.6);
      const mouth = Math.abs(x - FALLS.x) < FALLS.half + 0.55;
      for (let y = base; y < top; ) {
        const s = 0.62 + r() * 0.5;
        // A gap for the water, and a face that leans back
        if (mouth && y + s > FALLS.top - 0.3) break;
        lay(crag, x + (r() - 0.5) * 0.6, y + s * 0.4, FALLS.z - 0.55 - back - (y / FALLS.top) * 0.6 + (r() - 0.5) * 0.55, [1.15 + r() * 0.55, s * 1.12, 1.25 + r() * 0.35]);
        y += s * 0.86;
      }
    }
  }
  // Flat stone the water runs over, and cheeks that hold it
  lay(crag, FALLS.x, FALLS.top - 0.42, FALLS.z - 0.95, [2.4, 0.7, 1.75], 1);
  for (const side of [-1, 1]) {
    lay(crag, FALLS.x + side * 2.05, FALLS.top + 0.05, FALLS.z - 0.5, [1.25, 0.95, 1.3], 0.4);
    lay(crag, FALLS.x + side * 1.95, FALLS.top + 0.2, FALLS.z - 1.7, [1.2, 0.9, 1.2], 0.2);
  }
  // What has come down over the years
  for (let i = 0; i < 16; i++) {
    const x = -34.6 + r() * 12;
    if (Math.abs(x - FALLS.x) < 1.5) continue;
    const s = 0.22 + r() * 0.4;
    const z = FALLS.z + 0.2 + r() * 0.8;
    lay(rock, x, groundHeight(x, z) + s * 0.25, z, [s * 1.2, s * 0.85, s]);
  }
  // Bushes on the shoulders
  for (const [x, y, z, s, c] of [[-32.2, 2.6, -26.9, 0.75, "#57913f"], [-33.6, 1.5, -26.5, 0.6, "#6fa03c"], [-25.6, 3, -27, 0.8, "#4f8a3a"], [-24.2, 1.6, -26.6, 0.62, "#6fa03c"], [-30.8, 4, -27.3, 0.55, "#57913f"]] as const) {
    foliage.add(x, y, z, s, c, r() * 6, 0.8);
  }

  // Four blocks are close enough to drive against
  for (const [x, half, high] of [[FALLS.x, 3.2, 3.6], [-33, 1.4, 1.9], [-24.4, 1.5, 2.2]]) {
    fixed(RAPIER.ColliderDesc.cuboid(half, high / 2, 1.35), x, high / 2, FALLS.z - 1.5);
  }
}

// ---- water

const LIGHT = /* glsl */ `
vec3 wetLight(vec2 p) { return uSunColor * .25 * cloudShade(p) + uAmbient * .4 + lampLight(p) * .35; }`;

const SHEET_VERTEX = /* glsl */ `${HEAD}
attribute vec3 place; // across in metres, seconds since the lip, which sheet
varying vec3 vPlace; varying vec3 vWorld;
void main() {
  vPlace = place;
  vec3 p = position;
  // Every drop keeps its place in the pattern while it falls, so gravity stretches the pattern
  float lump = texture2D(uNoise, vec2(place.x * .16 + place.z * .37, (place.y - uTime) * .33)).r - .5;
  p.z += lump * (.25 + max(place.y, 0.) * .9);
  p.x += lump * .3 * max(place.y, 0.);
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const SHEET_FRAGMENT = /* glsl */ `${HEAD}${LIGHT}
varying vec3 vPlace; varying vec3 vWorld;
void main() {
  float born = vPlace.y - uTime, fall = clamp(vPlace.y / ${DROP.toFixed(3)}, 0., 1.);
  // Strings wander a little sideways, so they are not ruled lines
  float x = vPlace.x + (texture2D(uNoise, vec2(vPlace.x * .3, born * .5)).r - .5) * .35;
  float wide = texture2D(uNoise, vec2(x * .34 + vPlace.z * .31, born * .27)).g;
  float fine = texture2D(uNoise, vec2(x * 1.05 + vPlace.z * .57, born * .62)).r;
  float body = wide * .55 + fine * .45;
  // Whole at the lip, torn into strings and drops further down
  float hold = smoothstep(.3 + fall * .13, .56 + fall * .07, body + .1 * (1. - fall) + .07 * vPlace.z);
  float side = smoothstep(${FALLS.half.toFixed(2)}, ${(FALLS.half - 0.35).toFixed(2)}, abs(vPlace.x) + (fine - .5) * .5);
  float white = smoothstep(.0, .35, fall) * .6 + smoothstep(.45, .62, body) * .6;
  vec3 col = mix(vec3(.24, .47, .46), vec3(.93, .98, 1.), clamp(white, 0., 1.)) * wetLight(vWorld.xz);
  // Light shines through the thin places
  col += uSunColor * .07 * (1. - hold) * cloudShade(vWorld.xz);
  float start = smoothstep(-${RUN_UP.toFixed(2)}, -${(RUN_UP - 0.25).toFixed(2)}, vPlace.y);
  gl_FragColor = vec4(col, mix(.35 + .4 * smoothstep(.45, .6, body), .16 + .8 * hold, smoothstep(-.1, .12, vPlace.y)) * side * start);
}`;

function buildSheets() {
  const [across, down] = [16, 34];
  const position: number[] = [];
  const place: number[] = [];
  const index: number[] = [];
  for (let sheet = 0; sheet < 2; sheet++) {
    const first = position.length / 3;
    for (let j = 0; j <= down; j++) {
      const t = -RUN_UP + (j / down) * (RUN_UP + DROP + 0.02);
      const { y, z } = fallAt(t);
      for (let i = 0; i <= across; i++) {
        const u = (i / across) * 2 - 1;
        const x = u * FALLS.half * (1 - 0.12 * Math.max(0, t));
        position.push(FALLS.x + x, y + 0.02 - sheet * 0.05, z + (1 - u * u) * 0.12 - sheet * (0.06 + 0.24 * Math.max(0, t)));
        place.push(x, t, sheet);
        if (i < across && j < down) {
          const k = first + j * (across + 1) + i;
          index.push(k, k + across + 1, k + 1, k + 1, k + across + 1, k + across + 2);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("place", new THREE.Float32BufferAttribute(place, 3));
  g.setIndex(index);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared }, vertexShader: SHEET_VERTEX, fragmentShader: SHEET_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
}

const MIST = 26;
const DROPS = 190;

/** Mist and drops are cards turned to the camera; the shader moves them, so they cost no arithmetic here */
const SPRAY_VERTEX = /* glsl */ `${HEAD}${LIGHT}
attribute vec4 seed; attribute float kind;
varying vec2 vUv; varying vec3 vLight; varying float vAlpha, vKind, vSeed;
const vec3 FOOT = vec3(${FOOT.x.toFixed(2)}, ${POND.level.toFixed(2)}, ${FOOT.z.toFixed(2)});
void main() {
  vUv = position.xy; vKind = kind; vSeed = seed.x * 7.;
  vec3 p = FOOT;
  float size;
  if (kind < .5) {
    float t = fract(uTime * (.13 + seed.x * .1) + seed.y);
    p += vec3((seed.z - .5) * 2.8, .15 + t * (1.1 + seed.x * 1.4), (seed.w - .35) * 1.4);
    p.xz += (windAt(FOOT.xz) * .8 + vec2(seed.z - .5, .35)) * t * 1.5;
    size = .4 + t * 1.15;
    vAlpha = .3 * smoothstep(0., .18, t) * (1. - t) * (1. - t);
  } else {
    float life = .45 + seed.x * .4, t = fract(uTime / life * .8 + seed.y) * life;
    float turn = seed.z * 6.283;
    p += vec3((seed.w - .5) * 2.1 + cos(turn) * t * 1.3, (4.9 * life) * t * (.6 + seed.w * .4) - 4.9 * t * t, sin(turn) * t * 1.1 + .1);
    size = .012 + seed.x * .022;
    vAlpha = .85 * step(FOOT.y, p.y);
  }
  vLight = wetLight(p.xz);
  vec4 q = viewMatrix * vec4(p, 1.);
  q.xy += position.xy * size;
  gl_Position = projectionMatrix * q;
}`;

const SPRAY_FRAGMENT = /* glsl */ `${HEAD}
varying vec2 vUv; varying vec3 vLight; varying float vAlpha, vKind, vSeed;
void main() {
  float r = length(vUv);
  float a = vKind > .5 ? smoothstep(1., .5, r) : smoothstep(1., 0., r) * smoothstep(.2, .7, texture2D(uNoise, vUv * .16 + vSeed + uTime * .02).r + .15);
  gl_FragColor = vec4(vLight * vec3(.95, .99, 1.), a * vAlpha);
}`;

function buildSpray() {
  const r = seeded(808);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const count = MIST + DROPS;
  g.instanceCount = count;
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => r()), 4));
  g.setAttribute("kind", new THREE.InstancedBufferAttribute(new Float32Array(count).map((_, i) => (i < MIST ? 0 : 1)), 1));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared }, vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT, transparent: true, depthWrite: false,
  }));
}

/** Seen with the sun behind you, so only by day, and only where there is mist */
function buildBow() {
  const g = new THREE.RingGeometry(1.75, 2.2, 56, 1, 0.12, Math.PI - 0.5);
  const bow = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...shared }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `${HEAD}
      varying vec2 vAt;
      void main() {
        float t = (length(vAt) - 1.75) / .45, along = atan(vAt.y, vAt.x);
        vec3 hue = clamp(abs(mod(mix(4.7, 0., t) + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.);
        float mist = .55 + .9 * (texture2D(uNoise, vAt * .11 + uTime * vec2(.012, -.02)).r - .3);
        float a = smoothstep(0., .25, t) * smoothstep(1., .7, t) * smoothstep(.1, .6, along) * smoothstep(2.75, 2.1, along);
        gl_FragColor = vec4(hue * uSunColor * a * mist * .11 * (1. - uNight) * (1. - uRain) * cloudShade(vec2(${FOOT.x.toFixed(1)}, ${FOOT.z.toFixed(1)})), 1.);
      }`,
  }));
  bow.position.set(FALLS.x + 1.1, POND.level - 0.1, FOOT.z + 0.45);
  bow.rotation.set(-0.35, 0.2, 0);
  return bow;
}

export function buildWaterfall(site: Site, foliage: Foliage) {
  buildCliff(site, foliage);
  const group = new THREE.Group();
  group.add(buildSheets(), buildSpray(), buildBow());
  for (const o of group.children) o.frustumCulled = false;
  site.group.add(group);
  return group;
}
