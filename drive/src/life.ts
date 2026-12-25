// What makes every place feel lived in: flags, running lights, birds, a dog, machines, a ring of
// fire. Nothing in here decides anything about the résumé; it only moves.
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Birds } from "./birds";
import { Bulbs, type Bulb } from "./bulbs";
import { CHEQUERS, Cloth, PENNON, SHIRT, SOCK, TOWEL } from "./cloth";
import type { Site } from "./details";
import { DogModel } from "./dog";
import { buildHoopFire, flare, onHoop, throughHoop } from "./fire";
import { Batch, at, box, cyl, rod } from "./geo";
import { ARCH_Z, BOWLING, HOOP, LINK_X, LINK_Z, RING, WASHING } from "./layout";
import { Machines } from "./machines";
import { seeded } from "./noise";
import { C } from "./palette";
import { Props, type Prop } from "./props";
import { HEAD, shared, surface } from "./shaders";
import { LightBar } from "./startLights";

export type LifeNews = "birds" | "bark" | "friend" | "stamp" | "red" | "go" | "hoop";

const JOB_COLORS = [C.teal, C.pink, C.coral];
const PARTY = [C.coral, C.yellow, C.tealLight, C.pink, C.leafLight];
const LIGHTS = ["#ff5b38", "#ffc02e", "#3fd6c6", "#ff6fa8", "#8fe05a"];

/** Points of a slack line between two hooks */
export function slack(a: [number, number, number], b: [number, number, number], sag: number, count: number): [number, number, number][] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const u = i / count;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
  });
}

