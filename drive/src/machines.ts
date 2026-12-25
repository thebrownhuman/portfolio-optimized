// Machines that never stop: the arm that stamps invoices, the crane beside the skills, and a
// book that reads itself
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Site } from "./details";
import { Batch, at, box, cyl, rod } from "./geo";
import { BOOK, CRANE, STAMPER } from "./layout";
import { C } from "./palette";
import { solid } from "./shaders";
import { canvasTexture, write } from "./text";

const STEEL = "#8b8594";
const ease = (u: number) => u * u * (3 - 2 * u);

/** Value of a line of keys at time u, slow at every one of them: [time, value] */
export function keyed(keys: [number, number][], u: number) {
  const i = keys.findIndex(([t]) => t > u);
  if (i <= 0) return (i === 0 ? keys[0] : keys[keys.length - 1])[1];
  const [[ta, a], [tb, b]] = [keys[i - 1], keys[i]];
  return a + (b - a) * ease((u - ta) / (tb - ta));
}

/** Angles of a two-part arm whose hand has to be `r` away and `h` above the shoulder */
export function reach(r: number, h: number, upper: number, lower: number): [shoulder: number, elbow: number] {
  const d = Math.min(Math.hypot(r, h), upper + lower - 1e-4);
  const at = (a: number, b: number, c: number) => Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - c * c) / (2 * a * b))));
  return [Math.atan2(h, r) + at(upper, d, lower), at(upper, lower, d) - Math.PI];
}

// ---- the arm that stamps invoices

const STAMP_TIME = 3;
const BELT = { y: 0.95, pitch: 1.15, length: 5 };
const [UPPER, LOWER] = [1.25, 1.2];
/** Turned to the ink, then to the sheet; hand down on both */
const TURN: [number, number][] = [[0, 0.95], [0.2, 0.95], [0.42, 0], [0.62, 0], [0.86, 0.95], [1, 0.95]];
const HAND: [number, number][] = [[0, 0.85], [0.09, 0.12], [0.2, 0.75], [0.42, 0.85], [0.5, 0], [0.62, 0.75], [1, 0.85]];
const MOVE: [number, number][] = [[0, 0], [0.62, 0], [0.9, 1], [1, 1]];

/** Where everything is: turn of the arm, height of the hand over the belt, how far the belt went, sheets stamped so far */
export function stamping(time: number) {
  const round = Math.floor(time / STAMP_TIME);
  const u = time / STAMP_TIME - round;
  return { turn: keyed(TURN, u), hand: keyed(HAND, u), belt: round + keyed(MOVE, u), stamped: round + (u >= 0.5 ? 1 : 0) };
}

class Stamper {
  private arm = new THREE.Group();
  private upper: THREE.Mesh;
  private lower: THREE.Mesh;
  private hand: THREE.Mesh;
  private sheets: THREE.InstancedMesh[];
  private done = 0;

