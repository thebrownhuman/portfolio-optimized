// Photo mode: the world stands still while the camera flies around the car, with a real lens,
// the hour of the day and a few looks to choose from. Saves what is on screen as a picture.
import * as THREE from "three";
import { groundHeight } from "./layout";

/** What the lab does with the finished picture. mono: 1 = no colour left; fade: how much the blacks lift */
export interface Look { id: string; name: string; tint: [number, number, number]; mono: number; fade: number; contrast: number }

export const LOOKS: Look[] = [
  { id: "plain", name: "Natural", tint: [1, 1, 1], mono: 0, fade: 0, contrast: 0 },
  { id: "gold", name: "Golden", tint: [1.1, 1, 0.8], mono: 0.1, fade: 0.03, contrast: 0.15 },
  { id: "film", name: "Faded film", tint: [1.02, 1, 0.94], mono: 0.28, fade: 0.09, contrast: 0.1 },
  { id: "cold", name: "Cold", tint: [0.86, 0.98, 1.12], mono: 0.18, fade: 0.02, contrast: 0.2 },
  { id: "mono", name: "Black and white", tint: [1, 1, 1], mono: 1, fade: 0.02, contrast: 0.4 },
];

/** What the lens does: metres to the sharp plane, how wide it is open (0 = everything sharp), and how finely the blur is worked out */
export interface Lens { focus: number; open: number; fine: number; look: Look }

export interface Orbit { yaw: number; pitch: number; distance: number }

const NEAR = 2.6;
const FAR = 46;

