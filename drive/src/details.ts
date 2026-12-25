// The small things that make the island lived in: lanterns, benches, crates, the pier,
// buoys, gulls and the diamonds that float above every place.
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Batch, at, blob, box, cyl, loft, rod } from "./geo";
import { BENCHES, BRIDGES, BUOYS, CRATES, groundHeight, LANTERNS, LEGACY, PIER, places } from "./layout";
import type { Lamp } from "./lamps";
import { C } from "./palette";
import { Props } from "./props";
import { HEAD, shared } from "./shaders";
import { canvasTexture, write } from "./text";

/** What the world lends to those who build on it */
export interface Site {
  group: THREE.Group;
  statics: Batch;
  props: Props;
  lamps: Lamp[];
  random: () => number;
  fixed: (desc: RAPIER.ColliderDesc, x: number, y: number, z: number, ry?: number) => void;
  instanced: (geometry: THREE.BufferGeometry, count: number) => THREE.InstancedMesh;
}

const WARM = "#ff9a3d";
const IRON = "#1f1a22";

export class Details {
  private lanternGlass = new THREE.MeshBasicMaterial();
  private buoyLight = new THREE.MeshBasicMaterial();
  private buoys: THREE.Group[] = [];
  private boat = new THREE.Group();
  private markers: THREE.InstancedMesh;
  private rise = places.map(() => 1);

  constructor(private site: Site) {
    this.lanterns();
    this.benches();
    this.crates();
    this.legacy();
    this.pier();
    this.sea();
    site.group.add(gulls());
    this.markers = this.diamonds();
  }

