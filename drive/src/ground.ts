// The ground: one net for earth, meadow, sand, asphalt and stone slabs, and a much finer one
// around the car that is pushed up and down by the same pictures that colour it. The shader
// decides what each spot looks like from the field texture, so edges are ragged and never repeat.
import * as THREE from "three";
import { FLOOR } from "./layout";
import { BUMPED, CLOUD_LIGHT, patch, shared } from "./shaders";
import { CELL, GRID, type Land } from "./terrain";

function groundGeometry({ position, normal, index }: Land["shape"]) {
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.BufferAttribute(position, 3))
    .setAttribute("normal", new THREE.BufferAttribute(normal, 3))
    .setIndex(new THREE.BufferAttribute(index, 1));
}

/** The fine net: half sizes in metres, and corners per cell of the coarse one */
const NEAR = { hx: 24, hz: 18, split: 4 };

function nearGeometry() {
  const step = CELL / NEAR.split;
  const [w, h] = [(2 * NEAR.hx) / step + 1, (2 * NEAR.hz) / step + 1];
  const position = new Float32Array(w * h * 3);
  const index = new Uint32Array((w - 1) * (h - 1) * 6);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 3) {
    position[k] = i * step - NEAR.hx;
    position[k + 2] = j * step - NEAR.hz;
  }
  // Cut the same way as the coarse net, so at the rim the two are one surface
  for (let j = 0, k = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++, k += 6) {
    const a = j * w + i;
    index.set([a, a + w, a + 1, a + w, a + w + 1, a + 1], k);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 3)).setIndex(new THREE.BufferAttribute(index, 1));
}

const HEIGHTS = /* glsl */ `
  /** How far loose ground stands above the level the wheels roll on: clods, heaps of snow, and the ruts in both */
  float lift(vec2 p, float loose, float track) {
    float a = textureLod(uNoise, p * .093, 2.).g, b = textureLod(uNoise, p * .33, 3.).r;
    float cut = smoothstep(.10, .55, track);
    float rim = smoothstep(.02, .13, track) * (1. - smoothstep(.16, .45, track));
    float h = .012 + .034 * a + .058 * b * b;
    h += snowOn(p) * (.045 + .05 * a);
    return (h * (1. - cut) + rim * .03) * loose;
  }
`;

const COMMON = /* glsl */ `
  /** How much of the upper of two materials shows, from its share and the bumps of both (0 to 1).
   *  The one that stands higher wins: pebbles look out of the sand, soil stays in the joints */
  float splat(float share, float lower, float upper) {
    float a = 1. - share + lower * .5, b = share + upper * .5;
    float top = max(a, b) - .16;
    a = max(a - top, 0.);
    b = max(b - top, 0.);
    return share <= 0. ? 0. : b / (a + b);
  }
`;

