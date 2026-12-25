// Looks through the car: skin, engine, luggage, and whoever is driving. The picture keeps three
// amounts apart, as the scanners at airports do: red = metal and bone, green = soft things, blue = damage.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { CarModel } from "./carModel";
import { Kit, type Finish } from "./carPaint";
import { at, blob, box, cyl, rod } from "./geo";

/** Size of the picture in metres */
const VIEW = { width: 6, height: 3 };
/** Middle of the car, in its own space */
const MIDDLE = { y: 0.62, z: -0.08 };
/** He sits on the right, as everybody does at home */
const SEAT = -0.32;
const MUGS = 10;

function machine() {
  const k = new Kit();
  const add = (g: THREE.BufferGeometry, finish: Finish, m?: THREE.Matrix4) => k.add(g, "#fff", finish, m);
  // Engine: block, four pistons on a crankshaft, fan, radiator, battery
  add(new RoundedBoxGeometry(0.4, 0.26, 0.6, 2, 0.03), "steel", at(0, 0.16, 0.96));
  add(rod([0, 0.13, 0.62], [0, 0.13, 1.32], 0.035, 10), "steel");
  for (let i = 0; i < 4; i++) {
    const z = 0.75 + i * 0.14;
    const up = i % 3 ? 0.05 : -0.03;
    add(cyl(0.055, 0.055, 0.09, 14), "steel", at(0, 0.42 + up, z));
    add(rod([0, 0.13, z], [0, 0.4 + up, z], 0.016), "steel");
  }
  add(new RoundedBoxGeometry(0.22, 0.05, 0.58, 2, 0.02), "steel", at(0, 0.55, 0.96));
  for (let i = 0; i < 5; i++) add(box(0.05, 0.17, 0.012), "plastic", at(0, 0.09, 0).premultiply(at(0, 0.3, 1.34, 0, 1, 0, (i / 5) * Math.PI * 2)));
  add(box(0.74, 0.36, 0.035), "steel", at(0, 0.32, 1.39));
  add(box(0.18, 0.2, 0.26), "steel", at(0.42, 0.36, 0.78));
  // Gearbox, shafts to both axles, exhaust with its silencer
  add(cyl(0.09, 0.15, 0.42, 14), "steel", at(0, 0.1, 0.42, 0, 1, -Math.PI / 2));
  add(new RoundedBoxGeometry(0.28, 0.2, 0.2, 2, 0.04), "steel", at(0.06, 0.06, 0.12));
  add(rod([0.12, 0.04, 0.05], [0.12, -0.22, -1.0], 0.03, 8), "steel");
  add(rod([0.12, 0.04, 0.2], [0.12, -0.2, 1.0], 0.026, 8), "steel");
  add(rod([-0.24, 0.02, 0.7], [-0.4, -0.04, -0.6], 0.028, 8), "steel");
  add(cyl(0.085, 0.085, 0.42, 14), "steel", at(-0.41, -0.05, -0.85, 0, 1, Math.PI / 2));
  // Coil springs
  for (const z of [1.05, -1.05]) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.09, 0.012, 6, 16), "steel", at(s * 0.45, -0.17 + i * 0.05, z, 0, 1, Math.PI / 2 + 0.14));
  // Steering
  add(new THREE.TorusGeometry(0.16, 0.017, 8, 26), "steel", at(SEAT, 0.76, 0.16, 0, 1, -0.5));
  add(rod([SEAT, 0.76, 0.16], [SEAT + 0.05, 0.4, 0.8], 0.018), "steel");
  // Seats
  for (const s of [-1, 1]) {
    add(new RoundedBoxGeometry(0.42, 0.13, 0.46, 3, 0.05), "cloth", at(s * 0.32, 0.29, -0.2));
    add(new RoundedBoxGeometry(0.42, 0.56, 0.12, 3, 0.05), "cloth", at(s * 0.32, 0.62, -0.5, 0, 1, -0.16));
    add(new RoundedBoxGeometry(0.22, 0.14, 0.09, 3, 0.04), "cloth", at(s * 0.32, 0.99, -0.56, 0, 1, -0.16));
  }
  return k.build();
}

