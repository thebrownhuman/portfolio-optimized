// The off-roader, built from code. Local space matches the physics body: +z is forward,
// +x is left, and the ground is RIDE_HEIGHT below the origin.
import * as THREE from "three";
import { Batch, arch, at, blob, box, cyl, loft, rod } from "./geo";
import { C } from "./palette";
import { canvasTexture, panel, write } from "./text";
import { WHEELS, WHEEL_RADIUS as R, WHEEL_WIDTH, type Vehicle } from "./vehicle";

const AXLE_Y = -0.23;

function wheelGeometry() {
  const b = new Batch();
  const side = Math.PI / 2;
  b.add(cyl(R * 0.94, R * 0.94, WHEEL_WIDTH, 18), C.black, at(0, 0, 0, 0, 1, 0, side));
  // Tread blocks in two staggered rows
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    for (const s of [-1, 1]) {
      const t = a + (s > 0 ? Math.PI / 14 : 0);
      b.add(box(WHEEL_WIDTH * 0.5, 0.07, 0.1), "#1f1a25", at(s * WHEEL_WIDTH * 0.26, Math.cos(t) * R * 0.96, Math.sin(t) * R * 0.96, 0, 1, t));
    }
  }
  for (const s of [-1, 1]) {
    b.add(cyl(R * 0.56, R * 0.56, 0.02, 14), C.cream, at((s * WHEEL_WIDTH) / 2, 0, 0, 0, 1, 0, side));
    b.add(cyl(R * 0.2, R * 0.24, 0.06, 8), C.coral, at(s * (WHEEL_WIDTH / 2 + 0.02), 0, 0, 0, 1, 0, side));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.add(cyl(0.045, 0.045, 0.03, 6), C.black, at(s * (WHEEL_WIDTH / 2 + 0.01), Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38, 0, 1, 0, side));
    }
  }
  return b.merged()[0];
}

