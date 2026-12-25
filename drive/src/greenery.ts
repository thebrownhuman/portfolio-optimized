// Trees, palms, bushes and boulders. Where they stand comes from Poisson disk sampling, so the
// woods are dense and still never look like a grid; how a tree looks comes from tree.ts.
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Crown } from "./air";
import type { Site } from "./details";
import { type Foliage, palmGeometry, palmMaterial } from "./foliage";
import { at, cyl, rock } from "./geo";
import { BRIDGES, COFFEES, DUNES, FALLS, ISLAND, ISLET_PALMS, KEEP_FREE, POND, YARDS, coast, freshWater, groundHeight, onRoad, outerCoast, places, trailDistance } from "./layout";
import { Noise } from "./noise";
import { poissonDisk } from "./poisson";
import { STUFF } from "./skin";
import { type TreePlan, barkGeometry, growTree } from "./tree";

interface Kind { bark: string; stuff: "bark" | "birch"; leaves: string[]; plan: TreePlan; puff: number }

const KINDS: Record<"cherry" | "oak" | "lime" | "birch", Kind> = {
  cherry: { bark: "#6a4438", stuff: "bark", leaves: ["#e0567f", "#f07a9e", "#c93f6d"], puff: 0.86, plan: { trunk: 1.9, radius: 0.27, forks: [4, 3, 2], spread: 0.86, shrink: 0.68, rise: 0.12 } },
  oak: { bark: "#64503f", stuff: "bark", leaves: ["#3f7a2c", "#5b9436", "#2f6428"], puff: 0.9, plan: { trunk: 2.2, radius: 0.33, forks: [4, 3, 2], spread: 0.8, shrink: 0.66, rise: 0.22 } },
  lime: { bark: "#6e5a45", stuff: "bark", leaves: ["#5f9a34", "#7fae3c", "#4a8230"], puff: 0.8, plan: { trunk: 2.6, radius: 0.27, forks: [4, 3, 2], spread: 0.64, shrink: 0.64, rise: 0.34 } },
  birch: { bark: "#d9d0c4", stuff: "birch", leaves: ["#d9772b", "#e8963a", "#c45f24"], puff: 0.7, plan: { trunk: 2.9, radius: 0.19, forks: [4, 3, 2], spread: 0.56, shrink: 0.58, rise: 0.3 } },
};

