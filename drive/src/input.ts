// Keyboard, gamepad and touch, combined into one DriveInput
import { NO_INPUT, type DriveInput } from "./vehicle";

export type Action = "enter" | "horn" | "respawn" | "map" | "goals" | "night" | "sound" | "photo";

const DRIVE_KEYS: Record<string, "up" | "down" | "left" | "right" | "boost" | "brake" | "hop"> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  ShiftLeft: "boost", ShiftRight: "boost", Space: "brake", KeyJ: "hop",
};
const ACTION_KEYS: Record<string, Action> = { Enter: "enter", KeyH: "horn", KeyR: "respawn", KeyM: "map", KeyG: "goals", KeyN: "night", KeyL: "sound", KeyP: "photo" };

export class Input {
  enabled = false;
  /** Set by the touch joystick: direction to drive in, and how hard */
  aim: { heading: number; strength: number } | null = null;
  readonly held = new Set<string>();
  private padButtons: boolean[] = [];

  constructor(private onAction: (a: Action) => void) {
    addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onControl = e.target instanceof Element && e.target.closest("a, button, input");
      // A focused button keeps Enter and Space for itself
      if (onControl && (e.code === "Enter" || e.code === "Space")) return;
      const drive = DRIVE_KEYS[e.code];
      const action = ACTION_KEYS[e.code];
      if (!this.enabled || (!drive && !action)) return;
      e.preventDefault();
      if (drive) this.held.add(drive);
      else if (!e.repeat) this.onAction(action);
    });
    addEventListener("keyup", (e) => {
      const drive = DRIVE_KEYS[e.code];
      if (drive) this.held.delete(drive);
    });
    addEventListener("blur", () => this.held.clear());
  }

  /** heading and speed of the car are needed to turn a joystick direction into steering */
  read(heading: number, speed: number): DriveInput {
    const h = this.held;
    const out: DriveInput = {
      throttle: (h.has("up") ? 1 : 0) - (h.has("down") ? 1 : 0),
      steer: (h.has("right") ? 1 : 0) - (h.has("left") ? 1 : 0),
      brake: h.has("brake"),
      boost: h.has("boost"),
      hop: h.has("hop"),
    };
    if (this.aim) {
      const diff = Math.atan2(Math.sin(this.aim.heading - heading), Math.cos(this.aim.heading - heading));
      // Pointing backwards while slow: reverse and swing round
      const back = Math.abs(diff) > 2.3 && speed < 2;
      out.throttle = back ? -this.aim.strength : this.aim.strength * (Math.abs(diff) > 1.2 ? 0.6 : 1);
      out.steer = Math.max(-1, Math.min(1, (back ? 1 : -1) * diff * 1.7));
    }
    this.gamepad(out);
    if (!this.enabled) return NO_INPUT;
    return out;
  }

  private gamepad(out: DriveInput) {
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    if (!pad) return;
    const value = (i: number) => pad.buttons[i]?.value ?? 0;
    const x = pad.axes[0] ?? 0;
    if (Math.abs(x) > 0.12) out.steer = x;
    const pedals = value(7) - value(6);
    if (Math.abs(pedals) > 0.05) out.throttle = pedals;
    out.boost ||= value(0) > 0.5;
    out.brake ||= value(1) > 0.5;
    out.hop ||= value(5) > 0.5;
    ([[2, "horn"], [3, "enter"], [8, "map"], [9, "respawn"]] as [number, Action][]).forEach(([i, action]) => {
      const down = value(i) > 0.5;
      if (down && !this.padButtons[i] && this.enabled) this.onAction(action);
      this.padButtons[i] = down;
    });
  }
}
