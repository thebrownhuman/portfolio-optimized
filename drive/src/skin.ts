// What a piece is made of, how its grain runs and how far every point is from the nearest edge. All
// of it is worked out while the pieces are built, so the shader can draw wood fibre along a plank
// and wear the paint off a corner without a single picture file.
import * as THREE from "three";
import { C } from "./palette";

/** 1 is also what a mesh without this data reads: nothing special */
export const STUFF = { plain: 1, paint: 2, wood: 3, stone: 4, metal: 5, bark: 6, birch: 7 } as const;
export type Stuff = keyof typeof STUFF;

const MADE_OF: [Stuff, string[]][] = [
  ["wood", [C.wood, C.woodLight, "#8f6244", "#a9683f", "#9c6240", "#6b4128", "#c08456", "#a87650", "#7a4a30", "#b98050", "#a8703f", "#c48d5c",
    "#6f452e", "#6b4a3a", "#4a2f22", "#6f4a34", "#7d563c", "#5f3f2e", "#8a6246", "#5a3622"]],
  ["stone", [C.rock, "#a59d9c", "#9b8577", "#8a7a74", "#a88f78", "#b5a59b", "#8f7f78", "#a08f86", "#75686a"]],
  ["metal", [C.metal, "#8b8594", "#8d8790", "#5a5560", "#b9b3b0"]],
  ["plain", ["#e7d9c0", "#d8c8ae", "#d9bb8a"]],
];
const table = new Map(MADE_OF.flatMap(([stuff, colors]) => colors.map((c) => [c, stuff] as const)));

/** Everything that is not listed is painted */
export const stuffOf = (hex: string): Stuff => table.get(hex.toLowerCase()) ?? "paint";

export interface Skin {
  /** Metres along the grain, metres across it, 1 on sawn ends, what it is made of + a random share */
  skin: Float32Array;
  /** Place on the face from its middle and half the size of the face. Zeros: no sharp edges */
  edge: Float32Array;
}

const [u, v, w, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
/** Longer than any face: there is no edge on that side */
const FAR = 99;

/**
 * from: the geometry as it was made. position: its loose corners where they stand on the island.
 * scale: how much larger the piece is than its geometry. chance: 0 to 1, so no two planks are alike
 */
export function skinOf(from: THREE.BufferGeometry, position: ArrayLike<number>, scale: THREE.Vector3, stuff: Stuff, chance: number): Skin {
  const count = position.length / 3;
  const skin = new Float32Array(count * 4);
  const edge = new Float32Array(count * 4);
  const kind = STUFF[stuff] + 0.05 + 0.9 * chance;
  const at = (to: THREE.Vector3, i: number) => to.fromArray(position as number[], i * 3);
  const { index } = from;
  const { heightSegments, radialSegments, radiusTop, radiusBottom, openEnded } = (from as THREE.CylinderGeometry).parameters ?? {};

  if (from.type === "BoxGeometry" && index?.count === 36) {
    // Six faces of two triangles: corners 0 2 1, 2 3 1
    const size = (i: number) => {
      at(u, i * 6);
      return [at(v, i * 6 + 2).distanceTo(u), at(w, i * 6 + 1).distanceTo(u)];
    };
    const longest = Math.max(...size(0), ...size(2), ...size(4));
    for (let face = 0; face < 6; face++) {
      const [wide, tall] = size(face);
      const upright = tall > longest * 0.999;
      const end = !upright && wide < longest * 0.999;
      for (let k = 0; k < 6; k++) {
        const corner = index.array[face * 6 + k] % 4;
        const x = ((corner % 2) - 0.5) * wide;
        const y = (corner < 2 ? 0.5 : -0.5) * tall;
        skin.set([upright ? y : x, upright ? x : y, end ? 1 : 0, kind], (face * 6 + k) * 4);
        edge.set([x, y, wide / 2, tall / 2], (face * 6 + k) * 4);
      }
    }
    return { skin, edge };
  }

  if (from.type === "CylinderGeometry" && index && heightSegments === 1 && radiusTop > 0 && radiusBottom > 0 && !openEnded) {
    const row = radialSegments + 1;
    const corners = Array.from(index.array);
    const place = (id: number, to: THREE.Vector3) => at(to, corners.indexOf(id));
    const tall = place(0, u).distanceTo(place(row, v));
    // Across the first cap, from the middle to the rim
    const radius = [0, 1].map((k) => place(row * 2 + k * (radialSegments + row), u).distanceTo(place(row * 2 + k * (radialSegments + row) + radialSegments, v)));
    for (let i = 0; i < count; i++) {
      const id = corners[i];
      if (id < row * 2) {
        const y = (id < row ? 0.5 : -0.5) * tall;
        skin.set([y, ((id % row) / radialSegments) * Math.PI * 2 * Math.max(...radius), 0, kind], i * 4);
        edge.set([y, 0, tall / 2, FAR], i * 4);
      } else {
        const cap = id - row * 2;
        const lower = cap >= radialSegments + row ? 1 : 0;
        const rim = cap - lower * (radialSegments + row) - radialSegments;
        const angle = (rim / radialSegments) * Math.PI * 2;
        const r = rim < 0 ? 0 : radius[lower];
        skin.set([Math.cos(angle) * r, Math.sin(angle) * r, 1, kind], i * 4);
        edge.set([r, 0, radius[lower], FAR], i * 4);
      }
    }
    return { skin, edge };
  }

  // Any other shape: each triangle is seen from the side it faces most
  const made = from.attributes.position;
  const corner = (to: THREE.Vector3, i: number) => to.fromBufferAttribute(made, index ? index.array[i] : i).multiply(scale);
  from.computeBoundingBox();
  const size = from.boundingBox!.getSize(new THREE.Vector3()).multiply(scale).toArray().map(Math.abs);
  const along = size.indexOf(Math.max(...size));
  for (let i = 0; i < count; i += 3) {
    [u, v, w].forEach((p, k) => corner(p, i + k));
    n.copy(v).sub(u).cross(w.clone().sub(u));
    const facing = n.toArray().map(Math.abs);
    const face = facing.indexOf(Math.max(...facing));
    const x = face === along ? (along + 1) % 3 : along;
    const y = 3 - face - x;
    [u, v, w].forEach((p, k) => skin.set([p.getComponent(x), p.getComponent(y), face === along ? 1 : 0, kind], (i + k) * 4));
  }
  return { skin, edge };
}