export function plantGreenery({ statics, group, fixed, random: r }: Site, foliage: Foliage, crowns: Crown[]) {
  const taken: [number, number, number][] = [];
  const woods = new Noise(51);
  const reach = [ISLAND.hx + 8, ISLAND.hz + 6] as const;

  /** Free spot: off the roads and out of the water, away from places, and nothing tall right in front of them */
  const free = (x: number, z: number, size: number, tall: number) => {
    if (onRoad(x, z, size + 1.2) || freshWater(x, z)[0] < size * 0.4 || trailDistance(x, z) < size + 1.6) return false;
    if (BRIDGES.some((b) => Math.hypot(b.x - x, b.z - z) < b.length / 2 + b.half * 0.5 + size)) return false;
    if (YARDS.some(([cx, cz, hx, hz]) => Math.abs(x - cx) < hx && Math.abs(z - cz) < hz)) return false;
    // The rock, and the view of the waterfall
    if (Math.abs(x - FALLS.x) < 7 + size && z > FALLS.z - 4.5 && z < POND.z + (tall ? 9 : 3)) return false;
    if (DUNES.some(([dx, dz, dr]) => Math.hypot(dx - x, dz - z) < dr + size)) return false;
    if (places.some((p) => Math.hypot(p.x - x, p.z - z) < 5 + size)) return false;
    if (COFFEES.some(([cx, , cz]) => Math.hypot(cx - x, cz - z) < 2.5 + size)) return false;
    if (KEEP_FREE.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr + size)) return false;
    if (taken.some(([tx, tz, ts]) => Math.hypot(tx - x, tz - z) < ts + size)) return false;
    for (let d = 1; d < tall; d++) if (onRoad(x, z - d, 0) || trailDistance(x, z - d) < 1.5 || KEEP_FREE.some(([kx, kz]) => Math.hypot(kx - x, kz - z + d) < 1.5) || places.some((p) => Math.hypot(p.x - x, p.z - z + d) < 3)) return false;
    return true;
  };
  const scatter = (gap: number, size: number, tall: number, [from, to]: [number, number], plant: (x: number, z: number) => void, river = to) => {
    for (const [x, z] of poissonDisk(...reach, gap, r)) {
      const d = outerCoast(x, z);
      if (d < from || d > to || coast(x, z) > river || !free(x, z, size, tall)) continue;
      taken.push([x, z, size]);
      plant(x, z);
    }
  };

  // ---- trees

  const paint = new THREE.Color();
  const tree = (x: number, z: number, kind: Kind, size: number) => {
    const ground = groundHeight(x, z);
    const grown = growTree(r, kind.plan);
    // The foot spreads into the soil
    const [trunk] = grown.branches;
    trunk.radii[0] *= 1.75;
    trunk.points[0].y -= 0.25;
    trunk.points.splice(1, 0, trunk.points[0].clone().lerp(trunk.points[1], 0.45));
    trunk.radii.splice(1, 0, kind.plan.radius * 1.12);

    const bark = barkGeometry(grown);
    const count = bark.attributes.position.count;
    const grain = bark.attributes.grain;
    const skin = new Float32Array(count * 4);
    const color = new Float32Array(count * 3);
    const chance = STUFF[kind.stuff] + 0.05 + 0.9 * r();
    paint.set(kind.bark);
    for (let i = 0; i < count; i++) {
      skin.set([grain.getX(i) * size, grain.getY(i) * size, 0, chance], i * 4);
      color.set([paint.r, paint.g, paint.b], i * 3);
    }
    bark.deleteAttribute("grain");
    bark.setAttribute("color", new THREE.BufferAttribute(color, 3));
    bark.setAttribute("skin", new THREE.BufferAttribute(skin, 4));
    bark.setAttribute("edge", new THREE.BufferAttribute(new Float32Array(count * 4), 4));
    const place = at(x, ground, z, r() * 6, size);
    statics.addTinted(bark.applyMatrix4(place));
    fixed(RAPIER.ColliderDesc.cylinder(kind.plan.trunk * size * 0.5, 0.3), x, ground + kind.plan.trunk * size * 0.5, z);

    // A puff of leaves on every twig, lit as parts of one crown
    const ends = grown.twigs.map((t) => t.at.clone().addScaledVector(t.along, 0.15).applyMatrix4(place));
    const middle = ends.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(ends.length);
    middle.y -= 0.5 * size;
    const wide = Math.max(...ends.map((p) => p.distanceTo(middle)));
    crowns.push({ x, y: middle.y, z, size: wide, colors: kind.leaves });
    ends.forEach((p, i) => {
      const out = p.clone().sub(middle).divideScalar(wide);
      foliage.add(p.x, p.y, p.z, kind.puff * size * (0.85 + r() * 0.3), kind.leaves[i % kind.leaves.length], r() * 6, 0.78, out, 0.72 + 0.4 * out.length());
    });
  };
  scatter(4.3, 2.0, 6, [-60, -9], (x, z) => {
    // Woods and clearings, and the same kinds near each other
    if (woods.fbm(x * 0.06 + 9, z * 0.06, 2) < 0.32) return;
    const k = woods.fbm(x * 0.05, z * 0.05 + 4, 2) + (r() - 0.5) * 0.35;
    tree(x, z, k < 0.4 ? KINDS.cherry : k < 0.52 ? KINDS.oak : k < 0.64 ? KINDS.lime : KINDS.birch, 1 + r() * 0.35);
  }, -4);

  // ---- palms on the beach

  const palms: THREE.Matrix4[] = [];
  const palm = (x: number, z: number) => {
    const lean = (r() - 0.5) * 1.1;
    const h = 4.2 + r() * 1.8;
    let prev: [number, number, number] = [x, groundHeight(x, z) - 0.1, z];
    const foot = prev[1] + 0.1;
    const rings = 9;
    for (let k = 1; k <= rings; k++) {
      const t = k / rings;
      const next: [number, number, number] = [x + lean * t * t * 1.6, foot + h * t, z + lean * t * t * 0.6];
      // Each piece flares at the top, like old leaf scars
      const g = cyl(0.21 - t * 0.075, 0.165 - t * 0.06, 1, 9);
      const [dx, dy, dz] = [next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]];
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
      statics.add(g, k % 2 ? "#a87650" : "#8f6244", new THREE.Matrix4().compose(
        new THREE.Vector3((prev[0] + next[0]) / 2, (prev[1] + next[1]) / 2, (prev[2] + next[2]) / 2), q, new THREE.Vector3(1, Math.hypot(dx, dy, dz) * 1.02, 1)));
      prev = next;
    }
    fixed(RAPIER.ColliderDesc.cylinder(1.5, 0.22), x, 1.5, z);
    palms.push(at(...prev, r() * 6, 0.92 + r() * 0.25));
    for (let k = 0; k < 4; k++) statics.add(new THREE.SphereGeometry(0.17, 9, 7), "#6b4128", at(prev[0] + Math.cos(k * 1.7) * 0.24, prev[1] - 0.16, prev[2] + Math.sin(k * 1.7) * 0.24));
  };
  scatter(5.2, 2.2, 5, [-7, -2.5], palm);
  for (const [x, z] of ISLET_PALMS) palm(x, z);
  const fronds = new THREE.InstancedMesh(palmGeometry(), palmMaterial(), palms.length);
  palms.forEach((m, i) => fronds.setMatrixAt(i, m));
  fronds.castShadow = fronds.receiveShadow = true;
  group.add(fronds);

  // ---- boulders in twos and threes, and bushes

  const stones = ["#9b8577", "#8a7a74", "#a88f78"];
  const stone = () => stones[Math.floor(r() * stones.length)];
  scatter(3.4, 1, 0, [-70, -3], (x, z) => {
    if (woods.fbm(x * 0.09 + 31, z * 0.09, 2) < 0.47) return;
    const s = 0.5 + r() * 0.9;
    const ground = groundHeight(x, z);
    if (r() < 0.36) {
      statics.addTinted(rock(r, stone(), at(x, ground + s * 0.22, z, r() * 6, [s * 1.25, s * 0.85, s], r() * 0.4)));
      fixed(RAPIER.ColliderDesc.ball(s * 0.9), x, ground + s * 0.1, z);
      for (let k = 0; k < 3; k++) {
        const a = r() * 6;
        const small = s * (0.18 + r() * 0.24);
        const [px, pz] = [x + Math.cos(a) * s * 1.35, z + Math.sin(a) * s * 1.35];
        statics.addTinted(rock(r, stone(), at(px, groundHeight(px, pz) + small * 0.3, pz, r() * 6, small, r())));
      }
    } else {
      const color = r() < 0.3 ? "#d9577f" : r() < 0.65 ? "#6fa03c" : "#57913f";
      // One body of several puffs: high in the middle, low at the sides
      const lobes = 4 + Math.floor(r() * 3);
      for (let k = 0; k < lobes; k++) {
        const a = (k / (lobes - 1)) * Math.PI * 2 + r() * 0.6;
        const d = k ? s * (0.5 + r() * 0.2) : 0;
        const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        const out = new THREE.Vector3(Math.cos(a) * d, 0.35 * s, Math.sin(a) * d).divideScalar(s);
        foliage.add(px, groundHeight(px, pz) + s * (k ? 0.28 : 0.5), pz, s * (k ? 0.5 : 0.66) * (0.9 + r() * 0.2), color, r() * 6, 0.85, out, k ? 0.92 : 1.05);
      }
    }
  });
}