  constructor(site: Site, material: THREE.Material) {
    const { x, z } = STAMPER;
    const { statics } = site;
    // Belt between two boxes: blank invoices come out of one and go into the other
    statics.add(box(BELT.length, 0.16, 1.3), C.ink, at(x, BELT.y - 0.12, z));
    for (const s of [-1, 1]) {
      statics.add(box(BELT.length, 0.3, 0.1), C.yellow, at(x, BELT.y - 0.16, z + s * 0.7));
      statics.add(box(1.1, 1.5, 1.6), s < 0 ? C.teal : C.coral, at(x + s * (BELT.length / 2 + 0.35), 0.75, z));
      statics.add(box(0.06, 0.34, 1.24), C.ink, at(x + s * (BELT.length / 2 - 0.21), BELT.y + 0.16, z));
      for (const k of [-1, 1]) statics.add(box(0.14, 0.75, 0.14), STEEL, at(x + s * 1.3, 0.37, z + k * 0.6));
    }
    statics.add(cyl(0.5, 0.62, 0.5, 18), C.ink, at(x, 0.25, z - 1.7));
    statics.add(cyl(0.4, 0.44, 0.3, 18), STEEL, at(x, 0.62, z - 1.7));
    // Ink pad on its own little table
    const [ix, iz] = [x + Math.sin(0.95) * 1.7, z - 1.7 + Math.cos(0.95) * 1.7];
    statics.add(box(0.12, 0.92, 0.12), STEEL, at(ix, 0.46, iz));
    statics.add(box(0.62, 0.12, 0.62), C.ink, at(ix, BELT.y - 0.02, iz));
    statics.add(box(0.5, 0.05, 0.5), "#c22c3c", at(ix, BELT.y + 0.06, iz));
    site.fixed(RAPIER.ColliderDesc.cuboid(BELT.length / 2 + 0.9, 0.75, 0.8), x, 0.75, z);
    site.fixed(RAPIER.ColliderDesc.cylinder(0.9, 0.6), x, 0.9, z - 1.7);

    const part = (build: (b: Batch) => void) => {
      const b = new Batch();
      build(b);
      const mesh = new THREE.Mesh(b.merged()[0], material);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    // Parts point along +z, joints turn around x
    const joint = (b: Batch, r: number, w: number, z = 0) => b.add(cyl(r, r, w, 16), C.ink, at(0, 0, z, 0, 1, 0, Math.PI / 2));
    this.upper = part((b) => {
      joint(b, 0.24, 0.5);
      b.add(box(0.3, 0.3, UPPER), C.coral, at(0, 0, UPPER / 2));
    });
    this.lower = part((b) => {
      joint(b, 0.19, 0.42);
      b.add(box(0.22, 0.24, LOWER), C.coral, at(0, 0, LOWER / 2));
      b.add(box(0.24, 0.06, LOWER * 0.7), C.cream, at(0, 0.1, LOWER / 2));
    });
    this.hand = part((b) => {
      joint(b, 0.13, 0.32);
      b.add(cyl(0.09, 0.09, 0.3, 12), STEEL, at(0, -0.18, 0));
      b.add(cyl(0.29, 0.29, 0.14, 20), C.wood, at(0, -0.38, 0));
      b.add(cyl(0.27, 0.27, 0.05, 20), "#c22c3c", at(0, -0.47, 0));
    });
    this.lower.position.z = UPPER;
    this.hand.position.z = LOWER;
    this.lower.add(this.hand);
    this.upper.add(this.lower);
    this.upper.position.y = 1.05;
    this.upper.rotation.order = "YXZ";
    this.arm.add(this.upper);
    this.arm.position.set(x, 0, z - 1.7);
    site.group.add(this.arm);

    // One picture with two sheets: left before, right after
    const map = canvasTexture(512, 360, (ctx, w, h) => {
      ctx.fillStyle = "#fffdf6";
      ctx.fillRect(0, 0, w, h);
      for (const left of [0, w / 2]) {
        write(ctx, "INVOICE", left + 24, 40, 40, C.ink, 200, 800, "left");
        ctx.fillStyle = "#b9b2ac";
        for (let i = 0; i < 6; i++) ctx.fillRect(left + 24, 84 + i * 30, [200, 170, 206, 140, 190, 90][i], 10);
        ctx.fillStyle = C.teal;
        ctx.fillRect(left + 130, 290, 100, 26);
      }
      ctx.translate(w * 0.75, h * 0.55);
      ctx.rotate(-0.28);
      ctx.strokeStyle = "#d3303f";
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.stroke();
      write(ctx, "PAID", 0, 4, 74, "#d3303f", 150);
    });
    const paper = solid(new THREE.MeshStandardMaterial({ map, roughness: 0.9 }), "paper", 0);
    this.sheets = [0, 0.5].map((from) => {
      const g = new THREE.PlaneGeometry(0.78, 1.08).rotateX(-Math.PI / 2);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, from + uv.getX(i) / 2);
      const mesh = new THREE.InstancedMesh(g, paper, 6);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      site.group.add(mesh);
      return mesh;
    });
  }

