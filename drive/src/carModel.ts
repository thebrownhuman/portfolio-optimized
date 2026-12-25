// The off-roader, built from code. Local space matches the physics body: +z is forward,
// +x is left, and the ground is RIDE_HEIGHT below the origin.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CarPaint, Kit } from "./carPaint";
import { Batch, arch, at, blob, box, cyl, loft, rod } from "./geo";
import { C } from "./palette";
import { shared } from "./shaders";
import { SheetMetal } from "./sheetMetal";
import { canvasTexture, panel, write } from "./text";
import { WHEELS, WHEEL_RADIUS as R, WHEEL_WIDTH, type Vehicle } from "./vehicle";

const AXLE_Y = -0.23;

const PLASTIC = "#15121a";
const TYRE = "#19161c";
const STEEL = "#b9b4ae";

function wheelGeometry() {
  const k = new Kit();
  const side = Math.PI / 2;
  const half = WHEEL_WIDTH / 2;
  // Tyre with rounded shoulders, open in the middle for the rim
  const tyre = new THREE.LatheGeometry([[0.62, -0.92], [0.8, -1], [0.93, -0.86], [0.965, -0.6], [0.965, 0.6], [0.93, 0.86], [0.8, 1], [0.62, 0.92]].map(([r, y]) => new THREE.Vector2(r * R, y * half)), 28);
  k.add(tyre, TYRE, "rubber", at(0, 0, 0, 0, 1, 0, side));
  // Tread blocks in staggered rows, with shoulder lugs
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const s of [-1, 1]) {
      const t = a + (s > 0 ? Math.PI / 18 : 0);
      k.add(box(WHEEL_WIDTH * 0.4, 0.05, 0.095), "#221e25", "rubber", at(s * WHEEL_WIDTH * 0.22, Math.cos(t) * R * 0.975, Math.sin(t) * R * 0.975, 0, 1, t));
      k.add(box(0.05, 0.11, 0.075), "#221e25", "rubber", at(s * half * 0.97, Math.cos(t) * R * 0.88, Math.sin(t) * R * 0.88, 0, 1, t));
    }
  }
  for (const s of [-1, 1]) {
    // Deep steel rim with a rolled lip, five windows and nuts
    k.add(new THREE.TorusGeometry(R * 0.62, 0.022, 8, 28), C.cream, "satin", at(s * half * 0.9, 0, 0, side));
    k.add(cyl(R * 0.61, R * 0.61, 0.02, 28), "#0c0a0e", "plastic", at(s * half * 0.35, 0, 0, 0, 1, 0, side));
    k.add(cyl(R * 0.34, R * 0.36, 0.05, 20), C.cream, "satin", at(s * half * 0.78, 0, 0, 0, 1, 0, side));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.add(box(0.05, R * 0.34, 0.105), C.cream, "satin", at(s * half * 0.76, Math.cos(a) * R * 0.47, Math.sin(a) * R * 0.47, 0, 1, a));
      k.add(cyl(0.017, 0.017, 0.03, 6), STEEL, "chrome", at(s * half * 0.93, Math.cos(a + 0.5) * R * 0.24, Math.sin(a + 0.5) * R * 0.24, 0, 1, 0, side));
    }
    k.add(cyl(R * 0.14, R * 0.17, 0.07, 14), C.coral, "satin", at(s * half * 0.95, 0, 0, 0, 1, 0, side));
  }
  return k.build();
}