  private lanterns() {
    const { site } = this;
    const glass = new Batch();
    const spots: [number, number, number][] = [
      ...LANTERNS.map(([x, z]): [number, number, number] => [x, groundHeight(x, z), z]),
      ...[5.5, 14.5, 23.5, 32.5].map((d, i): [number, number, number] => [PIER.x + (i % 2 ? 1 : -1) * (PIER.half - 0.12), PIER.top, PIER.from + d]),
      // Where a road goes over the river
      ...BRIDGES.filter((b) => b.road).flatMap((b) => [-1, 1].map((s): [number, number, number] => {
        const [x, z] = [b.x + s * (b.half + 0.5), b.z + s * (b.length / 2 + 0.4)];
        return [x, groundHeight(x, z), z];
      })),
    ];
    spots.forEach(([x, y, z], i) => {
      const turn = site.random() * 0.5 - 0.25 + (i % 2 ? Math.PI : 0);
      const m = at(x, y, z, turn);
      const add = (g: THREE.BufferGeometry, hex: string, matrix = at()) => site.statics.add(g, hex, matrix.premultiply(m));
      add(cyl(0.075, 0.1, 2.2, 8), C.wood, at(0, 1.1, 0, 0, 1, 0, 0.02));
      add(box(0.24, 0.12, 0.24), "#6b4a3a", at(0, 0.06, 0));
      add(box(0.7, 0.08, 0.08), C.wood, at(0.24, 2.08, 0));
      add(rod([0.05, 1.75, 0], [0.34, 2.05, 0], 0.03), C.wood);
      add(rod([0.5, 2.04, 0], [0.5, 1.94, 0], 0.012, 5), IRON);
      // Cage: roof, floor and four bars around the glass
      add(cyl(0.03, 0.19, 0.12, 4), IRON, at(0.5, 1.88, 0, Math.PI / 4));
      add(box(0.25, 0.03, 0.25), IRON, at(0.5, 1.5, 0));
      for (const [bx, bz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(box(0.022, 0.34, 0.022), IRON, at(0.5 + bx * 0.105, 1.67, bz * 0.105));
      glass.add(box(0.17, 0.3, 0.17), "#ffffff", at(0.5, 1.67, 0).premultiply(m));
      site.lamps.push({ x: x + Math.cos(turn) * 0.5, z: z - Math.sin(turn) * 0.5, reach: 7.5, color: WARM, power: 3.4 });
      if (y < 0.3) site.fixed(RAPIER.ColliderDesc.cylinder(1.1, 0.1), x, y + 1.1, z);
    });
    for (const g of glass.merged()) site.group.add(new THREE.Mesh(g, this.lanternGlass));
  }

  private benches() {
    const { site } = this;
    const b = new Batch();
    for (let i = 0; i < 3; i++) b.add(new RoundedBoxGeometry(2, 0.07, 0.15, 1, 0.02), i % 2 ? C.woodLight : "#a9683f", at(0, 0.08, -0.17 + i * 0.18));
    for (let i = 0; i < 2; i++) b.add(new RoundedBoxGeometry(2, 0.15, 0.06, 1, 0.02), i % 2 ? C.woodLight : "#a9683f", at(0, 0.34 + i * 0.2, -0.32 - i * 0.05, 0, 1, -0.2));
    for (const s of [-1, 1]) {
      b.add(rod([s * 0.78, 0.05, 0.2], [s * 0.78, -0.4, 0.26], 0.035, 7), IRON);
      b.add(rod([s * 0.78, 0.05, -0.22], [s * 0.78, -0.4, -0.3], 0.035, 7), IRON);
      b.add(rod([s * 0.78, 0.03, 0.24], [s * 0.78, 0.03, -0.27], 0.03, 7), IRON);
      b.add(rod([s * 0.78, 0.03, -0.26], [s * 0.78, 0.6, -0.42], 0.03, 7), IRON);
    }
    const mesh = site.instanced(b.merged()[0], BENCHES.length);
    BENCHES.forEach(([x, z, turn], i) =>
      site.props.add("benches", "wood", RAPIER.ColliderDesc.cuboid(1, 0.4, 0.33), 24, new THREE.Vector3(x, 0.42 + groundHeight(x, z), z), turn, Props.instance(mesh, i)));
  }

  /** Planks between corner posts, iron on every corner */
  private crate(size: number, planks: string[], iron: string) {
    const b = new Batch();
    const h = size / 2;
    b.add(box(size * 0.93, size * 0.93, size * 0.93), "#4a2f22");
    for (const [rx, ry] of [[0, 0], [0, Math.PI / 2], [0, Math.PI], [0, -Math.PI / 2], [-Math.PI / 2, 0], [Math.PI / 2, 0]]) {
      const face = at(0, 0, 0, ry, 1, rx);
      for (let i = 0; i < 4; i++) b.add(box(size * 0.215, size * 0.94, 0.04), planks[i % planks.length], at((i - 1.5) * size * 0.235, 0, h - 0.03).premultiply(face));
      for (const s of [-1, 1]) b.add(box(size * 0.96, size * 0.13, 0.05), planks[1], at(0, s * size * 0.4, h - 0.01).premultiply(face));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        b.add(box(size * 0.2, size * 0.2, 0.05), iron, at(sx * h * 0.82, sy * h * 0.82, h + 0.002).premultiply(face));
        b.add(new THREE.SphereGeometry(0.022, 6, 4), "#8d8790", at(sx * h * 0.8, sy * h * 0.8, h + 0.028).premultiply(face));
      }
    }
    return b;
  }

  /** Two below, one on top, a loose one beside them */
  private stack([x, z]: [number, number], size: number): [THREE.Vector3, number][] {
    const y = groundHeight(x, z) + size / 2 + 0.01;
    const r = this.site.random;
    return [
      [new THREE.Vector3(x - size * 0.56, y, z), r() * 0.2 - 0.1],
      [new THREE.Vector3(x + size * 0.56, y, z + 0.08), r() * 0.2 - 0.1],
      [new THREE.Vector3(x + 0.1, y + size + 0.01, z + 0.04), r() * 0.5 - 0.25],
    ];
  }

  private crates() {
    const { site } = this;
    const size = 1.1;
    const all = CRATES.flatMap((spot) => this.stack(spot, size));
    const mesh = site.instanced(this.crate(size, ["#b98050", "#a8703f", "#c48d5c"], "#5a5560").merged()[0], all.length);
    all.forEach(([p, turn], i) => site.props.add("wood-crates", "wood", RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2), 16, p, turn, Props.instance(mesh, i)));
  }