const COLOR = /* glsl */ `
  vec2 p = vGround;
  vec4 field = texture2D(uField, areaUv(p)), land = landAt(p);
  vec4 n1 = texture2D(uNoise, p * .019), n2 = texture2D(uNoise, p * .093), n3 = texture2D(uNoise, p * .41), n4 = texture2D(uNoise, p * 1.7);
  vec4 t1 = texture2D(uTurb, p * .113), t2 = texture2D(uTurb, p * .47);
  vec4 marks = texture2D(uTracks, areaUv(p));
  vec4 sea = shoreAt(p);
  float coast = sea.x, river = min(1., length(sea.zw));
  float steep = 1. - sqrt(max(0., 1. - dot(land.yz, land.yz)));
  // Signed distance to the edge of the pond and the brook
  float bank = field.a + (n3.g - .5) * .3;
  float rough = .96, relief = 0.;
  // How high the topmost material stands within its own bumps, 0 to 1: the next one is laid over it by this
  float high = n3.r * .7 + n4.a * .3;

  // Earth: warm clay with darker hollows and grit, split where it has dried out
  vec3 base = mix(vec3(.40, .165, .062), vec3(.70, .36, .165), smoothstep(.2, .8, n1.r * .65 + n2.r * .35));
  base *= .72 + .34 * n3.r + .22 * n4.a;
  float split = smoothstep(.62, .78, n1.g + (n2.r - .5) * .4) * (1. - uWet) * smoothstep(.09, .02, t1.b);
  base *= 1. - .5 * split;
  relief += n3.r * .034 + n4.a * .010 - split * .022;

  // Bare flanks of the knolls: layers of harder clay
  float flank = smoothstep(.035, .11, steep + (n2.g - .5) * .05);
  if (flank > 0.) {
    float layers = texture2D(uTurb, vec2(p.x * .02 + p.y * .013, vHigh * .62 + n2.r * .12)).g;
    vec3 clay = mix(vec3(.36, .17, .085), vec3(.66, .40, .22), layers) * (.62 + .6 * t2.r);
    float k = splat(flank, high, layers * .6 + t2.r * .4);
    base = mix(base, clay, k * .85);
    relief = mix(relief, layers * .05 + t2.r * .045, k);
    high = mix(high, layers, k);
  }

  // Stones of a hand's breadth, half sunk in
  float stony = smoothstep(.50, .74, n2.g + (n1.b - .5) * .25 + flank * .16);
  float stone = splat(stony * .6 * smoothstep(-6., -13., coast), high, t1.a * 1.5) * smoothstep(.12, .3, t1.a);
  vec3 grey = mix(vec3(.27, .18, .14), vec3(.50, .38, .29), n3.a) * (.5 + .5 * n4.r + .3 * t1.a);
  base = mix(base, grey, stone * .92);
  rough = mix(rough, .82, stone);
  relief = mix(relief, .03 + t1.a * .085 + n4.r * .006, stone);
  high = mix(high, t1.a, stone);

  // Sand towards the water, with wind ripples
  float sandy = smoothstep(-12., -4., coast + (n2.r - .5) * 9.);
  float ripple = sin(p.x * 1.9 + p.y * 3.1 + n2.r * 14.) * .5 + .5;
  vec3 sand = mix(vec3(.72, .47, .25), vec3(.92, .68, .41), n2.r * .7 + ripple * .3) * (.84 + .24 * n4.a);
  sandy = splat(sandy, high, ripple * .6 + n4.a * .2);
  base = mix(base, sand, sandy);
  rough = mix(rough, .94, sandy);
  relief = mix(relief, ripple * .022 + n4.a * .009, sandy);
  high = mix(high, ripple * .6, sandy);

  // Loose gravel along the roads and in the bed of the brook
  float verge = smoothstep(1.7, .1, field.g + (n2.r - .5) * 2.2) * .8 * (1. - sandy * .6);
  verge = max(verge, smoothstep(.75, -.1, bank));
  verge = max(verge, river * smoothstep(-3., .5, coast + (n2.g - .5) * 4.) * .9);
  if (verge > 0.) {
    float k = splat(verge, high, t2.a) * smoothstep(.02, .2, t2.a + verge * .1);
    vec3 pebble = mix(vec3(.27, .20, .17), vec3(.58, .47, .39), texture2D(uNoise, p * .9).a) * (.45 + .75 * t2.a);
    base = mix(base, pebble, k * .9);
    rough = mix(rough, .8, k);
    relief = mix(relief, relief * .4 + t2.a * .034, k);
    high = mix(high, t2.a, k);
  }

  // Dirt tracks: two ruts that wheels have packed hard, a strip of what grew there between them
  float way = smoothstep(2.2, 1.35, sea.y + (n2.g - .5) * .7 + (n3.r - .5) * .4) * smoothstep(1.5, -1., coast);
  if (way > 0.) {
    float rut = exp(-pow((sea.y - 1. + (n2.b - .5) * .3) * 2.7, 2.));
    float k = splat(way, high * .6, .35 + .3 * n3.r);
    vec3 dirt = mix(vec3(.42, .215, .10), vec3(.72, .455, .26), n2.r * .45 + n3.r * .25 + rut * .35) * (.78 + .28 * n4.a);
    base = mix(base, dirt * (1. - .35 * smoothstep(.55, .8, t2.a) * (1. - rut)), k * .9);
    rough = mix(rough, .9, k);
    relief = mix(relief, relief * (1. - .7 * rut) - rut * .045, k);
  }

  // Meadow soil under the blades, and moss by the water
  float green = smoothstep(.12, .55, field.r + (n3.g - .5) * .35);
  float moss = smoothstep(2.6, .5, bank) * smoothstep(.25, .6, bank) * smoothstep(.3, .6, n2.r + n3.r * .3);
  green = splat(max(green, moss), high, n3.g);
  base = mix(base, meadow(p) * mix(mix(.45 + .35 * n3.r, .7 + .5 * n4.a, moss), .8 + .45 * n3.r, uAbove), green * .92);
  relief += green * n4.a * .012;

  // Wet sand where the waves run up, wet stones at the brook
  float reach = sin(uTime * .55 + n1.r * 9.) * .6;
  float wet = max(smoothstep(1.7, 3.3, coast + (n2.r - .5) * 1.2 + reach * .5), smoothstep(.55, .1, bank));
  base *= mix(1., .5, wet);
  rough = mix(rough, .22, wet);
  relief *= 1. - wet * .6;

  // Tyres press the ground down
  float groove = marks.r;
  base = mix(base, base * vec3(.56, .50, .48), groove * .85);
  relief *= 1. - .7 * groove;
  relief += lift(p, land.a, marks.r) - groove * .02;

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
    // Corners are knocked off, and edges worn round
    float chip = (t2.r - .3) * .10;
    float edge = min(min(e.x, e.y), (e.x + e.y) * .7 - .05) - .035 - random(id + 9.) * .03 - max(chip, 0.);
    float slab = smoothstep(0., .03, edge) * whole;
    float worn = smoothstep(.13, .0, edge);
    vec3 rock = mix(vec3(.46, .33, .27), vec3(.66, .50, .40), random(id + 5.)) * (.66 + .34 * n3.r + .2 * n4.r + .16 * t2.g);
    // Some have cracked across
    float crack = smoothstep(.05, .012, texture2D(uTurb, p * .042 + random(id) * 3.).b) * step(.55, random(id + 13.));
    rock *= (1. - .25 * groove) * (1. + .22 * worn) * (1. - .5 * crack);
    // Green lichen in the damp ones
    rock = mix(rock, vec3(.28, .30, .13), smoothstep(.62, .8, n3.g + (random(id + 21.) - .5) * .5) * .5);
    base = mix(mix(base, base * .5, whole), rock, slab);
    rough = mix(rough, .70 + .22 * n3.r + .1 * worn, slab);
    relief = mix(relief, .05 + n4.r * .008 + n3.g * .012 + t2.g * .010 - worn * worn * .022 - crack * .016 + random(id + 2.) * .012, slab);
    high = mix(high, .5, slab);
  }

  // Asphalt: grit, lighter wheel lanes, cracks, mended squares, dust blown in from the sides. Its rim has crumbled
  float road = field.g + (n2.g - .5) * .5 + (n3.r - .5) * .22;
  float tar = field.g > 1. ? 0. : splat(smoothstep(.30, -.30, road), high * .7, t2.a * .5 + n4.a * .5);
  if (tar > 0.) {
    float grit = texture2D(uTurb, p * 1.9).a;
    vec3 a = vec3(.092, .080, .092) * (.52 + .5 * n4.a + .28 * n2.r + .30 * grit);
    a += vec3(.10, .09, .085) * smoothstep(.55, .9, grit) * smoothstep(.45, .8, n4.a);
    float lane = field.g + 1.75;
    float rolled = exp(-lane * lane * 3.);
    a *= 1. + .24 * rolled - .1 * smoothstep(.6, .9, n1.g);
    float crack = smoothstep(.055, .012, texture2D(uTurb, p * .061 + (n2.rg - .5) * .02).b) * smoothstep(.50, .68, n1.r * .5 + n2.g * .5);
    vec2 square = p * vec2(.17, .23), corner = abs(fract(square) - .5);
    float mended = step(.86, random(floor(square) + 3.)) * step(max(corner.x, corner.y), .38);
    float seam = mended * smoothstep(.36, .375, max(corner.x, corner.y));
    a *= (1. - .28 * mended) * (1. - .45 * max(crack * (1. - mended), seam));
    float dust = smoothstep(-1.5, .1, road + (n2.r - .5) * 1.6);
    a = mix(a, vec3(.50, .24, .10) * (.6 + .5 * n3.r), dust * .5 * (1. - .6 * grit));
    a = mix(a, a * .25, marks.g * .9);
    base = mix(base, a, tar);
    rough = mix(rough, .86 - .14 * rolled - .20 * marks.g - .25 * seam + .06 * grit, tar);
    relief = mix(relief, .045 + grit * .010 * (1. - .5 * rolled) + n4.a * .005 - crack * .02 + mended * .006, tar);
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

/** near: the fine net around the car. The coarse one leaves a hole there */
function groundMaterial(near: boolean) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), near ? "ground near" : "ground", {
    head: "varying vec2 vGround; varying float vHigh;\n" + HEIGHTS,
    vertex: near ? [
      ["#include <beginnormal_vertex>", `
        vec2 spot = position.xz + uNear.xy;
        vec4 land = landAt(spot);
        vec3 objectNormal = landUp(land);`],
      ["#include <begin_vertex>", `
        // Height of the coarse net at this spot, to the bit: the corner by the square angle and the ways to the other two
        vec2 net = (spot + vec2(${FLOOR.hx.toFixed(1)}, ${FLOOR.hz.toFixed(1)})) / ${CELL.toFixed(2)};
        ivec2 id = min(ivec2(net), ivec2(${GRID.w - 2}, ${GRID.h - 2}));
        vec2 f = net - vec2(id);
        float ne = texelFetch(uLand, id + ivec2(1, 0), 0).r, sw = texelFetch(uLand, id + ivec2(0, 1), 0).r;
        vHigh = f.x + f.y < 1.
          ? mix(0., ne, f.x) + sw * f.y + texelFetch(uLand, id, 0).r * (1. - f.x - f.y)
          : ne * (1. - f.y) + sw * (1. - f.x) + texelFetch(uLand, id + 1, 0).r * (f.x + f.y - 1.);
        vec2 rim = smoothstep(vec2(0.), vec2(2.5), uNear.zw - abs(position.xz));
        vGround = spot;
        vec3 transformed = vec3(spot.x, vHigh + lift(spot, land.a, texture2D(uTracks, areaUv(spot)).r) * rim.x * rim.y, spot.y);`],
    ] : [["#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz; vHigh = position.y;"]],
    fragment: [
      ["#include <common>", `#include <common>\n${BUMPED}${COMMON}`],
      ["#include <clipping_planes_fragment>", near ? "" : "if (all(lessThan(abs(vGround - uNear.xy), uNear.zw))) discard;"],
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
}

export class Ground {
  readonly group = new THREE.Group();
  /** Draw real bumps around the car */
  fine = true;
  private near = new THREE.Mesh(nearGeometry(), groundMaterial(true));

  constructor(shape: Land["shape"]) {
    this.group.add(new THREE.Mesh(groundGeometry(shape), groundMaterial(false)), this.near);
    for (const mesh of this.group.children) {
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
    }
    this.near.frustumCulled = false;
  }

  /** The camera looks past its focus: lay most of the fine net ahead of it */
  update(focus: THREE.Vector3, eye: THREE.Vector3, above: number) {
    const [dx, dz] = [focus.x - eye.x, focus.z - eye.z];
    const ahead = 4 / (Math.hypot(dx, dz) || 1);
    const stay = (v: number, edge: number) => Math.min(edge, Math.max(-edge, Math.round(v / CELL) * CELL));
    this.near.visible = this.fine && above < 0.05;
    shared.uNear.value.set(
      stay(focus.x + dx * ahead, FLOOR.hx - NEAR.hx - 1), stay(focus.z + dz * ahead, FLOOR.hz - NEAR.hz - 1),
      this.near.visible ? NEAR.hx : 0, this.near.visible ? NEAR.hz : 0,
    );
  }
}