/** Everything welded to the car: bends in a crash, never comes off */
function shellGeometry() {
  const k = new Kit();
  // Tub
  k.add(loft([
    { z: -1.5, w: 1.34, bottom: 0.06, top: 0.62 },
    { z: -1.42, w: 1.42, bottom: 0.0, top: 0.66 },
    { z: 0.5, w: 1.42, bottom: 0.0, top: 0.66 },
    { z: 1.36, w: 1.3, bottom: 0.02, top: 0.6 },
    { z: 1.44, w: 1.22, bottom: 0.08, top: 0.55 },
  ], 4), C.yellow, "paint", undefined, 0.5);
  // Glasshouse, then roof
  k.add(loft([
    { z: -1.4, w: 1.34, bottom: 0.62, top: 1.2, topW: 1.2 },
    { z: -1.3, w: 1.34, bottom: 0.62, top: 1.22, topW: 1.2 },
    { z: 0.28, w: 1.34, bottom: 0.62, top: 1.22, topW: 1.2 },
    { z: 0.56, w: 1.3, bottom: 0.62, top: 0.68, topW: 1.3 },
  ], 2), "#1d2d36", "glass", undefined, 0.4);
  k.add(loft([{ z: -1.44, w: 1.26, bottom: 1.2, top: 1.3, r: 0.05 }, { z: 0.3, w: 1.26, bottom: 1.2, top: 1.3, r: 0.05 }]), C.cream, "satin");
  for (let i = -2; i <= 2; i++) k.add(box(0.05, 0.016, 1.55), C.cream, "satin", at(i * 0.21, 1.305, -0.58));
  k.add(box(1.2, 0.05, 0.05), C.yellow, "paint", at(0, 0.67, 0.56));
  for (const s of [-1, 1]) {
    // Gutter, pillars, window frames
    k.add(rod([s * 0.63, 1.215, -1.42], [s * 0.63, 1.215, 0.28], 0.018), PLASTIC, "plastic");
    k.add(rod([s * 0.65, 0.64, 0.55], [s * 0.585, 1.22, 0.28], 0.045, 8), C.yellow, "paint");
    k.add(box(0.05, 0.6, 0.1), C.yellow, "paint", at(s * 0.635, 0.92, -0.42, 0, 1, 0, s * 0.11));
    k.add(box(0.05, 0.6, 0.16), C.yellow, "paint", at(s * 0.635, 0.92, -1.32, 0, 1, 0, s * 0.11));
    k.add(box(0.03, 0.03, 0.72), PLASTIC, "plastic", at(s * 0.672, 0.665, -0.05));
    // Door: shut lines, hinges, handle
    for (const z of [-0.42, 0.4]) k.add(box(0.012, 0.5, 0.018), "#0b0910", "plastic", at(s * 0.7085, 0.36, z));
    k.add(box(0.012, 0.018, 0.82), "#0b0910", "plastic", at(s * 0.7085, 0.115, -0.01));
    for (const y of [0.24, 0.5]) k.add(box(0.03, 0.05, 0.08), C.yellow, "paint", at(s * 0.715, y, 0.42));
    k.add(box(0.03, 0.035, 0.14), PLASTIC, "plastic", at(s * 0.725, 0.5, -0.26));
    // Side vent, indicator, marker lamp, stripe in two tones
    for (let i = 0; i < 3; i++) k.add(box(0.012, 0.02, 0.12), PLASTIC, "plastic", at(s * 0.692, 0.44 - i * 0.045, 0.74));
    k.add(box(0.03, 0.05, 0.08), "#ff8a1f", "glass", at(s * 0.665, 0.5, 1.22));
    k.add(box(0.008, 0.05, 1.25), C.coral, "trim", at(s * 0.7115, 0.2, -0.05));
    // Side steps
    k.add(rod([s * 0.78, -0.08, -0.5], [s * 0.78, -0.08, 0.5], 0.045, 8), PLASTIC, "plastic");
    for (const z of [-0.4, 0.4]) k.add(rod([s * 0.6, 0.04, z], [s * 0.78, -0.08, z], 0.03), PLASTIC, "plastic");
    // Headlamp ring, bonnet latch, wiper
    k.add(new THREE.TorusGeometry(0.14, 0.022, 8, 22), STEEL, "chrome", at(s * 0.4, 0.36, 1.475));
    k.add(rod([s * 0.12, 0.7, 0.55], [s * 0.42, 0.86, 0.49], 0.01, 5), "#0b0910", "plastic");
    // Rear corner lamps housing, door hinge
    k.add(box(0.15, 0.25, 0.03), PLASTIC, "plastic", at(s * 0.58, 0.42, -1.49));
  }
  // Back door
  for (const x of [-0.36, 0.5]) k.add(box(0.016, 0.5, 0.012), "#0b0910", "plastic", at(x, 0.34, -1.503));
  k.add(box(0.12, 0.03, 0.03), PLASTIC, "plastic", at(-0.25, 0.42, -1.52));
  // Wheel arches and dark wells
  for (const [x, z] of WHEELS) {
    k.add(arch(0.55, 0.65, 0.34), PLASTIC, "plastic", at(Math.sign(x) * 0.74, AXLE_Y + 0.09, z));
    k.add(cyl(0.54, 0.54, 0.2, 18), "#08070a", "rubber", at(Math.sign(x) * 0.62, AXLE_Y + 0.07, z, 0, 1, 0, Math.PI / 2));
    k.add(box(0.3, 0.26, 0.02), PLASTIC, "rubber", at(Math.sign(x) * 0.74, AXLE_Y - 0.02, z - 0.64));
  }
  // Grille
  k.add(box(1.08, 0.34, 0.05), PLASTIC, "plastic", at(0, 0.34, 1.45));
  for (let i = -2; i <= 2; i++) k.add(box(0.045, 0.24, 0.03), STEEL, "chrome", at(i * 0.09, 0.34, 1.476));
  // Under the car: axles, springs, driveshaft, fuel tank
  for (const z of [1.05, -1.05]) {
    k.add(rod([-0.7, AXLE_Y, z], [0.7, AXLE_Y, z], 0.05, 8), "#2b272c", "steel");
    k.add(blob(0.13, 2), "#2b272c", "steel", at(0.12, AXLE_Y, z));
    for (const s of [-1, 1]) k.add(cyl(0.07, 0.07, 0.3, 10), C.coral, "satin", at(s * 0.45, AXLE_Y + 0.2, z));
  }
  k.add(rod([0.12, AXLE_Y, -1.05], [0.12, AXLE_Y + 0.08, 1.05], 0.03), "#2b272c", "steel");
  k.add(box(0.7, 0.18, 0.5), "#1a171c", "plastic", at(-0.1, -0.08, -0.45));
  // Roof rack
  for (const s of [-1, 1]) {
    k.add(rod([s * 0.56, 1.42, -1.35], [s * 0.56, 1.42, 0.2], 0.024, 8), PLASTIC, "plastic");
    for (const z of [-1.3, -0.55, 0.15]) k.add(rod([s * 0.56, 1.28, z], [s * 0.56, 1.42, z], 0.02), PLASTIC, "plastic");
  }
  for (const z of [-1.35, -0.96, -0.57, -0.18, 0.2]) k.add(rod([-0.56, 1.4, z], [0.56, 1.4, z], 0.02), PLASTIC, "plastic");
  // Exhaust
  k.add(cyl(0.04, 0.04, 0.24, 12), STEEL, "chrome", at(-0.42, -0.06, -1.7, 0, 1, Math.PI / 2));
  return k.build(0.17);
}

