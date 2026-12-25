// Pond and brook: the water itself, and what grows, lies and floats in it.
// The speed of the water at every spot (flow.ts) is a picture the shader reads. It lets the
// ripples drift with the water by bending the pattern along the flow, twice, half a beat apart:
// while one pattern is stretched too far and starts over, only the other one shows.
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Site } from "./details";
import { FLOW, FOOT, flowCell, solveFlow } from "./flow";
import { at, box, cyl, rock } from "./geo";
import { BROOK, POND, STONES, freshWater, groundHeight } from "./layout";
import { Mirror } from "./mirror";
import { seeded } from "./noise";
import { CLOUD_LIGHT, HEAD, THIN, patch, shared } from "./shaders";

const VERTEX = /* glsl */ `
varying vec3 w;
void main() { w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;

const FRAGMENT = /* glsl */ `${HEAD}
varying vec3 w;
uniform sampler2D uFlow, uMirror;
uniform mat4 uMirrorMatrix;
uniform float uMirrored, uWade;
const vec2 FOOT = vec2(${FOOT.x.toFixed(2)}, ${FOOT.z.toFixed(2)});
/** Seconds until a drifting pattern starts over */
const float BEAT = 1.7;
vec2 ripples(vec2 p) { return (texture2D(uNoise, p * .19).rg - .5) * .8 + (texture2D(uNoise, p * .61).gr - .5) * .75; }
void main() {
  vec2 p = w.xz;
  float depth = w.y - landAt(p).x;
  vec4 flow = texture2D(uFlow, (p - vec2(${FLOW.x.toFixed(1)}, ${FLOW.z.toFixed(1)})) / vec2(${(FLOW.w * FLOW.cell).toFixed(2)}, ${(FLOW.h * FLOW.cell).toFixed(2)}));
  if (depth < 0. || flow.a > .5) discard;
  float ice = smoothstep(.45, .9, uCover) * smoothstep(.9, .25, length(flow.xy));

  // The beat runs a little out of step from place to place, so it cannot be seen
  float beat = uTime / BEAT * (1. - ice * .97) + texture2D(uNoise, p * .06).r * 2.;
  float a = fract(beat), b = fract(beat + .5), other = abs(1. - 2. * a);
  vec2 pa = p - flow.xy * a * BEAT, pb = p - flow.xy * b * BEAT + vec2(3.7, 1.9);
  float quick = smoothstep(.12, 1.2, length(flow.xy));
  vec2 slope = mix(ripples(pa), ripples(pb), other) * mix(.22, 1.05, quick);
  slope += (texture2D(uNoise, p * .11 + uTime * vec2(.011, .007)).rg - .5) * .2;

  // Rings from the fall, the car and the rain
  vec2 o = p - FOOT;
  float off = length(o * vec2(.8, 1.));
  slope += o / max(off, .1) * sin(off * 7.5 - uTime * 7.) * exp(-off * .75) * .75;
  vec2 c = p - uCar.xz;
  float near = length(c);
  slope += c / max(near, .1) * sin(near * 6.5 - uTime * 9.) * exp(-near * .55) * smoothstep(.4, 1.2, near) * uWade;
  slope += rainRings(p) * .45;
  slope *= 1. - ice * .8;
  vec3 n = normalize(vec3(-slope.x * .34, 1., -slope.y * .34));

  vec3 view = normalize(cameraPosition - w);
  float cloud = cloudShade(p);
  vec3 lit = uSunColor * .25 * cloud + uAmbient * .4 + lampLight(p) * .35;

  // Clear at the rim, green where it is deep
  float clear = exp(-depth * mix(5.2, 3.4, quick));
  vec3 col = mix(vec3(.10, .20, .13), vec3(.030, .105, .095), smoothstep(.12, .4, depth)) * lit * (1. - clear);
  col += vec3(.10, .24, .17) * lit * max(0., slope.x + slope.y) * .3 * (1. - clear);

  // More mirror than real water shows from this height
  float shine = .15 + .85 * pow(1. - max(dot(n, view), 0.), 3.5);
  vec3 bounce = reflect(-view, n);
  bounce.y = abs(bounce.y);
  vec3 seen = skyColor(bounce);
  if (uMirrored > .5) {
    vec4 at = uMirrorMatrix * vec4(p.x + n.x * 1.4, ${POND.level.toFixed(2)}, p.y + n.z * 1.4, 1.);
    vec2 uv = at.xy / at.w;
    vec4 image = texture2D(uMirror, clamp(uv, .002, .998));
    seen = mix(seen, image.rgb, clamp(image.a, 0., 1.) * smoothstep(${(POND.level - 0.05).toFixed(2)}, ${(POND.level - 0.005).toFixed(3)}, w.y));
  }
  col = col * (1. - shine) + seen * shine;
  float alpha = clear * (1. - shine);

  // Sparkle of the sun
  vec3 h = normalize(uSunDir + view);
  col += uSunColor * (pow(max(dot(n, h), 0.), 520.) * 4. + pow(max(dot(n, h), 0.), 90.) * .10) * cloud;

  // Foam under the fall, where the brook hurries, and round the stones
  float lather = mix(texture2D(uNoise, pa * .47).g, texture2D(uNoise, pb * .47).g, other) * .6
               + mix(texture2D(uNoise, pa * 1.3).r, texture2D(uNoise, pb * 1.3).r, other) * .4;
  float much = max(smoothstep(1.9, .3, off), smoothstep(-.22, -.02, flow.a) * (.18 + .5 * quick));
  much = max(much, smoothstep(.8, 1.8, length(flow.xy)) * .5);
  much = max(much, smoothstep(2.1, 1., near) * uWade * .8);
  float foam = smoothstep(.74 - much * .54, 1. - much * .42, lather) * smoothstep(0., .1, much);
  foam = max(foam, smoothstep(1.15, .2, off + (lather - .5) * .8) * .8);
  col = mix(col, vec3(.88, .95, .96) * lit, foam * .9);
  alpha *= 1. - foam * .9;

  // Ice from the bank, white where snow lies on it
  float white = ice * smoothstep(.35, .6, texture2D(uNoise, p * .13).r + .15);
  col = mix(col, vec3(.72, .84, .95) * lit, ice * .35 + white * .45);
  alpha *= 1. - ice * .5;

  float edge = smoothstep(0., .035, depth);
  gl_FragColor = vec4(col * edge, mix(1., alpha, edge));
}`;

/** Grid of small squares, only where there is water. It slopes gently with the brook */
function surface() {
  const step = 0.4;
  const position: number[] = [];
  const corners = new Map<string, number>();
  const corner = (i: number, k: number) => {
    const key = `${i},${k}`;
    if (!corners.has(key)) {
      const [x, z] = [FLOW.x + i * step, FLOW.z + k * step];
      corners.set(key, position.length / 3);
      position.push(x, freshWater(x, z)[1], z);
    }
    return corners.get(key)!;
  };
  const index: number[] = [];
  const end = BROOK[BROOK.length - 1][0];
  for (let k = 0; k * step < FLOW.h * FLOW.cell; k++) {
    for (let i = 0; FLOW.x + (i + 1) * step < end + 0.5; i++) {
      if (freshWater(FLOW.x + (i + 0.5) * step, FLOW.z + (k + 0.5) * step)[0] > 0.8) continue;
      const [a, b, c, d] = [corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)];
      index.push(a, d, b, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

/** Reeds and bulrushes in clumps along the bank */
function buildReeds() {
  const r = seeded(515);
  const position: number[] = [];
  const color: number[] = [];
  const root: number[] = [];
  const paint = new THREE.Color();
  const push = (x: number, z: number, high: number, hex: string, shade: number, points: [number, number][]) => {
    paint.set(hex).multiplyScalar(shade);
    // Two crossed cards, so a stem is never seen edge-on
    for (const turn of [0, 1.57]) {
      for (let i = 0; i < points.length - 1; i++) {
        const [[w0, y0], [w1, y1]] = [points[i], points[i + 1]];
        const [c, s] = [Math.cos(turn + x), Math.sin(turn + x)];
        for (const [u, y] of [[-w0, y0], [w0, y0], [w1, y1], [-w0, y0], [w1, y1], [-w1, y1]]) {
          position.push(x + u * c, y, z + u * s);
          color.push(paint.r * (0.45 + 0.55 * (y / high)), paint.g * (0.45 + 0.55 * (y / high)), paint.b * (0.45 + 0.55 * (y / high)));
          root.push(x, z, high);
        }
      }
    }
  };
  for (const [cx, cz, stems, spread] of [[-34, -22.4, 44, 0.95], [-33.2, -19.7, 34, 0.8], [-31.4, -18.9, 16, 0.5], [-22.6, -22.4, 40, 0.9], [-24.2, -23.9, 26, 0.7], [-19.6, -19.3, 18, 0.5], [-12.6, -18.2, 16, 0.5], [-6.6, -15.9, 14, 0.45]]) {
    for (let i = 0; i < stems; i++) {
      const [angle, out] = [r() * 6.283, Math.sqrt(r()) * spread];
      const [x, z] = [cx + Math.cos(angle) * out, cz + Math.sin(angle) * out];
      const d = freshWater(x, z)[0];
      if (d < -0.7 || d > 0.5) continue;
      const high = 0.8 + r() * 0.75;
      const wide = 0.013 + r() * 0.012;
      push(x, z, high, r() < 0.3 ? "#a7a04a" : "#5f8a34", 0.8 + r() * 0.4, [[wide, 0], [wide, high * 0.6], [0.002, high]]);
      if (r() < 0.2) push(x, z, high + 0.12, "#5c3620", 1, [[0.028, high * 0.8], [0.034, high * 0.88], [0.028, high]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute("root", new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mesh = new THREE.Mesh(g, patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "reeds", {
    head: "varying vec2 vGround;\n",
    vertex: [
      ["#include <common>", "#include <common>\nattribute vec3 root;"],
      ["#include <begin_vertex>", `#include <begin_vertex>
        vGround = root.xy;
        float tall = clamp(position.y / root.z, 0., 1.);
        vec2 off = root.xy - uCar.xz;
        float near = length(off);
        transformed.xz += (windAt(root.xy) * .34 + off / max(near, .01) * smoothstep(1.9, .9, near) * .8) * tall * tall * root.z;
        transformed.y = transformed.y * (1. - smoothstep(1.7, .8, near) * .6) + landAt(root.xy).x;`],
    ],
    fragment: [["#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;"], THIN(0.8), CLOUD_LIGHT],
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const LEAVES = 16;

export class Brook {
  readonly mirror = new Mirror(POND, POND.level);
  readonly water: THREE.Mesh;
  /** How much the car stirs the water, 0 to 1 */
  readonly wade = { value: 0 };
  private flow = solveFlow();
  private leaves: THREE.InstancedMesh;
  private drift: { x: number; z: number; turn: number; spin: number }[];
  private random = seeded(616);

  constructor({ group, statics, fixed }: Site) {
    const r = this.random;
    const picture = new THREE.DataTexture(this.flow, FLOW.w, FLOW.h, THREE.RGBAFormat, THREE.FloatType);
    picture.magFilter = picture.minFilter = THREE.LinearFilter;
    picture.needsUpdate = true;
    const water = this.water = new THREE.Mesh(surface(), new THREE.ShaderMaterial({
      uniforms: { ...shared, ...this.mirror.uniforms, uFlow: { value: picture }, uWade: this.wade },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    // Before mist and spray
    water.renderOrder = -1;
    group.add(water, buildReeds());

    for (const [x, z, s] of STONES) {
      statics.addTinted(rock(r, "#75686a", at(x, freshWater(x, z)[1] - s * 0.15, z, r() * 6, [s * 1.35, s * 1.05, s * 1.35])));
      fixed(RAPIER.ColliderDesc.ball(s), x, freshWater(x, z)[1] - s * 0.35, z);
    }

    // Water lilies in the still end of the pond
    for (const [x, z, s] of [[-32.6, -21.4, 0.3], [-32, -20.9, 0.24], [-32.9, -20.7, 0.2], [-31.6, -21.6, 0.21], [-33.1, -22.3, 0.25], [-31.2, -20.4, 0.27], [-25.2, -20.2, 0.24], [-25.9, -19.9, 0.2], [-30.3, -20.2, 0.18]]) {
      const pad = new THREE.CircleGeometry(s, 18, 0.2, 5.9).rotateX(-Math.PI / 2);
      statics.add(pad, r() < 0.5 ? "#4f8a36" : "#66983c", at(x, POND.level + 0.014, z, r() * 6), true);
      if (s < 0.24) continue;
      for (let k = 0; k < 9; k++) {
        const ring = k < 6 ? 0 : 1;
        const petal = new THREE.ConeGeometry(0.035, 0.13, 4).scale(1, 1, 0.4).translate(0, 0.065, 0).rotateX(ring ? 0.45 : 1.05);
        statics.add(petal, ring ? "#ffe3ee" : "#f7a8c8", at(x + 0.04, POND.level + 0.03, z, (k / (ring ? 3 : 6)) * 6.283 + ring), true);
      }
    }

    // Mouth of the culvert that takes the brook under the road
    const [[ax, az], [bx, bz]] = BROOK.slice(-2);
    const turn = Math.atan2(bx - ax, bz - az);
    const [mx, mz] = [bx + Math.sin(turn) * 0.25, bz + Math.cos(turn) * 0.25];
    const base = groundHeight(bx, bz);
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      const stone = at(mx + Math.cos(turn) * Math.cos(a) * 0.72, base + Math.sin(a) * 0.62, mz - Math.sin(turn) * Math.cos(a) * 0.72, turn, 1, 0);
      statics.add(box(0.3, 0.26, 0.5), k % 2 ? "#a59d9c" : "#8f7f78", stone);
    }
    statics.add(cyl(0.66, 0.66, 0.06, 20), "#14100f", at(mx, base + 0.02, mz, turn).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));

    // Leaves that fell in and drift with the water
    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute("position", new THREE.Float32BufferAttribute([-0.09, 0, 0, 0, 0.012, 0.045, 0.1, 0, 0, 0, 0.012, -0.045], 3));
    leaf.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    leaf.setIndex([0, 1, 2, 0, 2, 3]);
    this.leaves = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), LEAVES);
    this.leaves.frustumCulled = false;
    this.leaves.receiveShadow = true;
    const tone = new THREE.Color();
    for (let i = 0; i < LEAVES; i++) this.leaves.setColorAt(i, tone.set(["#d9772b", "#c9a23a", "#b8432e", "#8f9a3a"][i % 4]));
    group.add(this.leaves);
    this.drift = Array.from({ length: LEAVES }, (_, i) => {
      const [x, z] = i < 8 ? [POND.x + (r() - 0.5) * 8, POND.z + (r() - 0.5) * 3] : BROOK[1 + (i % (BROOK.length - 2))];
      return { x, z, turn: r() * 6, spin: r() - 0.5 };
    });
  }

  /** Speed east and south, and the level, where there is water; else null */
  at(x: number, z: number) {
    const [i, j] = [(x - FLOW.x) / FLOW.cell, (z - FLOW.z) / FLOW.cell];
    if (i < 0 || j < 0 || i >= FLOW.w || j >= FLOW.h) return null;
    const k = flowCell(x, z) * 4;
    return this.flow[k + 3] < 0 ? { x: this.flow[k], z: this.flow[k + 1], level: this.flow[k + 2] } : null;
  }

  update(time: number, dt: number, car: THREE.Vector3, speed: number) {
    const under = this.at(car.x, car.z);
    const stirred = under && car.y < under.level + 1.1 ? 0.12 + Math.min(1, speed / 7) * 0.88 : 0;
    this.wade.value += (stirred - this.wade.value) * Math.min(1, dt * 4);

    const m = new THREE.Matrix4();
    this.drift.forEach((d, i) => {
      const water = this.at(d.x, d.z);
      if (!water || d.x > BROOK[BROOK.length - 1][0] - 0.2) {
        // Through the culvert, or stranded: the next leaf comes down the fall
        d.x = FOOT.x + (this.random() - 0.5) * 3.4;
        d.z = FOOT.z + 1 + this.random() * 0.8;
      } else {
        d.x += (water.x + Math.sin(time * 0.31 + i * 2.1) * 0.03) * dt;
        d.z += (water.z + Math.cos(time * 0.27 + i * 1.3) * 0.03) * dt;
        d.turn += (d.spin + water.x * 0.4) * dt;
      }
      const level = this.at(d.x, d.z)?.level ?? POND.level;
      this.leaves.setMatrixAt(i, m.makeRotationY(d.turn).setPosition(d.x, level + 0.018 + Math.sin(time * 1.7 + i) * 0.006, d.z));
    });
    this.leaves.instanceMatrix.needsUpdate = true;
  }
}