function bodyGeometry() {
  const b = new Batch();
  // Tub and bonnet
  b.add(loft([
    { z: -1.5, w: 1.34, bottom: 0.06, top: 0.62 },
    { z: -1.42, w: 1.42, bottom: 0.0, top: 0.66 },
    { z: 0.5, w: 1.42, bottom: 0.0, top: 0.66 },
    { z: 1.36, w: 1.3, bottom: 0.02, top: 0.6 },
    { z: 1.44, w: 1.22, bottom: 0.08, top: 0.55 },
  ]), C.yellow);
  b.add(loft([{ z: 0.55, w: 0.86, bottom: 0.6, top: 0.72, r: 0.05 }, { z: 1.3, w: 0.74, bottom: 0.54, top: 0.655, r: 0.05 }]), C.yellowDark);
  // Glasshouse, then roof
  b.add(loft([
    { z: -1.4, w: 1.34, bottom: 0.62, top: 1.2, topW: 1.2 },
    { z: -1.3, w: 1.34, bottom: 0.62, top: 1.22, topW: 1.2 },
    { z: 0.28, w: 1.34, bottom: 0.62, top: 1.22, topW: 1.2 },
    { z: 0.56, w: 1.3, bottom: 0.62, top: 0.68, topW: 1.3 },
  ], 2), "#3b5a68");
  b.add(loft([{ z: -1.44, w: 1.26, bottom: 1.2, top: 1.3, r: 0.05 }, { z: 0.3, w: 1.26, bottom: 1.2, top: 1.3, r: 0.05 }]), C.cream);
  // Pillars
  for (const s of [-1, 1]) {
    b.add(rod([s * 0.65, 0.64, 0.55], [s * 0.585, 1.22, 0.28], 0.045), C.yellow);
    b.add(box(0.05, 0.6, 0.1), C.yellow, at(s * 0.635, 0.92, -0.42, 0, 1, 0, s * 0.11));
    b.add(box(0.05, 0.6, 0.16), C.yellow, at(s * 0.635, 0.92, -1.32, 0, 1, 0, s * 0.11));
    // Door line and handle
    b.add(box(0.012, 0.44, 0.03), C.yellowDark, at(s * 0.713, 0.38, -0.42));
    b.add(box(0.03, 0.035, 0.14), C.black, at(s * 0.72, 0.5, -0.22));
    // Mirrors
    b.add(rod([s * 0.66, 0.72, 0.42], [s * 0.86, 0.78, 0.42], 0.02), C.black);
    b.add(box(0.05, 0.17, 0.13), C.black, at(s * 0.88, 0.82, 0.42));
    // Side steps
    b.add(rod([s * 0.78, -0.08, -0.5], [s * 0.78, -0.08, 0.5], 0.045), C.black);
    for (const z of [-0.4, 0.4]) b.add(rod([s * 0.6, 0.04, z], [s * 0.78, -0.08, z], 0.03), C.black);
  }
  // Wheel arches
  for (const [x, z] of WHEELS) {
    b.add(arch(0.55, 0.66, 0.36), C.black, at(Math.sign(x) * 0.74, AXLE_Y + 0.09, z));
    b.add(cyl(0.54, 0.54, 0.2, 14), "#1b1620", at(Math.sign(x) * 0.62, AXLE_Y + 0.07, z, 0, 1, 0, Math.PI / 2));
  }
  // Grille with five slots
  b.add(box(1.06, 0.34, 0.05), C.black, at(0, 0.34, 1.45));
  for (let i = -2; i <= 2; i++) b.add(box(0.06, 0.26, 0.03), C.cream, at(i * 0.1, 0.34, 1.475));
  // Bumpers, bull bar, winch, tow hooks
  b.add(box(1.5, 0.17, 0.2), C.black, at(0, 0.0, 1.6));
  b.add(box(1.4, 0.17, 0.18), C.black, at(0, 0.02, -1.58));
  b.add(rod([-0.34, 0.05, 1.68], [-0.27, 0.5, 1.66], 0.035), C.black);
  b.add(rod([0.34, 0.05, 1.68], [0.27, 0.5, 1.66], 0.035), C.black);
  b.add(rod([-0.27, 0.5, 1.66], [0.27, 0.5, 1.66], 0.035), C.black);
  b.add(cyl(0.07, 0.07, 0.3, 8), C.metal, at(0, 0.02, 1.71, 0, 1, 0, Math.PI / 2));
  for (const s of [-1, 1]) b.add(box(0.06, 0.08, 0.1), C.coral, at(s * 0.52, -0.02, 1.72));
  // Snorkel
  b.add(rod([-0.69, 0.55, 0.62], [-0.67, 1.38, 0.32], 0.04), C.black);
  b.add(box(0.11, 0.14, 0.13), C.black, at(-0.67, 1.42, 0.35));
  // Roof rack with luggage
  for (const s of [-1, 1]) {
    b.add(rod([s * 0.56, 1.42, -1.35], [s * 0.56, 1.42, 0.2], 0.025), C.black);
    for (const z of [-1.3, -0.55, 0.15]) b.add(rod([s * 0.56, 1.28, z], [s * 0.56, 1.42, z], 0.022), C.black);
  }
  for (const z of [-1.35, -0.96, -0.57, -0.18, 0.2]) b.add(rod([-0.56, 1.4, z], [0.56, 1.4, z], 0.022), C.black);
  b.add(cyl(0.15, 0.15, 0.95, 10), C.teal, at(0, 1.57, -1.1, 0, 1, 0, Math.PI / 2));
  for (const x of [-0.28, 0.28]) b.add(cyl(0.157, 0.157, 0.05, 10), C.cream, at(x, 1.57, -1.1, 0, 1, 0, Math.PI / 2));
  b.add(box(0.5, 0.26, 0.42), C.wood, at(0.2, 1.55, -0.6, 0.12));
  b.add(box(0.52, 0.05, 0.44), C.woodLight, at(0.2, 1.68, -0.6, 0.12));
  b.add(box(0.2, 0.3, 0.34), C.coral, at(-0.3, 1.56, -0.62));
  // Light bar housing
  b.add(box(1.0, 0.13, 0.08), C.black, at(0, 1.42, 0.27));
  // Exhaust
  b.add(cyl(0.04, 0.04, 0.24, 7), C.metal, at(-0.42, -0.06, -1.7, 0, 1, Math.PI / 2));
  return b.merged()[0];
}

export class CarModel {
  readonly group = new THREE.Group();
  private wheels: THREE.Group[] = [];
  private antenna = new THREE.Group();
  private brakeLight = new THREE.MeshBasicMaterial({ color: "#9c1f1f" });
  private lampMaterial = new THREE.MeshBasicMaterial({ color: "#fff6dc" });
  private beam: THREE.Mesh;
  private spot = new THREE.SpotLight("#ffe2ad", 0, 34, 0.52, 0.6, 1.2);
  private sway = new THREE.Vector2();
  private swayV = new THREE.Vector2();
  private lastV = new THREE.Vector3();
  private spin = 0;