/** The whole car in one piece, for the ghost */
export function silhouette() {
  const b = new Batch();
  b.add(shellGeometry(), "#fff").add(bonnetGeometry(), "#fff", at(HINGE.x, HINGE.y, HINGE.z));
  for (const [x, z] of WHEELS) b.add(wheelGeometry(), "#fff", at(x, AXLE_Y, z));
  return b.merged()[0];
}

/** Pivot at the windscreen, so it can fly up */
const HINGE = new THREE.Vector3(0, 0.66, 0.56);
function bonnetGeometry() {
  const k = new Kit();
  const m = at(-HINGE.x, -HINGE.y, -HINGE.z);
  k.add(loft([{ z: 0.56, w: 1.2, bottom: 0.64, top: 0.675, r: 0.016 }, { z: 1.33, w: 1.12, bottom: 0.585, top: 0.62, r: 0.016 }]), C.yellow, "paint", m);
  k.add(loft([{ z: 0.62, w: 0.8, bottom: 0.62, top: 0.715, r: 0.045 }, { z: 1.24, w: 0.66, bottom: 0.56, top: 0.665, r: 0.045 }], 4), C.yellowDark, "paint", m);
  for (const s of [-1, 1]) k.add(box(0.03, 0.03, 0.1), PLASTIC, "plastic", at(s * 0.53, 0.625, 1.26).premultiply(m));
  return k.build(0.17);
}

