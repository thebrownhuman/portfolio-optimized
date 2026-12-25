// What all custom materials share: the clock, the noise picture, the ground data and a few
// shader functions. `patch` adds code to three's own materials, so they keep its light,
// shadow and fog.
import * as THREE from "three";
import { BAYS, FIRE, ISLAND, LANDS, LIGHTHOUSE, SEA_LEVEL, SHORE_SLOPE } from "./layout";
import { AREA, FIELD, NOISE, type Land } from "./terrain";

function noiseTexture(pixels: Land["noise"]) {
  const t = new THREE.DataTexture(pixels, NOISE, NOISE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The same numbers in half the space, the way graphics cards read them */
export function halves(from: Float32Array) {
  const to = new Uint16Array(from.length);
  for (let i = 0; i < from.length; i++) to[i] = THREE.DataUtils.toHalfFloat(from[i]);
  return to;
}

function fieldTexture(field: Land["field"]) {
  const t = new THREE.DataTexture(halves(field), FIELD.w, FIELD.h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const shared = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  uField: { value: null as THREE.Texture | null },
  /** Red: ground pressed down by tyres. Green: rubber on the road */
  uTracks: { value: null as THREE.Texture | null },
  uCar: { value: new THREE.Vector3(0, 1, 0) },
  /** 0 to 1, how dark cloud shadows are */
  uClouds: { value: 0.5 },
  uNight: { value: 0 },
  /** 0 = camera near the ground, 1 = map seen from high above */
  uAbove: { value: 0 },
  /** How hard it rains, and how wet that has made the ground */
  uRain: { value: 0 },
  uWet: { value: 0 },
  /** How hard it snows, and how much of the island is white */
  uSnow: { value: 0 },
  uCover: { value: 0 },
  /** Sky at the horizon and overhead */
  uLow: { value: new THREE.Color() },
  uHigh: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color() },
  /** Light of the small lamps, seen from above */
  uLamps: { value: null as THREE.Texture | null },
  /** Flash of an explosion: x, z, strength */
  uFlash: { value: new THREE.Vector3() },
  /** Lightning: x, z, strength */
  uBolt: { value: new THREE.Vector3() },
  /** Beam of the lighthouse: direction x and z, strength */
  uBeam: { value: new THREE.Vector3(1, 0, 0) },
  /** Light of the body scanner on the car: where it is on the z axis, and how strong */
  uScan: { value: new THREE.Vector2() },
  /** Whirlwind: x, z, strength */
  uWhirl: { value: new THREE.Vector3() },
  /** Light in the shade, for things three does not light */
  uAmbient: { value: new THREE.Color() },
};

/** Must be called before anything is drawn */
export function shareLand({ field, noise }: Land) {
  shared.uField.value = fieldTexture(field);
  shared.uNoise.value = noiseTexture(noise);
}

export const HEAD = /* glsl */ `
uniform sampler2D uNoise, uField, uTracks, uLamps;
uniform float uTime, uClouds, uNight, uAbove, uRain, uWet, uSnow, uCover;
uniform vec2 uScan;
uniform vec3 uCar, uSunDir, uSunColor, uAmbient, uFlash, uBolt, uBeam, uWhirl, uLow, uHigh;
const vec2 AREA = vec2(${AREA.hx.toFixed(1)}, ${AREA.hz.toFixed(1)});
const float SEA = ${SEA_LEVEL.toFixed(2)};
const float SLOPE = ${SHORE_SLOPE.toFixed(2)};
vec2 areaUv(vec2 p) { return p / (2. * AREA) + .5; }
float shore(vec2 p) {
  vec2 q = abs(p) - vec2(${ISLAND.hx.toFixed(1)}, ${ISLAND.hz.toFixed(1)}) + ${ISLAND.r.toFixed(1)};
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - ${ISLAND.r.toFixed(1)}, land, h;
  ${BAYS.map(([a, x, z, shift]) => `d -= ${a.toFixed(3)} * sin(dot(p, vec2(${x.toFixed(4)}, ${z.toFixed(4)})) + ${shift.toFixed(3)});`).join("\n  ")}
  ${LANDS.map(([x, z, r, k]) => `land = distance(p, vec2(${x.toFixed(1)}, ${z.toFixed(1)})) - ${r.toFixed(1)};
  h = max(${k.toFixed(1)} - abs(d - land), 0.) / ${k.toFixed(1)};
  d = min(d, land) - h * h * ${(k / 4).toFixed(3)};`).join("\n  ")}
  return d;
}
float random(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 skyColor(vec3 n) { return mix(uLow, uHigh, smoothstep(.0, .5, n.y)); }
/** Slope of the rings that raindrops leave on water */
vec2 rainRings(vec2 p) {
  vec2 sum = vec2(0.);
  for (float i = 0.; i < 3.; i++) {
    vec2 q = p * (1.15 + i * .4) + i * 7.3;
    vec2 id = floor(q);
    float t = uTime * (1.1 + i * .17) + random(id + i) * 5.;
    vec2 f = fract(q) - .5 - (vec2(random(id + floor(t)), random(id.yx + floor(t) * 1.7)) - .5) * .5;
    t = fract(t);
    float r = length(f), off = r - t * .36;
    sum += f / max(r, .01) * sin(off * 70.) * smoothstep(.07, .0, abs(off)) * (1. - t) * smoothstep(.0, .1, t);
  }
  return sum * uRain;
}
/** Colour of a meadow at a spot: the same for the blades and for the soil under them */
vec3 meadow(vec2 p) {
  float a = texture2D(uNoise, p * .011).r;
  float b = texture2D(uNoise, p * .047 + .3).r;
  vec3 c = mix(vec3(.085, .17, .030), vec3(.23, .31, .055), smoothstep(.25, .75, a));
  return mix(c, vec3(.42, .36, .085), smoothstep(.52, .85, b) * .55);
}
/** 1 in the sun, less under a passing cloud */
float cloudShade(vec2 p) {
  float n = texture2D(uNoise, p * .0052 + uTime * vec2(.0016, .0009)).r;
  return 1. - uClouds * smoothstep(.52, .72, n);
}
/** The lighthouse beam on the ground: it points both ways, and reaches far */
vec3 beamLight(vec2 p) {
  if (uBeam.z < .01) return vec3(0.);
  vec2 d = p - vec2(${LIGHTHOUSE.x.toFixed(1)}, ${LIGHTHOUSE.z.toFixed(1)});
  float far = max(length(d), .1);
  return vec3(1.5, 1.25, .8) * uBeam.z * smoothstep(.978, .999, abs(dot(d / far, uBeam.xy))) * smoothstep(3., 12., far) / (1. + far * .022);
}
/** Lanterns and street lamps when they are lit, the lighthouse, and the flash of an explosion or of lightning */
vec3 lampLight(vec2 p) {
  vec2 d = p - uFlash.xy, b = p - uBolt.xy;
  // Where several lamps meet the light levels off instead of burning out
  vec3 l = texture2D(uLamps, areaUv(p)).rgb * uNight;
  l /= 1. + max(l.r, l.g) * .32;
  // The camp fire flickers
  l *= 1. + .17 * sin(uTime * 9. + sin(uTime * 6.1) * 2.4) * smoothstep(11., 2., distance(p, vec2(${FIRE.x.toFixed(1)}, ${FIRE.z.toFixed(1)})));
  return l + beamLight(p) + vec3(9., 4.2, 1.4) * uFlash.z / (1. + dot(d, d) * .06) + vec3(3.2, 4.1, 7.) * uBolt.z / (1. + dot(b, b) * .016);
}
/** How much snow lies at a spot. It comes and goes in patches, and never stays by the camp fire */
float snowOn(vec2 p) {
  if (uCover < .004) return 0.;
  float patchy = texture2D(uNoise, p * .043).r * .74 + texture2D(uNoise, p * .27 + .2).g * .26;
  float from = mix(.86, .02, uCover);
  return smoothstep(from, from + .16, patchy) * smoothstep(2.2, 4.6, distance(p, vec2(${FIRE.x.toFixed(1)}, ${FIRE.z.toFixed(1)})) + patchy);
}
/** Colour of fresh snow; grain: 0 to 1 */
vec3 snowColor(float grain) { return vec3(.72, .74, .78) * (.88 + .2 * grain); }
vec2 windAt(vec2 p) {
  float gust = texture2D(uNoise, p * .013 - uTime * vec2(.035, .012)).r;
  float flutter = texture2D(uNoise, p * .09 - uTime * vec2(.11, .05)).r - .5;
  vec2 off = p - uWhirl.xy;
  float r = max(length(off), .1);
  vec2 swirl = (vec2(-off.y, off.x) - off * .4) / r * uWhirl.z * smoothstep(11., 2.5, r) * (1.5 + flutter * 1.6);
  return vec2(.8, .35) * (gust * gust * .9 + flutter * .5) + swirl;
}
`;

type Swap = [find: string, code: string];
interface Edits { head?: string; vertex?: Swap[]; fragment?: Swap[]; uniforms?: Record<string, THREE.IUniform> }

const swap = (source: string, edits: Swap[] = []) =>
  edits.reduce((s, [find, code]) => {
    if (!s.includes(find)) throw new Error(`Shader part not found: ${find}`);
    return s.replace(find, () => code);
  }, source);

export function patch<T extends THREE.Material>(material: T, key: string, { head = "", vertex, fragment, uniforms = {} }: Edits): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = HEAD + head + swap(shader.vertexShader, vertex);
    shader.fragmentShader = HEAD + head + swap(shader.fragmentShader, fragment);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** Clouds take away sunlight, not sky light. Needs a vGround varying */
export const CLOUD_LIGHT: Swap = [
  "#include <lights_fragment_end>",
  `#include <lights_fragment_end>
  { float shade = cloudShade(vGround); reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * lampLight(vGround); }`,
];

/** Varyings and lines every lit solid shares: where it is in the world and which way it faces */
const SOLID_HEAD = "varying vec3 vSpot; varying vec3 vWorld; varying vec2 vGround; varying float vUp;\n";
const SOLID_VERTEX: Swap[] = [
  ["#include <begin_vertex>", `#include <begin_vertex>
    vSpot = position;
    vec4 solid = vec4(position, 1.);
    vec3 up = normal;
    #ifdef USE_INSTANCING
      vSpot += instanceMatrix[3].xyz * .37;
      solid = instanceMatrix * solid;
      up = mat3(instanceMatrix) * up;
    #endif
    vWorld = (modelMatrix * solid).xyz;
    vGround = vWorld.xz;
    vUp = normalize(mat3(modelMatrix) * up).y;`],
];

/** Darker close to the ground, dusty on top, never quite even: so nothing looks like plastic */
const WEATHER = (grime: number) => `
  {
    vec2 q = vSpot.xz * .31 + vSpot.y * vec2(.23, .41);
    float a = texture2D(uNoise, q).r, b = texture2D(uNoise, q * 4.7).g;
    float g = ${grime.toFixed(2)};
    diffuseColor.rgb *= 1. + g * ((a - .5) * .30 + (b - .5) * .20);
    diffuseColor.rgb *= mix(1., mix(.5, 1., smoothstep(-.1, .85, vWorld.y)), min(1., g));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .40, .22), g * .30 * smoothstep(.75, 1., vUp) * smoothstep(.35, .75, b));
    roughnessFactor = clamp(roughnessFactor + (a - .5) * .35, .05, 1.);
    if (uCover > .004 && vUp > .3) {
      // Snow on everything that faces up, except where wheels went
      float swept = texture2D(uTracks, areaUv(vGround)).r * step(vWorld.y, .5);
      float lies = snowOn(vGround) * (1. - swept * .8) * smoothstep(.5, .72, vUp + (b - .5) * .3);
      diffuseColor.rgb = mix(diffuseColor.rgb, snowColor(b), lies);
      roughnessFactor = mix(roughnessFactor, .8, lies);
    }
  }`;

export function solid<T extends THREE.MeshStandardMaterial>(material: T, key: string, grime = 1, extra: Swap[] = [], uniforms = {}) {
  return patch(material, `${key}${grime}`, {
    head: SOLID_HEAD,
    vertex: SOLID_VERTEX,
    fragment: [["#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>${WEATHER(grime)}`], CLOUD_LIGHT, ...extra],
    uniforms,
  });
}

/** Paint, wood and stone with vertex colours */
export const surface = (options: THREE.MeshStandardMaterialParameters = {}, grime = 1) =>
  solid(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, ...options }), "surface", grime);

/** Road paint, worn through in places */
export const wornPaint = () =>
  solid(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), "worn", 0.4, [
    ["#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      {
        float wear = texture2D(uNoise, vGround * .41).r * .55 + texture2D(uNoise, vGround * 1.7).a * .45;
        if (wear > .64) discard;
      }`],
  ]);
