// What all custom materials share: the clock, the noise picture, the ground data and a few
// shader functions. `patch` adds code to three's own materials, so they keep its light,
// shadow and fog.
import * as THREE from "three";
import { STUFF } from "./skin";
import { BAYS, FIRE, FLOOR, ISLAND, LANDS, LIGHTHOUSE, SEA_LEVEL, SHORE_SLOPE } from "./layout";
import { AREA, CELL, FIELD, GRID, NOISE, TURBULENCE, type Land } from "./terrain";

function noiseTexture(pixels: Uint8Array<ArrayBuffer>, side: number) {
  const t = new THREE.DataTexture(pixels, side, side);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function halfTexture(data: Uint16Array<ArrayBuffer>, w: number, h: number) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const shared = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  /** Turbulence, noise bent by noise, cracks, pebbles */
  uTurb: { value: null as THREE.Texture | null },
  uField: { value: null as THREE.Texture | null },
  /** Height of the ground, its slope to the east and to the south, how loose it is */
  uLand: { value: null as THREE.Texture | null },
  /** Piece of ground drawn with real bumps: middle x, middle z, half sizes */
  uNear: { value: new THREE.Vector4() },
  /** Red: ground pressed down by tyres. Green: rubber on the road */
  /** Colours of the island from above, for light that bounces off the ground */
  uBounce: { value: null as THREE.Texture | null },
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
export function shareLand({ field, noise, turbulence, lift }: Land) {
  shared.uField.value = halfTexture(field, FIELD.w, FIELD.h);
  shared.uLand.value = halfTexture(lift, GRID.w, GRID.h);
  shared.uNoise.value = noiseTexture(noise, NOISE);
  shared.uTurb.value = noiseTexture(turbulence, TURBULENCE);
}

export const HEAD = /* glsl */ `
uniform sampler2D uNoise, uTurb, uField, uLand, uTracks, uLamps, uBounce;
uniform float uTime, uClouds, uNight, uAbove, uRain, uWet, uSnow, uCover;
uniform vec2 uScan;
uniform vec3 uCar, uSunDir, uSunColor, uAmbient, uFlash, uBolt, uBeam, uWhirl, uLow, uHigh;
uniform vec4 uNear;
const vec2 AREA = vec2(${AREA.hx.toFixed(1)}, ${AREA.hz.toFixed(1)});
const float SEA = ${SEA_LEVEL.toFixed(2)};
const float SLOPE = ${SHORE_SLOPE.toFixed(2)};
vec2 areaUv(vec2 p) { return p / (2. * AREA) + .5; }
/** Height of the ground, its slope to the east and to the south, how loose it is */
vec4 landAt(vec2 p) { return texture2D(uLand, ((p + vec2(${FLOOR.hx.toFixed(1)}, ${FLOOR.hz.toFixed(1)})) / ${CELL.toFixed(2)} + .5) / vec2(${GRID.w}., ${GRID.h}.)); }
/** Direction straight out of the ground */
vec3 landUp(vec4 land) { return vec3(land.y, sqrt(max(0., 1. - dot(land.yz, land.yz))), land.z); }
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
/** Sunlight that the ground around a spot throws back at it, in the colour of that ground */
vec3 groundBounce(vec3 at, vec3 n) {
  float high = max(.25, at.y);
  vec2 uv = areaUv(at.xz + n.xz * (high * .8 + .3));
  // Higher up more of the ground is in sight, so its colours mix
  vec3 c = textureLod(uBounce, vec2(uv.x, 1. - uv.y), clamp(log2(high * ${(256 / 80).toFixed(1)}), 0., 6.)).rgb;
  c = mix(c, vec3(.7), uCover * .8);
  return c * uSunColor * max(0., uSunDir.y) * cloudShade(at.xz) * (.5 - .5 * n.y) * (1. - uAbove);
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

/** Leaves, petals and cloth are thin: light that falls on the far side comes through, deeper in colour,
 *  and strongest when you look towards the sun. Shadows still count, so only real sunlight glows */
export const THIN = (through: number, model: "Lambert" | "Physical" = "Lambert"): Swap => [
  `#include <lights_${model.toLowerCase()}_pars_fragment>`,
  `#include <lights_${model.toLowerCase()}_pars_fragment>
  void RE_Direct_Thin(const in IncidentLight light, const in vec3 at, const in vec3 n, const in vec3 eye, const in vec3 coat, const in ${model}Material material, inout ReflectedLight reflectedLight) {
    float facing = dot(n, light.direction);
    vec3 c = material.diffuseColor;
    vec3 inside = c * c / (max(c.r, max(c.g, c.b)) * .6 + .01) + c * vec3(.25, .18, 0.);
    float glow = saturate(.35 - facing) * .8 + pow(saturate(dot(eye, -light.direction)), 3.) * 1.6;
    RE_Direct_${model}(light, at, n, eye, coat, material, reflectedLight);
    reflectedLight.directDiffuse += light.color * RECIPROCAL_PI * inside * glow * ${through.toFixed(2)};
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Thin`,
];