/** Keeps the camera in reach of the car, and out of the ground */
export function orbitAt(o: Orbit, focus: THREE.Vector3, ground: (x: number, z: number) => number, out: THREE.Vector3) {
  o.pitch = THREE.MathUtils.clamp(o.pitch, -0.3, 1.5);
  o.distance = THREE.MathUtils.clamp(o.distance, NEAR, FAR);
  const flat = Math.cos(o.pitch) * o.distance;
  out.set(focus.x + Math.sin(o.yaw) * flat, focus.y + Math.sin(o.pitch) * o.distance, focus.z + Math.cos(o.yaw) * flat);
  out.y = Math.max(out.y, Math.max(ground(out.x, out.z), -0.9) + 0.35);
  return out;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Hooks {
  /** Draw at this many pixels across, and hand over the canvas while the picture is still in it */
  shoot: (width: number, develop: (canvas: HTMLCanvasElement) => void) => void;
  hour: (hour: number) => void;
  taken: () => void;
  closed: () => void;
}

export class PhotoMode {
  open = false;
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.2, 520);
  readonly lens: Lens = { focus: 10, open: 0.5, fine: 44, look: LOOKS[0] };
  readonly focus = new THREE.Vector3();
  private orbit: Orbit = { yaw: 0.6, pitch: 0.2, distance: 9 };
  private car = new THREE.Vector3();
  private day = 0;
  private hour = 0;
  private root = $<HTMLElement>("photo");
  private zoom = $<HTMLInputElement>("photo-zoom");
  private blur = $<HTMLInputElement>("photo-blur");
  private time = $<HTMLInputElement>("photo-time");
  private frame = $<HTMLInputElement>("photo-frame");

  constructor(private hooks: Hooks) {
    const looks = $("photo-looks");
    LOOKS.forEach((look, i) => {
      const label = document.createElement("label");
      const radio = Object.assign(document.createElement("input"), { type: "radio", name: "look", value: look.id, checked: i === 0 });
      radio.addEventListener("change", () => (this.lens.look = look));
      label.append(radio, look.name);
      looks.append(label);
    });
    this.time.addEventListener("input", () => hooks.hour(this.day + +this.time.value));
    this.frame.addEventListener("change", () => this.root.classList.toggle("framed", this.frame.checked));
    $("photo-site").textContent = location.host;
    $("photo-save").addEventListener("click", () => this.save());
    $("photo-close").addEventListener("click", () => this.close());

    const view = $("photo-view");
    let last: { x: number; y: number } | null = null;
    view.addEventListener("contextmenu", (e) => e.preventDefault());
    view.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.orbit.distance *= Math.exp(e.deltaY * 0.0011);
    }, { passive: false });
    view.addEventListener("pointerdown", (e) => {
      last = { x: e.clientX, y: e.clientY };
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener("pointermove", (e) => {
      if (!last || !e.isPrimary) return;
      const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
      last = { x: e.clientX, y: e.clientY };
      if (e.shiftKey || e.buttons === 2) this.shift(-dx, dy);
      else {
        this.orbit.yaw -= dx * 0.005;
        this.orbit.pitch += dy * 0.004;
      }
    });
    for (const type of ["pointerup", "pointercancel"]) view.addEventListener(type, () => (last = null));
  }

  /** Moves the point the camera looks at, by pixels on the screen, but never far from the car */
  private shift(x: number, y: number) {
    const metres = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.orbit.distance) / innerHeight;
    const e = this.camera.matrixWorld.elements;
    this.focus.x += (e[0] * x + e[4] * y) * metres;
    this.focus.y += (e[1] * x + e[5] * y) * metres;
    this.focus.z += (e[2] * x + e[6] * y) * metres;
    this.focus.sub(this.car).clampLength(0, 9).add(this.car);
  }

  private keys = (e: KeyboardEvent) => {
    if (e.code !== "Escape" && e.code !== "KeyP") return;
    e.preventDefault();
    this.close();
  };

  /** From the picture in the game to one close to the car, at eye level */
  start(car: THREE.Vector3, heading: number, hour: number) {
    if (this.open) return;
    this.open = true;
    this.hour = hour;
    this.day = Math.floor(hour);
    this.time.value = String(hour % 1);
    this.car.copy(car);
    this.focus.copy(car).setY(car.y + 0.35);
    this.orbit = { yaw: heading + 0.62, pitch: 0.16, distance: 9 };
    this.root.hidden = false;
    document.body.classList.add("photographing");
    addEventListener("keydown", this.keys);
    $("photo-save").focus({ preventScroll: true });
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    document.body.classList.remove("photographing");
    removeEventListener("keydown", this.keys);
    this.hooks.hour(this.hour);
    this.hooks.closed();
  }

  update() {
    const c = this.camera;
    c.fov = 72 - +this.zoom.value;
    c.aspect = innerWidth / innerHeight;
    c.updateProjectionMatrix();
    orbitAt(this.orbit, this.focus, groundHeight, c.position);
    c.lookAt(this.focus);
    c.updateMatrixWorld();
    this.lens.focus = c.position.distanceTo(this.car);
    this.lens.open = +this.blur.value;
  }

  private save() {
    const flash = $("photo-flash");
    flash.classList.remove("on");
    void flash.offsetWidth;
    flash.classList.add("on");
    this.lens.fine = 160;
    this.hooks.shoot(3840, (canvas) => {
      this.lens.fine = 44;
      const print = document.createElement("canvas");
      print.width = canvas.width;
      print.height = canvas.height;
      const ctx = print.getContext("2d")!;
      ctx.drawImage(canvas, 0, 0);
      if (this.frame.checked) this.postcard(ctx, print.width, print.height);
      print.toBlob((blob) => {
        if (!blob) return;
        const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "off-road-postcard.jpg" });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      }, "image/jpeg", 0.93);
    });
    this.hooks.taken();
  }

  /** The same frame as the one on screen: shares of the height match the style sheet */
  private postcard(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const [rim, foot] = [h * 0.035, h * 0.13];
    ctx.fillStyle = "#fff4df";
    ctx.fillRect(0, 0, w, rim);
    ctx.fillRect(0, 0, rim, h);
    ctx.fillRect(w - rim, 0, rim, h);
    ctx.fillRect(0, h - foot, w, foot);
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#2d1b33";
    ctx.font = `800 ${h * 0.052}px "Baloo 2", system-ui, sans-serif`;
    ctx.fillText($("photo-title").textContent!, rim * 1.6, h - foot * 0.46);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0f6a73";
    ctx.font = `700 ${h * 0.032}px "Baloo 2", system-ui, sans-serif`;
    ctx.fillText($("photo-site").textContent!, w - rim * 1.6, h - foot * 0.46);
  }
}
