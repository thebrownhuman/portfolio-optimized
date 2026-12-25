// A body scanner for cars: drive into the ring, hold still, and the screen beside it shows what is
// under the skin.
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Report } from "./checkup";
import type { Site } from "./details";
import { Batch, at, blob, box, cyl, rod } from "./geo";
import { SCANNER } from "./layout";
import { C } from "./palette";
import { HEAD, shared, surface } from "./shaders";
import { canvasTexture, panel, write } from "./text";

/** The opening: radius, and height of its middle */
const R = 2;
const MIDDLE = 1.55;
/** Front of the housing */
const FACE = 0.69;
/** Seconds a scan takes, and how far the light travels to either side */
const TIME = 4.2;
const REACH = 2.1;
/** The screen, in metres and in pixels */
const SCREEN = { w: 5, h: 3.125, px: 1280, py: 800, tilt: -0.14, turn: 0.16, y: 2.75 };

const SHELL = "#f4f0ea";
const DARK = "#241d2b";
const CYAN = "#7fe6ff";

type Stage = "idle" | "scan" | "done";

/** Housing, bore, pad, screen stand: everything that does not glow */
function housing(b: Batch) {
  const [hx, low, high, r] = [3.3, -0.4, 4.72, 1.5];
  const shape = new THREE.Shape();
  shape.moveTo(-hx, low);
  shape.lineTo(hx, low);
  shape.lineTo(hx, high - r);
  shape.absarc(hx - r, high - r, r, 0, Math.PI / 2, false);
  shape.absarc(-hx + r, high - r, r, Math.PI / 2, Math.PI, false);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, MIDDLE, 2.3, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  b.add(toCreasedNormals(new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 4, curveSegments: 40 }).translate(0, 0, -0.55), 0.6), SHELL);
  // Funnel on both sides, down to the glass
  for (const s of [-1, 1]) {
    const points = [[2.2, 0.6], [2.12, 0.54], [2.05, 0.46], [R, 0.36]].map(([q, z]) => new THREE.Vector2(q, z));
    const funnel = new THREE.LatheGeometry(points, 72).rotateX(Math.PI / 2);
    if (s < 0) funnel.rotateY(Math.PI);
    b.add(funnel, SHELL, at(0, MIDDLE, 0));
    b.add(new THREE.TorusGeometry(R + 0.005, 0.02, 6, 72), DARK, at(0, MIDDLE, s * 0.37));
  }
  for (const s of [-1, 1]) {
    // Feet, side vents, trim
    b.add(new RoundedBoxGeometry(1.7, 0.42, 1.9, 2, 0.06), DARK, at(s * 2.62, 0.16, 0));
    for (let i = 0; i < 9; i++) b.add(box(0.04, 0.05, 0.8), "#b9b3b0", at(s * (hx + 0.14), 1.1 + i * 0.13, 0));
    b.add(box(0.03, 1.9, 0.05), C.teal, at(s * (hx + 0.135), 1.9, FACE - 0.16));
    // Operating panel on both sides of the opening
    b.add(new RoundedBoxGeometry(0.42, 0.72, 0.1, 3, 0.04), DARK, at(s * 2.86, 1.5, FACE + 0.02));
    for (let i = 0; i < 4; i++) b.add(cyl(0.035, 0.035, 0.03, 12), i ? "#d9d2cc" : C.tealLight, at(s * 2.86 + (i % 2 ? 0.09 : -0.09), 1.42 - Math.floor(i / 2) * 0.13, FACE + 0.08, 0, 1, Math.PI / 2));
    b.add(cyl(0.075, 0.085, 0.04, 16), "#e8b923", at(s * 2.86, 1.02, FACE + 0.01, 0, 1, Math.PI / 2));
    b.add(cyl(0.05, 0.055, 0.07, 16), "#d3202c", at(s * 2.86, 1.02, FACE + 0.05, 0, 1, Math.PI / 2));
  }
  // Seams between the covers
  b.add(box(0.012, 0.98, 0.012), "#b9b3b0", at(-1.95, 4.1, FACE + 0.002));
  b.add(box(0.012, 0.98, 0.012), "#b9b3b0", at(1.95, 4.1, FACE + 0.002));
  // Pad with rails and arrows
  b.add(new RoundedBoxGeometry(2.46, 0.12, 9, 2, 0.04), "#3b3340", at(0, 0.01, 0.4));
  for (const s of [-1, 1]) {
    b.add(box(0.09, 0.05, 9), "#e9e2da", at(s * 1.14, 0.07, 0.4));
    b.add(cyl(0.05, 0.05, 0.8, 10), C.ink, at(s * 1.55, 0.35, 4.7));
    b.add(blob(0.09, 2), C.coral, at(s * 1.55, 0.8, 4.7));
    b.add(cyl(0.055, 0.055, 0.12, 10), C.cream, at(s * 1.55, 0.55, 4.7));
  }
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.add(box(0.62, 0.014, 0.15), C.tealLight, at(s * 0.21, 0.077, 4.1 - i * 0.62, s * -0.72));
}

