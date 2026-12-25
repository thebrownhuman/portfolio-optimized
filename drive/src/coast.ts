// Around the island: the lighthouse on its cape, the wreck on the beach, the palm islet with
// its chest, and what moves out there: sailing boats, a balloon and dolphins.
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Site } from "./details";
import { Batch, at, blob, box, cyl, loft, rock, rod } from "./geo";
import { BUOYS, CHEST, LIGHTHOUSE, PIER, WRECK, coast, groundHeight, outerCoast } from "./layout";
import { C } from "./palette";
import { HEAD, shared, surface } from "./shaders";

const IRON = "#1f1a22";
const LAMP_HEIGHT = 12.6;

/** Radians per second of the beam, which points both ways */
const TURN = 0.42;

type Vec3 = [number, number, number];

/** A closed way around the island, `away` metres off the beach, as evenly spaced points */
function course(away: number, points = 180) {
  let radius = Array.from({ length: points }, (_, i) => {
    const [c, s] = [Math.cos((i / points) * Math.PI * 2), Math.sin((i / points) * Math.PI * 2)];
    let d = 40;
    while (outerCoast(c * d, s * d) < away || (Math.abs(c * d - PIER.x) < 12 && s > 0 && s * d < PIER.to + 12)) d += 1;
    return d;
  });
  // Round off the corners, always towards the open sea
  for (let k = 0; k < 30; k++) radius = radius.map((d, i) => Math.max(d, (radius[(i + 1) % points] + radius[(i + points - 1) % points]) / 2));
  return new THREE.CatmullRomCurve3(radius.map((d, i) => new THREE.Vector3(Math.cos((i / points) * Math.PI * 2) * d, 0, Math.sin((i / points) * Math.PI * 2) * d)), true);
}

interface Jumper { mesh: THREE.Object3D; from: THREE.Vector3; way: THREE.Vector3; t: number; wet: boolean }

export class Coast {
  private glass = new THREE.MeshBasicMaterial();
  private beam: THREE.Mesh;
  private lid = new THREE.Group();
  private open = 0;
  private boats: { group: THREE.Group; from: number; pace: number }[] = [];
  private balloon = new THREE.Group();
  private burner = new THREE.MeshBasicMaterial({ transparent: true });
  private route = course(20);
  private length = this.route.getLength();
  private pod: Jumper[] = [];
  private nextJump = 5;
  /** Set when the car reaches the chest */
  opened = false;

  constructor(private site: Site) {
    this.beam = this.lighthouse();
    this.wreck();
    this.chest();
    this.sailing();
    this.flying();
    this.dolphins();
  }