interface PartPlan { name: string; mass: number; build: (k: Kit) => void }

/** Things bolted or strapped on: these can fly off */
const PARTS: PartPlan[] = [
  { name: "roll", mass: 5, build: (k) => {
    k.add(cyl(0.15, 0.15, 0.95, 18), C.teal, "cloth", at(0, 1.57, -1.1, 0, 1, 0, Math.PI / 2));
    for (const x of [-0.28, 0.28]) k.add(cyl(0.157, 0.157, 0.05, 18), C.cream, "cloth", at(x, 1.57, -1.1, 0, 1, 0, Math.PI / 2));
  } },
  { name: "case", mass: 14, build: (k) => {
    k.add(box(0.5, 0.26, 0.42), C.wood, "satin", at(0.2, 1.55, -0.6, 0.12));
    k.add(box(0.52, 0.05, 0.44), C.woodLight, "satin", at(0.2, 1.68, -0.6, 0.12));
    for (const x of [0.06, 0.34]) k.add(box(0.04, 0.31, 0.445), "#4a2c1d", "cloth", at(x, 1.56, -0.6 - (x - 0.2) * 0.12, 0.12));
    k.add(box(0.1, 0.05, 0.03), STEEL, "chrome", at(0.226, 1.62, -0.378, 0.12));
  } },
  { name: "can", mass: 9, build: (k) => {
    k.add(new RoundedBoxGeometry(0.2, 0.3, 0.34, 3, 0.035), C.coral, "satin", at(-0.3, 1.56, -0.62));
    k.add(cyl(0.03, 0.03, 0.05, 10), PLASTIC, "plastic", at(-0.3, 1.73, -0.52));
    for (const s of [-1, 1]) k.add(box(0.012, 0.03, 0.3), "#b83e24", "satin", at(-0.3 + s * 0.1, 1.56, -0.62, 0, 1, s * 0.7));
  } },
  { name: "bull bar", mass: 40, build: (k) => {
    k.add(new RoundedBoxGeometry(1.5, 0.17, 0.2, 2, 0.04), PLASTIC, "plastic", at(0, 0, 1.6));
    k.add(rod([-0.34, 0.05, 1.68], [-0.27, 0.5, 1.66], 0.035, 10), PLASTIC, "satin");
    k.add(rod([0.34, 0.05, 1.68], [0.27, 0.5, 1.66], 0.035, 10), PLASTIC, "satin");
    k.add(rod([-0.27, 0.5, 1.66], [0.27, 0.5, 1.66], 0.035, 10), PLASTIC, "satin");
    k.add(rod([-0.31, 0.27, 1.67], [0.31, 0.27, 1.67], 0.022, 8), PLASTIC, "satin");
    k.add(cyl(0.07, 0.07, 0.3, 14), STEEL, "steel", at(0, 0.02, 1.71, 0, 1, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.045, 0.016, 7, 14), C.coral, "satin", at(s * 0.52, -0.02, 1.73, Math.PI / 2));
      k.add(cyl(0.055, 0.055, 0.04, 14), "#f6e7b8", "glass", at(s * 0.62, 0.02, 1.71, 0, 1, Math.PI / 2));
    }
  } },
  { name: "back bumper", mass: 26, build: (k) => {
    k.add(new RoundedBoxGeometry(1.4, 0.17, 0.18, 2, 0.04), PLASTIC, "plastic", at(0, 0.02, -1.58));
    k.add(rod([0, -0.02, -1.66], [0, -0.02, -1.8], 0.03), STEEL, "steel");
    k.add(blob(0.05, 2), STEEL, "chrome", at(0, 0.03, -1.81));
  } },
  { name: "snorkel", mass: 5, build: (k) => {
    k.add(rod([-0.69, 0.55, 0.62], [-0.67, 1.38, 0.32], 0.04, 10), PLASTIC, "plastic");
    k.add(new RoundedBoxGeometry(0.11, 0.14, 0.13, 2, 0.02), PLASTIC, "plastic", at(-0.67, 1.42, 0.35));
  } },
  ...[-1, 1].map((s): PartPlan => ({ name: s > 0 ? "left mirror" : "right mirror", mass: 2, build: (k) => {
    k.add(rod([s * 0.66, 0.72, 0.42], [s * 0.86, 0.78, 0.42], 0.018), PLASTIC, "plastic");
    k.add(new RoundedBoxGeometry(0.15, 0.18, 0.06, 2, 0.02), PLASTIC, "plastic", at(s * 0.88, 0.82, 0.42));
    k.add(box(0.12, 0.14, 0.01), "#dfe8ee", "chrome", at(s * 0.88, 0.82, 0.386));
  } })),
];

