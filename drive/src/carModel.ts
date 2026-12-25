// The off-roader as it drives: lamps, dents, parts that fly off, wheels on moving arms.
// What it looks like is in carBody.ts.
import * as THREE from "three";
import { ARM, AXLE_Y, HINGE, PARTS, SPRING, armGeometry, bonnetGeometry, cubeFaces, headlampGeometry, roofLampGeometry, shellGeometry, springGeometry, tailLampGeometry, wheelGeometry, type PartPlan } from "./carBody";
import { CarPaint, Kit } from "./carPaint";
import { blob, at, rod } from "./geo";
import { HeadBeams } from "./headBeams";
import { C } from "./palette";
import { shared } from "./shaders";
import { SheetMetal } from "./sheetMetal";
import { canvasTexture, panel, write } from "./text";
import { WHEELS, WHEEL_RADIUS, type Vehicle } from "./vehicle";

export { silhouette } from "./carBody";

/** What is drawn on the cubes in the bed: code, coffee and power, what every release runs on */
const SIGNS: Record<NonNullable<PartPlan["sign"]>, (ctx: CanvasRenderingContext2D) => void> = {
  code: (ctx) => {
    ctx.stroke(new Path2D("M46 38 L22 64 L46 90 M82 38 L106 64 L82 90 M72 28 L56 100"));
  },
  coffee: (ctx) => {
    ctx.fill(new Path2D("M28 52 H84 V84 Q84 102 66 102 H46 Q28 102 28 84 Z"));
    ctx.stroke(new Path2D("M84 60 H94 Q104 60 104 70 V74 Q104 86 92 86 H84 M44 24 Q36 32 44 40 M66 24 Q58 32 66 40"));
  },
  power: (ctx) => {
    ctx.fill(new Path2D("M74 14 L30 72 H58 L50 114 L98 52 H68 Z"));
  },
};

export interface LoosePart { name: string; mesh: THREE.Mesh; home: THREE.Vector3; half: THREE.Vector3; mass: number; on: boolean; cargo: boolean }

/** A lamp that can break. Bright ones glow through the bloom */
interface Lamp { mesh: THREE.Mesh; at: THREE.Vector3; broken: boolean; tail: boolean }

const WARM = new THREE.Color("#fff1cf");

export class CarModel {
  readonly group = new THREE.Group();
  readonly parts: LoosePart[] = [];
  readonly paint = new CarPaint();
  /** 0 = new, 1 = wreck */
  damage = 0;
  private panels: { metal: SheetMetal; mesh: THREE.Mesh; offset: THREE.Vector3 }[] = [];
  private bonnet: THREE.Mesh;
  private flap = { angle: 0, speed: 0, loose: 0 };
  readonly lamps: Lamp[] = [];
  private wheels: THREE.Group[] = [];
  /** One arm and one spring per wheel */
  private arms: THREE.Mesh[] = [];
  private springs: THREE.Mesh[] = [];
  private glowing: THREE.MeshBasicMaterial[] = [];
  private antenna = new THREE.Group();
  private brakeLight = new THREE.MeshBasicMaterial();
  private lampMaterial = new THREE.MeshBasicMaterial();
  private deadLamp = new THREE.MeshStandardMaterial({ color: "#2a2628", roughness: 0.3 });
  private air: HeadBeams;
  private spot = new THREE.SpotLight("#ffe2ad", 0, 46, 0.62, 0.8, 1.1);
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

    // Bolted-on parts turn around their own middle once they are off
    const faces = cubeFaces();
    for (const { name, mass, build, cargo = false, sign } of PARTS) {
      const k = new Kit();
      build(k);
      const g = k.build();
      g.computeBoundingBox();
      const home = g.boundingBox!.getCenter(new THREE.Vector3());
      const half = g.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      const mesh = solid(g.translate(-home.x, -home.y, -home.z));
      mesh.position.copy(home);
      this.group.add(mesh);
      if (sign) mesh.add(new THREE.Mesh(faces, this.sign(sign)));
      this.parts.push({ name, mesh, home, half, mass, on: true, cargo });
    }

    // Lights
    const lamp = (g: THREE.BufferGeometry, x: number, y: number, z: number, tail: boolean) => {
      const mesh = new THREE.Mesh(g, tail ? this.brakeLight : this.lampMaterial);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.lamps.push({ mesh, at: mesh.position, broken: false, tail });
    };
    const tail = tailLampGeometry();
    for (const s of [-1, 1]) {
      lamp(headlampGeometry(s), s * 0.28, 0.338, 1.434, false);
      lamp(tail, s * 0.475, 0.525, -1.488, true);
    }
    lamp(roofLampGeometry(), 0, 1.215, 0.124, false);

    const plate = panel(0.46, 0.15, canvasTexture(256, 84, (ctx, w, h) => {
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      write(ctx, "SM 4X4", w / 2, h / 2, 58, C.ink, w * 0.86);
    }));
    const rear = plate.clone();
    rear.position.set(0, 0.505, -1.4795);
    rear.scale.setScalar(0.85);
    rear.rotation.y = Math.PI;
    this.group.add(rear);
    // The front plate leaves with the bumper
    const bumper = this.parts.find((p) => p.name === "front bumper")!;
    plate.position.set(0, 0.087, 1.7435).sub(bumper.home);
    plate.scale.setScalar(0.7);
    bumper.mesh.add(plate);

