// Builds the island: ground, roads, scenery, the résumé places and the toys
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { jobs, links, person, projects, skills } from "./content";
import { buildButterflies, buildGusts, buildLeaves, buildMotes, buildShafts, type Crown } from "./air";
import { Coast } from "./coast";
import { Crabs } from "./crabs";
import { Details } from "./details";
import { SnowGlobe } from "./globe";
import { Scanner } from "./scanner";
import { buildFire } from "./fire";
import { buildFlowers } from "./flowers";
import { Life } from "./life";
import { Foliage, palmGeometry, palmMaterial } from "./foliage";
import { Batch, alongRoundRect, at, blob, box, cyl, grow, rock, rod, tint } from "./geo";
import { bakeLamps, type Lamp } from "./lamps";
import {
  BENCHES, CHEST, CRATES, ISLET_PALMS, LANTERNS, LIGHTHOUSE, WRECK, LEGACY, PIER, ARCH_Z, BILLBOARD_Z, BOWLING, COFFEES, CROSS_W, CROSS_Z, DUNES, ISLAND, LINK_X, LINK_Z, LOGS, PROJECT_X, RAMP, RING, ROAD_W,
  FIRE, FLOOR, SKILL_CRATES, coast, duneBall, groundHeight, onRoad, places, roundRectDistance,
} from "./layout";
import { seeded } from "./noise";
import { C } from "./palette";
import { Props } from "./props";
import { surface, wornPaint } from "./shaders";
import { canvasTexture, decal, drawIcon, letter, panel, setSignGlow, signText, write } from "./text";

const LINK_COLORS: Record<string, string> = { email: C.coral, github: "#2b2f3a", linkedin: "#0a66c2", x: "#16141a", instagram: "#d6336c" };
const JOB_COLORS = [C.teal, C.pink, C.coral];
/** Written on the back of the billboards */
const BACKS = ["// TODO: paint the back", "Works on my island", "Front end is on the other side", "404: picture not found", "git blame: the wind"];

/** Spots the trees must leave alone: [x, z, radius] */
const KEEP_FREE: [number, number, number][] = [
  ...LANTERNS.map(([x, z]): [number, number, number] => [x, z, 1]),
  ...BENCHES.map(([x, z]): [number, number, number] => [x, z, 1.6]),
  ...[...CRATES, ...LEGACY].map(([x, z]): [number, number, number] => [x, z, 2.4]),
  // Way into the body scanner
  [-58, 6, 2.4],
  [PIER.x, 56, 3], [PIER.x, 62, 3], [LIGHTHOUSE.x, LIGHTHOUSE.z, 7], [WRECK.x, WRECK.z, 8],
];

export interface Coffee { mesh: THREE.Object3D; x: number; y: number; z: number; taken: boolean }

export class World {
  readonly group = new THREE.Group();
  readonly props: Props;
  readonly coffees: Coffee[] = [];
  readonly pads = new Map<string, THREE.Mesh>();
  private statics = new Batch(40);
  /** Thin things flat on the ground: they receive shadows but never cast them */
  private ground = new Batch(60);
  /** Painted lines on the road */
  private marks = new Batch(60);
  private foliage = new Foliage();
  private paint = surface();
  private lampMaterial = new THREE.MeshBasicMaterial({ color: C.cream });
  private lights: Lamp[] = [];
  private crowns: Crown[] = [];
  private details: Details;
  private coast: Coast;
  private crabs: Crabs;
  readonly scanner: Scanner;
  readonly globe: SnowGlobe;
  readonly life: Life;
  private padIdle: THREE.MeshBasicMaterial;
  private padActive: THREE.MeshBasicMaterial;
  private random = seeded(2026);