/** The engineer at the wheel */
function bones() {
  const k = new Kit();
  const bone = (a: [number, number, number], b: [number, number, number], r = 0.017) => {
    k.add(rod(a, b, r, 8), "#fff", "satin");
    for (const end of [a, b]) k.add(blob(r * 1.65, 2), "#fff", "satin", at(...end));
  };
  const x = SEAT;
  k.add(blob(0.105, 3), "#fff", "satin", at(x, 1.075, -0.27, 0, [0.86, 1, 1.05]));
  k.add(new RoundedBoxGeometry(0.1, 0.05, 0.1, 2, 0.02), "#fff", "satin", at(x, 0.985, -0.21));
  // Spine, ribs, hips
  for (let i = 0; i < 11; i++) k.add(cyl(0.024, 0.024, 0.034, 10), "#fff", "satin", at(x, 0.42 + i * 0.05, -0.4 + Math.sin(i * 0.32) * 0.045, 0, 1, 0.1));
  for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(1, 0.075, 6, 26), "#fff", "satin", at(x, 0.62 + i * 0.047, -0.31, 0, [0.125 - Math.abs(i - 2) * 0.008, 0.1 - Math.abs(i - 2) * 0.006, 0.12], Math.PI / 2 - 0.25));
  k.add(new THREE.TorusGeometry(0.085, 0.026, 8, 20), "#fff", "satin", at(x, 0.42, -0.36, 0, 1, 1.0));
  bone([x - 0.17, 0.89, -0.34], [x + 0.17, 0.89, -0.34], 0.012);
  for (const s of [-1, 1]) {
    bone([x + s * 0.17, 0.89, -0.34], [x + s * 0.2, 0.66, -0.17]);
    bone([x + s * 0.2, 0.66, -0.17], [x + s * 0.13, 0.8, 0.1], 0.014);
    bone([x + s * 0.09, 0.42, -0.33], [x + s * 0.1, 0.5, 0.08], 0.022);
    bone([x + s * 0.1, 0.5, 0.08], [x + s * 0.1, 0.17, 0.32], 0.018);
    k.add(new RoundedBoxGeometry(0.06, 0.045, 0.2, 2, 0.02), "#fff", "satin", at(x + s * 0.1, 0.12, 0.38, 0, 1, -0.35));
  }
  return k.build();
}

/** In the suitcase: a laptop, clothes, and the rubber duck that hears about every bug first */
function luggage() {
  const k = new Kit();
  k.add(box(0.36, 0.018, 0.26), "#fff", "steel", at(0.2, 1.47, -0.6, 0.12));
  k.add(box(0.36, 0.012, 0.26), "#fff", "steel", at(0.2, 1.495, -0.6, 0.12));
  k.add(new RoundedBoxGeometry(0.4, 0.07, 0.14, 2, 0.03), "#fff", "cloth", at(0.2, 1.56, -0.72, 0.12));
  k.add(blob(0.07, 3), "#fff", "cloth", at(0.2, 1.565, -0.53, 0, [0.85, 0.72, 1.15]));
  k.add(blob(0.045, 3), "#fff", "cloth", at(0.2, 1.63, -0.485));
  k.add(new THREE.ConeGeometry(0.02, 0.045, 8), "#fff", "cloth", at(0.2, 1.625, -0.43, 0, 1, Math.PI / 2));
  k.add(new THREE.ConeGeometry(0.03, 0.06, 8), "#fff", "cloth", at(0.2, 1.6, -0.61, 0, 1, -0.9));
  return k.build();
}

/** Every coffee found on the island travels in the boot */
function mugs() {
  const k = new Kit();
  for (let i = 0; i < MUGS; i++) {
    const [x, y, z] = [0.28 - (i % 2) * 0.24, 0.2 + Math.floor(i / 6) * 0.17, -0.8 - Math.floor((i % 6) / 2) * 0.22];
    k.add(cyl(0.055, 0.05, 0.12, 16), "#fff", "cloth", at(x, y, z));
    k.add(new THREE.TorusGeometry(0.035, 0.01, 6, 14), "#fff", "cloth", at(x, y, z - 0.07, Math.PI / 2));
  }
  return k.build();
}

