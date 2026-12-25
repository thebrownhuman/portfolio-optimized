// Dust, smoke, spray, sparks, splinters and confetti. Clouds and sparks are flat cards turned
// to the camera, splinters are little solids that bounce.
import * as THREE from "three";
import { HEAD, shared } from "./shaders";

interface Bit {
  life: number; max: number; size: number; grow: number; gravity: number; drag: number;
  p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3;
  color: THREE.Color; alpha: number; heat: number;
}

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const s = new THREE.Vector3();
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const newBit = (): Bit => ({
  life: 0, max: 1, size: 1, grow: 0, gravity: 0, drag: 1.4,
  p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), color: new THREE.Color(), alpha: 1, heat: 0,
});

/** Shared bookkeeping: a ring of bits, oldest replaced first */
abstract class Pool {
  protected bits: Bit[];
  private next = 0;
  private live = 0;
  abstract readonly mesh: THREE.Mesh;

  constructor(protected size: number, private bounce = 0) {
    this.bits = Array.from({ length: size }, newBit);
  }

  emit(color: THREE.ColorRepresentation, set: (b: Bit) => void) {
    const b = this.bits[this.next];
    this.next = (this.next + 1) % this.size;
    if (b.life <= 0) this.live++;
    b.color.set(color);
    set(b);
    b.life = b.max;
    this.mesh.visible = true;
  }

  update(dt: number) {
    if (!this.live) {
      this.mesh.visible = false;
      return;
    }
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      b.life -= dt;
      if (b.life <= 0) this.live--;
      b.v.y -= b.gravity * dt;
      b.v.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      if (this.bounce && b.p.y < 0.03 && b.v.y < 0) {
        b.p.y = 0.03;
        b.v.set(b.v.x * 0.6, -b.v.y * this.bounce, b.v.z * 0.6);
        b.w.multiplyScalar(0.5);
      }
      b.r.x += b.w.x * dt;
      b.r.y += b.w.y * dt;
      b.r.z += b.w.z * dt;
      this.write(b, i, Math.max(0, b.life / b.max));
    });
    this.flush();
  }

  /** left: 1 when born, 0 when gone */
  protected abstract write(b: Bit, i: number, left: number): void;
  protected abstract flush(): void;
}

class Solids extends Pool {
  readonly mesh: THREE.InstancedMesh;

  constructor(geometry: THREE.BufferGeometry, size: number, options: THREE.MeshStandardMaterialParameters = {}, bounce = 0) {
    super(size, bounce);
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, ...options }), size);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < size; i++) {
      this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, this.bits[i].color);
    }
  }

  protected write(b: Bit, i: number, left: number) {
    const size = (b.size + b.grow * (1 - left)) * Math.min(1, left * 4);
    this.mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.r), s.setScalar(size)));
    this.mesh.setColorAt(i, b.color);
  }

  protected flush() {
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }
}

const CLOUD_VERTEX = /* glsl */ `
attribute vec4 place, tone, motion;
varying vec2 vUv; varying vec4 vTone; varying float vSeed, vHeight, vHeat;
void main() {
  vUv = position.xy; vTone = tone; vSeed = motion.w; vHeat = motion.x;
  vec4 at = viewMatrix * vec4(place.xyz, 1.);
  float c = cos(motion.w), s = sin(motion.w);
  vec2 corner = mat2(c, s, -s, c) * position.xy * place.w;
  at.xy += corner;
  vHeight = place.y + corner.y * .8;
  gl_Position = projectionMatrix * at;
}`;

const CLOUD = /* glsl */ `
varying vec2 vUv; varying vec4 vTone; varying float vSeed, vHeight, vHeat;
void main() {
  float d = length(vUv);
  float n = texture2D(uNoise, vUv * .11 + vSeed * .37).r * .62 + texture2D(uNoise, vUv * .37 + vSeed * .71).g * .38;
  float a = smoothstep(1., .1, d + (n - .5) * 1.3) * vTone.a * smoothstep(-.05, .3, vHeight);
  if (a < .004) discard;
  // Lit like a ball of cotton
  vec3 ball = normalize(vec3(vUv + (n - .5) * .8, sqrt(max(.05, 1. - d * d))));
  float lit = dot(ball, (viewMatrix * vec4(uSunDir, 0.)).xyz) * .5 + .5;
  vec3 col = vTone.rgb * (uSunColor * lit * .26 + uAmbient * .34);
  // Fire: white hot inside, red at the rags
  float fire = clamp(vHeat * 1.5 - d * .7 + (n - .5) * 1.6 * min(1., vHeat * 5.), 0., 1.);
  col = mix(col, mix(vec3(1.6, .13, .02), vec3(7., 3.6, 1.1), fire * fire), smoothstep(.05, .4, fire));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SPARK_VERTEX = /* glsl */ `
