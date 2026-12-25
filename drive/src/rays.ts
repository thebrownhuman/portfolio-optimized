// Light you can see in the air. For every pixel the shader walks along the line of sight and asks
// at each step whether the sun gets there (the shadow map knows) and how much dust or damp there
// is to light up. So a tree throws real dark gaps into the beams, and so does the car.
import * as THREE from "three";
import { PITCH, YAW } from "./cameraRig";
import { HEAD } from "./shaders";

/** Where the air is thick enough to see it, under trees and over water: [x, z, radius, how thick] */
export const GLADES: [number, number, number, number][] = [
  [-27, -21.5, 8, 0.32], [-9.5, -13, 7, 0.75], [25, -19.5, 8, 0.95], [34.5, -6, 8.5, 0.95], [56, -23, 10, 0.95], [62, 17, 10, 0.95], [-21, -58, 10, 0.95], [-50, -22, 10, 0.95],
];

/** The way the camera looks while you drive */
const LOOK = new THREE.Vector3(-Math.sin(YAW) * Math.cos(PITCH), -Math.sin(PITCH), -Math.cos(YAW) * Math.cos(PITCH));

/** Highest point the shader looks at, in metres */
const TOP = 11;

/** haze(p): how much the air at p shows light. beams(p): gaps in clouds and leaves split sunlight into columns */
export const BEAMS = /* glsl */ `
float haze(vec3 p) {
  float d = .05 + uWet * .25;
  ${GLADES.map(([x, z, r, thick]) => `{ vec2 o = (p.xz - vec2(${x.toFixed(1)}, ${z.toFixed(1)})) / ${r.toFixed(1)}; d += ${thick.toFixed(2)} * exp(-dot(o, o) * 1.5); }`).join("\n  ")}
  return min(d, 1.) * exp(-max(p.y, 0.) * .11);
}
float beams(vec3 p) {
  // Along the sun's direction nothing changes: that is what makes it a beam
  vec2 slope = uSunDir.xz / max(uSunDir.y, .2), q = p.xz - slope * p.y;
  // One line of sight crosses many beams, which would blend into plain fog. The camera always looks
  // the same way, so the pattern is drawn out along its view and only changes from side to side
  vec2 along = normalize(vec2(${LOOK.x.toFixed(4)}, ${LOOK.z.toFixed(4)}) - slope * ${LOOK.y.toFixed(4)});
  vec2 k = vec2(dot(q, vec2(-along.y, along.x)), dot(q, along) * .1);
  float n = textureLod(uNoise, k * .041 + uTime * vec2(.0011, .0006), 0.).r * .55 + textureLod(uNoise, k * .13 - uTime * vec2(.0014, .0005), 0.).g * .45;
  return smoothstep(.49, .60, n);
}`;

export const RAYS = /* glsl */ `${HEAD}${BEAMS}
uniform sampler2D tDepth, tSunDepth;
uniform mat4 uEye, uSunMatrix;
uniform vec2 uTan, uRange;
uniform float uSteps, uStrength;
void main() {
  gl_FragColor = vec4(0., 0., 0., 1.);
  float d = textureLod(tDepth, vUv, 0.).r;
  float z = uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
  vec3 eye = uEye[3].xyz, dir = mat3(uEye) * vec3((vUv * 2. - 1.) * uTan, -1.);
  // Only the lowest few metres of air matter
  float from = 1.5, to = min(z, 75.);
  float edge = (${TOP.toFixed(1)} - eye.y) / (abs(dir.y) < 1e-4 ? 1e-4 : dir.y);
  if (eye.y > ${TOP.toFixed(1)}) { if (dir.y >= 0.) return; from = max(from, edge); }
  else if (dir.y > 0.) to = min(to, edge);
  if (to <= from) return;
  float leap = (to - from) / uSteps;
  float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 sun = vec3(0.), lamps = vec3(0.);
  for (float i = 0.; i < uSteps; i++) {
    vec3 p = eye + dir * (from + (i + start) * leap);
    // The paint of the car stays clear
    float air = haze(p) * smoothstep(1.2, 4.5, distance(p, uCar));
    vec3 s = (uSunMatrix * vec4(p, 1.)).xyz;
    float lit = max(abs(s.x - .5), abs(s.y - .5)) > .5 ? 1. : step(s.z - .002, textureLod(tSunDepth, s.xy, 0.).r);
    if (lit > 0.) sun += uSunColor * beams(p) * cloudShade(p.xz) * air;
    lamps += lampLight(p.xz) * exp(-max(p.y, 0.) * .75) * (.25 + air);
  }
  vec3 c = (sun * uStrength * .04 + lamps * .012) * leap * length(dir);
  // However thick the air, what is behind it stays in sight
  gl_FragColor.rgb = c / (1. + max(c.r, max(c.g, c.b)) * 1.1);
}`;

/** Runs along with the scene's sun */
export const raysUniforms = (sun: THREE.DirectionalLight) => ({
  tSunDepth: { get value() { return sun.shadow.map?.depthTexture ?? null; } },
  uSunMatrix: { value: sun.shadow.matrix },
});
