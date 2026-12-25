// The ground: one mesh for earth, meadow, sand, asphalt and stone slabs. The shader decides
// what each spot looks like from the field texture, so edges are ragged and never repeat.
import * as THREE from "three";
import { FLOOR, groundHeight } from "./layout";
import { CLOUD_LIGHT, patch } from "./shaders";

function groundGeometry(cell: number) {
  const [w, d] = [2 * FLOOR.hx, 2 * FLOOR.hz];
  const g = new THREE.PlaneGeometry(w, d, Math.round(w / cell), Math.round(d / cell)).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const up = new THREE.Vector3();
  const e = 0.4;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    p.setY(i, groundHeight(x, z));
    up.set(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)).normalize();
    n.setXYZ(i, up.x, up.y, up.z);
  }
  g.deleteAttribute("uv");
  return g;
}

const COLOR = /* glsl */ `
  vec2 p = vGround;
  vec4 field = texture2D(uField, areaUv(p));
  vec4 n1 = texture2D(uNoise, p * .019), n2 = texture2D(uNoise, p * .093), n3 = texture2D(uNoise, p * .41), n4 = texture2D(uNoise, p * 1.7);
  vec4 marks = texture2D(uTracks, areaUv(p));
  float coast = shore(p);
  float rough = .96, relief = 0.;

  // Earth: warm clay with darker hollows, grit and small stones
  vec3 earth = mix(vec3(.40, .165, .062), vec3(.70, .36, .165), smoothstep(.2, .8, n1.r * .65 + n2.r * .35));
  earth *= .74 + .30 * n3.r + .22 * n4.a;
  float stone = smoothstep(.30, .16, n3.b) * smoothstep(.5, .7, n2.g);
  earth = mix(earth, vec3(.52, .40, .34) * (.6 + .7 * n4.r), stone * .75);
  relief += n3.r * .05 + n4.a * .012 + stone * .05;

  // Sand towards the water, with wind ripples
  float sandy = smoothstep(-12., -4., coast + (n2.r - .5) * 9.);
  float ripple = sin(p.x * 1.9 + p.y * 3.1 + n2.r * 14.) * .5 + .5;
  vec3 sand = mix(vec3(.72, .47, .25), vec3(.92, .68, .41), n2.r * .7 + ripple * .3) * (.86 + .2 * n4.a);
  vec3 base = mix(earth, sand, sandy);
  relief = mix(relief, ripple * .022 + n4.a * .008, sandy);

  // Meadow soil under the blades
  float green = smoothstep(.12, .55, field.r + (n3.g - .5) * .35);
  base = mix(base, meadow(p) * mix(.45 + .35 * n3.r, .8 + .45 * n3.r, uAbove), green * .92);

  // Wet sand where the waves run up
  float reach = sin(uTime * .55 + n1.r * 9.) * .6;
  float wet = smoothstep(1.7, 3.3, coast + (n2.r - .5) * 1.2 + reach * .5);
  base *= mix(1., .5, wet);
  rough = mix(rough, .22, wet);
  relief *= 1. - wet * .8;

  // Tyres press the ground down
  float groove = marks.r;
  base = mix(base, base * vec3(.56, .50, .48), groove * .85);
  relief -= groove * .06;

  // Stone slabs in rows, each one whole or missing
  {
    vec2 size = vec2(1.75, 1.2);
    vec2 q = p / size;
    float row = floor(q.y);
    q.x += random(vec2(row, 3.)) * 1.7;
    vec2 id = floor(q), f = fract(q);
    vec2 middle = (id + .5 - vec2(random(vec2(row, 3.)) * 1.7, 0.)) * size;
    float whole = step(texture2D(uField, areaUv(middle)).b + (random(id) - .5) * 1.1, -.35);
    vec2 e = min(f, 1. - f) * size;
    float edge = min(e.x, e.y) - .035 - random(id + 9.) * .03 + (n3.g - .5) * .07;
    float slab = smoothstep(0., .035, edge) * whole;
    vec3 rock = mix(vec3(.46, .33, .27), vec3(.66, .50, .40), random(id + 5.)) * (.72 + .34 * n3.r + .2 * n4.r);
    rock *= 1. - .25 * groove;
    base = mix(mix(base, base * .55, whole), rock, slab);
    rough = mix(rough, .74 + .2 * n3.r, slab);
    relief = mix(relief, .05 + n4.r * .010 + n3.g * .012 + random(id + 2.) * .012, slab);
  }

  // Asphalt: grit, lighter wheel lanes, cracks, dust blown in from the sides
  float road = field.g + (n2.g - .5) * .5 + (n3.r - .5) * .22;
  float tar = smoothstep(.07, -.07, road);
  if (tar > 0.) {
    vec3 a = vec3(.092, .080, .092) * (.62 + .5 * n4.a + .28 * n2.r);
    a += vec3(.09) * smoothstep(.72, .95, n4.a) * .5;
    float lane = field.g + 1.75;
    a *= 1. + .24 * exp(-lane * lane * 3.) - .1 * smoothstep(.6, .9, n1.g);
    float crack = smoothstep(.010, .0, abs(n2.r + (n4.g - .5) * .05 - .5)) * smoothstep(.62, .78, field.a) * smoothstep(.45, .6, n3.g);
    a *= 1. - .45 * crack;
    float dust = smoothstep(-1.5, .1, road + (n2.r - .5) * 1.6);
    a = mix(a, earth * .85, dust * .55);
    a = mix(a, a * .25, marks.g * .9);
    base = mix(base, a, tar);
    rough = mix(rough, .82 - .22 * marks.g, tar);
    relief = mix(relief, .05 + n4.a * .014 - crack * .02, tar);
  }
  // Broken kerb of darker, damp earth beside the asphalt
  base *= 1. - .28 * smoothstep(.9, .05, abs(field.g - .1)) * (1. - tar);

  // Rain soaks everything, and fills the hollows
  float pool = 0.;
  vec2 rings = vec2(0.);
  if (uWet > .01) {
    base *= 1. - .42 * uWet * (1. - wet);
    rough = mix(rough, rough * .55, uWet);
    // A blurred copy of the noise gives round puddles instead of speckles
    float hollow = textureLod(uNoise, p * vec2(.036, .052), 3.).r * .7 + textureLod(uNoise, p * .11 + .4, 3.).g * .3 + .03 * tar - .25 * sandy - .3 * green + (n3.r - .5) * .012 + groove * .03;
    pool = smoothstep(.67 - .085 * uWet, .687 - .085 * uWet, hollow) * uWet * step(-.3, vHigh) * step(vHigh, .02);
    base *= 1. - .55 * pool;
    rough = mix(rough, .06, pool);
    relief = mix(relief, 0., pool);
    if (pool > .01 && uRain > .01) rings = rainRings(p) * pool;
  }

  // Snow lies in soft heaps. Wheels press it down to a grey crust, and push up a rim beside them
  float snow = snowOn(p) * smoothstep(.4, -1.6, coast + (n2.r - .5) * 1.6 + reach * .5);
  if (snow > .0) {
    float cut = smoothstep(.25, .75, groove);
    float rim = smoothstep(.03, .22, groove) * (1. - cut);
    snow *= 1. - cut * mix(.55, .8, n3.g);
    // Ploughed once this morning: a thin, streaky layer on the road and a bank along its edges
    float ploughed = smoothstep(.12, -.35, road);
    float bank = smoothstep(.75, .3, abs(road - .35)) * (1. - cut);
    snow *= 1. - ploughed * mix(.12, .85, smoothstep(.34, .72, n2.r * .7 + n3.g * .3));
    base = mix(base, mix(snowColor(n3.r * .6 + n4.a * .4) * (1. - .22 * ploughed), vec3(.40, .45, .54), cut), smoothstep(.05, .6, snow));
    rough = mix(rough, .72, snow);
    relief = mix(relief, .1 - ploughed * .06 + bank * .13 + n2.r * .16 + n3.r * .022 + n4.a * .004 - cut * .09 + rim * .05, snow);
    pool *= 1. - snow;
  }
  diffuseColor.rgb = base;
`;