attribute vec4 place, tone, motion;
varying vec2 vUv; varying vec4 vTone;
void main() {
  vUv = position.xy; vTone = tone;
  vec4 head = viewMatrix * vec4(place.xyz, 1.);
  vec4 tail = viewMatrix * vec4(place.xyz - motion.xyz * .035, 1.);
  vec2 reach = tail.xy - head.xy;
  vec2 side = normalize(vec2(-reach.y, reach.x) + 1e-5) * place.w;
  vec4 at = mix(head, tail, position.y * .5 + .5);
  at.xy += side * position.x;
  gl_Position = projectionMatrix * at;
}`;

const SPARK = /* glsl */ `
varying vec2 vUv; varying vec4 vTone;
void main() {
  float a = smoothstep(1., .2, abs(vUv.x)) * smoothstep(1., -.6, vUv.y) * vTone.a;
  gl_FragColor = vec4(vTone.rgb * a, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Cards that face the camera */
class Cards extends Pool {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private data: THREE.InstancedBufferAttribute[];

  constructor(size: number, private sparks: boolean) {
    super(size, sparks ? 0.45 : 0);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = ["place", "tone", "motion"].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false,
      blending: sparks ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: HEAD + (sparks ? SPARK_VERTEX : CLOUD_VERTEX),
      fragmentShader: HEAD + (sparks ? SPARK : CLOUD),
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
  }

  protected write(b: Bit, i: number, left: number) {
    const [place, tone, motion] = this.data;
    const born = Math.min(1, (1 - left) * 9);
    place.setXYZW(i, b.p.x, b.p.y, b.p.z, left ? b.size + b.grow * (1 - left * left) : 0);
    tone.setXYZW(i, b.color.r, b.color.g, b.color.b, b.alpha * (this.sparks ? left : born * left));
    if (this.sparks) motion.setXYZW(i, b.v.x, b.v.y, b.v.z, 0);
    else motion.setXYZW(i, b.heat * left * left, 0, 0, b.r.z + i * 1.7);
  }

  protected flush() {
    for (const a of this.data) a.needsUpdate = true;
  }
}

const PARTY = ["#ffbe1a", "#ee5a3a", "#f4709c", "#3fb0ac", "#fff1d6"];

export class Particles {
  private clouds = new Cards(260, false);
  private streaks = new Cards(220, true);
  private paper = new Solids(new THREE.PlaneGeometry(0.22, 0.34), 130);
  private shards = new Solids(new THREE.TetrahedronGeometry(0.09).scale(1, 0.35, 1.4), 120, { roughness: 0.25, metalness: 0.3 }, 0.35);

  /** calm: the visitor asked for reduced motion, so nothing flies about just to celebrate */
  constructor(scene: THREE.Scene, private calm: boolean) {
    this.paper.mesh.castShadow = this.shards.mesh.castShadow = true;
    scene.add(this.clouds.mesh, this.streaks.mesh, this.paper.mesh, this.shards.mesh);
  }

  private cloud(color: string, x: number, y: number, z: number, set: (b: Bit) => void) {
    this.clouds.emit(color, (b) => {
      b.p.set(x, y, z);
      b.r.set(0, 0, rand(0, 6));
      b.w.set(0, 0, rand(-0.5, 0.5));
      b.gravity = b.heat = 0;
      b.drag = 1.4;
      set(b);
    });
  }

  dust(x: number, y: number, z: number, color = "#d9a47a", power = 1) {
    this.cloud(color, x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), (b) => {
      b.v.set(rand(-0.9, 0.9), rand(0.3, 1.1) * power, rand(-0.9, 0.9));
      b.size = 0.3;
      b.grow = rand(0.9, 1.7) * power;
      b.alpha = rand(0.25, 0.5);
      b.max = rand(0.7, 1.6);
    });
  }

  /** From the bonnet. dark: 0 = steam, 1 = burning oil */
  smoke(x: number, y: number, z: number, dark: number) {
    this.cloud("#ffffff", x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), (b) => {
      b.color.setScalar(THREE.MathUtils.lerp(0.75, 0.035, dark));
      b.v.set(rand(0.2, 0.9), rand(1.6, 2.6), rand(-0.3, 0.3));
      b.drag = 0.5;
      b.size = 0.22;
      b.grow = rand(1.1, 1.9);
      b.alpha = 0.35 + dark * 0.35;
      b.max = rand(1.3, 2.4);
    });
  }

  /** Spray behind a wheel in shallow water */
  spray(x: number, y: number, z: number, vx: number, vz: number, power: number) {
    this.cloud("#ffffff", x, y, z, (b) => {
      b.color.set(Math.random() < 0.5 ? "#ffffff" : "#c9f2ee");
      b.v.set(vx * 0.25 + rand(-1.6, 1.6) * power, rand(1.5, 4.5) * power, vz * 0.25 + rand(-1.6, 1.6) * power);
      b.gravity = 9;
      b.drag = 0.6;
      b.size = rand(0.07, 0.2);
      b.grow = rand(0.2, 0.75);
      b.alpha = rand(0.35, 0.75);
      b.max = rand(0.45, 0.9);
    });
  }

  /** Fireball, smoke, a ring of dust and burning bits */
  blast(x: number, y: number, z: number) {
    for (let i = 0; i < 34; i++) {
      this.cloud("#ffffff", x + rand(-0.6, 0.6), y + rand(0, 0.8), z + rand(-0.6, 0.6), (b) => {
        const a = Math.random() * Math.PI * 2;
        const out = rand(1, 7);
        b.color.setScalar(rand(0.03, 0.1));
        b.v.set(Math.cos(a) * out, rand(2, 9), Math.sin(a) * out);
        b.drag = 2.4;
        b.gravity = -1.5;
        b.size = rand(0.4, 0.9);
        b.grow = rand(1.4, 3);
        b.alpha = rand(0.6, 0.95);
        b.heat = rand(0.7, 1.15);
        b.max = rand(0.9, 2.3);
      });
    }
    for (let i = 0; i < 26; i++) {
      this.cloud("#cda27c", x, 0.3, z, (b) => {
        const a = (i / 26) * Math.PI * 2;
        b.v.set(Math.cos(a) * rand(9, 13), rand(0.2, 1.4), Math.sin(a) * rand(9, 13));
        b.drag = 2.6;
        b.size = 0.5;
        b.grow = rand(1, 2);
        b.alpha = rand(0.3, 0.5);
        b.max = rand(0.7, 1.4);
      });
    }
    this.sparks(x, y + 0.4, z, s.set(0, 1, 0).clone(), 70);
    this.splinters(x, y, z, new THREE.Vector3(0, 1.4, 0), 34, ["#7a2a20", "#a8432e", "#2a1a18"]);
  }

  splash(x: number, z: number, power = 1) {
    for (let i = 0; i < 46 * power; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spray(x + Math.cos(a) * power, -0.6, z + Math.sin(a) * power, Math.cos(a) * 12 * power, Math.sin(a) * 12 * power, rand(0.8, 2.2) * power);
    }
  }

  sparks(x: number, y: number, z: number, dir: THREE.Vector3, count: number) {
    for (let i = 0; i < count; i++) {
      this.streaks.emit("#ffffff", (b) => {
        const heat = Math.random();
        b.color.setRGB(9, 2.2 + heat * 4.4, 0.35 + heat * 1.6).multiplyScalar(rand(0.5, 1.6));
        b.p.set(x, y, z);
        b.v.copy(dir).multiplyScalar(rand(2, 9)).add(s.set(rand(-4, 4), rand(0.5, 6), rand(-4, 4)));
        b.gravity = 14;
        b.drag = 0.7;
        b.size = rand(0.012, 0.032);
        b.grow = 0;
        b.alpha = 1;
        b.max = rand(0.25, 0.9);
      });
    }
  }

  /** Bits of paint, plastic or glass */
  splinters(x: number, y: number, z: number, dir: THREE.Vector3, count: number, colors: string[]) {
    for (let i = 0; i < count; i++) {
      this.shards.emit(colors[i % colors.length], (b) => {
        b.p.set(x, y, z);
        b.v.copy(dir).multiplyScalar(rand(0.5, 5)).add(s.set(rand(-3, 3), rand(1, 6), rand(-3, 3)));
        b.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
        b.w.set(rand(-14, 14), rand(-14, 14), rand(-14, 14));
        b.gravity = 14;
        b.drag = 0.4;
        b.size = rand(0.35, 1.3);
        b.grow = 0;
        b.max = rand(3, 7);
      });
    }
  }

  confetti(x: number, y: number, z: number, count = 60) {
    if (this.calm) return;
    for (let i = 0; i < count; i++) {
      this.paper.emit(PARTY[i % PARTY.length], (b) => {
        b.p.set(x + rand(-1, 1), y, z + rand(-1, 1));
        b.v.set(rand(-6, 6), rand(6, 13), rand(-6, 6));
        b.w.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
        b.size = 1;
        b.grow = 0;
        b.gravity = 9;
        b.max = rand(1.6, 3);
      });
    }
  }

  update(dt: number) {
    for (const pool of [this.clouds, this.streaks, this.paper, this.shards]) pool.update(dt);
  }
}