/** Paper planes that leave the letter box and glide out to sea. They fly in the shader */
function planes(count: number) {
  const r = seeded(33);
  const g = new THREE.InstancedBufferGeometry();
  // Two wings and a keel, nose at +z; the second number of `side` says how bright the paper is
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.7, -0.42, 0.1, -0.5, -0.05, 0, -0.5, 0, 0, 0.7, 0.05, 0, -0.5, 0.42, 0.1, -0.5, 0, 0, 0.7, 0.05, 0, -0.5, 0, -0.2, -0.45, 0, 0, 0.7, 0, -0.2, -0.45, -0.05, 0, -0.5], 3));
  g.setAttribute("shade", new THREE.Float32BufferAttribute([1, 1, 1, 0.86, 0.86, 0.86, 0.62, 0.62, 0.62, 0.7, 0.7, 0.7], 1));
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 ? r() : i / 4 / count)), 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: HEAD + /* glsl */ `
      attribute vec4 seed; attribute float shade;
      varying float vShade; varying vec2 vAt;
      vec3 path(float u) {
        float out_ = u * u * (1.6 - .6 * u);
        vec3 p = vec3(${LINK_X[0].toFixed(1)}, 4.1, ${LINK_Z.toFixed(1)});
        p.x += (seed.y - .5) * 26. * out_ + sin(u * 9. + seed.z * 20.) * 1.5 * u;
        p.z += 40. * out_;
        p.y += sin(min(1., u * 1.5) * 3.14159) * (2.4 + seed.w * 2.) + u * 2.2 + sin(u * 23. + seed.y * 9.) * .35 * u;
        // One loop on the way
        float a = clamp((u - .26 - seed.w * .1) / .2, 0., 1.) * 6.28318;
        p += vec3(0., 1.35 * (1. - cos(a)), sin(a) * 1.35);
        return p;
      }
      void main() {
        float u = fract(uTime * .062 + seed.x);
        vec3 at = path(u), way = normalize(path(u + .004) - at);
        vec3 side = normalize(cross(vec3(0., 1., 0.), way + vec3(.0001, 0., .0001))), up = cross(way, side);
        float a = clamp((u - .26 - seed.w * .1) / .2, 0., 1.);
        if (a > .25 && a < .75) { side = -side; up = -up; }
        float tilt = sin(u * 14. + seed.z * 9.) * .4;
        vec3 s2 = side * cos(tilt) + up * sin(tilt), u2 = up * cos(tilt) - side * sin(tilt);
        float size = 1.15 * smoothstep(0., .03, u) * smoothstep(1., .92, u);
        vec3 p = at + (s2 * position.x + u2 * position.y + way * position.z) * size;
        vShade = shade * (.8 + .2 * u2.y);
        vAt = p.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: HEAD + /* glsl */ `
      varying float vShade; varying vec2 vAt;
      void main() {
        gl_FragColor = vec4(vec3(.95, .93, .88) * vShade * (uSunColor * .24 * cloudShade(vAt) + uAmbient * .4 + lampLight(vAt) * .3), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export class Life {
  /** Called with what just happened, and where */
  onNews: (news: LifeNews, x: number, z: number) => void = () => {};
  readonly birds: Birds;
  readonly dog: DogModel;
  readonly bulbs: Bulbs;
  readonly lightBar: LightBar;
  private machines: Machines;
  private caps: Prop[] = [];
  private horn = false;
  private before = new THREE.Vector3(0, 1, 0);
  private random = seeded(515);

  constructor(private site: Site, private paint: THREE.Material) {
    // Clean and two-sided: fur, feathers, wings and paper
    const soft = surface({ roughness: 0.85, side: THREE.DoubleSide }, 0);
    const cloth = new Cloth();
    const bulbs: Bulb[] = [];
    this.flags(cloth);
    this.boardwalk(cloth, bulbs);
    this.camp(cloth, bulbs);
    this.marquee(bulbs);
    this.hoop();
    this.graduates();
    this.machines = new Machines(site, paint);
    this.birds = new Birds(site.group, soft);
    this.dog = new DogModel(site.group, soft);
    this.lightBar = new LightBar(site.group, paint);
    this.bulbs = new Bulbs(bulbs);
    site.group.add(cloth.build(), this.bulbs.mesh, buildHoopFire(), planes(5));
  }

  private pole(x: number, y: number, z: number, height: number) {
    this.site.statics.add(cyl(0.05, 0.07, height, 8), "#e9e2d8", at(x, y + height / 2, z)).add(new THREE.SphereGeometry(0.1, 8, 6), C.yellow, at(x, y + height, z));
  }

  /** On the job arches, the start line and the tent */
  private flags(cloth: Cloth) {
    ARCH_Z.forEach((z, i) => {
      for (const s of [-1, 1]) {
        const x = -RING.hx + s * 5.9;
        this.pole(x, 7.4, z, 2.5);
        cloth.flag([x + 0.06, 9.8, z], 2.3, 1.25, PENNON, { a: JOB_COLORS[i], b: C.cream });
      }
    });
    for (const s of [-1, 1]) {
      const x = RING.hx + s * 5;
      this.pole(x, 6.4, 0, 2.7);
      cloth.flag([x + 0.06, 9, 0], 2.4, 1.44, CHEQUERS, { a: "#1c1620", b: "#fff8ea" });
    }
    const top: [number, number] = [-32 + Math.sin(0.5) * 3.8, -10.6 + Math.cos(0.5) * 3.8];
    this.pole(top[0], 2.6, top[1], 1.5);
    cloth.flag([top[0] + 0.05, 4, top[1]], 1.1, 0.6, PENNON, { a: C.yellow, b: C.cream });
  }

  /** Bulbs and pennants over the links */
  private boardwalk(cloth: Cloth, bulbs: Bulb[]) {
    const posts = [-30, -18, -6, 6, 18, 30];
    const [y, z] = [5.1, LINK_Z - 3.7];
    for (const x of posts) {
      this.site.statics.add(cyl(0.1, 0.14, y + 0.2, 9), C.wood, at(x, (y + 0.2) / 2, z)).add(new THREE.SphereGeometry(0.17, 10, 8), C.yellow, at(x, y + 0.28, z));
      this.site.fixed(RAPIER.ColliderDesc.cylinder(y / 2, 0.14), x, y / 2, z);
      this.site.lamps.push({ x, z: z + 1, reach: 7, color: "#ffc27a", power: 1.3 });
    }
    let n = 0;
    for (let k = 0; k + 1 < posts.length; k++) {
      const line = slack([posts[k], y, z], [posts[k + 1], y, z], 0.85, 16);
      for (let i = 0; i < 16; i++) {
        this.site.statics.add(rod(line[i], line[i + 1], 0.018, 4), C.ink);
        const [x, py] = line[i];
        if (i % 2) bulbs.push({ x, y: py - 0.1, z, size: 0.11, color: LIGHTS[n % LIGHTS.length] });
        else if (i) cloth.pennant([x, py, z + 0.02], 0.52, PARTY[n % PARTY.length]);
        n++;
      }
    }
  }

  /** Washing line behind the tent, a lantern in front of it */
  private camp(cloth: Cloth, bulbs: Bulb[]) {
    const { from, to, y, z } = WASHING;
    for (const x of [from, to]) this.site.statics.add(cyl(0.06, 0.08, y + 0.1, 7), C.wood, at(x, (y + 0.1) / 2, z));
    const line = slack([from, y, z], [to, y, z], 0.14, 8);
    for (let i = 0; i < 8; i++) this.site.statics.add(rod(line[i], line[i + 1], 0.014, 4), "#e9e2d8");
    cloth.washing([from + 0.35, y - 0.06, z], 1.15, 1.1, SHIRT, { a: C.teal, b: C.cream });
    cloth.washing([from + 1.75, y - 0.12, z], 0.72, 1.25, TOWEL, { a: "#fff1d6", b: C.coral });
    cloth.washing([from + 2.75, y - 0.1, z], 0.3, 0.55, SOCK, { a: C.yellow, b: C.ink });
    cloth.washing([from + 3.2, y - 0.08, z], 0.3, 0.55, SOCK, { a: C.pink, b: C.ink });
    const [x, lz] = [-28.6, -6.3];
    this.site.statics.add(cyl(0.05, 0.06, 1.5, 7), C.wood, at(x, 0.75, lz)).add(rod([x, 1.45, lz], [x + 0.4, 1.45, lz], 0.03, 5), C.wood).add(cyl(0.1, 0.13, 0.08, 8), C.ink, at(x + 0.38, 1.36, lz));
    bulbs.push({ x: x + 0.38, y: 1.22, z: lz, size: 0.13, color: "#ffb04a" });
    this.site.lamps.push({ x, z: lz, reach: 7, color: "#ffb04a", power: 1.8 });
  }

  /** Running lights round the bowling sign and down both sides of the lane */
  private marquee(bulbs: Bulb[]) {
    const { x, ballZ, pinZ } = BOWLING;
    const [w, h, y, z] = [8.3, 2.0, 4.95, pinZ - 4.95];
    const round = 2 * (w + h);
    const count = 48;
    for (let i = 0; i < count; i++) {
      let d = (i / count) * round;
      let p: [number, number];
      if (d < w) p = [-w / 2 + d, h / 2];
      else if ((d -= w) < h) p = [w / 2, h / 2 - d];
      else if ((d -= h) < w) p = [w / 2 - d, -h / 2];
      else p = [-w / 2, -h / 2 + (d - w)];
      bulbs.push({ x: x + p[0], y: y + p[1], z: z + 0.05, size: 0.105, color: i % 2 ? "#ffd45e" : "#fff0cf", row: (i / count) * 4 });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 22; i++) bulbs.push({ x: x + s * (BOWLING.width / 2 + 0.18), y: 0.62, z: ballZ + 2.4 - i * 1.5, size: 0.1, color: s < 0 ? "#3fd6c6" : "#ff6fa8", row: -i / 7 + 4 });
    for (const lz of [-11, -3, 5, 13]) this.site.lamps.push({ x, z: lz, reach: 9, color: "#ffb9a0", power: 1.6 });
  }

  /** The ring of fire over the gap behind the ramp */
  private hoop() {
    const b = new Batch();
    b.add(new THREE.TorusGeometry(HOOP.r, 0.11, 10, 48).rotateY(Math.PI / 2 - HOOP.turn), "#2b2329", at(HOOP.x, HOOP.y, HOOP.z));
    for (const a of [0, Math.PI]) {
      const [x, y, z] = onHoop(a, HOOP.r + 0.1);
      b.add(cyl(0.1, 0.13, y, 10), "#2b2329", at(x, y / 2, z)).add(box(0.8, 0.14, 0.8), "#4a4048", at(x, 0.07, z, HOOP.turn));
      this.site.fixed(RAPIER.ColliderDesc.cylinder(y / 2, 0.14), x, y / 2, z);
    }
    this.site.group.add(b.build(this.paint));
    this.site.lamps.push({ x: HOOP.x, z: HOOP.z, reach: 11, color: "#ff7a2a", power: 5.5 });
  }

  /** Little mortarboards on the grass, ready to be thrown */
  private graduates() {
    const b = new Batch();
    b.add(cyl(0.27, 0.3, 0.2, 14), C.ink, at(0, -0.06, 0)).add(box(0.92, 0.05, 0.92), C.ink, at(0, 0.07, 0));
    b.add(cyl(0.04, 0.04, 0.03, 8), C.yellow, at(0, 0.11, 0)).add(rod([0, 0.11, 0], [0.42, 0.1, 0.2], 0.016, 5), C.yellow).add(rod([0.42, 0.1, 0.2], [0.5, -0.12, 0.24], 0.022, 5), C.yellow);
    // Round the pile of books, clear of the pile and of the open book
    const spots = [[-26.3, 20.8], [-26.3, 22.3], [-25.2, 23.6], [-24.1, 23.9], [-22.7, 23.8], [-21.4, 23.8], [-20.2, 23.2], [-19.7, 22.1], [-19.7, 20.6]];
    const mesh = this.site.instanced(b.merged()[0], spots.length);
    spots.forEach(([x, z], i) => {
      this.caps.push(this.site.props.add("caps", "plastic", RAPIER.ColliderDesc.cuboid(0.4, 0.15, 0.4), 1.2, new THREE.Vector3(x, 0.16, z), i * 0.7, Props.instance(mesh, i)));
    });
  }

  /** Everybody has passed: caps in the air */
  throwCaps() {
    const r = this.random;
    for (const { body, home } of this.caps) {
      const p = body.translation();
      if (p.y > 1) continue;
      // Up and roughly back to where it belongs
      const pull = (d: number) => THREE.MathUtils.clamp(d * 0.6, -3, 3);
      body.setLinvel({ x: pull(home.p.x - p.x) + (r() - 0.5) * 2.4, y: 10.5 + r() * 4, z: pull(home.p.z - p.z) + (r() - 0.5) * 2.4 }, true);
      body.setAngvel({ x: (r() - 0.5) * 14, y: (r() - 0.5) * 16, z: (r() - 0.5) * 14 }, true);
    }
  }

  /** The car used its horn: everybody hears it */
  honk() {
    this.horn = true;
  }

  update(time: number, dt: number, car: THREE.Vector3, vx: number, vz: number) {
    const horn = this.horn;
    this.horn = false;
    const speed = Math.hypot(vx, vz);
    this.birds.update(time, dt, car, speed, horn, (x, z) => this.onNews("birds", x, z));
    const { dog } = this.dog;
    const dogNews = this.dog.update(time, dt, car, vx, vz, horn);
    if (dogNews) this.onNews(dogNews, dog.x, dog.z);
    if (this.machines.update(time, dt)) this.onNews("stamp", -35, 4.9);
    const atLine = Math.abs(car.x - RING.hx) < 5 && Math.abs(car.z) < 7.5;
    const lamps = this.lightBar.update(atLine, speed < 0.8, dt);
    if (lamps) this.onNews(lamps, RING.hx, 0);
    this.bulbs.update(dt);
    if (throughHoop(this.before, car)) {
      flare.value = 1;
      this.onNews("hoop", HOOP.x, HOOP.z);
    }
    flare.value *= Math.exp(-dt * 1.6);
    this.before.copy(car);
  }
}
