// What happens to the picture after the scene is drawn: shade in the corners (ambient
// occlusion), light that bounces from thing to thing (global illumination), glow around lamps, soft edges like a photo of a model, then the final colours.
import * as THREE from "three";
import type { Mood } from "./moods";
import type { Lens } from "./photo";
import { RAYS, raysUniforms } from "./rays";
import { shared } from "./shaders";

const LEVELS = 6;

const VERTEX = "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";

const triangle = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

class Pass {
  private scene = new THREE.Scene();
  private static camera = new THREE.Camera();
  readonly uniforms: Record<string, THREE.IUniform>;

  constructor(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) {
    this.uniforms = uniforms;
    const mesh = new THREE.Mesh(triangle, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...extra,
    }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  draw(renderer: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(to);
    renderer.render(this.scene, Pass.camera);
  }

  compile(renderer: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(to);
    return renderer.compileAsync(this.scene, Pass.camera);
  }
}

const target = (type: THREE.TextureDataType, format: THREE.PixelFormat = THREE.RGBAFormat) =>
  new THREE.WebGLRenderTarget(1, 1, { type, format, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

/** Corners, seams and the ground under things get less light from the sky (alpha), but some from
 *  whatever stands around them, in its colour (rgb) */
const SHADE = /* glsl */ `
uniform sampler2D tDepth, tScene;
uniform vec2 uTan, uSize, uRange;
uniform float uReach;
vec3 spot(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.).r;
  float z = uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
  return vec3((uv * 2. - 1.) * uTan * z, -z);
}
void main() {
  vec3 p = spot(vUv);
  float z = -p.z;
  gl_FragColor = vec4(0., 0., 0., 1.);
  float wide = uReach / (z * uTan.y) * .5;
  if (z > uRange.y * .95 || wide * uSize.y < 1.2) return;
  // Of the two neighbours on each side, the nearer one belongs to the same surface
  vec2 px = 1. / uSize;
  vec3 r = spot(vUv + vec2(px.x, 0.)) - p, l = p - spot(vUv - vec2(px.x, 0.));
  vec3 u = spot(vUv + vec2(0., px.y)) - p, b = p - spot(vUv - vec2(0., px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float sum = 0.;
  const float COUNT = 12.;
  for (float i = 0.; i < COUNT; i++) {
    float t = (i + .5) / COUNT;
    float a = spin + t * 6.2832 * 5.;
    vec3 v = spot(vUv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * wide * t) - p;
    float vv = dot(v, v);
    float f = max(0., uReach * uReach - vv);
    sum += f * f * f * max(0., (dot(v, n) - .02 - z * .0012) / (vv + .02));
  }
  // Every point in reach is a small lamp of its own colour
  vec3 light = vec3(0.);
  const float LAMPS = 8.;
  for (float i = 0.; i < LAMPS; i++) {
    float t = (i + .35) / LAMPS;
    float a = spin + 1.7 + t * 6.2832 * 7.;
    vec2 uv = vUv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * wide * t * 2.4;
    if (abs(uv.x - .5) > .5 || abs(uv.y - .5) > .5) continue;
    vec3 v = spot(uv) - p;
    float vv = dot(v, v), facing = dot(v, n) / sqrt(vv + 1e-4) - .08;
    // Points far out stand for a larger area
    if (facing > 0.) light += min(textureLod(tScene, uv, 0.).rgb, 5.) * facing * t / (.25 + vv);
  }
  gl_FragColor = vec4(light / LAMPS * uReach * uReach * 1.5, clamp(1. - sum * 4.2 / (pow(uReach, 5.) * COUNT), 0., 1.));
}`;

const SMOOTH = /* glsl */ `
uniform sampler2D tMap, tDepth;
uniform vec2 uStep, uRange;
float far(vec2 uv) { return uRange.x * uRange.y / (uRange.y - textureLod(tDepth, uv, 0.).r * (uRange.y - uRange.x)); }
void main() {
  float z = far(vUv), w = .2;
  vec4 sum = texture2D(tMap, vUv) * .2;
  for (float i = -3.; i <= 3.; i++) {
    if (i == 0.) continue;
    vec2 at = vUv + uStep * i;
    float k = (.17 - abs(i) * .025) * max(0., 1. - abs(far(at) - z) / z * 28.);
    sum += texture2D(tMap, at) * k;
    w += k;
  }
  gl_FragColor = sum / w;
}`;

const SHRINK = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uThreshold;
vec3 take(vec2 o) {
  vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, 24.);
  #ifdef FIRST
    float l = max(c.r, max(c.g, c.b));
    c *= max(0., l - uThreshold) / max(l, 1e-4);
    c /= 1. + l * .12;
  #endif
  return c;
}
void main() {
  vec3 c = take(vec2(0.)) * .125;
  c += (take(vec2(-1., -1.)) + take(vec2(1., -1.)) + take(vec2(-1., 1.)) + take(vec2(1., 1.))) * .125;
  c += (take(vec2(-2., 0.)) + take(vec2(2., 0.)) + take(vec2(0., -2.)) + take(vec2(0., 2.))) * .0625;
  c += (take(vec2(-2., -2.)) + take(vec2(2., -2.)) + take(vec2(-2., 2.)) + take(vec2(2., 2.))) * .03125;
  gl_FragColor = vec4(c, 1.);
}`;

const GROW = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.;
  c += (texture2D(tMap, vUv + uTexel * vec2(1., 0.)).rgb + texture2D(tMap, vUv - uTexel * vec2(1., 0.)).rgb
     + texture2D(tMap, vUv + uTexel * vec2(0., 1.)).rgb + texture2D(tMap, vUv - uTexel * vec2(0., 1.)).rgb) * 2.;
  c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb
     + texture2D(tMap, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1., 1.)).rgb;
  gl_FragColor = vec4(c / 16., 1.);
}`;

const FINAL = /* glsl */ `
uniform sampler2D tScene, tShade, tGlow, tRays;
uniform vec2 uSize;
uniform float uGlow, uShade, uSoft, uTime;
uniform vec3 uShadeColor, uDark, uBright;
#ifdef LENS
uniform sampler2D tDepth;
uniform vec2 uRange;
uniform float uFocus, uOpen, uFine, uMono, uFade, uContrast;
uniform vec3 uTint;
/** Distance, and how far a point there spreads over the picture, in pixels. All of the car is sharp, front to back */
vec2 circle(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.).r;
  float z = uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
  return vec2(z, min(1., max(0., abs(z - uFocus) - 1.9) / z * uOpen * 1.2) * uSize.y * .03);
}
#endif
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
#ifdef LENS
  // Open lens: near and far things become discs of light, the car stays sharp
  vec2 own = circle(vUv);
  float start = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 all = min(c, 14.);
  float count = 1., most = uOpen * uSize.y * .03;
  if (most > .5) for (float i = 1.; i < uFine; i++) {
    float r = sqrt(i / uFine) * most;
    float a = i * 2.39996 + start * .4;
    vec2 at = vUv + vec2(cos(a), sin(a)) * r / uSize;
    vec2 s = circle(at);
    // What lies behind must not spill over something sharp
    if (s.x > own.x) s.y = min(s.y, own.y * 2.);
    all += mix(all / count, min(textureLod(tScene, at, 0.).rgb, 14.), smoothstep(r - 1., r + 1., s.y));
    count++;
  }
  c = all / count;
#endif
  // Blur grows towards the upper and lower edge
  float y = vUv.y * 2. - 1.;
  float blur = uSoft * (smoothstep(.42, 1., y) + smoothstep(-.55, -1.05, y)) * uSize.y * .0062;
  if (blur > .6) {
    vec3 sum = min(c, 6.);
    float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    for (float i = 1.; i < 20.; i++) {
      float a = i * 2.39996 + turn * .25;
      sum += min(textureLod(tScene, vUv + vec2(cos(a), sin(a)) * sqrt(i / 19.) * blur / uSize, 0.).rgb, 6.);
    }
    c = sum / 20.;
  }
  vec4 around = texture2D(tShade, vUv);
  float shade = mix(1., around.a, uShade);
#ifdef LENS
  // The shade is sharp, so it may not lie on top of something blurred
  shade = mix(shade, 1., smoothstep(0., uSize.y * .006, own.y));
#endif
  // What this surface keeps of the light: its own colour, guessed from how it looks
  vec3 keeps = c / (max(c.r, max(c.g, c.b)) + .22);
  c = c * mix(uShadeColor, vec3(1.), shade) + keeps * around.rgb * uShade;
  c += texture2D(tRays, vUv).rgb;
  // Strong light spreads inside the film and comes back a little redder
  c += texture2D(tGlow, vUv).rgb * uGlow * vec3(1.12, .97, .9);
  vec2 q = vUv - .5;
  c *= 1. - smoothstep(.12, .62, dot(q, q)) * .55;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 o = gl_FragColor.rgb;
  float l = dot(o, vec3(.299, .587, .114));
  // The grade: shadows lean one way, highlights the other, more contrast, and black is never quite black
  o *= mix(uDark, uBright, smoothstep(.05, .75, l));
  o = mix(vec3(l), o, 1.08);
  o = mix(o, o * o * (3. - 2. * o), .24);
  o = o * .988 + .012 * uDark;
#ifdef LENS
  o = mix(o, vec3(dot(o, vec3(.299, .587, .114))), uMono) * uTint;
  o = mix(o, o * o * (3. - 2. * o), uContrast);
  o = uFade + o * (1. - uFade * 1.4);
#endif
  // Grain, strongest between black and white. It also breaks up bands in the sky
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor.rgb = o + grain * (.004 + .024 * l * (1. - l));
}`;

export class Post {
  /** Shade in the corners costs the most, so it can be left out */
  shade = true;
  /** Sunlight and lamplight that shows in the air */
  rays = true;
  private picture: THREE.WebGLRenderTarget;
  private depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  private shadeA = target(THREE.HalfFloatType);
  private shadeB = target(THREE.HalfFloatType);
  private airA = target(THREE.HalfFloatType);
  private airB = target(THREE.HalfFloatType);
  private glow = Array.from({ length: LEVELS }, () => target(THREE.HalfFloatType));
  private unshaded = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private shading: Pass;
  private smooth: Pass;
  private air: Pass;
  private first: Pass;
  private shrink: Pass;
  private grow: Pass;
  private final: Pass;
  /** The same with a real lens in front, for photo mode */
  private photo: Pass;
  private size = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer, samples: number, sun: THREE.DirectionalLight) {
    this.unshaded.needsUpdate = true;
    this.picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthTexture: this.depth });
    const v = () => ({ value: new THREE.Vector2() });
    this.shading = new Pass(SHADE, { tDepth: { value: this.depth }, tScene: { value: this.picture.texture }, uTan: v(), uSize: v(), uRange: v(), uReach: { value: 1 } });
    this.smooth = new Pass(SMOOTH, { tMap: { value: null }, tDepth: { value: this.depth }, uStep: v(), uRange: v() });
    this.air = new Pass(RAYS, {
      ...shared, ...raysUniforms(sun), tDepth: { value: this.depth }, uEye: { value: new THREE.Matrix4() }, uTan: v(), uRange: v(), uSteps: { value: 14 }, uStrength: { value: 0 },
    });
    this.first = new Pass(SHRINK, { tMap: { value: this.picture.texture }, uTexel: v(), uThreshold: { value: 1 } }, { defines: { FIRST: "" } });
    this.shrink = new Pass(SHRINK, { tMap: { value: null }, uTexel: v(), uThreshold: { value: 0 } });
    this.grow = new Pass(GROW, { tMap: { value: null }, uTexel: v() }, { blending: THREE.AdditiveBlending });
    const last = {
      tScene: { value: this.picture.texture }, tShade: { value: this.unshaded }, tGlow: { value: this.glow[0].texture }, tRays: { value: this.unshaded as THREE.Texture }, uSize: v(),
      uGlow: { value: 0 }, uShade: { value: 1 }, uSoft: { value: 1 }, uTime: { value: 0 }, uShadeColor: { value: new THREE.Color() },
      uDark: { value: new THREE.Color() }, uBright: { value: new THREE.Color() },
    };
    this.final = new Pass(FINAL, last);
    this.photo = new Pass(FINAL, {
      ...last, tDepth: { value: this.depth }, uRange: v(), uFocus: { value: 1 }, uOpen: { value: 0 }, uFine: { value: 1 },
      uTint: { value: new THREE.Vector3() }, uMono: { value: 0 }, uFade: { value: 0 }, uContrast: { value: 0 },
    }, { defines: { LENS: "" } });
  }

  /** Takes the grain out, but not across the edges of things. The result ends up where it was */
  private blur(a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget) {
    for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]] as const) {
      this.smooth.uniforms.tMap.value = from.texture;
      this.smooth.uniforms.uStep.value.set(x / from.width, y / from.height);
      this.smooth.draw(this.renderer, to);
    }
  }

  private fit() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (size.equals(this.size)) return;
    this.size.copy(size);
    const [w, h] = [size.x, size.y];
    this.picture.setSize(w, h);
    const [hw, hh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    this.shadeA.setSize(hw, hh);
    this.shadeB.setSize(hw, hh);
    this.airA.setSize(hw, hh);
    this.airB.setSize(hw, hh);
    this.glow.forEach((t, i) => t.setSize(Math.max(2, Math.ceil(hw / 2 ** i)), Math.max(2, Math.ceil(hh / 2 ** i))));
    this.shading.uniforms.uSize.value.set(hw, hh);
    this.final.uniforms.uSize.value.set(w, h);
  }

  /** Has the graphics driver work on all shaders side by side, without holding up the page. Left alone it
   *  does them one by one, each at the moment it is first needed */
  async compile(scene: THREE.Scene, camera: THREE.Camera) {
    const { renderer } = this;
    this.fit();
    renderer.setRenderTarget(this.picture);
    const work: Promise<unknown>[] = [renderer.compileAsync(scene, camera)];
    for (const pass of [this.shading, this.smooth, this.air, this.first, this.shrink, this.grow]) work.push(pass.compile(renderer, this.shadeA));
    for (const pass of [this.final, this.photo]) work.push(pass.compile(renderer, null));
    renderer.setRenderTarget(null);
    await Promise.all(work);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, mood: Mood, soft: number, above: number, time: number, lens?: Lens) {
    const { renderer } = this;
    this.fit();
    renderer.setRenderTarget(this.picture);
    renderer.render(scene, camera);

    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    for (const { uniforms: u } of [this.shading, this.air]) {
      u.uTan.value.set(t * camera.aspect, t);
      u.uRange.value.set(camera.near, camera.far);
    }
    this.smooth.uniforms.uRange.value.set(camera.near, camera.far);
    if (this.shade) {
      this.shading.uniforms.uReach.value = 1.15 + above * 2.5;
      this.shading.draw(renderer, this.shadeA);
      this.blur(this.shadeA, this.shadeB);
    }
    const rays = this.rays && above < 0.5;
    if (rays) {
      const u = this.air.uniforms;
      u.uEye.value.copy(camera.matrixWorld);
      // A photo may look far along the ground, and has the time
      u.uSteps.value = lens ? 40 : 12;
      u.uStrength.value = mood.rays * (1 - above * 2) * (lens ? 0.3 : 1);
      this.air.draw(renderer, this.airA);
      this.blur(this.airA, this.airB);
    }

    this.first.uniforms.uTexel.value.set(1 / this.size.x, 1 / this.size.y);
    this.first.uniforms.uThreshold.value = mood.threshold;
    this.first.draw(renderer, this.glow[0]);
    for (let i = 1; i < LEVELS; i++) {
      const from = this.glow[i - 1];
      this.shrink.uniforms.tMap.value = from.texture;
      this.shrink.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
      this.shrink.draw(renderer, this.glow[i]);
    }
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    for (let i = LEVELS - 1; i > 0; i--) {
      const from = this.glow[i];
      this.grow.uniforms.tMap.value = from.texture;
      this.grow.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
      this.grow.draw(renderer, this.glow[i - 1]);
    }
    renderer.autoClear = clear;

    const f = this.final.uniforms;
    f.tShade.value = this.shade ? this.shadeA.texture : this.unshaded;
    f.tRays.value = rays ? this.airA.texture : this.unshaded;
    f.uGlow.value = mood.glow;
    f.uDark.value.copy(mood.dark);
    f.uBright.value.copy(mood.bright);
    f.uSoft.value = soft;
    f.uTime.value = time % 1;
    // The shade keeps a little of the sky's colour
    f.uShadeColor.value.copy(mood.ambient).lerp(BLACK, 0.72);
    if (!lens) return this.final.draw(renderer, null);
    const p = this.photo.uniforms;
    p.uRange.value.set(camera.near, camera.far);
    p.uFocus.value = lens.focus;
    p.uOpen.value = lens.open;
    p.uFine.value = lens.fine;
    p.uTint.value.fromArray(lens.look.tint);
    p.uMono.value = lens.look.mono;
    p.uFade.value = lens.look.fade;
    p.uContrast.value = lens.look.contrast;
    this.photo.draw(renderer, null);
  }
}

const BLACK = new THREE.Color(0);