/** Varyings and lines every lit solid shares: where it is in the world and which way it faces */
const SOLID_HEAD = "varying vec3 vSpot; varying vec3 vWorld; varying vec2 vGround; varying float vUp; varying vec4 vSkin; varying vec4 vEdge;\n";
const SOLID_VERTEX: Swap[] = [
  ["#include <common>", "#include <common>\nattribute vec4 skin, edge;"],
  ["#include <begin_vertex>", `#include <begin_vertex>
    vSpot = position;
    vSkin = skin;
    vEdge = edge;
    vec4 solid = vec4(position, 1.);
    vec3 up = normal;
    #ifdef USE_INSTANCING
      vSpot += instanceMatrix[3].xyz * .37;
      vSkin.xy += fract(instanceMatrix[3].xz * vec2(.37, .53)) * 9.;
      solid = instanceMatrix * solid;
      up = mat3(instanceMatrix) * up;
    #endif
    vWorld = (modelMatrix * solid).xyz;
    vGround = vWorld.xz;
    vUp = normalize(mat3(modelMatrix) * up).y;`],
];

/** Tilts the surface the way a height map would, from how the height changes on the screen */
export const BUMPED = /* glsl */ `
vec3 bumped(vec3 at, vec3 n, float h) {
  vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}`;

/** Wood fibre, stone, brushed steel and chipped paint, with corners that are rounded and worn.
 *  relief: height in metres. bare: how much naked metal shows */