/** Local space: the picture is at z = 0, looking down +z */
function stand(b: Batch) {
  const { w, h, y } = SCREEN;
  const tilt = at(0, y, 0, 0, 1, SCREEN.tilt);
  const add = (g: THREE.BufferGeometry, hex: string, m: THREE.Matrix4) => b.add(g, hex, m.premultiply(tilt));
  add(new RoundedBoxGeometry(w + 0.26, h + 0.26, 0.2, 3, 0.09), DARK, at(0, 0, -0.115));
  for (const s of [-1, 1]) add(box(w + 0.05, 0.03, 0.03), "#5a5063", at(0, s * (h / 2 + 0.05), -0.01));
  // Behind: ribs, a power box, and the arm
  for (let i = -3; i <= 3; i++) add(box(0.06, h * 0.8, 0.06), "#3a3242", at(i * 0.68, 0, -0.24));
  add(new RoundedBoxGeometry(1.5, 0.9, 0.24, 2, 0.05), "#4a4152", at(0, -0.2, -0.36));
  for (const x of [-0.5, 0, 0.5]) add(box(0.3, 0.3, 0.02), "#2b2432", at(x, -0.15, -0.49));
  for (const s of [-1, 1]) b.add(rod([s * 0.9, 0, -0.75], [s * 0.45, y - 0.2, -0.45], 0.09, 10), SHELL);
  b.add(new RoundedBoxGeometry(3, 0.24, 1.5, 2, 0.06), DARK, at(0, 0.06, -0.55));
}

/** Cable from the ring to the screen, lying in the grass */
function cable(b: Batch, from: [number, number], to: [number, number]) {
  const p = new THREE.CatmullRomCurve3([
    new THREE.Vector3(from[0], 0.25, from[1]), new THREE.Vector3(from[0] + 0.5, 0.05, from[1] - 0.35), new THREE.Vector3((from[0] + to[0]) / 2, 0.05, from[1] - 0.95),
    new THREE.Vector3(to[0] - 0.4, 0.05, to[1] - 0.2), new THREE.Vector3(to[0], 0.12, to[1]),
  ]);
  for (const shift of [0, 0.11]) b.add(new THREE.TubeGeometry(p, 26, 0.045, 7).translate(0, 0, shift), DARK);
}

const PASS = /* glsl */ `varying vec3 vAt, vW; varying vec2 vUv;
  void main() { vAt = position; vUv = uv; vec4 q = modelMatrix * vec4(position, 1.); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`;