    // Wheels, and what they hang on
    const wheel = wheelGeometry();
    const arms = [armGeometry(1), armGeometry(-1)];
    const spring = springGeometry();
    for (const [x, z] of WHEELS) {
      const pivot = new THREE.Group();
      pivot.add(solid(wheel));
      pivot.position.set(x, AXLE_Y, z);
      this.wheels.push(pivot);
      this.group.add(pivot);
      for (const [list, g] of [[this.arms, x > 0 ? arms[0] : arms[1]], [this.springs, spring]] as const) {
        const mesh = new THREE.Mesh(g, paint);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = mesh.frustumCulled = false;
        list.push(mesh);
        this.group.add(mesh);
      }
    }
    this.hang();

    // Whip antenna with a pennant: bends with acceleration
    const mast = new Kit();
    mast.add(rod([0, 0, 0], [0, 1.25, 0], 0.012, 5), "#15121a", "plastic");
    const flag = new THREE.BufferGeometry();
    flag.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.24, 0, 0, 0.98, 0, 0, 1.11, -0.42, 0, 1.24, 0, 0, 1.11, -0.42, 0, 0.98, 0], 3));
    flag.computeVertexNormals();
    mast.add(flag, C.coral, "cloth").add(blob(0.03, 1), C.cream, "satin", at(0, 1.26, 0));
    this.antenna.add(solid(mast.build()));
    this.antenna.position.set(0.6, 0.64, -1.24);
    this.group.add(this.antenna);

    // Headlights at night: one real light, and the air it shines through
    this.spot.position.set(0, 0.5, 1.4);
    this.spot.target.position.set(0, -1.6, 12);
    this.group.add(this.spot, this.spot.target);
    this.air = new HeadBeams(this.lamps.filter((l) => !l.tail).map(({ at }) => (at.y < 1 ? { at, wide: 2.1, flat: 0.62 } : { at, wide: 3.6, flat: 0.3 })));
    this.group.add(this.air.group);
  }

  /** Glowing side of a cube */
  private sign(kind: keyof typeof SIGNS) {
    const material = new THREE.MeshBasicMaterial();
    material.map = canvasTexture(128, 128, (ctx) => {
      const glow = ctx.createRadialGradient(64, 64, 10, 64, 64, 90);
      glow.addColorStop(0, "#a35bff");
      glow.addColorStop(1, "#5a1fd0");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = ctx.strokeStyle = "#fff";
      ctx.lineWidth = 11;
      ctx.lineCap = ctx.lineJoin = "round";
      SIGNS[kind](ctx);
    });
    this.glowing.push(material);
    return material;
  }

  /** Arms and springs follow the wheels */
  private hang() {
    WHEELS.forEach(([x, z], i) => {
      const s = Math.sign(x);
      const { y } = this.wheels[i].position;
      const slope = (y - AXLE_Y) / (ARM.to - ARM.from);
      this.arms[i].matrix.set(1, 0, 0, 0, s * slope, 1, 0, AXLE_Y - slope * ARM.from, 0, 0, 1, z, 0, 0, 0, 1);
      const [dx, dy] = [SPRING.top[0] - SPRING.foot[0], SPRING.top[1] - SPRING.foot[1] - (y - AXLE_Y)];
      this.springs[i].matrix.set(1, s * dx, 0, s * SPRING.foot[0], 0, dy, 0, SPRING.top[1] - dy, 0, 0, 1, z, 0, 0, 0, 1);
      for (const m of [this.arms[i], this.springs[i]]) m.matrixWorldNeedsUpdate = true;
    });
  }

  setNight(n: number) {
    this.night = n;
    const working = this.lamps.filter((l) => !l.tail && !l.broken && l.at.y < 1).length / 2;
    // White ground throws most of it back
    this.spot.intensity = n * 260 * working * (1 - 0.6 * shared.uCover.value);
    this.air.set(n, this.lamps.filter((l) => !l.tail).map((l) => !l.broken));
    // Amber by day, too bright for any colour at night
    this.lampMaterial.color.set("#ffb52e").lerp(WARM, n).multiplyScalar(1.5 + n * 6.5);
    for (const m of this.glowing) m.color.setScalar(1.25 + n * 0.5);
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

  /** Parts that this hit shakes off */
  shaken(point: THREE.Vector3, strength: number) {
    return this.parts.filter((p) => p.on && strength > 0.38 && (p.home.distanceTo(point) < 0.5 + strength * 0.75 || (p.cargo && Math.random() < strength - 0.45)));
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
    this.spin += (vehicle.speed / WHEEL_RADIUS) * dt;
    this.wheels.forEach((w, i) => {
      w.position.y += (vehicle.wheelY(i) - w.position.y) * Math.min(1, dt * 25);
      w.rotation.set(0, i < 2 ? vehicle.steering : 0, 0);
      w.children[0].rotation.x = this.spin;
    });
    this.hang();
    this.brakeLight.color.set("#ff2412").multiplyScalar(braking ? 6 : 0.35 + this.night * 0.85);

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