  constructor(private physics: RAPIER.World, leafCards: number) {
    this.props = new Props(physics);
    const ring = (color: string) =>
      canvasTexture(256, 256, (ctx, w) => {
        ctx.translate(w / 2, w / 2);
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.lineWidth = 13;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, 112, (i / 8) * Math.PI * 2 + 0.12, ((i + 1) / 8) * Math.PI * 2 - 0.12);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, 96, 0, Math.PI * 2);
        ctx.fill();
      });
    const padMaterial = (color: string) => new THREE.MeshBasicMaterial({ map: ring(color), transparent: true, depthWrite: false });
    this.padIdle = padMaterial(C.cream);
    this.padActive = padMaterial("#ffd23f");

    this.island();
    this.roads();
    this.dunesAndLogs();
    this.plaza();
    this.career();
    this.projects();
    this.contact();
    this.about();
    this.education();
    this.skills();
    this.bowling();
    this.ramp();
    this.startLine();
    this.wall();
    this.lamps();
    this.greenery();
    this.placePads();
    this.placeCoffees();
    const site = {
      group: this.group, statics: this.statics, props: this.props, lamps: this.lights, random: this.random,
      fixed: this.fixed.bind(this), instanced: this.instanced.bind(this),
    };
    this.details = new Details(site);
    this.coast = new Coast(site);
    this.crabs = new Crabs(site);
    this.globe = new SnowGlobe(site);
    this.scanner = new Scanner(site);
    this.life = new Life(site, this.paint);
    bakeLamps(this.lights);

    this.group.add(this.ground.build(this.paint, false), this.marks.build(wornPaint(), false), this.statics.build(this.paint), this.foliage.build(leafCards), buildLeaves(this.crowns, 34), buildFlowers(230), buildMotes(320), buildButterflies(110), buildShafts(54), buildGusts(14));
  }

  // ---- helpers

  private fixed(desc: RAPIER.ColliderDesc, x: number, y: number, z: number, ry = 0) {
    desc.setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }).setFriction(0.8);
    this.physics.createCollider(desc);
  }

  /** Solid static box, y is its bottom */
  private block(w: number, h: number, d: number, color: string, x: number, y: number, z: number, ry = 0, solid = true) {
    this.statics.add(box(w, h, d), color, at(x, y + h / 2, z, ry));
    if (solid) this.fixed(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), x, y + h / 2, z, ry);
  }

  private sign(w: number, h: number, texture: THREE.Texture, x: number, y: number, z: number, ry = 0) {
    const mesh = panel(w, h, texture);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    this.group.add(mesh);
    return mesh;
  }

  /** Board on two posts, y is the board's middle */
  private board(w: number, h: number, texture: THREE.Texture, x: number, y: number, z: number, frame: string = C.wood) {
    this.block(w + 0.3, h + 0.3, 0.22, frame, x, y - h / 2 - 0.15, z, 0, false);
    for (const s of [-1, 1]) this.block(0.28, y - h / 2, 0.24, C.wood, x + s * (w / 2 - 0.5), 0, z);
    this.sign(w, h, texture, x, y, z + 0.12);
    for (const s of [-1, 1]) this.statics.add(box(w, 0.2, 0.07), C.woodLight, at(x, y + s * h * 0.32, z - 0.15));
    this.statics.add(rod([x - w * 0.42, y - h * 0.32, z - 0.16], [x + w * 0.42, y + h * 0.32, z - 0.16], 0.06, 6), C.woodLight);
  }

  private instanced(geometry: THREE.BufferGeometry, count: number) {
    const mesh = new THREE.InstancedMesh(geometry, this.paint, count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  // ---- ground

  private island() {
    // Solid middle for the physics, a little smaller than the land: two boxes and four corner cylinders
    const [hx, hz, r] = [ISLAND.hx - 6, ISLAND.hz - 6, ISLAND.r - 6];
    this.fixed(RAPIER.ColliderDesc.cuboid(hx - r, 2, hz), 0, -2, 0);
    this.fixed(RAPIER.ColliderDesc.cuboid(hx, 2, hz - r), 0, -2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.fixed(RAPIER.ColliderDesc.cylinder(2, r), sx * (hx - r), -2, sz * (hz - r));

    // Around it the real coast, down to the sea floor, as a net with two metre holes
    const cell = 2;
    const [nx, nz] = [(2 * FLOOR.hx) / cell + 1, (2 * FLOOR.hz) / cell + 1];
    const points = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const [x, z] = [i * cell - FLOOR.hx, j * cell - FLOOR.hz];
      points.set([x, groundHeight(x, z), z], (j * nx + i) * 3);
    }
    const index: number[] = [];
    for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
      const [x, z] = [(i + 0.5) * cell - FLOOR.hx, (j + 0.5) * cell - FLOOR.hz];
      if (roundRectDistance(x, z, { hx, hz, r }) < -cell) continue;
      const k = j * nx + i;
      index.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
    }
    this.physics.createCollider(RAPIER.ColliderDesc.trimesh(points, new Uint32Array(index), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.8));
  }

  private roads() {
    const dash = (x: number, z: number, angle: number) =>
      this.marks.add(box(1.9, 0.004, 0.2), C.roadLine, at(x, 0.012, z, -angle));
    const total = alongRoundRect(RING, 0).total;
    const count = Math.round(total / 4.2);
    for (let i = 0; i < count; i++) {
      const p = alongRoundRect(RING, (i / count) * total);
      dash(p.x, p.z, p.angle);
    }
    for (let x = -36; x <= 36; x += 4.2) if (Math.abs(x) > CROSS_W / 2 + 1) dash(x, CROSS_Z, 0);
    for (let z = 16; z < 29; z += 4.2) dash(0, z, Math.PI / 2);
    for (let z = -13; z > -29; z -= 4.2) dash(0, z, Math.PI / 2);
  }

  private dunesAndLogs() {
    for (const [x, z, r, h] of DUNES) {
      const ball = duneBall(r, h);
      this.fixed(RAPIER.ColliderDesc.ball(ball), x, h - ball, z);
    }
    for (const [x, z, angle] of LOGS) {
      this.statics.add(cyl(0.34, 0.34, 5.4, 9), C.wood, at(x, 0.02, z, angle, 1, 0, Math.PI / 2));
      for (const s of [-1, 1]) this.statics.add(cyl(0.28, 0.28, 0.03, 9), C.woodLight, at(x + s * 2.7 * Math.cos(angle), 0.02, z - s * 2.7 * Math.sin(angle), angle, 1, 0, Math.PI / 2));
      const half = angle / 2;
      const k = Math.SQRT1_2;
      this.physics.createCollider(
        RAPIER.ColliderDesc.capsule(2.5, 0.32).setTranslation(x, 0, z)
          .setRotation({ x: k * Math.sin(half), y: k * Math.sin(half), z: k * Math.cos(half), w: k * Math.cos(half) })
      );
    }
  }

  // ---- places

  private plaza() {
    // The name, as letters that fall over
    const line = (word: string, height: number, z: number, face: string, side: string) => {
      const glyphs = [...word].map((ch) => letter(ch, height, height * 0.34));
      const gap = height * 0.05;
      let x = -glyphs.reduce((sum, g) => sum + g.size.x + gap, -gap) / 2;
      for (const g of glyphs) {
        const geometry = tint(g.geometry, side);
        const normals = geometry.attributes.normal;
        const colors = geometry.attributes.color;
        const c = new THREE.Color(face);
        for (let i = 0; i < normals.count; i++) if (normals.getZ(i) > 0.9) colors.setXYZ(i, c.r, c.g, c.b);
        const mesh = new THREE.Mesh(geometry, this.paint);
        mesh.castShadow = mesh.receiveShadow = true;
        this.group.add(mesh);
        const { x: w, y: h, z: d } = g.size;
        this.props.add("letters", "wood", RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), 26, new THREE.Vector3(x + w / 2, h / 2 + 0.01, z), 0, Props.mesh(mesh));
        x += w + gap;
      }
    };
    line("SHIVANSH", 3.1, -5.2, C.cream, C.coral);
    line("MISHRA", 3.1, 0.4, C.cream, C.teal);

    const role = decal(15, 2.2, canvasTexture(1200, 176, (ctx, w, h) => write(ctx, `${person.role} at ${person.company}`, w / 2, h / 2, 104, C.cream, w, 700)));
    role.position.set(0, 0.045, 4.2);
    this.group.add(role);

    // Key caps to bump into: they double as the controls hint
    const cap = (label: string, x: number, z: number) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(1.35, 0.7, 1.35, 2, 0.14), [
        ...[0, 1].map(() => new THREE.MeshStandardMaterial({ color: "#e8d3b4" })),
        new THREE.MeshStandardMaterial({ map: canvasTexture(128, 128, signText([{ text: label, size: 76, y: 0.52 }], C.cream)) }),
        ...[0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: "#e8d3b4" })),
      ]);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      this.props.add("keys", "plastic", RAPIER.ColliderDesc.cuboid(0.67, 0.35, 0.67), 9, new THREE.Vector3(x, 0.36, z), 0, Props.mesh(mesh));
    };
    cap("W", -12.5, 2.6);
    ["A", "S", "D"].forEach((k, i) => cap(k, -14 + i * 1.5, 4.1));

    // Signpost at the crossroads
    const rows: [string, string, string][] = [["↑", "Projects", C.coral], ["←", "Career", C.teal], ["→", "Skills", C.pink], ["↓", "Contact", C.yellow]];
    this.block(0.3, 4.6, 0.3, C.wood, 14, 0, 3.6);
    rows.forEach(([arrow, text, color], i) => {
      const y = 4.2 - i * 0.92;
      this.block(3.5, 0.82, 0.14, color, 14, y - 0.41, 3.82, 0, false);
      this.sign(3.4, 0.72, canvasTexture(512, 108, (ctx, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, w, h);
        const ink = color === C.yellow ? C.ink : "#fff8ea";
        write(ctx, arrow, 60, h / 2, 80, ink);
        write(ctx, text, 118, h / 2, 76, ink, w - 140, 700, "left");
      }), 14, y, 3.9);
    });
  }

  private career() {
    jobs.forEach((job, i) => {
      const z = ARCH_Z[i];
      const x = -RING.hx;
      const color = JOB_COLORS[i];
      for (const s of [-1, 1]) {
        this.block(1.0, 0.7, 1.4, C.ink, x + s * 5.4, 0, z);
        this.block(0.7, 5.2, 0.9, color, x + s * 5.4, 0.7, z);
      }
      this.block(12.6, 2.2, 1.0, color, x, 5.2, z, 0, false);
      this.fixed(RAPIER.ColliderDesc.cuboid(6.3, 1.1, 0.5), x, 6.3, z);
      const name = canvasTexture(1220, 190, (ctx, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = C.cream;
        ctx.fillRect(0, 0, 290, h);
        write(ctx, job.when, 145, h / 2, 124, C.ink, 260);
        write(ctx, job.company, 330, h * 0.33, 84, "#fff8ea", w - 370, 800, "left");
        write(ctx, job.role, 330, h * 0.74, 58, "#fff8ea", w - 370, 600, "left");
      });
      // Readable from both directions
      this.sign(12.2, 1.9, name, x, 6.3, z + 0.52);
      this.sign(12.2, 1.9, name, x, 6.3, z - 0.52, Math.PI);
    });
  }

  private projects() {
    const loader = new THREE.TextureLoader();
    const W = 11;
    const H = W * (262 / 480);
    projects.forEach((project, i) => {
      const x = PROJECT_X[i];
      const z = BILLBOARD_Z;
      for (const s of [-1, 1]) this.block(0.55, 1.6, 0.55, C.ink, x + s * 3.8, 0, z);
      this.block(W + 0.5, H + 2.3, 0.4, C.ink, x, 1.5, z);
      const texture = loader.load(`./projects/${project.image}-720.webp`);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      this.sign(W, H, texture, x, 1.5 + 2.05 + H / 2, z + 0.22);
      this.sign(W, 1.7, canvasTexture(1024, 158, (ctx, w, h) => {
        ctx.fillStyle = C.yellow;
        ctx.fillRect(0, 0, w, h);
        write(ctx, project.title, 36, h / 2, 100, C.ink, w * 0.54, 800, "left");
        write(ctx, project.category, w - 36, h / 2, 54, C.ink, w * 0.38, 600, "right");
      }), x, 1.5 + 1.05, z + 0.22);
      this.scaffold(x, z - 0.2, W + 0.5, 1.5, H + 2.3, BACKS[i % BACKS.length]);
    });
  }

  /** What holds a billboard up, for those who look behind it */
  private scaffold(x: number, z: number, w: number, y: number, h: number, text: string) {
    const steel = "#8b8594";
    const add = (g: THREE.BufferGeometry, color: string, m?: THREE.Matrix4) => this.statics.add(g, color, m);
    for (let i = 0; i < 6; i++) add(box(0.12, h - 0.3, 0.14), steel, at(x + (i / 5 - 0.5) * (w - 0.5), y + h / 2, z - 0.07));
    for (const k of [0.07, 0.5, 0.93]) add(box(w - 0.2, 0.16, 0.12), steel, at(x, y + h * k, z - 0.2));
    for (const s of [-1, 1]) {
      const px = x + s * 3.8;
      // Leaning struts on concrete feet, and a cross between them
      add(rod([px, y + h * 0.93, z - 0.24], [px, 0.35, z - 2.5], 0.1, 8), steel);
      add(rod([px, y + h * 0.5, z - 0.24], [px, 1.9, z - 2.02], 0.06, 6), steel);
      this.block(0.9, 0.42, 0.9, "#a59d9c", px, 0, z - 2.5);
      add(rod([px, y + h * 0.5, z - 1.18], [px - s * 7.6, 0.5, z - 2.42], 0.035, 6), steel);
    }
    // Ladder
    for (const s of [-1, 1]) add(rod([x - 5.1 + s * 0.22, 0, z - 0.8], [x - 5.1 + s * 0.22, y + h, z - 0.3], 0.03, 6), C.yellow);
    for (let i = 1; i < 22; i++) {
      const k = i / 22;
      add(rod([x - 5.32, k * (y + h), z - 0.8 + 0.5 * k], [x - 4.88, k * (y + h), z - 0.8 + 0.5 * k], 0.022, 5), C.yellow);
    }
    // Power box with its cable, and a plank somebody wrote on
    add(new RoundedBoxGeometry(0.7, 0.95, 0.3, 2, 0.04), "#c9c2bb", at(x + 4.7, y + 1.4, z - 0.3));
    add(rod([x + 4.7, y + 0.95, z - 0.3], [x + 4.7, 0, z - 0.3], 0.035, 6), C.ink);
    add(box(6.3, 1.06, 0.08), C.woodLight, at(x, y + 2.55, z - 0.3, 0, 1, 0, 0.02));
    this.sign(6.1, 0.9, canvasTexture(976, 144, (ctx, cw, ch) => {
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(0, 0, cw, ch);
      write(ctx, text, cw / 2, ch / 2, 92, C.ink, cw * 0.92, 700);
    }), x, y + 2.55, z - 0.35, Math.PI).rotation.z = -0.02;
  }

  private contact() {
    // Boardwalk: every plank a little different
    const woods = [C.woodLight, "#a9683f", "#c08456", "#9c6240"];
    for (let row = 0; row < 22; row++) {
      let from = -33 - this.random() * 4;
      while (from < 33) {
        const to = Math.min(33, from + 4 + this.random() * 3);
        const a = Math.max(-33, from);
        this.ground.add(box(to - a - 0.05, 0.1, 0.5), woods[Math.floor(this.random() * 4)], at((a + to) / 2, (this.random() - 0.5) * 0.02, 38.8 + row * 0.55, (this.random() - 0.5) * 0.004));
        from = to;
      }
    }
    for (const x of [-32.6, -16.3, 0, 16.3, 32.6]) for (const z of [38.6, 50.6]) this.statics.add(cyl(0.2, 0.24, 1.1, 9), C.wood, at(x, 0.3, z));
    links.forEach((link, i) => {
      const x = LINK_X[i];
      const color = LINK_COLORS[link.id];
      this.block(4.2, 0.9, 1.8, C.cream, x, 0, LINK_Z);
      this.statics.add(new RoundedBoxGeometry(3.3, 3.3, 1.0, 3, 0.4), color, at(x, 2.55, LINK_Z));
      this.fixed(RAPIER.ColliderDesc.cuboid(1.65, 1.65, 0.5), x, 2.55, LINK_Z);
      const face = panel(2.3, 2.3, canvasTexture(256, 256, (ctx, w, h) => drawIcon(ctx, link.id, w / 2, h / 2, 236, "#fff8ea")), true);
      face.position.set(x, 2.55, LINK_Z + 0.52);
      this.group.add(face);
      this.sign(3.6, 0.6, canvasTexture(432, 72, signText([{ text: link.label, size: 60, y: 0.5 }], C.cream)), x, 0.45, LINK_Z + 0.91);
    });
  }

  private about() {
    const x = -23;
    const z = -11;
    this.board(6.4, 3.4, canvasTexture(1024, 544, (ctx, w, h) => {
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, w, h);
      write(ctx, "About me", w / 2, h * 0.24, 150, C.ink);
      write(ctx, "Python, JavaScript, Java, React", w / 2, h * 0.53, 66, C.teal, w * 0.88, 700);
      write(ctx, "AWS certified", w / 2, h * 0.75, 66, C.coral, w * 0.88, 700);
    }), x, 3.1, z);
    // Tent
    const tent = new THREE.Shape([[-2.1, 0], [2.1, 0], [0, 2.7]].map(([a, b]) => new THREE.Vector2(a, b)));
    this.statics.add(new THREE.ExtrudeGeometry(tent, { depth: 3.8, bevelEnabled: false }), C.coral, at(x - 9, 0, z + 0.4, 0.5));
    const door = new THREE.Shape([[-0.8, 0], [0.8, 0], [0, 1.9]].map(([a, b]) => new THREE.Vector2(a, b)));
    this.statics.add(new THREE.ShapeGeometry(door), C.ink, at(x - 9 + Math.sin(0.5) * 3.83, 0, z + 0.4 + Math.cos(0.5) * 3.83, 0.5));
    this.fixed(RAPIER.ColliderDesc.cuboid(1.8, 1.2, 1.9), x - 9 + Math.sin(0.5) * 1.9, 1.2, z + 0.4 + Math.cos(0.5) * 1.9, 0.5);
    // Camp fire
    const { x: fx, z: fz } = FIRE;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      this.statics.add(blob(0.28, 0), C.rock, at(fx + Math.cos(a) * 0.85, 0.1, fz + Math.sin(a) * 0.85, a));
    }
    for (let i = 0; i < 3; i++) this.statics.add(cyl(0.1, 0.1, 1.2, 6), C.wood, at(fx, 0.2, fz, i * 1.05, 1, 0, Math.PI / 2));
    this.fixed(RAPIER.ColliderDesc.cylinder(0.3, 0.8), fx, 0.3, fz);
    this.group.add(buildFire());
    this.lights.push({ x: fx, z: fz, reach: 11, color: "#ff7a2a", power: 9 });
    this.statics.add(cyl(0.3, 0.3, 2.4, 8), C.wood, at(fx + 0.4, 0.3, fz - 2, 0.2, 1, 0, Math.PI / 2));
  }

  private education() {
    const x = -23;
    const z = 21;
    // Mortarboard on a pile of books
    const books: [number, number, string, number][] = [[5, 3.6, C.teal, 0.08], [4.5, 3.3, C.pink, -0.1], [4.1, 3.0, C.yellow, 0.05]];
    books.forEach(([w, d, color, turn], i) => {
      const y = i * 0.72;
      this.block(w, 0.7, d, color, x, y, z, turn);
      this.statics.add(box(w - 0.2, 0.46, 0.1), C.cream, at(x + Math.sin(turn) * (d / 2), y + 0.35, z + Math.cos(turn) * (d / 2) + 0.0, turn));
    });
    const top = 2.16;
    this.statics.add(cyl(1.0, 1.12, 0.85, 14), C.ink, at(x, top + 0.42, z));
    this.statics.add(box(3.1, 0.16, 3.1), C.ink, at(x, top + 0.95, z, Math.PI / 4 + 0.15, 1, 0.1));
    this.statics.add(cyl(0.12, 0.12, 0.1, 8), C.yellow, at(x, top + 1.08, z));
    this.statics.add(rod([x, top + 1.1, z], [x + 1.5, top + 0.92, z + 0.75], 0.035), C.yellow);
    this.statics.add(rod([x + 1.5, top + 0.92, z + 0.75], [x + 1.5, top + 0.1, z + 0.78], 0.035), C.yellow);
    this.statics.add(cyl(0.06, 0.16, 0.5, 7), C.yellow, at(x + 1.5, top - 0.1, z + 0.78));
    this.fixed(RAPIER.ColliderDesc.cylinder(0.6, 1.1), x, top + 0.6, z);
    this.board(4.4, 1.7, canvasTexture(704, 272, signText([
      { text: "BTech", size: 112, y: 0.32 }, { text: "Computer Science, KIIT", size: 60, y: 0.74, fill: C.teal, weight: 700 },
    ], C.cream)), x + 6.6, 1.9, z + 0.6);
  }

  private skills() {
    const { x, z } = SKILL_CRATES;
    const size = 1.6;
    const colors = [C.teal, C.coral, C.yellow, C.pink, C.leaf];
    let n = 0;
    [5, 4, 2].forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const text = skills[n];
        const color = colors[(n * 2 + row) % colors.length];
        n++;
        const ink = color === C.yellow ? C.ink : "#fff8ea";
        const texture = canvasTexture(256, 256, (ctx, w, h) => {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "rgba(45,27,51,.28)";
          ctx.lineWidth = 16;
          ctx.strokeRect(8, 8, w - 16, h - 16);
          write(ctx, text, w / 2, h / 2, 74, ink, w * 0.8);
        });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial({ map: texture }));
        mesh.castShadow = mesh.receiveShadow = true;
        this.group.add(mesh);
        this.props.add("crates", "wood", RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2), 12,
          new THREE.Vector3(x + (i - (count - 1) / 2) * (size + 0.07), size / 2 + row * (size + 0.01) + 0.01, z), 0, Props.mesh(mesh));
      }
    });
    this.board(6.2, 1.5, canvasTexture(992, 240, signText([{ text: "Skills: smash through", size: 104, y: 0.5 }], C.cream)), x, 6.4, z - 4.2);
  }

  private bowling() {
    const { x, ballZ, pinZ, width } = BOWLING;
    const from = pinZ - 5;
    const to = ballZ + 3;
    const mid = (from + to) / 2;
    this.ground.add(box(width, 0.02, to - from), C.woodLight, at(x, 0.03, mid));
    for (let i = 1; i < 6; i++) this.ground.add(box(0.05, 0.02, to - from), C.wood, at(x - width / 2 + i, 0.034, mid));
    for (const s of [-1, 1]) this.block(0.35, 0.55, to - from, C.teal, x + s * (width / 2 + 0.18), 0, mid);
    this.block(width + 0.8, 2.2, 0.4, C.teal, x, 0, from);
    for (const s of [-1, 1]) this.block(0.35, 5.6, 0.35, C.ink, x + s * 3, 0, from - 0.4);
    this.block(8.4, 2.1, 0.3, C.ink, x, 3.9, from - 0.2, 0, false);
    this.sign(8.1, 1.8, canvasTexture(1152, 256, signText([{ text: "Bug bowling", size: 190, y: 0.5, fill: C.cream }], C.coral)), x, 4.95, from);

    const ball = new THREE.Mesh(tint(new THREE.SphereGeometry(1, 24, 16), C.ink), this.paint);
    const holes = new Batch();
    for (const [a, b] of [[-0.18, 0.9], [0.18, 0.9], [0, 0.65]]) {
      const dir = new THREE.Vector3(a, b, 0.5).normalize();
      holes.add(new THREE.SphereGeometry(0.11, 8, 6), C.cream, at(dir.x * 0.94, dir.y * 0.94, dir.z * 0.94));
    }
    ball.add(new THREE.Mesh(holes.merged()[0], this.paint));
    ball.castShadow = ball.receiveShadow = true;
    this.group.add(ball);
    this.props.add("bowling", "thud", RAPIER.ColliderDesc.ball(1).setRestitution(0.1), 70, new THREE.Vector3(x, 1.02, ballZ), 0, Props.mesh(ball));

    // Pins shaped like bugs
    const profile = [[0, 0], [0.3, 0], [0.42, 0.45], [0.36, 0.95], [0.2, 1.25], [0.27, 1.5], [0.2, 1.72], [0, 1.8]].map(([a, b]) => new THREE.Vector2(a, b));
    const bug = new Batch();
    bug.add(new THREE.LatheGeometry(profile, 12), C.leafLight, at(0, -0.9, 0));
    bug.add(new THREE.LatheGeometry([[0.4, 0.62], [0.41, 0.72], [0.39, 0.8]].map(([a, b]) => new THREE.Vector2(a + 0.015, b)), 12), C.ink, at(0, -0.9, 0));
    for (const s of [-1, 1]) {
      bug.add(new THREE.SphereGeometry(0.1, 8, 6), "#ffffff", at(s * 0.12, 0.62, 0.22));
      bug.add(new THREE.SphereGeometry(0.05, 6, 5), C.ink, at(s * 0.12, 0.62, 0.31));
      bug.add(rod([s * 0.08, 0.84, 0], [s * 0.24, 1.12, 0.05], 0.022, 5), C.ink);
      bug.add(blob(0.05, 0), C.coral, at(s * 0.24, 1.13, 0.05));
    }
    const pins = this.instanced(bug.merged()[0], 10);
    let i = 0;
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k <= row; k++) {
        const p = new THREE.Vector3(x + (k - row / 2) * 1.3, 0.92, pinZ - row * 1.1);
        this.props.add("bowling-pins", "pin", RAPIER.ColliderDesc.cylinder(0.9, 0.36), 2.2, p, 0, Props.instance(pins, i++));
      }
    }
  }

  private ramp() {
    const { x, z, landX } = RAMP;
    const wedge = (x0: number, x1: number, h: number, w: number, color: string) => {
      // Slope from ground level at x0 up to h at x1
      const points = [[x0, 0], [x1, 0], [x1, h]].flatMap(([px, py]) => [[px, py, -w / 2], [px, py, w / 2]]).flat();
      this.physics.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(points))!.setTranslation(0, 0, z).setFriction(0.9));
      const side = new THREE.Shape([[x0, 0], [x1, 0], [x1, h]].map(([a, b]) => new THREE.Vector2(a, b)));
      const g = new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: false });
      this.statics.add(g, color, at(0, 0, z - w / 2));
      const angle = Math.atan2(h, x1 - x0);
      const length = Math.hypot(h, x1 - x0);
      for (let k = 1; k < 4; k++) {
        const t = k / 4;
        this.statics.add(box(length * 0.1, 0.02, w * 0.8), C.cream, at(x0 + (x1 - x0) * t, h * t + 0.012, z, 0, 1, 0, x1 > x0 ? angle : angle - Math.PI));
      }
    };
    wedge(x - 3, x + 2.4, 1.55, 5, C.coral);
    // Landing slope, high side facing the jump
    wedge(landX + 3.4, landX - 2, 1.4, 6, C.teal);

    const barrel = new Batch();
    barrel.add(cyl(0.45, 0.45, 1.2, 14), C.coral);
    for (const y of [-0.3, 0.3]) barrel.add(cyl(0.48, 0.48, 0.12, 14), C.cream, at(0, y, 0));
    const barrels = this.instanced(barrel.merged()[0], 6);
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Vector3(x + 5 + (i % 2) * 1.5, 0.61, z - 2 + Math.floor(i / 2) * 2);
      this.props.add("barrels", "plastic", RAPIER.ColliderDesc.cylinder(0.6, 0.47), 8, p, 0, Props.instance(barrels, i));
    }
  }

  private startLine() {
    const x = RING.hx;
    for (const s of [-1, 1]) this.block(0.6, 6, 0.6, C.ink, x + s * 5, 0, 0);
    this.block(10.6, 1.5, 0.5, C.ink, x, 4.9, 0, 0, false);
    this.sign(10.2, 1.3, canvasTexture(1020, 130, (ctx, w, h) => {
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, w, h);
      const s = h / 4;
      ctx.fillStyle = C.ink;
      for (let i = 0; i < w / s; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 && (i < 7 || i * s > w - 7 * s)) ctx.fillRect(i * s, j * s, s, s);
      write(ctx, "Start / Finish", w / 2, h / 2, 92, C.ink, w * 0.5);
    }), x, 5.65, 0.27);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++)
      if ((i + j) % 2) this.marks.add(box(ROAD_W / 12, 0.004, 0.62), C.cream, at(x - ROAD_W / 2 + (i + 0.5) * (ROAD_W / 12), 0.013, (j - 0.5) * 0.62));

    const cone = new Batch();
    cone.add(box(0.7, 0.08, 0.7), C.ink, at(0, -0.41, 0));
    cone.add(cyl(0.06, 0.27, 0.85, 12), C.coral, at(0, 0.02, 0));
    cone.add(cyl(0.135, 0.19, 0.2, 12), C.cream, at(0, 0.08, 0));
    const spots: [number, number][] = [
      [39.6, 5], [39.6, 8.5], [48.4, 5], [48.4, 8.5], [39.6, -5], [48.4, -5],
      [-39.5, 9], [-48.6, 8], [14.5, 20], [14.5, 26], [-3.8, 27], [3.8, 27], [-4, -27], [4, -27],
    ];
    const cones = this.instanced(cone.merged()[0], spots.length);
    spots.forEach(([cx, cz], i) =>
      this.props.add("cones", "plastic", RAPIER.ColliderDesc.cylinder(0.44, 0.27), 3, new THREE.Vector3(cx, 0.46, cz), 0, Props.instance(cones, i)));
  }

  /** Brick wall across the road to Career: the way in is through it */
  private wall() {
    const w = 1.1;
    const h = 0.52;
    const rows = 5;
    const perRow = 6;
    const spots: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < perRow; i++) spots.push(new THREE.Vector3(-29, h / 2 + r * (h + 0.004) + 0.005, CROSS_Z + (i - (perRow - 1) / 2) * (w + 0.02) + (r % 2 ? 0.27 : -0.27)));
    const mesh = this.instanced(tint(new RoundedBoxGeometry(0.6, h, w, 1, 0.05), "#ffffff"), spots.length);
    const shades = ["#d8573c", "#e4694a", "#c94a34"];
    spots.forEach((p, i) => {
      mesh.setColorAt(i, new THREE.Color(shades[i % 3]));
      this.props.add("bricks", "brick", RAPIER.ColliderDesc.cuboid(0.3, h / 2, w / 2), 5, p, 0, Props.instance(mesh, i));
    });
  }

  // ---- scenery

  private lamps() {
    const heads = new Batch();
    const track = grow(RING, ROAD_W / 2 + 1.3);
    const total = alongRoundRect(track, 0).total;
    const count = 18;
    for (let i = 0; i < count; i++) {
      const p = alongRoundRect(track, ((i + 0.5) / count) * total);
      if (places.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 4.2)) continue;
      const inward = p.angle + Math.PI / 2;
      const [ix, iz] = [Math.cos(inward), Math.sin(inward)];
      this.statics.add(cyl(0.09, 0.13, 5, 7), C.ink, at(p.x, 2.5, p.z));
      this.statics.add(rod([p.x, 4.95, p.z], [p.x + ix * 1.5, 5.15, p.z + iz * 1.5], 0.07), C.ink);
      this.statics.add(cyl(0.12, 0.42, 0.28, 10), C.ink, at(p.x + ix * 1.5, 5.12, p.z + iz * 1.5));
      heads.add(new THREE.SphereGeometry(0.27, 10, 6), "#ffffff", at(p.x + ix * 1.5, 4.96, p.z + iz * 1.5));
      this.lights.push({ x: p.x + ix * 1.5, z: p.z + iz * 1.5, reach: 11, color: "#ffb765", power: 4.5 });
      this.fixed(RAPIER.ColliderDesc.cylinder(2.5, 0.14), p.x, 2.5, p.z);
    }
    for (const g of heads.merged()) this.group.add(new THREE.Mesh(g, this.lampMaterial));
  }

  private greenery() {
    const r = this.random;
    const taken: [number, number, number][] = [];
    /** Free spot: off the roads, away from places, and nothing tall right in front of them */
    const free = (x: number, z: number, size: number, tall: number) => {
      if (onRoad(x, z, size + 1.2)) return false;
      if (Math.abs(x) < 17 && z > -9 && z < 8) return false; // the name
      if (x > 13 && x < 38 && z > 18 && z < 28) return false; // ramp
      if (x > 52 && z > -18 && z < 27) return false; // bowling and logs
      if (Math.abs(x) < 34 && z > 38) return false; // contact shore
      if (Math.abs(x) < 46 && z < -36 && z > -48) return false; // billboards
      if (x > -36 && x < -13 && z > -16 && z < -2) return false; // camp
      if (x > -28 && x < -13 && z > 16 && z < 29) return false; // books
      if (x > 16 && x < 30 && z > -18 && z < 0) return false; // crates
      if (x < -38 && x > -50 && z > -22 && z < 8) return false; // arches
      if (DUNES.some(([dx, dz, dr]) => Math.hypot(dx - x, dz - z) < dr + size)) return false;
      if (places.some((p) => Math.hypot(p.x - x, p.z - z) < 5 + size)) return false;
      if (COFFEES.some(([cx, , cz]) => Math.hypot(cx - x, cz - z) < 2.5 + size)) return false;
      if (KEEP_FREE.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr + size)) return false;
      if (taken.some(([tx, tz, ts]) => Math.hypot(tx - x, tz - z) < ts + size)) return false;
      for (let d = 1; d < tall; d++) if (onRoad(x, z - d, 0) || KEEP_FREE.some(([kx, kz]) => Math.hypot(kx - x, kz - z + d) < 1.5) || places.some((p) => Math.hypot(p.x - x, p.z - z + d) < 3)) return false;
      return true;
    };
    const scatter = (tries: number, size: number, tall: number, edge: [number, number], plant: (x: number, z: number) => void) => {
      for (let i = 0; i < tries; i++) {
        const x = (r() * 2 - 1) * (ISLAND.hx + 8);
        const z = (r() * 2 - 1) * (ISLAND.hz + 6);
        const d = coast(x, z);
        if (d < edge[0] || d > edge[1] || !free(x, z, size, tall)) continue;
        taken.push([x, z, size]);
        plant(x, z);
      }
    };

    /** Crown of leaf balls on branches that reach into them */
    const tree = (x: number, z: number, colors: string[], size: number) => {
      const h = 2.3 + r() * 1.1;
      const lean = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
      const top: [number, number, number] = [x + lean[0], h, z + lean[1]];
      this.statics.add(cyl(0.24, 0.52, 0.5, 9), C.wood, at(x, 0.2, z));
      this.statics.add(rod([x, 0.2, z], top, 0.24, 9), C.wood);
      this.fixed(RAPIER.ColliderDesc.cylinder(h / 2, 0.3), x, h / 2, z);
      const parts: [number, number, number, number][] = [[0, 0.75, 0, 1], [0.95, 0.35, 0.3, 0.78], [-0.9, 0.42, 0.42, 0.74], [0.12, 0.5, -0.95, 0.76], [-0.35, 1.25, -0.1, 0.7], [0.55, 1.05, -0.45, 0.62]];
      this.crowns.push({ x, y: h, z, size: size * 1.5, colors });
      const turn = r() * 6;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      parts.forEach(([a, b, c, k], i) => {
        const [px, pz] = [top[0] + (a * cos - c * sin) * size, top[2] + (a * sin + c * cos) * size];
        const py = h + b * size;
        this.statics.add(rod(top, [(top[0] + px) / 2 + (px - top[0]) * 0.25, (h + py) / 2 + 0.1, (top[2] + pz) / 2 + (pz - top[2]) * 0.25], 0.1, 6), C.wood);
        this.foliage.add(px, py, pz, size * k * (0.95 + r() * 0.15), colors[i % colors.length], r() * 6);
      });
    };
    const kinds = [["#e0567f", "#f07a9e", "#c93f6d"], ["#3f7a2c", "#5b9436", "#2f6428"], ["#5f9a34", "#7fae3c", "#4a8230"], ["#d9772b", "#e8963a", "#c45f24"]];
    scatter(420, 2.3, 7, [-60, -9], (x, z) => {
      const k = r();
      tree(x, z, kinds[k < 0.34 ? 0 : k < 0.62 ? 1 : k < 0.84 ? 2 : 3], 1.45 + r() * 0.5);
    });

    // Palms on the beach
    const palms: THREE.Matrix4[] = [];
    const palm = (x: number, z: number) => {
      const lean = (r() - 0.5) * 1.1;
      const h = 4.2 + r() * 1.8;
      let prev: [number, number, number] = [x, -0.1, z];
      const rings = 9;
      for (let k = 1; k <= rings; k++) {
        const t = k / rings;
        const next: [number, number, number] = [x + lean * t * t * 1.6, h * t, z + lean * t * t * 0.6];
        // Each piece flares at the top, like old leaf scars
        const g = cyl(0.21 - t * 0.075, 0.165 - t * 0.06, 1, 9);
        const [dx, dy, dz] = [next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]];
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        this.statics.add(g, k % 2 ? "#a87650" : "#8f6244", new THREE.Matrix4().compose(
          new THREE.Vector3((prev[0] + next[0]) / 2, (prev[1] + next[1]) / 2, (prev[2] + next[2]) / 2), q, new THREE.Vector3(1, Math.hypot(dx, dy, dz) * 1.02, 1)));
        prev = next;
      }
      this.fixed(RAPIER.ColliderDesc.cylinder(1.5, 0.22), x, 1.5, z);
      palms.push(at(...prev, r() * 6, 0.92 + r() * 0.25));
      for (let k = 0; k < 4; k++) this.statics.add(new THREE.SphereGeometry(0.17, 9, 7), "#6b4128", at(prev[0] + Math.cos(k * 1.7) * 0.24, prev[1] - 0.16, prev[2] + Math.sin(k * 1.7) * 0.24));
    };
    scatter(420, 2.2, 5, [-7, -2.5], palm);
    for (const [x, z] of ISLET_PALMS) palm(x, z);
    const fronds = new THREE.InstancedMesh(palmGeometry(), palmMaterial(), palms.length);
    palms.forEach((m, i) => fronds.setMatrixAt(i, m));
    fronds.castShadow = fronds.receiveShadow = true;
    this.group.add(fronds);

    // Rocks in twos and threes, and bushes
    const stones = ["#9b8577", "#8a7a74", "#a88f78"];
    scatter(230, 1, 0, [-70, -3], (x, z) => {
      const s = 0.5 + r() * 0.9;
      if (r() < 0.4) {
        this.statics.addTinted(rock(r, stones[Math.floor(r() * 3)], at(x, s * 0.22, z, r() * 6, [s * 1.25, s * 0.85, s], r() * 0.4)));
        this.fixed(RAPIER.ColliderDesc.ball(s * 0.9), x, s * 0.1, z);
        for (let k = 0; k < 3; k++) {
          const a = r() * 6;
          const small = s * (0.18 + r() * 0.24);
          this.statics.addTinted(rock(r, stones[Math.floor(r() * 3)], at(x + Math.cos(a) * s * 1.35, small * 0.3, z + Math.sin(a) * s * 1.35, r() * 6, small, r())));
        }
      } else {
        const color = r() < 0.3 ? "#d9577f" : r() < 0.65 ? "#6fa03c" : "#57913f";
        this.foliage.add(x, s * 0.42, z, s * 0.92, color, r() * 6);
        this.foliage.add(x + s * 0.75, s * 0.28, z + 0.25, s * 0.62, color, r() * 6);
      }
    });
  }

  private placePads() {
    const geometry = new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2);
    for (const p of places) {
      const mesh = new THREE.Mesh(geometry, this.padIdle);
      mesh.position.set(p.x, 0.05, p.z);
      mesh.renderOrder = 1;
      this.pads.set(p.id, mesh);
      this.group.add(mesh);
    }
  }

  private placeCoffees() {
    const cup = new Batch();
    cup.add(cyl(0.42, 0.3, 0.95, 14), C.cream);
    cup.add(cyl(0.415, 0.345, 0.42, 14), C.wood, at(0, 0.02, 0, 0, 1.03));
    cup.add(cyl(0.46, 0.46, 0.1, 14), C.coral, at(0, 0.5, 0));
    cup.add(cyl(0.36, 0.42, 0.12, 14), C.coral, at(0, 0.6, 0));
    const geometry = cup.merged()[0];
    for (const [x, y, z] of COFFEES) {
      const mesh = new THREE.Mesh(geometry, this.paint);
      mesh.castShadow = true;
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.coffees.push({ mesh, x, y, z, taken: false });
    }
  }

  // ---- per frame

  setNight(n: number) {
    this.details.setNight(n);
    this.coast.setNight(n);
    this.lampMaterial.color.set("#ffe2ae").multiplyScalar(0.8 + n * 5);
    setSignGlow(n);
  }

  setActivePad(id: string | null) {
    for (const [key, mesh] of this.pads) mesh.material = key === id ? this.padActive : this.padIdle;
  }

  /** True once, when the car gets to the chest */
  openChest(x: number, z: number) {
    if (this.coast.opened || Math.hypot(x - CHEST.x, z - CHEST.z) > 4) return false;
    return (this.coast.opened = true);
  }

  update(time: number, dt: number, activePad: string | null, car: THREE.Vector3, v: { x: number; z: number }, camera: THREE.Camera, splash: (x: number, z: number, power: number) => void, dig: (x: number, y: number, z: number) => void) {
    this.details.update(time, dt, activePad);
    this.coast.update(time, dt, car, camera, splash);
    this.crabs.update(dt, car, Math.hypot(v.x, v.z), dig);
    this.life.update(time, dt, car, v.x, v.z);
    this.globe.update(dt);
    for (const c of this.coffees) {
      if (c.taken) continue;
      c.mesh.position.y = c.y + Math.sin(time * 2 + c.x) * 0.14;
      c.mesh.rotation.set(0.18, time * 1.4, 0);
    }
    if (activePad) this.pads.get(activePad)!.rotation.y = time * 0.7;
  }
}