  /** True in the moment the stamp comes down */
  update(time: number) {
    const { turn, hand, belt, stamped } = stamping(time);
    this.arm.rotation.y = turn;
    const [shoulder, elbow] = reach(1.7, BELT.y + hand + 0.5 - 1.05, UPPER, LOWER);
    this.upper.rotation.x = -shoulder;
    this.lower.rotation.x = -elbow;
    // The stamp always hangs straight down
    this.hand.rotation.x = shoulder + elbow;
    const n = [0, 0];
    for (let k = -2; k <= 2; k++) {
      const sheet = Math.round(belt) + k;
      const x = (belt - sheet) * BELT.pitch;
      if (Math.abs(x) > BELT.length / 2 - 0.2) continue;
      const kind = sheet < stamped ? 1 : 0;
      this.sheets[kind].setMatrixAt(n[kind]++, m.makeTranslation(STAMPER.x + x, BELT.y - 0.02, STAMPER.z));
    }
    this.sheets.forEach((mesh, i) => {
      mesh.count = n[i];
      mesh.instanceMatrix.needsUpdate = true;
    });
    const hit = stamped > this.done && this.done > 0;
    this.done = stamped;
    return hit;
  }
}

const m = new THREE.Matrix4();

// ---- the crane

const TRIP = 13;
const CRATE = 1.5;
const LIFTED = 4.3;

/** Direction of the jib and height of the crate over the ground; it goes from one stand to the other and back */
export function craning(time: number) {
  const trip = Math.floor(time / TRIP);
  const u = time / TRIP - trip;
  const [from, to] = trip % 2 ? [CRANE.stands[1], CRANE.stands[0]] : [CRANE.stands[0], CRANE.stands[1]];
  return {
    angle: keyed([[0, from], [0.3, from], [0.68, to], [1, to]], u),
    height: keyed([[0, CRANE.stand], [0.08, CRANE.stand], [0.32, LIFTED], [0.66, LIFTED], [0.94, CRANE.stand], [1, CRANE.stand]], u),
  };
}

class Crane {
  private jib: THREE.Mesh;
  private cable: THREE.Mesh;
  private crate: THREE.Mesh;
  private sway = 0;
  private pace = 0;
  private last = 0;