export interface LoosePart { mesh: THREE.Mesh; home: THREE.Vector3; half: THREE.Vector3; mass: number; on: boolean }

/** A lamp that can break. Bright ones glow through the bloom */
interface Lamp { mesh: THREE.Mesh; at: THREE.Vector3; broken: boolean; tail: boolean }

export class CarModel {
  readonly group = new THREE.Group();
  readonly parts: LoosePart[] = [];
  readonly paint = new CarPaint();
  /** 0 = new, 1 = wreck */
  damage = 0;
  private panels: { metal: SheetMetal; mesh: THREE.Mesh; offset: THREE.Vector3 }[] = [];
  private bonnet: THREE.Mesh;
  private flap = { angle: 0, speed: 0, loose: 0 };
  private lamps: Lamp[] = [];
  private wheels: THREE.Group[] = [];
  private antenna = new THREE.Group();
  private brakeLight = new THREE.MeshBasicMaterial();
  private lampMaterial = new THREE.MeshBasicMaterial();
  private deadLamp = new THREE.MeshStandardMaterial({ color: "#2a2628", roughness: 0.3 });
  private beam: THREE.Mesh;
  private spot = new THREE.SpotLight("#ffe2ad", 0, 46, 0.52, 0.6, 1.1);
  private night = 0;
  private sway = new THREE.Vector2();
  private swayV = new THREE.Vector2();
  private lastV = new THREE.Vector3();
  private spin = 0;