const STUFFS = `
  {
    float kind = floor(vSkin.w), luck = fract(vSkin.w);
    vec2 s = vSkin.xy + luck * vec2(13.1, 7.7);
    // Metres to the nearest sharp corner; round things have none
    float rim = vEdge.z > 0. ? max(0., min(vEdge.z - abs(vEdge.x), vEdge.w - abs(vEdge.y))) : 9.;
    vec4 rough1 = texture2D(uTurb, s * .43), rough2 = texture2D(uTurb, s.yx * 1.9 + .3);
    float bite = rough1.r * .55 + rough2.g * .45;
    relief -= pow(max(0., 1. - rim / .045), 2.) * .02;
    if (kind == ${STUFF.wood}.) {
      float bend = (rough1.g - .5) * .16;
      vec4 fibre = texture2D(uNoise, vec2(s.x * .045, (s.y + bend) * .9)), thin = texture2D(uNoise, vec2(s.x * .11, (s.y + bend) * 2.3) + .4);
      float grain = fibre.g * .6 + thin.g * .4;
      if (vSkin.z > .5) {
        // Sawn end: rings around a heart that is never in the middle
        float ring = length(vSkin.xy + (luck - .5) * .12) + bend * .12;
        grain = .5 + .5 * sin(ring * 190.) * smoothstep(.0, .04, ring);
        grain = mix(grain, rough2.r, .35);
      }
      float crack = smoothstep(.36, .24, grain);
      diffuseColor.rgb *= mix(vec3(.62, .55, .50), vec3(1.30, 1.27, 1.22), smoothstep(.22, .78, grain)) * (.84 + .32 * luck);
      diffuseColor.rgb *= 1. - .45 * crack;
      // Sun and rain turn old wood grey on top
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.36, .42, .22))) * vec3(1.12, 1.06, 1.), .32 * smoothstep(.45, .8, rough1.r) * smoothstep(-.2, .8, vUp));
      relief += grain * .007 - crack * .004;
      float worn = smoothstep(.055, .0, rim - (bite - .5) * .05);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45 + .035, worn * .75);
      roughnessFactor = .92 - .22 * grain;
    } else if (kind == ${STUFF.stone}.) {
      float crack = smoothstep(.045, .0, rough1.b) * smoothstep(.45, .6, rough1.g);
      diffuseColor.rgb *= .66 + .5 * rough1.g + .28 * rough2.r;
      diffuseColor.rgb *= 1. - .55 * crack;
      float lichen = smoothstep(.60, .68, rough1.r * .6 + rough2.g * .4) * smoothstep(-.3, .6, vUp);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.38, .40, .18), vec3(.62, .47, .14), step(.5, luck)) * (.7 + .6 * rough2.a), lichen * .7);
      float worn = smoothstep(.09, .0, rim - (bite - .5) * .09);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .04, worn * .7);
      relief += rough1.g * .035 + rough2.a * .012 - crack * .02 - worn * bite * .02;
      roughnessFactor = .9 - .15 * rough2.g;
    } else if (kind == ${STUFF.bark}.) {
      // Plates with deep furrows that run up the trunk
      vec2 q = vec2(s.x * .16, s.y * .62 + (rough1.g - .5) * .12);
      float furrow = texture2D(uTurb, q).b, plate = smoothstep(.02, .26, furrow);
      diffuseColor.rgb *= mix(.34, 1.12, plate) * (.75 + .5 * rough2.g);
      float moss = smoothstep(.52, .7, rough1.g * .6 + rough2.r * .4) * smoothstep(2.2, .3, vWorld.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .17, .04) * (.6 + .8 * rough2.a), moss * .75);
      relief += plate * .035 + rough2.g * .008;
      roughnessFactor = .95;
    } else if (kind == ${STUFF.birch}.) {
      // White paper bark with dark lines across, black and cracked at the foot
      float line = texture2D(uNoise, vec2(s.x * 1.1, s.y * .16)).g, scar = smoothstep(.66, .74, line);
      float foot = smoothstep(1.3, .2, vWorld.y + rough1.r * 1.2);
      diffuseColor.rgb *= (.82 + .3 * rough1.g) * (1. - .8 * scar);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .04, .035) * (.5 + rough2.g), foot * smoothstep(.3, .6, rough1.r + rough2.r * .4));
      relief -= scar * .006;
      roughnessFactor = .7;
    } else if (kind == ${STUFF.metal}.) {
      float brushed = texture2D(uNoise, vec2(s.x * .05, s.y * 3.1)).g;
      float rust = smoothstep(.56, .70, bite + smoothstep(.12, .0, rim) * .14);
      diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .35 * brushed), vec3(.30, .125, .05) * (.6 + .8 * rough2.r), rust);
      bare = .85 * (1. - rust);
      roughnessFactor = mix(.30 + .3 * brushed, .95, rust);
      relief += rust * rough2.a * .006;
    } else if (kind == ${STUFF.paint}.) {
      // Paint wears off corners first, and here and there in the middle of a face
      float chip = smoothstep(.0, .012, bite * .19 - .066 - rim) + smoothstep(.775, .79, bite) * step(rim, 8.);
      chip = min(chip, 1.);
      float near = smoothstep(.05, .0, rim - bite * .19 + .066) * (1. - chip);
      // Rain leaves stripes under every edge
      float streak = texture2D(uNoise, vec2((vWorld.x + vWorld.z) * .30, vWorld.y * .03)).g * (1. - abs(vUp));
      diffuseColor.rgb *= 1. - .20 * smoothstep(.5, .85, streak);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.22 + .03, near * .6);
      vec3 under = mix(vec3(.36, .30, .27), vec3(.33, .15, .07), smoothstep(.35, .65, rough2.r));
      diffuseColor.rgb = mix(diffuseColor.rgb, under * (.7 + .6 * rough2.a), chip * .9);
      relief += rough2.g * .0025 - chip * .004;
      roughnessFactor = mix(roughnessFactor * (.62 + .3 * rough1.r + .2 * streak), .7, chip);
    }
  }`;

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
  // Living things and paper have no grain and no corners to wear
  const worn = grime > 0.15;
  return patch(material, `${key}${grime}`, {
    head: SOLID_HEAD,
    vertex: SOLID_VERTEX,
    fragment: [
      ["#include <clipping_planes_pars_fragment>", `#include <clipping_planes_pars_fragment>\n${BUMPED}`],
      ["#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nfloat relief = 0., bare = 0.;${worn ? STUFFS : ""}${WEATHER(grime)}`],
      ["#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, bare);"],
      ...(worn ? [["#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = bumped(-vViewPosition, normal, relief);"] as Swap] : []),
      CLOUD_LIGHT,
      ["#include <lights_fragment_end>", `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (1. - metalnessFactor) * groundBounce(vWorld, inverseTransformDirection(normal, viewMatrix));`],
      ...extra,
    ],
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