/** What turns behind the glass, and the line of light around the opening */
const RING = /* glsl */ `
uniform vec4 uGlow; uniform float uSpin, uBusy;
varying vec3 vAt, vW; varying vec2 vUv;
const float TAU = 6.2831853;
void main() {
  float a = atan(vAt.y, vAt.x);
#ifdef LINE
  // Two lights that chase each other; all of it lights up during a scan
  float tail = pow(fract((a - uSpin) / TAU * 2.), 5.);
  gl_FragColor = vec4(uGlow.rgb * (.16 + tail * 1.1 + uBusy * .5) * uGlow.a, 1.);
#else
  float turn = fract((a - uSpin) / TAU), across = abs(vAt.z) / .36;
  // The tube on one side, a row of detectors on the other
  float tube = smoothstep(.055, .035, abs(turn - .25)) * smoothstep(.75, .6, across);
  float cells = smoothstep(.17, .16, abs(turn - .75)) * smoothstep(.7, .6, across) * step(.22, fract(turn * 74.)) * step(.16, fract(across * 2.4));
  float ribs = step(.93, fract(turn * 16.)) * .5;
  vec3 c = vec3(.012, .013, .02) + vec3(.05, .055, .07) * ribs + vec3(.10, .12, .15) * cells;
  c = c * (uAmbient * .9 + uSunColor * .12 + lampLight(vW.xz) * .5 + .08) + skyColor(vec3(0., .35, 1.)) * .018;
  c += uGlow.rgb * uGlow.a * (tube * (.25 + uBusy * 3.) + cells * uBusy * .5 + smoothstep(.86, .93, across) * (.35 + uBusy * 1.4));
  gl_FragColor = vec4(c, 1.);
#endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The sheet of light that runs over the car */
const SHEET = /* glsl */ `
uniform float uSpin, uBusy;
varying vec3 vAt, vW; varying vec2 vUv;
void main() {
  float r = length(vAt.xy) / ${R.toFixed(1)}, a = atan(vAt.y, vAt.x);
  float fan = pow(.5 + .5 * cos(a - uSpin), 6.) + pow(.5 - .5 * cos(a - uSpin), 14.) * .5;
  float rays = .75 + .25 * sin(a * 90. + uTime * 7.);
  float k = (.05 + fan * .34 * rays + smoothstep(.95, 1., r) * .8) * smoothstep(.0, .5, r) * uBusy;
  gl_FragColor = vec4(vec3(.16, .78, 1.) * k, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PICTURE = /* glsl */ `
uniform sampler2D uXray, uPrint;
uniform float uShown, uBusy, uDim; uniform vec4 uGlow;
varying vec3 vAt, vW; varying vec2 vUv;
void main() {
  vec2 p = vUv;
  // Grid of the paper that hearts are written on
  vec2 g = abs(fract(p * vec2(32., 20.)) - .5);
  vec3 c = vec3(.004, .016, .028) + vec3(.004, .022, .034) * smoothstep(.46, .5, max(g.x, g.y));
  // The car, in the upper four fifths
  vec2 q = vec2(p.x, (p.y - .2) / .8);
  if (q.y > 0.) {
    float d = 1. - q.x - uShown;
    vec3 x = texture2D(uXray, q).rgb * step(d, 0.);
    float metal = 1. - exp(-x.r * 1.5), soft = 1. - exp(-x.g * 1.3), hurt = 1. - exp(-x.b * 1.4);
    vec3 pic = mix(vec3(.02, .26, .42), vec3(.80, .97, 1.), metal * metal) * metal + vec3(1., .43, .10) * soft * .85;
    pic = mix(pic, vec3(1., .07, .06), hurt * (.72 + .28 * sin(uTime * 6.)));
    float grain = random(floor(q * vec2(420., 210.)) + floor(uTime * 24.));
    c += pic * (.93 + .14 * grain) * uDim;
    // Where the light is now
    c += vec3(.25, .9, 1.) * uBusy * (smoothstep(.006, 0., abs(d)) * 1.5 + exp(-abs(d) * 26.) * .22 + step(0., d) * grain * grain * .07 * exp(-d * 5.));
  }
  // Heartbeat along the bottom of the picture
  float beat = fract(p.x * 2.4 - uTime * .55), sweep = fract(p.x - uTime * .23);
  float y = .235 + .05 * (exp(-pow((beat - .5) * 46., 2.)) * 1. - exp(-pow((beat - .545) * 50., 2.)) * .45 + exp(-pow((beat - .7) * 18., 2.)) * .16);
  float slope = 1. + 14. * (exp(-pow((beat - .5) * 30., 2.)) + exp(-pow((beat - .545) * 30., 2.)) * .5);
  c += uGlow.rgb * smoothstep(.0045 * slope, .0, abs(p.y - y)) * pow(1. - sweep, 1.6) * .9 / sqrt(slope * .5 + .5);
  vec4 text = texture2D(uPrint, p);
  c = mix(c, text.rgb, text.a);
  // Rows of the display, corners a little darker
  c *= .95 + .05 * sin(p.y * 1256.);
  c *= 1. - .35 * dot(p - .5, p - .5);
  // Daylight on the glass
  c = c * (.95 + .25 * uNight) + skyColor(vec3(0., .6, .8)) * .022;
  gl_FragColor = vec4(c * 1.12, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const GLOWS = { idle: [0.18, 0.78, 1], well: [0.2, 1, 0.45], hurt: [1, 0.42, 0.08] } as const;

export class Scanner {
  stage: Stage = "idle";
  private spin = { value: 0 };
  private busy = { value: 0 };
  private glow = { value: new THREE.Vector4(...GLOWS.idle, 1) };
  private goalGlow: readonly number[] = GLOWS.idle;
  private shown = { value: 1 };
  private dim = { value: 0.4 };
  private xray = { value: null as THREE.Texture | null };
  private print: THREE.CanvasTexture;
  private sheet: THREE.Mesh;
  private time = 0;
  private knocks = 0;
  private inside = false;
  /** Which way the nose points along the ring, 1 or -1 */
  private nose = -1;

  constructor(site: Site) {
    const { x, z, screenX, screenZ } = SCANNER;
    const b = new Batch();
    housing(b);
    const { w, h, y, tilt, turn, px, py } = SCREEN;
    const side = new Batch();
    stand(side);
    const local = at(screenX - x, 0, screenZ - z, turn);
    for (const g of side.merged()) b.addTinted(g.applyMatrix4(local));
    cable(b, [3.5, -0.2], [screenX - x - 1.2, screenZ - z - 0.7]);

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const body = new THREE.Mesh(b.merged()[0], surface({ roughness: 0.42 }, 0.35));
    body.castShadow = body.receiveShadow = true;

    const glowing = (geometry: THREE.BufferGeometry, fragment: string, options: THREE.ShaderMaterialParameters = {}) => {
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        uniforms: { ...shared, uSpin: this.spin, uBusy: this.busy, uGlow: this.glow, uXray: this.xray, uPrint: { value: this.print }, uShown: this.shown, uDim: this.dim },
        vertexShader: PASS, fragmentShader: HEAD + fragment, ...options,
      }));
      group.add(mesh);
      return mesh;
    };
    this.print = canvasTexture(px, py, () => {});
    glowing(new THREE.CylinderGeometry(R, R, 0.72, 96, 1, true).rotateX(Math.PI / 2), RING, { side: THREE.BackSide }).position.y = MIDDLE;
    for (const s of [-1, 1]) {
      const line = glowing(new THREE.RingGeometry(2.37, 2.45, 96), RING, { defines: { LINE: "" }, side: THREE.DoubleSide });
      line.position.set(0, MIDDLE, s * (FACE + 0.006));
    }
    this.sheet = glowing(new THREE.CircleGeometry(R, 72), SHEET, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.sheet.position.y = MIDDLE;
    this.sheet.renderOrder = 4;
    const picture = glowing(new THREE.PlaneGeometry(w, h), PICTURE);
    picture.position.set(screenX - x, y, screenZ - z);
    picture.rotation.set(tilt, turn, 0, "YXZ");

    const name = panel(3.3, 0.6, canvasTexture(880, 160, (ctx, cw, ch) => {
      ctx.fillStyle = C.teal;
      ctx.fillRect(0, 0, cw, ch);
      write(ctx, "BODY SCAN", cw / 2 + 70, ch / 2, 116, C.cream, cw * 0.68);
      ctx.strokeStyle = "#ffb7a0";
      ctx.lineWidth = 13;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      [[40, 84], [84, 84], [106, 44], [138, 122], [160, 84], [204, 84]].forEach(([px2, py2]) => ctx.lineTo(px2, py2));
      ctx.stroke();
    }));
    name.position.set(0, 4.24, FACE + 0.008);
    group.add(body, name);
    site.group.add(group);

    // What the car can bump into: the housing around the opening, and the screen
    const solid = (desc: RAPIER.ColliderDesc, cx: number, cy: number, cz = 0) => site.fixed(desc, x + cx, cy, z + cz);
    for (const s of [-1, 1]) {
      solid(RAPIER.ColliderDesc.cuboid(0.68, 2.4, 0.7), s * 2.74, 2.35);
      const corner = [[1.24, 0], [1.6, 0.42], [1.86, 0.86], [2.1, 1.3], [2.1, 0]].flatMap(([cx, cy]) => [s * cx, cy, -0.62, s * cx, cy, 0.62]);
      solid(RAPIER.ColliderDesc.convexHull(new Float32Array(corner))!, 0, 0);
      const top = [[2.1, 2.1], [1.7, 2.65], [1.1, 3.25], [0, 3.58], [0, 4.7], [2.1, 4.7]].flatMap(([cx, cy]) => [s * cx, cy, -0.62, s * cx, cy, 0.62]);
      solid(RAPIER.ColliderDesc.convexHull(new Float32Array(top))!, 0, 0);
      solid(RAPIER.ColliderDesc.cylinder(0.45, 0.07), s * 1.55, 0.45, 4.7);
    }
    site.fixed(RAPIER.ColliderDesc.cuboid(w / 2 + 0.13, 2.2, 0.35), screenX, 2.2, screenZ - 0.2, turn);
    site.lamps.push({ x, z: z + 2.4, reach: 8, color: CYAN, power: 1.1 }, { x: screenX, z: screenZ + 1.6, reach: 7, color: CYAN, power: 2.2 });
    this.invite();
  }

  /** Where the picture of the car comes from */
  connect(texture: THREE.Texture) {
    this.xray.value = texture;
  }

  /** Looks a little around the car, so that the picture has depth */
  get turn() {
    return Math.sin(this.time * 0.7) * 0.42 * THREE.MathUtils.smoothstep(this.time, 0.2, 1.4);
  }

  private draw(paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
    const canvas = this.print.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    paint(ctx, canvas.width, canvas.height);
    this.print.needsUpdate = true;
  }

  private invite() {
    this.draw((ctx, w, h) => {
      write(ctx, "Free check-up", w / 2, h * 0.4, 150, "#dff8ff", w * 0.9);
      write(ctx, "for tired off-roaders", w / 2, h * 0.56, 78, CYAN, w * 0.9, 600);
      write(ctx, "Drive in and hold still", w / 2, h * 0.88, 72, "#ffffff", w * 0.9, 700);
    });
  }

  private wait() {
    this.draw((ctx, w, h) => {
      write(ctx, "Patient: SM 4X4", 44, 62, 52, CYAN, w * 0.6, 700, "left");
      write(ctx, "Scanning. Hold still", w / 2, h * 0.88, 76, "#ffffff", w * 0.9, 700);
    });
  }

  /** Writes the findings under the picture */
  show(r: Report) {
    this.goalGlow = r.well ? GLOWS.well : GLOWS.hurt;
    const color = r.well ? "#7dffae" : "#ffb35c";
    this.draw((ctx, w, h) => {
      write(ctx, "Patient: SM 4X4", 44, 62, 52, CYAN, w * 0.6, 700, "left");
      write(ctx, r.verdict, 44, h * 0.84, 88, color, w * 0.46, 800, "left");
      write(ctx, r.advice, 44, h * 0.94, 48, "#dff8ff", w * 0.46, 600, "left");
      write(ctx, r.body, w - 44, h * 0.84, 48, "#ffffff", w * 0.41, 700, "right");
      write(ctx, r.blood, w - 44, h * 0.94, 48, "#ffc08a", w * 0.41, 700, "right");
    });
  }

  /** What just happened, if anything. Knocks are the sound of the machine */
  update(dt: number, car: THREE.Vector3, heading: number, speed: number): "start" | "knock" | "fast" | "left" | "done" | null {
    const dx = Math.abs(car.x - SCANNER.x);
    const dz = Math.abs(car.z - SCANNER.z);
    const inside = dx < 1.3 && dz < 1.5;
    const entered = inside && !this.inside;
    this.inside = inside;
    let news: ReturnType<Scanner["update"]> = null;

    if (this.stage === "idle" && inside) {
      if (speed < 1.6) {
        this.stage = "scan";
        this.time = this.knocks = 0;
        this.nose = Math.cos(heading) < 0 ? -1 : 1;
        this.goalGlow = GLOWS.idle;
        this.wait();
        news = "start";
      } else if (entered && speed > 7) news = "fast";
    } else if (this.stage === "scan") {
      this.time += dt;
      if (!inside) {
        this.leave();
        news = "left";
      } else if (this.time >= TIME) {
        this.stage = "done";
        news = "done";
      } else if (this.time * 7 > this.knocks) {
        this.knocks++;
        news = "knock";
      }
    } else if (this.stage === "done") {
      this.time += dt;
      if (Math.hypot(dx, dz) > 10) this.leave();
    }

    const scanning = this.stage === "scan";
    const ease = 1 - Math.exp(-dt * 5);
    this.busy.value += ((scanning ? 1 : 0) - this.busy.value) * ease;
    this.dim.value += ((this.stage === "idle" ? 0 : 1) - this.dim.value) * ease;
    this.spin.value = (this.spin.value + dt * (0.9 + this.busy.value * 7)) % (Math.PI * 2);
    this.goalGlow.forEach((c, i) => this.glow.value.setComponent(i, THREE.MathUtils.lerp(this.glow.value.getComponent(i), c, ease)));
    // From the nose to the tail
    const k = Math.min(1, this.time / TIME);
    this.shown.value = scanning ? k : 1;
    this.sheet.visible = this.busy.value > 0.01;
    this.sheet.position.z = (1 - 2 * k) * REACH * this.nose;
    shared.uScan.value.set(SCANNER.z + this.sheet.position.z, scanning ? Math.min(1, this.time * 4, (TIME - this.time) * 4) : 0);
    return news;
  }

  private leave() {
    this.stage = "idle";
    this.goalGlow = GLOWS.idle;
    this.invite();
  }
}