export function buildGround(cell: number) {
  const material = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), "ground", {
    head: "varying vec2 vGround; varying float vHigh;\n",
    vertex: [["#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz; vHigh = position.y;"]],
    fragment: [
      ["#include <common>", `#include <common>
        vec3 bumped(vec3 at, vec3 n, float h) {
          vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx);
          float det = dot(sx, r1);
          return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`],
      ["#include <color_fragment>", COLOR],
      ["#include <roughnessmap_fragment>", "float roughnessFactor = rough;"],
      ["#include <normal_fragment_maps>", "normal = bumped(-vViewPosition, normal, relief);"],
      CLOUD_LIGHT,
      ["#include <opaque_fragment>", `
        if (snow > .2) {
          // Single crystals catch the sun, others when you move on
          vec2 g = p * 17.;
          float spark = random(floor(g));
          float turned = fract(spark * 57. + dot(normalize(cameraPosition - vec3(p.x, vHigh, p.y)), vec3(9., 5., 7.)));
          outgoingLight += reflectedLight.directDiffuse * step(.965, spark) * smoothstep(.86, 1., turned) * smoothstep(.5, .15, length(fract(g) - .5)) * 9. * snow * (1. - uAbove);
        }
        if (pool > .0) {
          // The sky and nearby lamps in a puddle
          vec3 eye = normalize(cameraPosition - vec3(p.x, vHigh, p.y));
          vec3 up = normalize(vec3(rings.x * .55 + (n3.g - .5) * .03, 1., rings.y * .55 + (n3.a - .5) * .03));
          vec3 bounce = reflect(-eye, up);
          float shine = .06 + .94 * pow(1. - max(dot(up, eye), 0.), 4.);
          vec2 beyond = p + bounce.xz / max(bounce.y, .2) * 2.6;
          vec3 mirror = skyColor(vec3(bounce.x, bounce.y * .6, bounce.z)) + lampLight(beyond) * .8;
          outgoingLight = mix(outgoingLight, mirror, clamp(shine + .22, 0., .9) * pool);
        }
        #include <opaque_fragment>`],
    ],
  });
  const mesh = new THREE.Mesh(groundGeometry(cell), material);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
