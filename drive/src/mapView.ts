// The map is the island itself: the camera climbs until all of it is in view, and the places
// become buttons that float over it. Wheel zooms, dragging moves the picture.
import * as THREE from "three";
import { ISLAND, type Place } from "./layout";

const FOV = 30;
const PITCH = 1.06;
const SECONDS = 1.5;

const smooth = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

export interface MapLayer {
  root: HTMLElement;
  spots: { place: Place; button: HTMLElement }[];
  car: HTMLElement;
}

export class MapView {
  private open = false;
  private climb = 0;
  private zoom = 1;
  private pan = new THREE.Vector2();
  private pose = new THREE.PerspectiveCamera(FOV);
  private groundFov = 36;
  private point = new THREE.Vector3();
  private forward = new THREE.Vector3();

  constructor(private layer: MapLayer, private calm: boolean) {
    const { root } = layer;
    root.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(-e.deltaY * 0.0012), 1, 4);
      this.hold();
    }, { passive: false });
    let last: { x: number; y: number } | null = null;
    root.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("button")) return;
      last = { x: e.clientX, y: e.clientY };
      root.setPointerCapture(e.pointerId);
    });
    root.addEventListener("pointermove", (e) => {
      if (!last || !e.isPrimary) return;
      const scale = (2 * this.distance(innerWidth / innerHeight) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / innerHeight;
      this.pan.x -= (e.clientX - last.x) * scale;
      this.pan.y -= ((e.clientY - last.y) * scale) / Math.sin(PITCH);
      last = { x: e.clientX, y: e.clientY };
      this.hold();
    });
    for (const type of ["pointerup", "pointercancel"]) root.addEventListener(type, () => (last = null));
  }

  /** 0 = down at the car, 1 = high above the island */
  get above() {
    return smooth(this.climb);
  }

  toggle(open: boolean) {
    this.open = open;
    if (open) {
      this.zoom = 1;
      this.pan.set(0, 0);
    }
  }

  /** Never drag the island out of the picture */
  private hold() {
    const room = 1 - 1 / this.zoom;
    this.pan.set(THREE.MathUtils.clamp(this.pan.x, -ISLAND.hx * room, ISLAND.hx * room), THREE.MathUtils.clamp(this.pan.y, -ISLAND.hz * room, ISLAND.hz * room));
  }

  private distance(aspect: number) {
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return Math.max((ISLAND.hz * Math.sin(PITCH) + 24) / t, (ISLAND.hx + 20) / (t * aspect)) / this.zoom;
  }

  /** Runs after the driving camera has been placed, and pulls it up from there */
  update(camera: THREE.PerspectiveCamera, car: THREE.Vector3, heading: number, dt: number) {
    const to = this.open ? 1 : 0;
    if (this.climb !== to) {
      const step = this.calm ? 1 : dt / SECONDS;
      this.climb = to ? Math.min(1, this.climb + step) : Math.max(0, this.climb - step);
      if (this.climb === 0) {
        camera.fov = this.groundFov;
        camera.updateProjectionMatrix();
      }
    }
    if (this.climb === 0) {
      this.groundFov = camera.fov;
      return;
    }
    const k = this.above;
    const { pose } = this;
    const far = this.distance(camera.aspect);
    pose.position.set(this.pan.x, Math.sin(PITCH) * far, this.pan.y + 4 + Math.cos(PITCH) * far);
    pose.lookAt(this.pan.x, 0, this.pan.y + 4);
    camera.position.lerp(pose.position, k);
    camera.quaternion.slerp(pose.quaternion, k);
    camera.fov = THREE.MathUtils.lerp(this.groundFov, FOV, k);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const place = (node: HTMLElement, x: number, y: number, z: number) => {
      this.point.set(x, y, z).project(camera);
      node.style.transform = `translate(${((this.point.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - this.point.y * 0.5) * innerHeight).toFixed(1)}px)`;
    };
    for (const { place: p, button } of this.layer.spots) place(button, p.x, 1, p.z);
    place(this.layer.car, car.x, 1, car.z);
    // Which way the car points, as seen in the picture
    this.forward.copy(this.point);
    this.point.set(car.x + Math.sin(heading) * 3, 1, car.z + Math.cos(heading) * 3).project(camera);
    const turn = Math.atan2((this.point.x - this.forward.x) * camera.aspect, this.point.y - this.forward.y);
    this.layer.car.style.setProperty("--turn", `${turn.toFixed(3)}rad`);
  }
}
