// Sky, sea, sun and the hours of the day. Every colour that changes with the hour lives in MOODS.
import * as THREE from "three";
import { ISLAND, SEA_LEVEL } from "./layout";
import { HOURS, MOODS, type Mood } from "./moods";
import { rainAt, rainbowAt } from "./rain";
import { snowAt } from "./snow";
import { HEAD, shared } from "./shaders";
import { shadowBlur } from "./softShadows";
import { AREA } from "./terrain";

/** Seconds for one whole day */
const DAY_LENGTH = 420;
const NOON = 0.12;
const MIDNIGHT = 0.68;
const SHADOW_HALF = 38;

const GREY = new THREE.Color();
const NIGHT_GREY = new THREE.Color("#45467c");
const SNOW_GREY = new THREE.Color("#c3c8dd");
const SNOW_NIGHT = new THREE.Color("#4b5299");
/** What a white island throws back at the sky */
const SNOW_BOUNCE = new THREE.Color("#c9d3ff");
const FLASH = new THREE.Color("#c3d2ff");

const SKY_LIGHT = /* glsl */ `
const vec3 LOW_SUN = vec3(-.4167, .1687, -.8930);
`;

const WATER = /* glsl */ `
varying vec3 w;
uniform vec3 uShallow, uDeep, uFoam;
void main() {
  vec2 p = w.xz;
  vec4 sea = shoreAt(p);
  float d = sea.x, river = min(1., length(sea.zw));
  float depth = max(0., SLOPE * min(d, 24.) + w.y);
  vec3 view = normalize(cameraPosition - w);
  float away = distance(cameraPosition, w) * (1. - .72 * uAbove);

  vec2 slope = (texture2D(uNoise, p * .031 + uTime * vec2(.010, .006)).rg - .5) * 1.1
             + (texture2D(uNoise, p * .083 - uTime * vec2(.013, .017)).gr - .5) * .8
             + (texture2D(uNoise, p * .27 + uTime * vec2(.03, -.021)).rg - .5) * .35;
  float churn = 0.;
  if (river > .01) {
    // Two copies of the ripples drift downstream in turn, each fading out before it has stretched too far
    float t = uTime * .2, k = abs(fract(t) * 2. - 1.);
    vec2 a = p - sea.zw * fract(t) * 6.5, b = p - sea.zw * fract(t + .5) * 6.5 + 17.3;
    vec4 low = mix(texture2D(uNoise, a * .13), texture2D(uNoise, b * .13), k), high = mix(texture2D(uNoise, a * .37), texture2D(uNoise, b * .37), k);
    slope = mix(slope, (low.rg - .5) * 1.7 + (high.gr - .5) * 1.1, river);
    // White water where it runs over the ford and along the banks
    churn = river * smoothstep(.82, .22, depth) * smoothstep(.53, .68, high.g * .6 + low.b * .4);
  }
  float calm = 1. - smoothstep(60., 220., away) * .7;
  vec2 rings = away < 70. && uRain > .01 ? rainRings(p) * smoothstep(70., 30., away) * .5 : vec2(0.);
  vec3 n = normalize(vec3(slope.x * .34 * calm + rings.x, 1., slope.y * .34 * calm + rings.y));

  float thick = 1. - exp(-depth * .85);
  vec3 col = mix(uShallow, uDeep, thick);
  // Light scattered in the crests
  col += uShallow * max(0., slope.x + slope.y) * .28 * (1. - thick * .5);
  col *= mix(.72, 1., cloudShade(p));
  float fresnel = .03 + .97 * pow(1. - max(dot(n, view), 0.), 5.);
  // Far away the waves melt into long flat streaks, so the mirror image stays quiet
  float streak = texture2D(uNoise, p * vec2(.018, .11) + uTime * vec2(.004, .011)).r - .5;
  float mirror = mix(1., .3, smoothstep(25., 110., away));
  vec3 flatN = normalize(vec3(n.x * mirror, n.y, n.z * mirror + streak * .12));
  vec3 bounce = reflect(-view, flatN);
  bounce.y = abs(bounce.y);
  col = mix(col, skyColor(bounce), clamp(fresnel, 0., .85));
  // Path of light under the low sun or moon
  float path = max(0., dot(reflect(-view, normalize(n + vec3(0., 0., streak * .5))), LOW_SUN));
  col += uSunColor * (pow(path, 220.) * 2.2 + pow(path, 24.) * .10) * (1. + uNight);

  // Foam: a fringe where the water ends, and broken lines rolling in
  float rag = texture2D(uNoise, p * .09 + uTime * .006).r;
  float fine = texture2D(uNoise, p * .42 - uTime * .01).g;
  float fringe = smoothstep(.16, .03, depth + (rag - .5) * .16) * smoothstep(.25, .5, fine + .18);
  float roll = d + (rag - .5) * 7.;
  float wave = fract(roll * .115 + uTime * .075);
  float line = smoothstep(.0, .025, wave) * smoothstep(.12, .05, wave) * smoothstep(.42, .60, fine + rag * .35)
             * smoothstep(22., 8., d) * (1. - river);
  float lace = smoothstep(.10, .02, abs(texture2D(uNoise, p * .12 + uTime * .008).b - .42)) * smoothstep(1.1, .15, depth) * .35;
  float foam = clamp(fringe + line * .85 + lace * fine + churn * .7, 0., 1.);
  col = mix(col, uFoam, foam);

  // Sun sparkle
  vec3 h = normalize(uSunDir + view);
  vec3 fineN = normalize(n + vec3(fine - .5, 0., rag - .5) * .35);
  float spark = pow(max(dot(fineN, h), 0.), 420.) * 5. + pow(max(dot(n, h), 0.), 60.) * .12;
  col += uSunColor * spark * (1. - foam) * cloudShade(p);

  col = mix(col, uLow, smoothstep(90., 330., away));
  float alpha = clamp(.30 + thick * 1.15 + fresnel, 0., 1.) * smoothstep(0., .05, depth);
  gl_FragColor = vec4(col, max(alpha, foam));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SKY = /* glsl */ `