  /** Red crates that go off when touched: every codebase has some */
  private legacy() {
    const { site } = this;
    const size = 1;
    const all = LEGACY.flatMap((spot) => this.stack(spot, size));
    const mesh = site.instanced(this.crate(size, ["#c23a26", "#a92f1f", "#cf4a30"], "#2a242c").merged()[0], all.length);
    const label = canvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = "#ffcf3a";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#231a22";
      for (let i = -2; i < 12; i++) for (const y of [0, h - 26]) {
        ctx.beginPath();
        ctx.moveTo(i * 28, y);
        ctx.lineTo(i * 28 + 14, y);
        ctx.lineTo(i * 28 + 32, y + 26);
        ctx.lineTo(i * 28 + 18, y + 26);
        ctx.fill();
      }
      write(ctx, "LEGACY", w / 2, h * 0.4, 56, "#231a22", w * 0.9);
      write(ctx, "CODE", w / 2, h * 0.67, 44, "#231a22", w * 0.9);
    });
    const face = new Batch();
    for (let i = 0; i < 4; i++) face.add(new THREE.PlaneGeometry(0.62, 0.39), "#ffffff", at(0, 0, 0, (i * Math.PI) / 2).multiply(at(0, 0, size / 2 + 0.025)));
    const labels = new THREE.InstancedMesh(face.merged()[0], new THREE.MeshStandardMaterial({ map: label, roughness: 0.7 }), all.length);
    labels.receiveShadow = true;
    labels.frustumCulled = false;
    site.group.add(labels);
    all.forEach(([p, turn], i) => {
      const [body, sticker] = [Props.instance(mesh, i), Props.instance(labels, i)];
      site.props.add("legacy", "wood", RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2), 12, p, turn, (pos, rot) => {
        body(pos, rot);
        sticker(pos, rot);
      });
    });
  }

  private pier() {
    const { statics, random: r, fixed } = this.site;
    const { x, from, to, half, top } = PIER;
    const woods = [C.woodLight, "#a9683f", "#c08456", "#9c6240"];
    for (let z = from; z < to; z += 0.46) statics.add(box(half * 2 + r() * 0.24, 0.09, 0.42), woods[Math.floor(r() * 4)], at(x + (r() - 0.5) * 0.1, top - 0.045 + (r() - 0.5) * 0.015, z, (r() - 0.5) * 0.02));
    for (const s of [-1, 1]) {
      statics.add(box(0.16, 0.2, to - from), "#7a4a30", at(x + s * (half - 0.3), top - 0.19, (from + to) / 2));
      const posts: THREE.Vector3[] = [];
      for (let z = from + 3; z <= to; z += 4.5) {
        const deep = groundHeight(x, z);
        const tall = 1 + r() * 0.12;
        statics.add(cyl(0.13, 0.17, tall - deep, 9), "#6f452e", at(x + s * half, (tall + deep) / 2, z));
        statics.add(cyl(0.145, 0.145, 0.05, 9), "#8f6244", at(x + s * half, tall + 0.02, z));
        // Rope wound around the post
        for (let k = 0; k < 3; k++) statics.add(new THREE.TorusGeometry(0.145, 0.022, 5, 12).rotateX(Math.PI / 2), "#d9bb8a", at(x + s * half, tall - 0.2 - k * 0.043, z));
        fixed(RAPIER.ColliderDesc.cylinder(0.7, 0.15), x + s * half, 0.4, z);
        posts.push(new THREE.Vector3(x + s * half, tall - 0.24, z));
      }
      for (let i = 1; i < posts.length; i++) {
        const middle = posts[i - 1].clone().lerp(posts[i], 0.5).setY(posts[i].y - 0.42);
        statics.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(posts[i - 1], middle, posts[i]), 8, 0.026, 5), "#d9bb8a");
      }
    }
    fixed(RAPIER.ColliderDesc.cuboid(half + 0.05, 0.3, (to - from) / 2), x, top - 0.3, (from + to) / 2);
  }

  private sea() {
    const { site } = this;
    // Rowing boat tied to the pier
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    const hull = new Batch();
    hull.add(loft([
      { z: -1.9, w: 0.7, bottom: 0.12, top: 0.62 }, { z: -1.2, w: 1.25, bottom: 0, top: 0.56 },
      { z: 0.5, w: 1.4, bottom: 0, top: 0.54 }, { z: 1.5, w: 0.95, bottom: 0.08, top: 0.64 }, { z: 2.1, w: 0.1, bottom: 0.4, top: 0.78 },
    ], 5), C.coral);
    hull.add(box(1.02, 0.03, 2.5), "#7a4a30", at(0, 0.55, -0.1));
    for (const z of [-0.9, 0.2]) hull.add(box(1.2, 0.06, 0.3), C.woodLight, at(0, 0.62, z));
    for (const s of [-1, 1]) hull.add(rod([s * 0.2, 0.68, -1.2], [s * 0.45, 0.68, 1.3], 0.03, 7), C.cream);
    hull.add(new THREE.TorusGeometry(0.24, 0.075, 8, 18), C.cream, at(0, 0.62, -1.75, 0, 1, 0.35));
    const boat = new THREE.Mesh(hull.merged()[0], wood);
    boat.castShadow = boat.receiveShadow = true;
    this.boat.add(boat);
    this.boat.position.set(PIER.x - 4.2, -0.95, PIER.from + 20.5);
    this.boat.rotation.y = 0.25;
    site.group.add(this.boat);

    const buoy = new Batch();
    buoy.add(cyl(0.75, 0.6, 0.6, 16), C.coral, at(0, 0.1, 0));
    buoy.add(cyl(0.28, 0.6, 1.3, 16), C.cream, at(0, 1.05, 0));
    buoy.add(cyl(0.36, 0.45, 0.3, 16), C.coral, at(0, 1.02, 0));
    for (const [a, b] of [[-0.2, 0], [0.2, 0], [0, -0.2], [0, 0.2]]) buoy.add(rod([a, 1.6, b], [a * 0.7, 2.1, b * 0.7], 0.025), IRON);
    const body = buoy.merged()[0];
    for (const [x, z] of BUOYS) {
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(body, wood);
      mesh.castShadow = true;
      const light = new THREE.Mesh(blob(0.15, 2), this.buoyLight);
      light.position.y = 1.85;
      g.add(mesh, light);
      g.position.set(x, 0, z);
      this.buoys.push(g);
      site.group.add(g);
    }
  }

  /** One floating diamond per place, seen from far away */
  private diamonds() {
    const g = new Batch();
    const outer = new THREE.Shape([[0, 0.62], [0.46, 0], [0, -0.62], [-0.46, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    outer.holes.push(new THREE.Path([[0, 0.4], [-0.3, 0], [0, -0.4], [0.3, 0]].map(([x, y]) => new THREE.Vector2(x, y))));
    g.add(new THREE.ExtrudeGeometry(outer, { depth: 0.1, bevelEnabled: false }), "#ffffff", at(0, 0, -0.05));
    g.add(new THREE.OctahedronGeometry(0.17), "#ffffff", at(0, 0, 0, 0, [0.75, 1, 0.5]));
    const mesh = new THREE.InstancedMesh(g.merged()[0], new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3dd").multiplyScalar(1.25) }), places.length);
    mesh.frustumCulled = false;
    this.site.group.add(mesh);
    return mesh;
  }

  setNight(n: number) {
    this.lanternGlass.color.set("#ffb566").multiplyScalar(0.55 + n * 7);
    this.buoyLight.color.set("#ff5a3a").multiplyScalar(0.7 + n * 6);
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  update(time: number, dt: number, active: string | null) {
    this.boat.position.y = -0.95 + Math.sin(time * 0.9) * 0.05;
    this.boat.rotation.set(Math.sin(time * 0.7) * 0.03, 0.25 + Math.sin(time * 0.21) * 0.05, Math.sin(time * 1.1) * 0.05);
    this.buoys.forEach((b, i) => {
      b.position.y = -0.8 + Math.sin(time * 0.8 + i) * 0.1;
      b.rotation.set(Math.sin(time * 0.9 + i * 2) * 0.1, 0, Math.cos(time * 0.7 + i * 3) * 0.1);
    });
    places.forEach((place, i) => {
      this.rise[i] += ((place.id === active ? 0 : 1) - this.rise[i]) * Math.min(1, dt * 7);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, time * 0.9 + i);
      this.m.compose(this.p.set(place.x, 1.75 + Math.sin(time * 1.6 + i) * 0.13, place.z), this.q, this.s.setScalar(Math.max(0.001, this.rise[i])));
      this.markers.setMatrixAt(i, this.m);
    });
    this.markers.instanceMatrix.needsUpdate = true;
  }
}

/** Gulls circling over the coast. They fly in the shader */
function gulls() {
  const g = new THREE.InstancedBufferGeometry();
  // Body, then two wings of two pieces each; wing: how far out a corner is
  const points = [0, 0, -0.55, 0.12, 0.04, 0, -0.12, 0.04, 0, 0.12, 0.04, 0, 0, 0, 0.5, -0.12, 0.04, 0];
  for (const s of [-1, 1]) points.push(0, 0, -0.18, s * 0.75, 0, -0.26, 0, 0, 0.2, s * 0.75, 0, -0.26, s * 0.75, 0, 0.1, 0, 0, 0.2, s * 0.75, 0, -0.26, s * 1.7, 0, 0.16, s * 0.75, 0, 0.1);
  g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const birds: number[] = [];
  for (const [x, z, r, y] of [[42, 80, 16, 11], [40, 82, 13, 12.5], [47, 78, 19, 13], [-58, 72, 15, 12], [-55, 75, 18, 13.5], [80, -46, 14, 12], [-80, -34, 15, 13], [-76, -38, 12, 11.5], [-64, 29, 11, 10], [8, 30, 13, 12]]) birds.push(x, y, z, r);
  g.setAttribute("path", new THREE.InstancedBufferAttribute(new Float32Array(birds), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: HEAD + /* glsl */ `
      attribute vec4 path;
      varying float vTip, vLit;
      void main() {
        float id = path.x * 3.7 + path.w;
        float a = uTime * (.26 + fract(id) * .1) + id;
        // Some flapping, then a long glide
        float beat = smoothstep(.1, .5, sin(uTime * .5 + id)) * sin(uTime * 7.5 + id * 5.);
        float out_ = abs(position.x);
        vec3 p = position;
        p.y += out_ * (.18 + beat * .5) - max(0., out_ - .75) * (.35 + beat * .25);
        p.x *= 1. - abs(beat) * .1;
        float bank = -.35;
        p.xy = mat2(cos(bank), sin(bank), -sin(bank), cos(bank)) * p.xy;
        vec2 dir = vec2(-sin(a), cos(a));
        vec3 at = vec3(path.x + cos(a) * path.w, path.y + sin(uTime * .4 + id) * .8, path.z + sin(a) * path.w);
        at += vec3(dir.y, 0., -dir.x) * p.x + vec3(0., p.y, 0.) + vec3(dir.x, 0., dir.y) * p.z;
        vTip = smoothstep(1.25, 1.5, out_);
        vLit = .7 + .3 * p.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: HEAD + /* glsl */ `
      varying float vTip, vLit;
      void main() {
        gl_FragColor = vec4(mix(vec3(.9), vec3(.08), vTip) * (uSunColor * .2 + uAmbient * .35) * vLit, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
