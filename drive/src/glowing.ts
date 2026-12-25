// Things that shine by themselves at night: mushrooms where it is damp, crystals in the rock by
// the fall, and paper lanterns that float on the pond. Each also puts its light on the ground.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Site } from "./details";
import { at, box, cyl, tint } from "./geo";
import { POND, freshWater, groundHeight, onRoad } from "./layout";
import { seeded } from "./noise";
import { CLOUD_LIGHT, patch } from "./shaders";

const TEAL = "#46f0cf";
const VIOLET = "#a583ff";
const BLUE = "#6cc8ff";
const PAPER = "#ffb45c";

/** [x, z, colour, how many] */
export const MUSHROOMS: [number, number, string, number][] = [
  [-34.6, -20.9, TEAL, 9], [-23.2, -22.6, TEAL, 8], [-15.4, -19.1, VIOLET, 7], [-8.6, -12.2, TEAL, 8], [-6.2, -9, VIOLET, 6],
  [26.6, -20.8, VIOLET, 9], [23, -17.6, TEAL, 7], [34, -8.4, TEAL, 8], [34.8, -4.2, VIOLET, 7], [54.4, -22.6, TEAL, 9], [58.6, -24.4, VIOLET, 8],
  [-52, -21, TEAL, 8], [-22, -60, VIOLET, 8], [-6.5, -69, TEAL, 9], [47.5, -57, TEAL, 8], [-61, -52, VIOLET, 8],
];
/** [x, height above the ground, z, size] */
export const CRYSTALS: [number, number, number, number][] = [[-26.2, 0.15, -24.55, 0.62], [-31.6, 0.1, -24.6, 0.52], [-24.1, 0.05, -24.4, 0.42], [28.4, 0, -21.6, 0.5]];
export const LANTERNS: [number, number][] = [[-31.6, -22.7], [-26, -22.4], [-29.4, -20.4]];

const material = () =>
  patch(new THREE.MeshLambertMaterial({ vertexColors: true }), "glowing", {
    head: "varying vec2 vGround; varying float vShine;\n",
    vertex: [
      ["#include <common>", "#include <common>\nattribute float shine;"],
      ["#include <project_vertex>", "#include <project_vertex>\n vShine = shine; vGround = (modelMatrix * vec4(transformed, 1.)).xz;"],
    ],
    fragment: [
      // Slowly breathing, every place at its own time
      ["#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vShine * (.05 + uNight * (1.9 + .6 * sin(uTime * .9 + vGround.x * .35 + vGround.y * .2)));"],
      CLOUD_LIGHT,
    ],
  });

const part = (g: THREE.BufferGeometry, hex: string, shine: number, matrix?: THREE.Matrix4, flat = false) => {
  const t = tint(g, hex, matrix, flat);
  t.setAttribute("shine", new THREE.Float32BufferAttribute(new Float32Array(t.attributes.position.count).fill(shine), 1));
  return t;
};

function mushroom(parts: THREE.BufferGeometry[], x: number, z: number, size: number, hex: string, lean: number, turn: number) {
  const place = at(x, groundHeight(x, z) - 0.03, z, turn, size, lean);
  const stem = new THREE.LatheGeometry([[0.1, 0], [0.065, 0.2], [0.055, 0.55], [0.075, 0.8]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
  const cap = new THREE.LatheGeometry([[0.05, 0.78], [0.3, 0.72], [0.38, 0.74], [0.36, 0.86], [0.25, 1.02], [0.1, 1.1], [0, 1.115]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  parts.push(part(stem, "#d9e6da", 0.16, place), part(cap, hex, 1, place));
}

export class Glowing {
  private boats: { mesh: THREE.Group; home: THREE.Vector2; at: THREE.Vector2 }[];

  constructor({ group, lamps }: Site) {
    const r = seeded(919);
    const parts: THREE.BufferGeometry[] = [];
    for (const [cx, cz, hex, count] of MUSHROOMS) {
      for (let i = 0; i < count; i++) {
        const [a, d] = [r() * 6.283, 0.2 + Math.sqrt(r()) * 1.1];
        const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
        if (freshWater(x, z)[0] < 0.1 || onRoad(x, z)) continue;
        mushroom(parts, x, z, 0.2 + r() ** 2 * 0.5, hex, (r() - 0.5) * 0.5, r() * 6);
      }
      lamps.push({ x: cx, z: cz, reach: 5.5, color: hex, power: 1.5 });
    }
    for (const [x, y, z, size] of CRYSTALS) {
      for (let i = 0; i < 6; i++) {
        const s = size * (0.5 + r() * 0.7);
        const tilt = at(x + (r() - 0.5) * size * 1.2, groundHeight(x, z) + y - 0.1, z + (r() - 0.5) * size, r() * 6.28, 1, (r() - 0.5) * 1.1, (r() - 0.5) * 1.1);
        const [body, tip] = [cyl(0.17 * s, 0.13 * s, 1.1 * s, 6).translate(0, 0.55 * s, 0), new THREE.ConeGeometry(0.17 * s, 0.34 * s, 6).translate(0, 1.27 * s, 0)];
        parts.push(part(body, i % 3 ? BLUE : VIOLET, 0.75, tilt, true), part(tip, i % 3 ? BLUE : VIOLET, 1, tilt, true));
      }
      lamps.push({ x, z: z + 0.5, reach: 6, color: BLUE, power: 1.6 });
    }
    const glow = material();
    const still = new THREE.Mesh(mergeGeometries(parts)!, glow);
    still.castShadow = still.receiveShadow = true;
    group.add(still);

    const wood = "#7a4a2c";
    const lantern = mergeGeometries([
      part(box(0.66, 0.07, 0.66), wood, 0),
      part(cyl(0.21, 0.25, 0.42, 4).rotateY(Math.PI / 4), PAPER, 1, at(0, 0.26, 0), true),
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => part(cyl(0.016, 0.016, 0.46, 5), wood, 0, at(i * 0.175, 0.26, k * 0.175))),
      part(box(0.36, 0.025, 0.36), wood, 0, at(0, 0.49, 0)),
    ])!;
    this.boats = LANTERNS.map(([x, z]) => {
      const mesh = new THREE.Group();
      const body = new THREE.Mesh(lantern, glow);
      body.castShadow = true;
      mesh.add(body);
      group.add(mesh);
      lamps.push({ x, z, reach: 6.5, color: PAPER, power: 1.9 });
      return { mesh, home: new THREE.Vector2(x, z), at: new THREE.Vector2(x, z) };
    });
  }

  update(time: number, dt: number, car: THREE.Vector3) {
    this.boats.forEach(({ mesh, home, at: p }, i) => {
      const away = Math.hypot(p.x - car.x, p.y - car.z);
      // The bow wave of the car pushes them aside, then they drift back
      if (away < 2.4) p.add(new THREE.Vector2(p.x - car.x, p.y - car.z).multiplyScalar(((2.4 - away) * dt * 5) / Math.max(away, 0.1)));
      p.lerp(home, Math.min(1, dt * 0.25));
      const [x, z] = [p.x + Math.sin(time * 0.23 + i * 2) * 0.3, p.y + Math.cos(time * 0.19 + i * 3) * 0.22];
      // Where the bank is, they run aground
      const level = Math.max(POND.level, groundHeight(x, z) + 0.05);
      mesh.position.set(x, level + 0.03 + Math.sin(time * 1.3 + i) * 0.012, z);
      mesh.rotation.set(Math.sin(time * 1.1 + i) * 0.03, time * 0.05 * (i % 2 ? 1 : -1) + i, Math.cos(time * 0.9 + i) * 0.03);
    });
  }
}