varying vec3 p;
uniform float uBow;
/** Opposite the sun that lights the island */
const vec3 AGAINST = vec3(.8418, -.2525, -.4770);
vec3 spectrum(float t) { return clamp(abs(mod(mix(4.7, 0., t) + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) * smoothstep(0., .18, t) * smoothstep(1., .82, t); }
void main() {
  vec3 n = normalize(p);
  vec3 col = skyColor(n);
  float toSun = max(0., dot(n, LOW_SUN));
  col += uSunColor * (pow(toSun, 1800.) * 6. + pow(toSun, 60.) * .10 + pow(toSun, 8.) * .05) * (1. - uNight * .6);
  if (n.y > .015) {
    // Flat cloud layer seen from below, with a lit edge
    vec2 q = n.xz / (n.y + .12);
    float a = texture2D(uNoise, q * .055 + uTime * .0006).r * .7 + texture2D(uNoise, q * .17 + uTime * .0011).r * .3;
    float cover = smoothstep(.50 - .3 * max(uRain, uSnow), .72 - .1 * max(uRain, uSnow), a) * smoothstep(.015, .14, n.y) * (.75 - .5 * uNight);
    col = mix(col, mix(uLow * 1.12, vec3(1., .97, .93) * (1. - uNight * .85) * 1.1, smoothstep(.5, .85, a)), cover);
  }
  if (uBow > .0) {
    float ring = degrees(acos(clamp(dot(n, AGAINST), -1., 1.)));
    vec3 bow = spectrum(clamp((ring - 38.) / 5., 0., 1.)) + spectrum(clamp((56. - ring) / 5., 0., 1.)) * .28 + smoothstep(41., 34., ring) * .10;
    col += bow * uBow * .42 * smoothstep(-.02, .06, n.y);
  }
  vec2 g = vec2(atan(n.x, n.z) * 70., n.y * 110.);
  float star = step(.988, random(floor(g))) * smoothstep(.5, .1, length(fract(g) - .5));
  col += star * uNight * (1. - max(uRain, uSnow)) * smoothstep(.03, .25, n.y) * 1.6 * (.6 + .4 * sin(uTime * 2. + g.x));
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

type ColorKey = { [K in keyof Mood]: Mood[K] extends THREE.Color ? K : never }[keyof Mood];

export class Environment {
  readonly sun = new THREE.DirectionalLight();
  readonly hemi = new THREE.HemisphereLight();
  private soft = true;
  /** Current mix of the moods around the current hour */
  readonly mood: Mood = { ...MOODS.day };
  /** 0 = day, 1 = night: how much lamps should shine */
  night = 0;
  /** 0 = dry, 1 = pouring */
  rain = 0;
  /** 0 = clear, 1 = thick flakes */
  snow = 0;
  /** Snow on top of what the hour brings, 0 to 1. Rain turns into snow then */
  extraSnow = 0;
  /** Lightning lights up everything, 0 to 1 */
  flash = 0;
  /** Called when day turns into night or back */
  onNight: (night: boolean) => void = () => {};
  /** Days since the start, noon is close to 0 */
  hour = 0.02;
  private goal: number | null = null;
  private wasNight = false;
  private fog = new THREE.Fog(0, 80, 260);
  private half = SHADOW_HALF;
  private above = 0;
  private direction = new THREE.Vector3();
  readonly water: THREE.Mesh;
  private light = {
    uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() },
    uBow: { value: 0 },
  };
  private reflections: Partial<Record<"day" | "night", THREE.Texture>> = {};

  constructor(private scene: THREE.Scene, shadowSize: number) {
    scene.fog = this.fog;
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(shadowSize);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW_HALF;
    cam.right = cam.top = SHADOW_HALF;
    cam.near = 1;
    cam.far = 130;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = shadowBlur(cam, true);
    scene.add(sun, sun.target, this.hemi);

    const uniforms = { ...shared, ...this.light };
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(1000, 1000).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms,
        vertexShader: "varying vec3 w; void main() { vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }",
        fragmentShader: HEAD + SKY_LIGHT + WATER,
      })
    );
    this.water.renderOrder = 1;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(400, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms,
        vertexShader: "varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: HEAD + SKY_LIGHT + SKY,
      })
    );
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    scene.add(this.water, dome);
    this.apply();
  }

  get isNight() {
    return this.wasNight;
  }

  setShadows(size: number, soft: boolean) {
    const { shadow } = this.sun;
    this.soft = soft;
    shadow.radius = shadowBlur(shadow.camera, soft);
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.setScalar(size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** Seen from high above, light and haze must cover the whole island */
  private reach(above: number) {
    const half = SHADOW_HALF + (ISLAND.hx + 20 - SHADOW_HALF) * above;
    if (half === this.half) return;
    this.half = half;
    shared.uAbove.value = this.above = above;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.far = 130 + above * 150;
    cam.updateProjectionMatrix();
    this.sun.shadow.radius = shadowBlur(cam, this.soft);
    this.apply();
  }

  /** Photographs the colours of the low things on the island from above, without any light or shade.
   *  Sunlight that falls there goes on, coloured, to whatever faces it (groundBounce in shaders.ts) */
  bakeBounce(renderer: THREE.WebGLRenderer) {
    const { scene, sun, hemi, water, fog } = this;
    const camera = new THREE.OrthographicCamera(-AREA.hx, AREA.hx, AREA.hz, -AREA.hz, 0.1, 8);
    camera.position.y = 1.3;
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    const target = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const { far } = fog;
    sun.intensity = shared.uNight.value = scene.environmentIntensity = 0;
    hemi.color.set("#fff");
    hemi.groundColor.set("#fff");
    hemi.intensity = Math.PI;
    fog.far = 1e6;
    water.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    water.visible = true;
    fog.far = far;
    shared.uBounce.value = target.texture;
    this.apply();
  }

  /** Mirror image of a real sky, for car paint and glass */
  setReflection(kind: "day" | "night", texture: THREE.Texture) {
    this.reflections[kind] = texture;
    this.apply();
  }

  /** Runs the clock forward to the next noon or midnight */
  toggle() {
    const to = this.wasNight ? NOON : MIDNIGHT;
    this.goal = Math.floor(this.hour) + to + (this.hour % 1 > to ? 1 : 0);
    return !this.wasNight;
  }

  setHour(hour: number) {
    this.hour = hour;
    this.goal = null;
    this.apply();
  }

  private apply() {
    const t = this.hour % 1;
    let i = HOURS.findIndex(([at]) => at > t);
    if (i < 1) i = 1;
    const [[from, a], [to, b]] = [HOURS[i - 1], HOURS[i]];
    const k = THREE.MathUtils.smoothstep(t, from, to);
    const [x, y] = [MOODS[a], MOODS[b]];
    const m = this.mood;
    for (const key of Object.keys(x) as (keyof Mood)[]) {
      const [p, q] = [x[key], y[key]];
      if (p instanceof THREE.Color) (m[key as ColorKey] as THREE.Color) = p.clone().lerp(q as THREE.Color, k);
      else if (p instanceof THREE.Vector3) m.from = p.clone().lerp(q as THREE.Vector3, k).normalize();
      else (m[key as "sunI"] as number) = THREE.MathUtils.lerp(p as number, q as number, k);
    }
    // A shower: grey sky, little sun, haze close by
    const rain = (this.rain = rainAt(this.hour) * (1 - this.extraSnow));
    const snow = (this.snow = Math.max(snowAt(this.hour), this.extraSnow));
    if (rain > 0) {
      GREY.set("#8f93ad").lerp(NIGHT_GREY, m.lamps);
      m.low.lerp(GREY, 0.62 * rain);
      m.high.lerp(GREY.multiplyScalar(0.62), 0.7 * rain);
      m.deep.lerp(GREY.multiplyScalar(0.45), 0.4 * rain);
      m.sunI *= 1 - (0.72 - 0.45 * m.lamps) * rain;
      m.ambientI *= 1 + 0.18 * rain;
      m.reflect *= 1 + 0.35 * rain;
      m.clouds *= 1 - 0.6 * rain;
      m.rays *= 1 - 0.85 * rain;
    }
    if (snow > 0) {
      GREY.copy(SNOW_GREY).lerp(SNOW_NIGHT, m.lamps);
      m.low.lerp(GREY, 0.7 * snow);
      m.high.lerp(GREY.multiplyScalar(0.72), 0.6 * snow);
      m.deep.lerp(GREY.multiplyScalar(0.5), 0.25 * snow);
      m.sunI *= 1 - (0.45 - 0.25 * m.lamps) * snow;
      m.clouds *= 1 - 0.7 * snow;
      m.rays *= 1 - 0.7 * snow;
    }
    const cover = shared.uCover.value;
    m.bounce.lerp(SNOW_BOUNCE, 0.7 * cover);
    m.ambientI *= 1 + 0.12 * cover;
    this.light.uBow.value = rainbowAt(t) * (1 - m.lamps) * (1 - snow);
    // Lightning: for a moment everything is pale blue
    if (this.flash > 0) {
      m.low.lerp(FLASH, 0.5 * this.flash);
      m.high.lerp(FLASH, 0.6 * this.flash);
      m.ambient.lerp(FLASH, 0.7 * this.flash);
      m.ambientI += 2.4 * this.flash;
      m.reflect += 0.6 * this.flash;
    }
    this.fog.near = (80 - 40 * Math.max(rain, snow)) * (1 - this.above) + 480 * this.above;
    this.fog.far = (260 - 80 * rain - 120 * snow) * (1 - this.above) + 1160 * this.above;
    this.fog.color.copy(m.low);
    shared.uLow.value.copy(m.low);
    shared.uHigh.value.copy(m.high);
    this.light.uShallow.value.copy(m.shallow);
    this.light.uDeep.value.copy(m.deep);
    this.light.uFoam.value.copy(m.foam);
    this.sun.color.copy(m.sun);
    this.sun.intensity = m.sunI;
    this.hemi.color.copy(m.ambient);
    // The rest of the light from below is worked out for every spot, from the colours that lie there
    this.hemi.groundColor.copy(m.bounce).multiplyScalar(0.55);
    this.hemi.intensity = m.ambientI;
    this.direction.copy(m.from).multiplyScalar(62 + (this.half - SHADOW_HALF) * 1.3);
    shared.uSunDir.value.copy(m.from);
    shared.uSunColor.value.copy(m.sun).multiplyScalar(m.sunI);
    shared.uAmbient.value.copy(m.ambient).lerp(m.bounce, 0.25).multiplyScalar(m.ambientI);
    shared.uNight.value = this.night = m.lamps;
    shared.uClouds.value = m.clouds;
    this.scene.environment = (m.lamps > 0.5 && this.reflections.night) || this.reflections.day || null;
    this.scene.environmentIntensity = m.reflect;
  }

  /** Returns true while the light is changing */
  update(time: number, dt: number, focus: THREE.Vector3, above = 0) {
    shared.uTime.value = time;
    this.water.position.y = SEA_LEVEL + Math.sin(time * 0.55) * 0.05;

    // Move the shadow area in whole texels, or its edges shimmer while driving
    this.reach(above);
    const step = (2 * this.half) / this.sun.shadow.mapSize.x;
    const x = Math.round((focus.x * (1 - above)) / step) * step;
    const z = Math.round(((focus.z - 7) * (1 - above)) / step) * step;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).add(this.direction);

    if (this.goal !== null) {
      this.hour = Math.min(this.goal, this.hour + (dt / 2.4) * 0.56);
      if (this.hour === this.goal) this.goal = null;
    } else this.hour += dt / DAY_LENGTH;
    this.apply();
    if (this.night > 0.5 !== this.wasNight) {
      this.wasNight = !this.wasNight;
      this.onNight(this.wasNight);
    }
  }
}
