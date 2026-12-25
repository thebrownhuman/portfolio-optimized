// Things that can be knocked over: a physics body plus the mesh (or instance) that shows it
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";

export type Sound = "wood" | "brick" | "pin" | "thud" | "plastic" | "metal";

export interface Prop {
  body: RAPIER.RigidBody;
  sound: Sound;
  group: string;
  home: { p: THREE.Vector3; q: THREE.Quaternion };
  prevP: THREE.Vector3;
  prevQ: THREE.Quaternion;
  draw: (p: THREE.Vector3, q: THREE.Quaternion) => void;
  settled: boolean;
}

const p = new THREE.Vector3();
const q = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);
const m = new THREE.Matrix4();

export class Props {
  readonly list: Prop[] = [];
  readonly byCollider = new Map<number, Prop>();

  constructor(private world: RAPIER.World) {}

  add(group: string, sound: Sound, desc: RAPIER.ColliderDesc, mass: number, position: THREE.Vector3, rotationY: number, draw: Prop["draw"]) {
    const home = { p: position.clone(), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY) };
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setRotation(home.q)
        .setLinearDamping(0.25)
        .setAngularDamping(0.5)
        .setSleeping(true)
    );
    const collider = this.world.createCollider(
      desc.setMass(mass).setFriction(0.7).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(mass * 90),
      body
    );
    const prop: Prop = { body, sound, group, home, prevP: home.p.clone(), prevQ: home.q.clone(), draw, settled: false };
    this.list.push(prop);
    this.byCollider.set(collider.handle, prop);
    draw(home.p, home.q);
    return prop;
  }

  /** Draw function for one instance of an instanced mesh */
  static instance(mesh: THREE.InstancedMesh, i: number): Prop["draw"] {
    return (pos, rot) => {
      mesh.setMatrixAt(i, m.compose(pos, rot, one));
      mesh.instanceMatrix.needsUpdate = true;
    };
  }

  static mesh(mesh: THREE.Object3D): Prop["draw"] {
    return (pos, rot) => {
      mesh.position.copy(pos);
      mesh.quaternion.copy(rot);
    };
  }

  beforeStep() {
    for (const prop of this.list) {
      if (prop.body.isSleeping()) continue;
      prop.prevP.copy(prop.body.translation());
      prop.prevQ.copy(prop.body.rotation());
    }
  }

  draw(alpha: number) {
    for (const prop of this.list) {
      const asleep = prop.body.isSleeping();
      if (asleep && prop.settled) continue;
      p.copy(prop.body.translation());
      q.copy(prop.body.rotation());
      if (!asleep) {
        p.lerpVectors(prop.prevP, p, alpha);
        q.slerpQuaternions(prop.prevQ, q, alpha);
      }
      prop.settled = asleep;
      prop.draw(p, q);
    }
  }

  /** Throws everything within reach away from a spot */
  blast(at: THREE.Vector3, reach: number, speed: number) {
    for (const { body } of this.list) {
      if (!body.isEnabled()) continue;
      p.copy(body.translation()).sub(at);
      const d = p.length();
      if (d > reach) continue;
      p.setY(Math.abs(p.y) + 0.5).normalize().multiplyScalar(speed * (1 - d / reach));
      const spin = () => (Math.random() - 0.5) * 10 * (1 - d / reach);
      const v = body.linvel();
      body.setLinvel({ x: v.x + p.x, y: v.y + p.y, z: v.z + p.z }, true);
      body.setAngvel({ x: spin(), y: spin(), z: spin() }, true);
    }
  }

  /** Out of sight until its group is put back */
  hide(prop: Prop) {
    prop.body.setEnabled(false);
    prop.body.setTranslation({ x: prop.home.p.x, y: -60, z: prop.home.p.z }, false);
    p.copy(prop.body.translation());
    prop.draw(p, prop.home.q);
    prop.settled = true;
  }

  /** Takes things out of the world for good */
  remove(group: string) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].group !== group) continue;
      const [{ body }] = this.list.splice(i, 1);
      this.byCollider.delete(body.collider(0).handle);
      this.world.removeRigidBody(body);
    }
  }

  reset(group?: string) {
    for (const prop of this.list) {
      if (group && prop.group !== group) continue;
      const { body, home } = prop;
      body.setEnabled(true);
      body.setTranslation(home.p, false);
      body.setRotation(home.q, false);
      body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      prop.prevP.copy(home.p);
      prop.prevQ.copy(home.q);
      body.sleep();
      prop.settled = false;
    }
  }

  /** Puts groups back once everything about them is far enough away not to be seen. Pieces pushed near the player stay. */
  tidy(x: number, z: number, distance: number, groups: string[]) {
    for (const group of groups) {
      const far = this.list.every((prop) => {
        if (prop.group !== group) return true;
        const t = prop.body.translation();
        return Math.hypot(prop.home.p.x - x, prop.home.p.z - z) > distance && Math.hypot(t.x - x, t.z - z) > distance;
      });
      if (far && this.fallen(group)) this.reset(group);
    }
  }

  /** Bodies of a group that have been tipped over or pushed away */
  fallen(group: string) {
    return this.list.filter((x) => {
      if (x.group !== group) return false;
      const r = x.body.rotation();
      const t = x.body.translation();
      return 1 - 2 * (r.x * r.x + r.z * r.z) < 0.8 || Math.hypot(t.x - x.home.p.x, t.z - x.home.p.z) > 0.6 || t.y < x.home.p.y - 0.5;
    }).length;
  }
}