  constructor(site: Site, material: THREE.Material) {
    const { x, z, height } = CRANE;
    const { statics } = site;
    statics.add(box(1.7, 0.4, 1.7), "#a59d9c", at(x, 0.2, z));
    const w = 0.34;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) statics.add(box(0.1, height - 0.6, 0.1), C.yellow, at(x + sx * w, 0.4 + (height - 0.6) / 2, z + sz * w));
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const [y0, y1] = [i, i + 1].map((k) => 0.4 + (k / steps) * (height - 0.6));
      for (const s of [-1, 1]) {
        const flip = (i % 2 ? 1 : -1) * w;
        statics.add(rod([x - flip, y0, z + s * w], [x + flip, y1, z + s * w], 0.035, 5), C.yellow);
        statics.add(rod([x + s * w, y0, z - flip], [x + s * w, y1, z + flip], 0.035, 5), C.yellow);
      }
    }
    site.fixed(RAPIER.ColliderDesc.cuboid(0.85, height / 2, 0.85), x, height / 2, z);
    for (const angle of CRANE.stands) {
      const [sx, sz] = [x + Math.sin(angle) * CRANE.reach, z + Math.cos(angle) * CRANE.reach];
      statics.add(box(1.9, CRANE.stand - 0.2, 1.9), "#a59d9c", at(sx, (CRANE.stand - 0.2) / 2, sz, angle));
      for (const s of [-1, 0, 1]) statics.add(box(0.5, 0.2, 1.9), C.woodLight, at(sx + Math.cos(angle) * s * 0.62, CRANE.stand - 0.1, sz - Math.sin(angle) * s * 0.62, angle));
      site.fixed(RAPIER.ColliderDesc.cuboid(0.95, CRANE.stand / 2, 0.95), sx, CRANE.stand / 2, sz, angle);
    }

    // Jib along +z, counterweight behind
    const b = new Batch();
    const [from, to] = [-2.2, CRANE.reach + 0.9];
    for (const s of [-1, 1]) b.add(box(0.09, 0.09, to - from), C.yellow, at(s * 0.26, 0, (from + to) / 2));
    b.add(box(0.09, 0.09, to - 0.2), C.yellow, at(0, 0.5, to / 2 - 0.1));
    for (let i = 0; i < 9; i++) {
      const [a, c] = [(i / 9) * (to - 0.3), ((i + 1) / 9) * (to - 0.3)];
      for (const s of [-1, 1]) b.add(rod([s * 0.26, 0, a], [0, 0.5, (a + c) / 2], 0.03, 5), C.yellow).add(rod([0, 0.5, (a + c) / 2], [s * 0.26, 0, c], 0.03, 5), C.yellow);
    }
    b.add(box(0.9, 0.8, 0.7), "#a59d9c", at(0, -0.15, from + 0.35));
    b.add(cyl(0.5, 0.5, 0.25, 16), C.ink, at(0, -0.2, 0));
    // Mast head with its stays, and a cab
    b.add(rod([0, 0, 0], [0, 1.6, 0], 0.08, 6), C.yellow);
    b.add(rod([0, 1.6, 0], [0, 0.5, to * 0.7], 0.025, 5), C.ink);
    b.add(rod([0, 1.6, 0], [0, 0.1, from + 0.3], 0.025, 5), C.ink);
    b.add(box(0.75, 0.85, 0.8), C.coral, at(0.72, -0.35, 0.35));
    b.add(box(0.6, 0.45, 0.06), "#bfe6ea", at(0.72, -0.25, 0.77));
    // Trolley
    b.add(box(0.7, 0.14, 0.5), C.ink, at(0, -0.1, CRANE.reach));
    this.jib = new THREE.Mesh(b.merged()[0], material);
    this.jib.position.set(x, height, z);
    this.cable = new THREE.Mesh(new Batch().add(cyl(0.03, 0.03, 1, 6).translate(0, -0.5, 0), C.ink).merged()[0], material);
    const load = new Batch();
    load.add(cyl(0.12, 0.16, 0.3, 10), C.yellow, at(0, 0.75, 0));
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) load.add(rod([0, 0.65, 0], [sx * 0.62, 0, sz * 0.62], 0.022, 5), C.ink);
    this.crate = new THREE.Mesh(new THREE.BoxGeometry(CRATE, CRATE, CRATE).translate(0, -CRATE / 2, 0), solid(new THREE.MeshStandardMaterial({
      roughness: 0.8,
      map: canvasTexture(256, 256, (ctx, s) => {
        ctx.fillStyle = C.cream;
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = C.coral;
        ctx.lineWidth = 22;
        ctx.strokeRect(11, 11, s - 22, s - 22);
        write(ctx, "Next", s / 2, s * 0.36, 78, C.ink, s * 0.7);
        write(ctx, "skill?", s / 2, s * 0.66, 70, C.coral, s * 0.7);
      }),
    }), "paper", 0));
    const ropes = new THREE.Mesh(load.merged()[0], material);
    this.crate.add(ropes);
    for (const mesh of [this.jib, this.cable, this.crate, ropes]) mesh.castShadow = mesh.receiveShadow = true;
    site.group.add(this.jib, this.cable, this.crate);
  }

  update(time: number, dt: number) {
    const { angle, height } = craning(time);
    // The load lags behind the jib and swings out
    const speed = dt > 0 ? (angle - this.last) / dt : 0;
    this.last = angle;
    const free = Math.min(1, (height - CRANE.stand) / 1.5);
    if (Math.abs(speed) < 3) this.pace += ((-speed * 0.35 - this.sway) * 5 - this.pace * 0.9) * Math.min(dt, 0.05);
    this.sway = (this.sway + this.pace * dt) * (free > 0 ? 1 : 0.8);
    this.jib.rotation.y = angle;
    const top = CRANE.height - 0.15;
    const [x, z] = [CRANE.x + Math.sin(angle) * CRANE.reach, CRANE.z + Math.cos(angle) * CRANE.reach];
    const length = top - height - CRATE - 0.85;
    const swing = this.sway * free;
    this.cable.position.set(x, top, z);
    this.cable.scale.y = length;
    this.cable.rotation.set(0, angle, swing, "YXZ");
    const out = Math.sin(swing) * (length + 0.85);
    this.crate.position.set(x + Math.cos(angle) * out, height + CRATE, z - Math.sin(angle) * out);
    this.crate.rotation.set(0, angle, swing, "YXZ");
  }
}

