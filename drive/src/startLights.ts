// Five lamps under the start arch, like on a race track: they come on one by one while somebody
// waits at the line, and go out together
import * as THREE from "three";
import { box, tint } from "./geo";
import { RING } from "./layout";

const COUNT = 5;
const STEP = 0.7;
/** After the last lamp: the wait, and how long the green stays */
const HOLD = 1.1;
const GREEN = 3;

/** Waits for a car that stands still at the line and counts it in */
export class StartLights {
  /** How many red lamps are on */
  red = 0;
  green = 0;
  private waited = 0;
  private spent = false;

  /** Returns "red" for every lamp that comes on, "go" when they go out */
  update(here: boolean, still: boolean, dt: number): "red" | "go" | null {
    this.green = Math.max(0, this.green - dt);
    if (!here) {
      this.red = this.waited = 0;
      this.spent = false;
      return null;
    }
    // Off again after a false start; after the green it takes leaving and coming back
    if (this.spent || !still) {
      if (this.red) this.red = 0;
      this.waited = 0;
      return null;
    }
    this.waited += dt;
    const on = Math.min(COUNT, Math.floor(this.waited / STEP));
    if (on > this.red) {
      this.red = on;
      return "red";
    }
    if (this.waited < COUNT * STEP + HOLD) return null;
    this.red = 0;
    this.green = GREEN;
    this.spent = true;
    return "go";
  }
}

export class LightBar {
  readonly lights = new StartLights();
  private lamps: THREE.InstancedMesh;
  private color = new THREE.Color();

  constructor(group: THREE.Group, material: THREE.Material) {
    const bar = new THREE.Mesh(tint(box(3.9, 0.85, 0.35), "#17131b"), material);
    bar.position.set(RING.hx, 4.45, 0.1);
    bar.castShadow = true;
    this.lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), COUNT * 2);
    const m = new THREE.Matrix4();
    for (let i = 0; i < COUNT * 2; i++) {
      this.lamps.setMatrixAt(i, m.makeTranslation(RING.hx + ((i % COUNT) - 2) * 0.72, 4.45, i < COUNT ? 0.3 : -0.1));
      this.lamps.setColorAt(i, this.color);
    }
    this.lamps.frustumCulled = false;
    group.add(bar, this.lamps);
  }

  update(here: boolean, still: boolean, dt: number) {
    const news = this.lights.update(here, still, dt);
    const { red, green } = this.lights;
    for (let i = 0; i < COUNT * 2; i++) {
      if (green > 0) this.color.setRGB(0.15, 5, 0.9);
      else if (i % COUNT < red) this.color.setRGB(6, 0.22, 0.12);
      else this.color.setRGB(0.09, 0.03, 0.035);
      this.lamps.setColorAt(i, this.color);
    }
    this.lamps.instanceColor!.needsUpdate = true;
    return news;
  }
}