  private lighthouse() {
    const { site } = this;
    const { x, z } = LIGHTHOUSE;
    const add = (g: THREE.BufferGeometry, hex: string, m = at()) => site.statics.add(g, hex, m.premultiply(at(x, 0, z)));
    const radius = (y: number) => 2.25 - 0.95 * Math.pow(y / 11, 0.75);
    add(cyl(2.9, 3.2, 0.5, 28), "#8f7f78", at(0, 0.2, 0));
    add(cyl(2.6, 2.75, 0.25, 28), "#b5a59b", at(0, 0.55, 0));
    const bands = 11;
    for (let i = 0; i < bands; i++) {
      const [a, b] = [0.6 + (i / bands) * 10.4, 0.6 + ((i + 1) / bands) * 10.4];
      add(cyl(radius(b), radius(a), b - a, 28), i % 4 < 2 ? C.cream : C.coral, at(0, (a + b) / 2, 0));
    }
    // Door with a frame and steps, facing the island
    const face = at(0, 0, 0, -0.75);
    const front = (g: THREE.BufferGeometry, hex: string, m: THREE.Matrix4) => add(g, hex, m.premultiply(face));
    front(box(1.25, 2.1, 0.3), "#6b4a3a", at(0, 1.65, 2.02));
    front(box(0.95, 1.85, 0.34), C.teal, at(0, 1.55, 2.04));
    front(new THREE.SphereGeometry(0.06, 8, 6), "#e8c15a", at(0.32, 1.5, 2.23));
    front(box(1.7, 0.3, 1), "#b5a59b", at(0, 0.35, 3));
    front(box(1.7, 0.15, 1.5), "#a08f86", at(0, 0.08, 3.3));
    for (const [y, turn] of [[4.6, 0], [7, 0.9], [9.2, -0.4]]) {
      const m = at(0, 0, 0, turn);
      front(box(0.62, 0.95, 0.16), "#6b4a3a", at(0, y, radius(y)).premultiply(m));
      front(box(0.42, 0.75, 0.2), "#2b4a5c", at(0, y, radius(y)).premultiply(m));
    }
    // Gallery with a railing
    add(cyl(2.05, 1.45, 0.5, 28), "#8f7f78", at(0, 11.1, 0));
    add(cyl(2.15, 2.15, 0.12, 28), IRON, at(0, 11.4, 0));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      add(cyl(0.03, 0.03, 0.9, 5), IRON, at(Math.cos(a) * 2.05, 11.85, Math.sin(a) * 2.05));
    }
    for (const y of [11.85, 12.3]) add(new THREE.TorusGeometry(2.05, 0.035, 6, 36).rotateX(Math.PI / 2), IRON, at(0, y, 0));
    // Lantern room
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(cyl(0.045, 0.045, 1.7, 5), IRON, at(Math.cos(a) * 1.02, 12.3, Math.sin(a) * 1.02));
    }
    add(cyl(1.1, 1.1, 0.12, 20), IRON, at(0, 13.15, 0));
    add(new THREE.SphereGeometry(1.15, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.coral, at(0, 13.2, 0, 0, [1, 0.85, 1]));
    add(blob(0.17, 2), IRON, at(0, 14.25, 0));
    add(rod([0, 14.2, 0], [0, 15.3, 0], 0.03), IRON);
    const lamp = new THREE.Mesh(cyl(0.62, 0.62, 1.2, 20), this.glass);
    lamp.position.set(x, LAMP_HEIGHT, z);
    site.group.add(lamp);
    site.fixed(RAPIER.ColliderDesc.cylinder(6, 2.3), x, 6, z);
    site.fixed(RAPIER.ColliderDesc.cylinder(0.25, 3.1), x, 0.2, z);
    site.lamps.push({ x: x + 2, z: z + 2.4, reach: 9, color: "#ffc27a", power: 2.6 });

    // Boulders against the surf
    for (let i = 0; i < 26; i++) {
      const a = site.random() * Math.PI * 2;
      const d = 10.5 + site.random() * 4;
      const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if (coast(px, pz) < -1.5) continue;
      const s = 0.7 + site.random() * 1.1;
      const y = groundHeight(px, pz) + s * 0.2;
      site.statics.addTinted(rock(site.random, ["#8a7a74", "#9b8577", "#75686a"][i % 3], at(px, y, pz, site.random() * 6, [s * 1.2, s, s * 1.1], site.random() * 0.5)));
      site.fixed(RAPIER.ColliderDesc.ball(s * 0.95), px, y, pz);
    }

    const cone = new THREE.CylinderGeometry(5.2, 0.35, 62, 40, 1, true).translate(0, 31, 0);
    const pair = new Batch().add(cone, "#ffffff", at(0, 0, 0, 0, 1, 0, -Math.PI / 2 - 0.03)).add(cone, "#ffffff", at(0, 0, 0, 0, 1, 0, Math.PI / 2 + 0.03)).merged()[0];
    const beam = new THREE.Mesh(pair, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: HEAD + /* glsl */ `
        varying vec3 vN, vView; varying float vFar;
        void main() {
          vFar = abs(position.x) / 62.;
          vec4 q = modelViewMatrix * vec4(position, 1.);
          vN = normalMatrix * normal;
          vView = q.xyz;
          gl_Position = projectionMatrix * q;
        }`,
      fragmentShader: HEAD + /* glsl */ `
        varying vec3 vN, vView; varying float vFar;
        void main() {
          // Thick in the middle, nothing at the rim
          float body = pow(abs(dot(normalize(vN), normalize(vView))), 1.6);
          float a = body * pow(max(0., 1. - vFar), 1.8) * uNight * (1. - uAbove * .4) * (.16 + .22 * uRain);
          gl_FragColor = vec4(vec3(1., .86, .58) * a, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    beam.position.set(x, LAMP_HEIGHT, z);
    beam.frustumCulled = false;
    beam.renderOrder = 4;
    site.group.add(beam);
    return beam;
  }

  /** Ribs of an old ship, half sunk into the beach, with some of its planks left */
  private wreck() {
    const { site } = this;
    const { x, z, turn } = WRECK;
    const place = at(x, groundHeight(x, z) - 0.15, z, turn, 1, 0.07, 0.1);
    const woods = ["#6f4a34", "#7d563c", "#5f3f2e", "#8a6246"];
    const add = (g: THREE.BufferGeometry, hex: string, m = at()) => site.statics.add(g, hex, m.premultiply(place));
    /** Half width of the hull at a height, for a slice along the ship */
    const width = (along: number) => 2.3 * Math.sqrt(Math.max(0.03, 1 - Math.pow(Math.abs(along) / 6.4, 2.4)));
    const point = (along: number, side: number, h: number): Vec3 => [side * width(along) * Math.pow(Math.min(1, h / 2.6 + 0.06), 0.42), h + Math.pow(Math.abs(along) / 6.4, 3) * 1.1, along];
    add(rod([0, 0.05, -5.8], [0, 0.05, 5.6], 0.2, 7), woods[2]);
    add(rod([0, 0.05, 5.1], [0, 3.5, 6], 0.17, 7), woods[2]);
    for (let i = 0; i < 9; i++) {
      const along = -5.2 + i * 1.28;
      for (const side of [-1, 1]) {
        const tall = 2.9 - site.random() * (side > 0 ? 1.5 : 0.5);
        const curve = new THREE.CatmullRomCurve3([0, 0.12, 0.4, 0.75, 1].map((t) => new THREE.Vector3(...point(along, side, t * tall))));
        add(new THREE.TubeGeometry(curve, 9, 0.11, 6), woods[i % 4]);
      }
    }
    for (let row = 0; row < 7; row++) for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
      // The seaward side lost most of its planks, and the upper ones went first
      if (site.random() < (side > 0 ? 0.26 : 0.1) + row * 0.06) continue;
      const h = 0.25 + row * 0.36;
      const [a, b] = [point(-5.2 + i * 1.28, side, h), point(-5.2 + (i + 1) * 1.28, side, h)];
      const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
      const m = new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(side * 0.5, 1, 0)).setPosition(p.clone().lerp(q, 0.5).add(new THREE.Vector3(side * 0.1, 0, 0)));
      add(box(0.07, 0.33, p.distanceTo(q) * 1.02), woods[Math.floor(site.random() * 4)], m);
    }
    // Broken mast with a torn sail, and what fell off
    add(rod([0, 0.2, 0.6], [0.5, 6.1, 1.5], 0.17, 9), woods[1]);
    add(rod([-1.7, 4.55, 1.35], [2.4, 4.8, 1.15], 0.09, 7), woods[2]);
    const cloth = new THREE.PlaneGeometry(3.4, 2.2, 8, 6);
    const c = cloth.attributes.position;
    for (let i = 0; i < c.count; i++) {
      const [u, v] = [c.getX(i) / 1.7, 0.5 - c.getY(i) / 2.2];
      c.setXYZ(i, c.getX(i) * (1 - v * 0.25), 1.1 - v * 2.2 * (0.72 + 0.28 * Math.sin(u * 7 + 1)), Math.sin(v * 2.4) * 0.45 + Math.sin(u * 5) * 0.08);
    }
    cloth.computeVertexNormals();
    const [m, back] = [at(0.4, 3.62, 1.3, 0, 1, 0, 0.06), cloth.clone().scale(1, 1, -1)];
    // Two sides, as everything merged is drawn from the front only
    const index = back.index!;
    for (let i = 0; i < index.count; i += 3) index.setXYZ(i, index.getX(i), index.getX(i + 2), index.getX(i + 1));
    back.scale(1, 1, -1).computeVertexNormals();
    add(cloth, "#e7d9c0", m.clone());
    add(back, "#d8c8ae", m.clone());
    site.fixed(RAPIER.ColliderDesc.cuboid(1.9, 1.3, 5.6), x, 0.2, z, turn);
    for (const [dx, dz, s] of [[4.2, 1.4, 1], [3.7, -2.4, 0.9]]) {
      const y = groundHeight(x + dx, z + dz);
      site.statics.add(cyl(0.42 * s, 0.42 * s, 1.1 * s, 14), woods[1], at(x + dx, y + 0.3, z + dz, dx, 1, Math.PI / 2 - 0.2));
      for (const k of [-0.3, 0.3]) site.statics.add(cyl(0.44 * s, 0.44 * s, 0.08, 14), IRON, at(0, k * s, 0).premultiply(at(x + dx, y + 0.3, z + dz, dx, 1, Math.PI / 2 - 0.2)));
    }
  }

  /** Treasure on the islet: opens when the car gets there */
  private chest() {
    const { site } = this;
    const { x, z, turn } = CHEST;
    const [wood, gold] = ["#7a4a30", "#e0a93a"];
    const place = at(x, 0, z, turn);
    const add = (g: THREE.BufferGeometry, hex: string, m = at()) => site.statics.add(g, hex, m.premultiply(place));
    const wall = (w: number, d: number, px: number, pz: number) => add(box(w, 0.8, d), wood, at(px, 0.42, pz));
    wall(1.7, 0.1, 0, 0.5);
    wall(1.7, 0.1, 0, -0.5);
    wall(0.1, 1, 0.8, 0);
    wall(0.1, 1, -0.8, 0);
    for (const s of [-0.8, 0, 0.8]) add(box(0.14, 0.84, 1.14), gold, at(s, 0.42, 0));
    add(box(1.5, 0.5, 0.9), "#5a3622", at(0, 0.3, 0));
    for (let i = 0; i < 60; i++) add(cyl(0.09, 0.09, 0.03, 9), i % 5 ? "#ffcf4a" : "#fff0b0", at((site.random() - 0.5) * 1.35, 0.58 + site.random() * 0.24, (site.random() - 0.5) * 0.75, 0, 1, site.random() * 2, site.random() * 2));
    for (const [px, pz, hex] of [[-0.4, 0.15, C.coral], [0.35, -0.1, C.tealLight]] as const) add(new THREE.OctahedronGeometry(0.13), hex, at(px, 0.84, pz, 0.4));
    const lid = new Batch();
    const half = new THREE.CylinderGeometry(0.55, 0.55, 1.72, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI);
    lid.add(half, wood, at(0, 0, 0.55, 0, [1, 0.8, 1], -Math.PI / 2));
    for (const s of [-0.8, 0, 0.8]) lid.add(new THREE.CylinderGeometry(0.58, 0.58, 0.14, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI), gold, at(s, 0, 0.55, 0, [1, 0.8, 1], -Math.PI / 2));
    lid.add(box(0.26, 0.32, 0.08), gold, at(0, -0.04, 1.12));
    const mesh = new THREE.Mesh(lid.merged()[0], surface({ side: THREE.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true;
    this.lid.add(mesh);
    const hinge = new THREE.Group();
    hinge.position.set(x, 0, z);
    hinge.rotation.y = turn;
    this.lid.position.set(0, 0.84, -0.55);
    hinge.add(this.lid);
    site.group.add(hinge);
    site.fixed(RAPIER.ColliderDesc.cuboid(0.85, 0.6, 0.55), x, 0.6, z, turn);
    site.lamps.push({ x, z, reach: 5, color: "#ffcf6a", power: 2.2 });
  }

  private sailing() {
    const white = "#fff6e6";
    const sail = (points: [number, number][], bulge: number) => {
      const g = new THREE.BufferGeometry();
      const [a, b, c] = points;
      const n = 8;
      const out: number[] = [];
      const spot = (i: number, j: number): Vec3 => {
        const [u, v] = [i / n, j / n];
        const w = 1 - u - v;
        return [Math.sin(Math.PI * Math.min(1, u + v)) * Math.sin(Math.PI * Math.min(1, v + w)) * bulge, a[1] * w + b[1] * u + c[1] * v, a[0] * w + b[0] * u + c[0] * v];
      };
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        out.push(...spot(i, j), ...spot(i + 1, j), ...spot(i, j + 1));
        if (i + j < n - 1) out.push(...spot(i + 1, j), ...spot(i + 1, j + 1), ...spot(i, j + 1));
      }
      g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
      g.computeVertexNormals();
      return g;
    };
    const paint = surface({ side: THREE.DoubleSide }, 0.3);
    [C.coral, C.teal, C.yellow].forEach((hex, i) => {
      const b = new Batch();
      b.add(loft([
        { z: -2.7, w: 1.3, bottom: 0.1, top: 0.95 }, { z: -1.2, w: 1.95, bottom: -0.3, top: 0.85 }, { z: 0.6, w: 2, bottom: -0.35, top: 0.85 },
        { z: 2.2, w: 1.25, bottom: -0.1, top: 1 }, { z: 3.5, w: 0.12, bottom: 0.6, top: 1.2 },
      ], 5), white);
      b.add(loft([{ z: -2.72, w: 1.36, bottom: 0.68, top: 0.86 }, { z: -1.2, w: 2.01, bottom: 0.56, top: 0.74 }, { z: 0.6, w: 2.06, bottom: 0.56, top: 0.74 }, { z: 2.2, w: 1.31, bottom: 0.7, top: 0.88 }, { z: 3.45, w: 0.2, bottom: 0.9, top: 1.08 }], 2), hex);
      b.add(box(1.45, 0.05, 3.6), "#b87748", at(0, 0.9, -0.4));
      b.add(loft([{ z: -0.3, w: 1.1, bottom: 0.9, top: 1.35 }, { z: 1.5, w: 0.75, bottom: 0.9, top: 1.25 }], 4), white);
      b.add(rod([0, 0.9, 0.5], [0, 7.6, 0.4], 0.06, 8), "#8f6244");
      b.add(rod([0, 1.65, 0.4], [0, 1.6, -2.6], 0.05, 7), "#8f6244");
      b.add(sail([[0.3, 1.8], [0.38, 7.3], [-2.5, 1.75]], 0.5), white);
      b.add(sail([[0.7, 1.5], [0.5, 6.6], [3.3, 1.3]], 0.45), hex);
      b.add(box(0.02, 0.35, 0.6), hex, at(0, 7.65, 0.1));
      const mesh = new THREE.Mesh(b.merged()[0], paint);
      mesh.castShadow = mesh.receiveShadow = true;
      const group = new THREE.Group().add(mesh);
      this.site.group.add(group);
      this.boats.push({ group, from: i / 3 + i * 0.05, pace: 2.1 + i * 0.35 });
    });
  }

  private flying() {
    const b = new Batch();
    const colors = [C.coral, C.cream, C.teal, C.cream, C.yellow, C.cream];
    const outline = [[0.55, -3.9], [1.5, -2.9], [2.9, -1.2], [3.6, 0.6], [3.45, 2.1], [2.5, 3.4], [1.2, 4.05], [0, 4.2]].map(([r, y]) => new THREE.Vector2(r, y));
    const smooth = new THREE.SplineCurve(outline).getPoints(18).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
    const gores = 12;
    // Each stripe swells a little between its seams
    for (let i = 0; i < gores; i++) {
      const g = new THREE.LatheGeometry(smooth, 4, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const swell = 1 + 0.045 * Math.sin((Math.floor(k / smooth.length) / 4) * Math.PI);
        p.setXYZ(k, p.getX(k) * swell, p.getY(k), p.getZ(k) * swell);
      }
      g.computeVertexNormals();
      b.add(g, colors[i % colors.length]);
    }
    b.add(box(1.1, 0.75, 1.1), "#a9683f", at(0, -6.1, 0));
    b.add(box(1.2, 0.1, 1.2), "#6f452e", at(0, -5.72, 0));
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.add(rod([s * 0.52, -5.7, t * 0.52], [s * 0.42, -3.75, t * 0.42], 0.02, 5), IRON);
    b.add(cyl(0.14, 0.18, 0.3, 10), "#8d8790", at(0, -4.9, 0));
    const mesh = new THREE.Mesh(b.merged()[0], surface({ side: THREE.DoubleSide }, 0.2));
    mesh.castShadow = mesh.receiveShadow = true;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 10), this.burner);
    flame.position.y = -4.35;
    this.balloon.add(mesh, flame);
    this.site.group.add(this.balloon);
  }

  private dolphins() {
    // Snout, back and belly from rounded slices, curved like a leap
    const body = loft([
      { z: 1.35, w: 0.08, bottom: 0.02, top: 0.1, r: 0.04 }, { z: 1.1, w: 0.16, bottom: -0.02, top: 0.15, r: 0.07 }, { z: 0.98, w: 0.3, bottom: -0.07, top: 0.3, r: 0.14 },
      { z: 0.7, w: 0.46, bottom: -0.1, top: 0.42, r: 0.22 }, { z: 0.2, w: 0.55, bottom: -0.1, top: 0.52, r: 0.26 }, { z: -0.4, w: 0.42, bottom: -0.04, top: 0.44, r: 0.2 },
      { z: -0.95, w: 0.2, bottom: 0, top: 0.22, r: 0.1 }, { z: -1.3, w: 0.09, bottom: -0.04, top: 0.05, r: 0.04 },
    ], 5);
    const fin = (a: Vec3, b: Vec3, c: Vec3) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
      g.computeVertexNormals();
      return g;
    };
    const [grey, pale] = ["#56738c", "#cfdbe2"];
    const b = new Batch().add(body, grey);
    b.add(fin([0, 0.48, 0.25], [0, 0.42, -0.25], [0, 0.85, -0.3]), grey);
    for (const s of [-1, 1]) {
      b.add(fin([s * 0.2, 0, 0.6], [s * 0.2, 0, 0.25], [s * 0.62, -0.2, 0.05]), grey);
      b.add(fin([0, 0, -1.15], [0, 0, -1.35], [s * 0.48, -0.02, -1.62]), grey);
      b.add(new THREE.SphereGeometry(0.03, 6, 5), IRON, at(s * 0.17, 0.12, 0.93));
    }
    const g = b.merged()[0];
    const [p, c, light] = [g.attributes.position, g.attributes.color, new THREE.Color(pale)];
    for (let i = 0; i < p.count; i++) {
      const k = THREE.MathUtils.smoothstep(0.12 - p.getY(i), -0.08, 0.08);
      if (Math.abs(p.getX(i)) < 0.3) c.setXYZ(i, THREE.MathUtils.lerp(c.getX(i), light.r, k), THREE.MathUtils.lerp(c.getY(i), light.g, k), THREE.MathUtils.lerp(c.getZ(i), light.b, k));
      p.setY(i, p.getY(i) - p.getZ(i) ** 2 * 0.14);
    }
    g.computeVertexNormals();
    const wet = surface({ roughness: 0.22, side: THREE.DoubleSide }, 0);
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(g, wet);
      mesh.castShadow = true;
      mesh.visible = false;
      mesh.scale.setScalar(1.25 - i * 0.14);
      this.site.group.add(mesh);
      this.pod.push({ mesh, from: new THREE.Vector3(), way: new THREE.Vector3(), t: -1, wet: false });
    }
  }

  /** Dolphins jump at sea, somewhere the player is looking */
  private leap(car: THREE.Vector3, camera: THREE.Camera) {
    const p = new THREE.Vector3();
    const seen = new THREE.Vector3();
    for (let i = 0; i < 40; i++) {
      const [a, d] = [Math.random() * Math.PI * 2, 9 + Math.random() * 28];
      p.set(car.x + Math.cos(a) * d, 0, car.z + Math.sin(a) * d);
      const off = outerCoast(p.x, p.z);
      if (off < 6 || off > 17) continue;
      seen.copy(p).project(camera);
      if (Math.abs(seen.x) > 0.75 || Math.abs(seen.y) > 0.75 || seen.z > 1) continue;
      if (BUOYS.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 8) || (Math.abs(p.x - PIER.x) < 9 && p.z > PIER.from - 6 && p.z < PIER.to + 8)) continue;
      const out = new THREE.Vector3(outerCoast(p.x + 1, p.z) - outerCoast(p.x - 1, p.z), 0, outerCoast(p.x, p.z + 1) - outerCoast(p.x, p.z - 1)).normalize();
      const way = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
      this.pod.forEach((d, k) => {
        d.way.copy(way);
        d.from.copy(p).addScaledVector(way, -3.5 - k * 1.7).addScaledVector(out, (k % 2) * 1.7);
        d.t = -k * 0.38;
        d.wet = false;
      });
      return;
    }
  }

  setNight(n: number) {
    this.glass.color.set("#ffd58a").multiplyScalar(0.8 + n * 9);
    this.beam.visible = n > 0.02;
    shared.uBeam.value.z = n;
  }

  /** splash(x, z, power) throws up water */
  update(time: number, dt: number, car: THREE.Vector3, camera: THREE.Camera, splash: (x: number, z: number, power: number) => void) {
    const a = time * TURN;
    this.beam.rotation.y = -a;
    shared.uBeam.value.x = Math.cos(a);
    shared.uBeam.value.y = Math.sin(a);

    this.open += ((this.opened ? 1 : 0) - this.open) * Math.min(1, dt * 3.5);
    this.lid.rotation.x = -this.open * 1.9;

    for (const { group, from, pace } of this.boats) {
      const u = (from + (time * pace) / this.length) % 1;
      const p = this.route.getPointAt(u);
      const way = this.route.getTangentAt(u);
      group.position.set(p.x, -0.8 + Math.sin(time * 0.8 + from * 20) * 0.1, p.z);
      group.rotation.set(Math.sin(time * 0.9 + from * 9) * 0.035, Math.atan2(way.x, way.z), 0.09 + Math.sin(time * 0.6 + from * 5) * 0.05, "YXZ");
    }

    const drift = time * 0.016 + 0.6;
    this.balloon.position.set(Math.sin(drift) * 70, 15 + Math.sin(time * 0.17) * 1.2, -84 + Math.sin(drift * 2) * 9);
    this.balloon.rotation.set(Math.sin(time * 0.4) * 0.02, time * 0.05, Math.sin(time * 0.33) * 0.03);
    const burn = Math.max(0, Math.sin(time * 0.45)) ** 6;
    this.burner.color.setRGB(9, 3.6, 0.9).multiplyScalar(0.3 + burn);
    this.burner.opacity = Math.min(1, burn * 3);

    this.nextJump -= dt;
    if (this.nextJump < 0) {
      this.nextJump = 6 + Math.random() * 7;
      this.leap(car, camera);
    }
    for (const d of this.pod) {
      if (d.t === -1) continue;
      d.t += dt;
      const t = d.t / 1.25;
      d.mesh.visible = t > 0 && t < 1;
      if (t < 0) continue;
      const y = -1.9 + 14 * t * (1 - t);
      const [x, z] = [d.from.x + d.way.x * t * 7, d.from.z + d.way.z * t * 7];
      d.mesh.position.set(x, y, z);
      d.mesh.rotation.set(-Math.atan2(14 * (1 - 2 * t), 7), Math.atan2(d.way.x, d.way.z), 0, "YXZ");
      const wet = y < -0.8;
      if (d.wet !== wet && t > 0.02) splash(x, z, wet ? 1 : 0.6);
      d.wet = wet;
      if (t >= 1) d.t = -1;
    }
  }
}