// ---- the open book

const PAGE = { w: 1.25, d: 1.8, every: 4.2, turn: 1.3 };
const [COLS, ROWS] = [9, 2];

/** Height and place of a turning page, `s` of the way from the back of the book, `u` of the way over */
export function pageAt(s: number, u: number): [x: number, y: number] {
  // The free edge lags behind the hand that turns it
  const a = Math.PI * u + Math.sin(Math.PI * u) * (0.55 - s) * 0.9;
  return [Math.cos(a) * s * PAGE.w, Math.sin(a) * s * PAGE.w + 0.03 * Math.sin(Math.PI * s)];
}

class Book {
  private page: THREE.Mesh;

  constructor(site: Site, material: THREE.Material) {
    const { x, z } = BOOK;
    const { statics } = site;
    const tilt = 0.32;
    const base = new THREE.Matrix4().compose(new THREE.Vector3(x, 0.72, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0.12, 0, "YXZ")), new THREE.Vector3(1, 1, 1));
    const put = (g: THREE.BufferGeometry, hex: string, local: THREE.Matrix4) => statics.add(g, hex, local.premultiply(base));
    statics.add(box(1.7, 0.62, 1.1), C.wood, at(x, 0.31, z - 0.1, 0.12));
    put(box(PAGE.w * 2 + 0.24, 0.09, PAGE.d + 0.2), C.coral, at(0, -0.08, 0));
    for (const s of [-1, 1]) {
      put(box(PAGE.w, 0.16, PAGE.d), "#f5ecd8", at(s * PAGE.w * 0.5, 0.04, 0, 0, 1, 0, s * 0.05));
      for (let i = 0; i < 7; i++) put(box(PAGE.w * [0.7, 0.62, 0.7, 0.4, 0.68, 0.7, 0.5][i], 0.01, 0.055), i ? "#a79c92" : C.teal, at(s * PAGE.w * 0.5, 0.135, -0.66 + i * 0.2, 0, 1, 0, s * 0.05));
    }
    put(box(0.12, 0.02, PAGE.d + 0.5), C.yellow, at(0.02, 0.09, 0.2));
    site.fixed(RAPIER.ColliderDesc.cuboid(1.35, 0.45, 0.9), x, 0.45, z, 0.12);
    const g = new THREE.PlaneGeometry(1, 1, COLS - 1, ROWS - 1);
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(COLS * ROWS * 3).fill(0.93), 3));
    this.page = new THREE.Mesh(g, material);
    this.page.applyMatrix4(base);
    this.page.castShadow = true;
    this.page.frustumCulled = false;
    site.group.add(this.page);
  }

  update(time: number) {
    const u = Math.min(1, (time % PAGE.every) / PAGE.turn);
    this.page.visible = u < 1;
    if (u >= 1) return;
    const at = this.page.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < COLS; i++) {
      const [x, y] = pageAt(i / (COLS - 1), ease(u));
      for (let j = 0; j < ROWS; j++) at.setXYZ(j * COLS + i, x, y + 0.13, (j - 0.5) * PAGE.d);
    }
    at.needsUpdate = true;
    this.page.geometry.computeVertexNormals();
  }
}

export class Machines {
  private stamper: Stamper;
  private crane: Crane;
  private book: Book;

  constructor(site: Site, material: THREE.Material) {
    this.stamper = new Stamper(site, material);
    this.crane = new Crane(site, material);
    this.book = new Book(site, material);
  }

  /** True in the moment an invoice gets its stamp */
  update(time: number, dt: number) {
    this.crane.update(time, dt);
    this.book.update(time);
    return this.stamper.update(time);
  }
}