  constructor() {
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
    const body = new THREE.Mesh(bodyGeometry(), paint);
    body.castShadow = body.receiveShadow = true;
    this.group.add(body);

    // Lights
    const lamps = new Batch();
    for (const s of [-1, 1]) lamps.add(cyl(0.125, 0.125, 0.05, 14), "#ffffff", at(s * 0.4, 0.36, 1.48, 0, 1, Math.PI / 2));
    for (let i = 0; i < 4; i++) lamps.add(cyl(0.05, 0.05, 0.03, 10), "#ffffff", at((i - 1.5) * 0.23, 1.42, 0.32, 0, 1, Math.PI / 2));
    this.group.add(new THREE.Mesh(lamps.merged()[0], this.lampMaterial));
    const tail = new Batch();
    for (const s of [-1, 1]) tail.add(box(0.12, 0.2, 0.04), "#ffffff", at(s * 0.58, 0.42, -1.5));
    this.group.add(new THREE.Mesh(tail.merged()[0], this.brakeLight));

    const plate = panel(0.46, 0.15, canvasTexture(256, 84, (ctx, w, h) => {
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      write(ctx, "SM 4X4", w / 2, h / 2, 58, C.ink, w * 0.86);
    }));
    const rear = plate.clone();
    plate.position.set(0, -0.02, 1.705);
    rear.position.set(-0.32, 0.03, -1.675);
    rear.rotation.y = Math.PI;
    this.group.add(plate, rear);

    // Wheels, plus the spare on the back door
    const wheel = wheelGeometry();
    for (const [x, z] of WHEELS) {
      const pivot = new THREE.Group();
      const mesh = new THREE.Mesh(wheel, paint);
      mesh.castShadow = true;
      pivot.add(mesh);
      pivot.position.set(x, AXLE_Y, z);
      this.wheels.push(pivot);
      this.group.add(pivot);
    }
    const spare = new THREE.Mesh(wheel, paint);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0.14, 0.62, -1.68);
    spare.scale.setScalar(0.92);
    spare.castShadow = true;
    this.group.add(spare);

    // Whip antenna with a pennant: bends with acceleration
    const mast = new Batch();
    mast.add(rod([0, 0, 0], [0, 1.25, 0], 0.012, 5), C.black);
    const flag = new THREE.BufferGeometry();
    flag.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.24, 0, 0, 0.98, 0, 0, 1.11, -0.42, 0, 1.24, 0, 0, 1.11, -0.42, 0, 0.98, 0], 3));
    flag.computeVertexNormals();
    mast.add(flag, C.coral).add(blob(0.03, 0), C.cream, at(0, 1.26, 0));
    this.antenna.add(new THREE.Mesh(mast.merged()[0], paint));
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
    this.spot.intensity = n * 90;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = n * 0.35;
    this.beam.visible = n > 0.01;
    this.lampMaterial.color.set(n > 0.5 ? "#fffbe8" : "#fff1cf");
  }

  /** Wheels, brake lights, antenna. The group itself is placed by the main loop */
  update(vehicle: Vehicle, braking: boolean, dt: number) {
    this.spin += (vehicle.speed / R) * dt;
    this.wheels.forEach((w, i) => {
      w.position.y += (vehicle.wheelY(i) - w.position.y) * Math.min(1, dt * 25);
      w.rotation.set(0, i < 2 ? vehicle.steering : 0, 0);
      w.children[0].rotation.x = this.spin;
    });
    this.brakeLight.color.set(braking ? "#ff4a36" : "#9c1f1f");

    // Spring driven by the change of velocity, in local space
    const v = vehicle.body.linvel();
    const h = vehicle.heading();
    const ax = (v.x - this.lastV.x) * 0.9 + (v.y - this.lastV.y) * 0.3;
    const az = v.z - this.lastV.z;
    this.lastV.set(v.x, v.y, v.z);
    const forward = ax * Math.sin(h) + az * Math.cos(h);
    const side = ax * Math.cos(h) - az * Math.sin(h);
    this.swayV.x += -forward * 0.9 - this.sway.x * 90 * dt - this.swayV.x * 3.2 * dt;
    this.swayV.y += side * 0.9 - this.sway.y * 90 * dt - this.swayV.y * 3.2 * dt;
    this.sway.addScaledVector(this.swayV, dt).clampScalar(-0.7, 0.7);
    this.antenna.rotation.set(this.sway.x - 0.12, 0, this.sway.y);
  }
}
