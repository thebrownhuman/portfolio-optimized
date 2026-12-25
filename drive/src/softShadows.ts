// Shadows as the real sun makes them: sharp where something touches the ground, softer the further
// the light has travelled past it. For each pixel the shader first looks for whatever stands
// between it and the sun, and then blurs by how far away that is.
import * as THREE from "three";

/** Radius of the sun compared to its distance. Larger than the real one, as if through thin haze */
const SUN_SIZE = 0.05;
/** Metres in front of a surface in which the shader looks for things that shade it softly */
const LOOK = 11;

/** For the head of leaves and blades: too small and restless to show a finer shadow */
export const FEW_TAPS = "#define SHADOW_TAPS 5.\n#define SHADOW_LOOKS 4.\n";

const SOFT = /* glsl */ `
#ifndef SHADOW_TAPS
  #define SHADOW_TAPS 11.
  #define SHADOW_LOOKS 7.
#endif
/** Even spread over a disc, turned differently in every pixel */
vec2 onDisc(float i, float count, float turn) {
  float a = i * 2.39996 + turn;
  return vec2(cos(a), sin(a)) * sqrt((i + .5) / count);
}
/** shadowRadius: how much of the map a shadow blurs over per unit of depth. Below zero: plain narrow blur */
float getShadow(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord) {
  vec3 p = shadowCoord.xyz / shadowCoord.w;
  p.z += shadowBias;
  vec2 off = abs(p.xy - .5);
  if (max(off.x, off.y) > .5 || p.z > 1.) return 1.;
  float texel = 1. / shadowMapSize.x, soft = abs(shadowRadius);
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float wide = texel * 1.8, taps = 5.;
  if (shadowRadius > 0.) {
    float reach = max(soft * ${(LOOK / 129).toFixed(4)}, texel * 2.), sum = 0., found = 0.;
    for (float i = 0.; i < SHADOW_LOOKS; i++) {
      // Most looks go close by: what almost touches the surface fills only the middle
      float a = i * 2.39996 + turn, r = i / SHADOW_LOOKS;
      vec2 o = vec2(cos(a), sin(a)) * r * r * reach;
      float gap = p.z - textureLod(shadowMap, p.xy + o, 0.).r;
      // Only what stands inside the cone of light that reaches this point
      if (gap > 0. && length(o) < gap * soft * 1.3 + texel * 2.) { sum += gap; found++; }
    }
    if (found < .5) return 1.;
    wide = clamp(sum / found * soft, texel * 1.3, reach);
    taps = SHADOW_TAPS;
  }
  float lit = 0.;
  for (float i = 0.; i < taps; i++) {
    vec2 o = onDisc(i, taps, turn) * wide;
    // The further out, the more room, or slopes would shade themselves
    lit += step(p.z - length(o) * .35 / soft, textureLod(shadowMap, p.xy + o, 0.).r);
  }
  return mix(1., lit / taps, shadowIntensity);
}
`;

/** Must be called before the first material is compiled */
export function softenShadows(renderer: THREE.WebGLRenderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  const chunks = THREE.ShaderChunk as Record<string, string>;
  const code = chunks.shadowmap_pars_fragment;
  // The last of three's versions is the one for this type of shadow map: put ours before it, under its name
  const at = code.lastIndexOf("float getShadow(");
  if (at < 0) throw new Error("Shadow code of three has changed");
  chunks.shadowmap_pars_fragment = `${code.slice(0, at)}${SOFT}\n${code.slice(at).replace("float getShadow(", "float hardShadow(")}`;
}

/** Value for light.shadow.radius: the blur follows the size of the lit area */
export const shadowBlur = (camera: THREE.OrthographicCamera, soft: boolean) =>
  ((soft ? 1 : -1) * SUN_SIZE * (camera.far - camera.near)) / (camera.right - camera.left);