  constructor() {
    const paint = this.paint.material;
    const solid = (g: THREE.BufferGeometry) => {
      const mesh = new THREE.Mesh(g, paint);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    const bends = (mesh: THREE.Mesh, offset = new THREE.Vector3()) => {
      const { position, normal } = mesh.geometry.attributes;
      this.panels.push({ metal: new SheetMetal(position.array as Float32Array, normal.array as Float32Array), mesh, offset });
      return mesh;
    };
    this.bonnet = bends(solid(bonnetGeometry()), HINGE);
    this.bonnet.position.copy(HINGE);
    this.group.add(bends(solid(shellGeometry())), this.bonnet);

    // Strapped-on parts turn around their own middle once they are off
    const loose = (g: THREE.BufferGeometry, mass: number) => {
      g.computeBoundingBox();
      const home = g.boundingBox!.getCenter(new THREE.Vector3());
      const half = g.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      const mesh = solid(g.translate(-home.x, -home.y, -home.z));
      mesh.position.copy(home);
      this.group.add(mesh);
      const part = { mesh, home, half, mass, on: true };
      this.parts.push(part);
      return part;
    };
    for (const { mass, build } of PARTS) {
      const k = new Kit();
      build(k);
      loose(k.build(), mass);
    }

    // Lights
    const lamp = (g: THREE.BufferGeometry, x: number, y: number, z: number, tail: boolean) => {
      const mesh = new THREE.Mesh(g, tail ? this.brakeLight : this.lampMaterial);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.lamps.push({ mesh, at: mesh.position, broken: false, tail });
    };
    const big = cyl(0.125, 0.125, 0.05, 20).rotateX(Math.PI / 2);
    const tail = new RoundedBoxGeometry(0.11, 0.2, 0.04, 2, 0.015);
    for (const s of [-1, 1]) {
      lamp(big, s * 0.4, 0.36, 1.48, false);
      lamp(tail, s * 0.58, 0.42, -1.505, true);
    }
    // Light bar on the roof
    const bar = new Kit();
    bar.add(new RoundedBoxGeometry(1.0, 0.13, 0.08, 2, 0.02), PLASTIC, "plastic", at(0, 1.42, 0.27));
    this.group.add(solid(bar.build()));
    const row = new Batch();
    for (let i = 0; i < 4; i++) row.add(cyl(0.05, 0.05, 0.03, 14), "#ffffff", at((i - 1.5) * 0.23, 0, 0, 0, 1, Math.PI / 2));
    lamp(row.merged()[0].deleteAttribute("color"), 0, 1.42, 0.315, false);

    const plate = panel(0.46, 0.15, canvasTexture(256, 84, (ctx, w, h) => {
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      write(ctx, "SM 4X4", w / 2, h / 2, 58, C.ink, w * 0.86);
    }));
    const rear = plate.clone();
    rear.position.set(-0.32, 0.18, -1.52);
    rear.rotation.y = Math.PI;
    this.group.add(rear);
    // The front plate leaves with the bull bar
    const bull = this.parts[PARTS.findIndex((p) => p.name === "bull bar")];
    plate.position.set(0, -0.045, 1.735).sub(bull.home);
    plate.scale.setScalar(0.85);
    bull.mesh.add(plate);

    // Wheels, plus the spare on the back door
    const wheel = wheelGeometry();
    for (const [x, z] of WHEELS) {
      const pivot = new THREE.Group();
      pivot.add(solid(wheel));
      pivot.position.set(x, AXLE_Y, z);
      this.wheels.push(pivot);
      this.group.add(pivot);
    }
    loose(wheel.clone().scale(0.9, 0.9, 0.9).rotateY(Math.PI / 2).translate(0.14, 0.62, -1.69), 24);

    // Whip antenna with a pennant: bends with acceleration
    const mast = new Kit();
    mast.add(rod([0, 0, 0], [0, 1.25, 0], 0.012, 5), PLASTIC, "plastic");
    const flag = new THREE.BufferGeometry();
    flag.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.24, 0, 0, 0.98, 0, 0, 1.11, -0.42, 0, 1.24, 0, 0, 1.11, -0.42, 0, 0.98, 0], 3));
    flag.computeVertexNormals();
    mast.add(flag, C.coral, "cloth").add(blob(0.03, 1), C.cream, "satin", at(0, 1.26, 0));
    this.antenna.add(solid(mast.build()));
    this.antenna.position.set(0.6, 0.66, -1.42);
    this.group.add(this.antenna);

    // Headlights at night: one real light, plus a fake glow on the ground
    this.spot.position.set(0, 0.5, 1.4);
    this.spot.target.position.set(0, -1.6, 12);
    this.group.add(this.spot, this.spot.target);
    const glow = canvasTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h, 4, w / 2, h, h);
      g.addColorStop(0, "rgba(255,226,173,.9)");
      g.addColorStop(1, "rgba(255,226,173,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, h);
      ctx.lineTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.64, h);
      ctx.fill();
    });
    this.beam = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 9).rotateX(-Math.PI / 2).rotateY(Math.PI),
      new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.beam.position.set(0, -0.58, 6.1);
    this.beam.visible = false;
    this.group.add(this.beam);
  }

  setNight(n: number) {
    this.night = n;
    const working = this.lamps.filter((l) => !l.tail && !l.broken && l.at.y < 1).length / 2;
    // White ground throws most of it back
    this.spot.intensity = n * 260 * working * (1 - 0.6 * shared.uCover.value);
    (this.beam.material as THREE.MeshBasicMaterial).opacity = n * 0.22 * working;
    this.beam.visible = n > 0.01 && working > 0;
    this.lampMaterial.color.set("#fff1cf").multiplyScalar(0.85 + n * 7);
  }

  /** Bend the car around a hit. Point and push are in the car's own space, strength 0 to 1. Returns the lamps that broke */
  crash(point: THREE.Vector3, push: THREE.Vector3, strength: number) {
    this.damage = Math.min(1, this.damage + strength * 0.45);
    for (const { metal, mesh, offset } of this.panels) {
      metal.dent([point.x - offset.x, point.y - offset.y, point.z - offset.z], [push.x, push.y * 0.4, push.z], 0.05 + strength * 0.2, 0.42 + strength * 0.5);
      const { position, normal, wear } = mesh.geometry.attributes;
      (wear.array as Float32Array).set(metal.wear);
      position.needsUpdate = normal.needsUpdate = wear.needsUpdate = true;
    }
    // Hit in the face hard enough: the bonnet springs open
    if (point.z > 0.7 && strength > 0.3) {
      this.flap.loose = Math.min(1, this.flap.loose + strength);
      this.flap.speed += 5 * strength;
    }
    return this.lamps.filter((l) => {
      if (l.broken || strength < 0.22 || l.at.distanceTo(point) > 0.35 + strength * 0.6) return false;
      l.broken = true;
      l.mesh.material = this.deadLamp;
      return true;
    }).map((l) => l.at);
  }

  /** Strapped-on parts that this hit shakes off */
  shaken(point: THREE.Vector3, strength: number) {
    return this.parts.filter((p) => p.on && strength > 0.38 && (p.home.distanceTo(point) < 0.5 + strength * 0.75 || (p.home.y > 1.4 && Math.random() < strength - 0.45)));
  }

  repair() {
    if (this.damage === 0 && this.parts.every((p) => p.on)) return false;
    this.damage = 0;
    for (const { metal, mesh } of this.panels) {
      metal.repair();
      const { position, normal, wear } = mesh.geometry.attributes;
      (wear.array as Float32Array).fill(0);
      position.needsUpdate = normal.needsUpdate = wear.needsUpdate = true;
    }
    this.flap = { angle: 0, speed: 0, loose: 0 };
    for (const p of this.parts) p.on = p.mesh.visible = true;
    for (const l of this.lamps) {
      l.broken = false;
      l.mesh.material = l.tail ? this.brakeLight : this.lampMaterial;
    }
    return true;
  }

  /** Wheels, brake lights, antenna. The group itself is placed by the main loop */
  update(vehicle: Vehicle, braking: boolean, dt: number) {
    this.spin += (vehicle.speed / R) * dt;
    this.wheels.forEach((w, i) => {
      w.position.y += (vehicle.wheelY(i) - w.position.y) * Math.min(1, dt * 25);
      w.rotation.set(0, i < 2 ? vehicle.steering : 0, 0);
      w.children[0].rotation.x = this.spin;
    });
    this.brakeLight.color.set("#ff2412").multiplyScalar(braking ? 6 : 0.35 + this.night * 1.6);

    // Spring driven by the change of velocity, in local space
    const v = vehicle.body.linvel();
    const h = vehicle.heading();
    const ax = (v.x - this.lastV.x) * 0.9 + (v.y - this.lastV.y) * 0.3;
    const az = v.z - this.lastV.z;
    const lift = v.y - this.lastV.y;
    this.lastV.set(v.x, v.y, v.z);
    const forward = ax * Math.sin(h) + az * Math.cos(h);
    const side = ax * Math.cos(h) - az * Math.sin(h);
    this.swayV.x += -forward * 0.9 - this.sway.x * 90 * dt - this.swayV.x * 3.2 * dt;
    this.swayV.y += side * 0.9 - this.sway.y * 90 * dt - this.swayV.y * 3.2 * dt;
    this.sway.addScaledVector(this.swayV, dt).clampScalar(-0.7, 0.7);
    this.antenna.rotation.set(this.sway.x - 0.12, 0, this.sway.y);

    // A loose bonnet flaps in the wind and with every bump
    const f = this.flap;
    if (f.loose) {
      const rest = f.loose * (0.12 + Math.min(0.5, Math.abs(vehicle.speed) * 0.018) * (1 + 0.3 * Math.sin(this.spin * 1.7)));
      f.speed += (rest - f.angle) * 60 * dt - f.speed * 4 * dt - forward * 0.8 + lift * 2;
      f.angle = THREE.MathUtils.clamp(f.angle + f.speed * dt, 0, 1.25);
      if (f.angle === 0 || f.angle === 1.25) f.speed *= -0.3;
    }
    this.bonnet.rotation.x = -f.angle;
  }
}
