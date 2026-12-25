// Light of all the small lamps on the island, painted into one picture seen from above.
// Every material reads it, so forty lanterns cost the same as one.
import * as THREE from "three";
import { halves } from "./noise";
import { shared } from "./shaders";
import { AREA } from "./terrain";

export interface Lamp { x: number; z: number; reach: number; color: string; power: number }

export function bakeLamps(lamps: Lamp[]) {
  const [w, h] = [384, 323];
  const data = new Float32Array(w * h * 4);
  const color = new THREE.Color();
  for (const lamp of lamps) {
    color.set(lamp.color).multiplyScalar(lamp.power);
    const [cx, cz] = [((lamp.x + AREA.hx) / (2 * AREA.hx)) * w, ((lamp.z + AREA.hz) / (2 * AREA.hz)) * h];
    const [rx, rz] = [(lamp.reach / (2 * AREA.hx)) * w, (lamp.reach / (2 * AREA.hz)) * h];
    for (let j = Math.max(0, Math.floor(cz - rz)); j < Math.min(h, cz + rz); j++) {
      for (let i = Math.max(0, Math.floor(cx - rx)); i < Math.min(w, cx + rx); i++) {
        const d = Math.sqrt(((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cz) / rz) ** 2);
        if (d >= 1) continue;
        // Falls off like light from a lamp a little above the ground, and ends softly at its reach
        const light = ((1 - d * d) ** 2) / (1 + 9 * d * d);
        const k = (j * w + i) * 4;
        data[k] += color.r * light;
        data[k + 1] += color.g * light;
        data[k + 2] += color.b * light;
      }
    }
  }
  const t = new THREE.DataTexture(halves(data), w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  shared.uLamps.value = t;
}
