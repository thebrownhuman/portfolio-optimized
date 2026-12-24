// Dust, splash and confetti, all from two small instanced pools
import * as THREE from "three";

interface Bit { life: number; max: number; size: number; grow: number; gravity: number; p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3 }

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const s = new THREE.Vector3();
const col = new THREE.Color();

class Pool {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[];
  private next = 0;
  private live = 0;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private size: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, size);
    this.mesh.frustumCulled = false;
    this.bits = Array.from({ length: size }, () => ({
      life: 0, max: 1, size: 1, grow: 0, gravity: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(),
    }));
    for (let i = 0; i < size; i++) {
      this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, col.set("#fff"));
    }
    this.mesh.visible = false;
  }

  emit(color: string, set: (b: Bit) => void) {
    const i = this.next;
    this.next = (i + 1) % this.size;
    const b = this.bits[i];
    if (b.life <= 0) this.live++;
    set(b);
    b.life = b.max;
    this.mesh.setColorAt(i, col.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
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
      if (b.life <= 0) {
        this.live--;
        this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
        return;
      }
      b.v.y -= b.gravity * dt;
      b.v.multiplyScalar(1 - 1.4 * dt);
      b.p.addScaledVector(b.v, dt);
      b.r.x += b.w.x * dt;
      b.r.y += b.w.y * dt;
      b.r.z += b.w.z * dt;
      const t = b.life / b.max;
      const size = (b.size + b.grow * (1 - t)) * Math.min(1, t * 2.5);
      this.mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.r), s.setScalar(size)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const PARTY = ["#ffbe1a", "#ee5a3a", "#f4709c", "#3fb0ac", "#fff1d6"];

export class Particles {
  private puffs = new Pool(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial(), 70);
  private paper = new Pool(new THREE.PlaneGeometry(0.22, 0.34), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 130);

  /** calm: the visitor asked for reduced motion, so nothing flies about just to celebrate */
  constructor(scene: THREE.Scene, private calm: boolean) {
    scene.add(this.puffs.mesh, this.paper.mesh);
  }

  dust(x: number, y: number, z: number, color = "#f3bd8b", power = 1) {
    this.puffs.emit(color, (b) => {
      b.p.set(x + rand(-0.15, 0.15), y, z + rand(-0.15, 0.15));
      b.v.set(rand(-0.8, 0.8), rand(0.5, 1.5) * power, rand(-0.8, 0.8));
      b.w.set(rand(-3, 3), rand(-3, 3), 0);
      b.size = 0.2;
      b.grow = 0.75 * power;
      b.gravity = 0;
      b.max = rand(0.45, 0.8);
    });
  }

  splash(x: number, z: number) {
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      this.puffs.emit(i % 3 ? "#fff3dd" : "#6fc3c2", (b) => {
        b.p.set(x + Math.cos(a) * 0.8, -0.6, z + Math.sin(a) * 0.8);
        b.v.set(Math.cos(a) * rand(1, 4), rand(4, 10), Math.sin(a) * rand(1, 4));
        b.w.set(4, 4, 0);
        b.size = rand(0.25, 0.7);
        b.grow = 0;
        b.gravity = 15;
        b.max = rand(0.7, 1.3);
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
    this.puffs.update(dt);
    this.paper.update(dt);
  }
}