const material = (rays: string) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: `attribute vec3 finish; attribute float wear; varying vec3 vN, vFinish; varying float vWear;
    void main() { vN = normalMatrix * normal; vFinish = finish; vWear = wear; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec3 vN, vFinish; varying float vWear;
    void main() {
      float facing = abs(normalize(vN).z), metal = step(.5, vFinish.y), soft = step(vFinish.z, .2) * (1. - metal), glass = step(vFinish.x, .1) * (1. - metal);
      ${rays}
    }`,
});

/** A sheet of metal: the flatter the rays graze it, the more of it they have to cross */
const SKIN = `float way = min(1. / max(facing, .04), 11.) * mix(mix(.019, .03, metal), .006, glass);
      float hurt = smoothstep(.12, .7, vWear);
      gl_FragColor = vec4(way * (1. - soft) * (1. - hurt * .8), way * soft * 1.5, way * hurt * 3.2, 1.);`;
/** Something solid is thickest in the middle */
const SOLID = `float way = .06 + .5 * facing;
      gl_FragColor = vec4(way * (1. - soft) * mix(1.25, .5, metal), way * soft * .62, 0., 1.);`;
/** Should be here, and is not */
const GONE = "gl_FragColor = vec4(0., 0., min(1. / max(facing, .05), 9.) * .09, 1.);";

export class XRay {
  readonly target = new THREE.WebGLRenderTarget(1280, 640, { type: THREE.HalfFloatType, samples: 4 });
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-VIEW.width / 2, VIEW.width / 2, VIEW.height / 2, -VIEW.height / 2, 0.1, 20);
  private copies: { from: THREE.Object3D; to: THREE.Mesh; there: () => boolean }[] = [];
  private skin = material(SKIN);
  private solid = material(SOLID);
  private gone = material(GONE);
  private mugs: THREE.BufferGeometry;

  constructor(private renderer: THREE.WebGLRenderer, private car: CarModel) {
    this.camera.matrixWorldAutoUpdate = false;
    this.scene.matrixWorldAutoUpdate = false;
    // The skin shares its geometry with the real car, dents and all
    car.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.geometry.attributes.finish) return;
      const part = car.parts.find((p) => p.mesh === o);
      this.copy(o.geometry, o, () => !part || part.on);
    });
    for (const lamp of car.lamps) this.copy(lamp.mesh.geometry, lamp.mesh, () => !lamp.broken);
    this.mugs = mugs();
    for (const inside of [machine(), bones(), this.mugs]) this.copy(inside, car.group, null);
    const suitcase = car.parts.find((p) => p.name === "suitcase")!;
    this.copy(luggage().translate(-suitcase.home.x, -suitcase.home.y, -suitcase.home.z), suitcase.mesh, () => suitcase.on, this.solid);
  }

  private copy(geometry: THREE.BufferGeometry, from: THREE.Object3D, there: (() => boolean) | null, look = there ? this.skin : this.solid) {
    const to = new THREE.Mesh(geometry, look);
    to.matrixAutoUpdate = to.matrixWorldAutoUpdate = to.frustumCulled = false;
    this.scene.add(to);
    this.copies.push({ from, to, there: there ?? (() => true) });
  }

  /** found: how many coffees are on board; turn: how far to look around the car, in radians */
  render(found: number, turn: number) {
    const { renderer, camera, car } = this;
    for (const { from, to, there } of this.copies) {
      to.matrixWorld.copy(from.matrixWorld);
      if (to.material === this.solid) to.visible = there();
      else to.material = there() ? this.skin : this.gone;
    }
    this.mugs.setDrawRange(0, (this.mugs.attributes.position.count / MUGS) * Math.min(MUGS, found));
    camera.matrixWorld.multiplyMatrices(car.group.matrixWorld, at(0, MIDDLE.y, MIDDLE.z, turn - Math.PI / 2, 1, -0.1)).multiply(at(0, 0, 9));
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const { autoClear } = renderer;
    renderer.autoClear = true;
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }
}
