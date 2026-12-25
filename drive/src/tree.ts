// A tree from one rule used on itself: a branch grows, bends a little, and splits into thinner,
// shorter branches that follow the same rule. The last twigs carry the leaves.
import * as THREE from "three";

export interface TreePlan {
  /** Height of the trunk up to the first fork, and its radius */
  trunk: number;
  radius: number;
  /** Into how many each generation splits; its length is the number of generations after the trunk */
  forks: number[];
  /** Radians between a branch and its children */
  spread: number;
  /** Length of a child compared to its parent */
  shrink: number;
  /** How much twigs turn to the light, or hang when it is below zero */
  rise: number;
}

export interface Branch { points: THREE.Vector3[]; radii: number[]; level: number }
export interface Twig { at: THREE.Vector3; along: THREE.Vector3; length: number }
export interface Tree { branches: Branch[]; twigs: Twig[] }

const UP = new THREE.Vector3(0, 1, 0);

export function growTree(random: () => number, plan: TreePlan): Tree {
  const tree: Tree = { branches: [], twigs: [] };
  const wobble = () => random() - 0.5;
  const grow = (from: THREE.Vector3, along: THREE.Vector3, length: number, radius: number, level: number) => {
    const last = level === plan.forks.length;
    const steps = level === 0 ? 4 : last ? 2 : 3;
    const branch: Branch = { points: [from.clone()], radii: [radius], level };
    const p = from.clone();
    const d = along.clone();
    for (let s = 1; s <= steps; s++) {
      d.add(new THREE.Vector3(wobble(), wobble(), wobble()).multiplyScalar(level ? 0.3 : 0.16)).addScaledVector(UP, level ? plan.rise / steps : 0.05).normalize();
      p.addScaledVector(d, length / steps);
      branch.points.push(p.clone());
      branch.radii.push(radius * (1 - 0.36 * (s / steps)));
    }
    tree.branches.push(branch);
    if (last) return void tree.twigs.push({ at: p, along: d, length });
    const n = plan.forks[level];
    // Da Vinci: all children together are as thick as their parent
    const thin = (radius * 0.64) / Math.sqrt(n * 0.8);
    const side = new THREE.Vector3(1, 0, 0).cross(d);
    if (side.lengthSq() < 0.01) side.set(0, 0, 1).cross(d);
    side.normalize();
    const turn = random() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      // The trunk keeps a leading shoot
      const tilt = level === 0 && k === 0 ? 0.12 : plan.spread * (0.8 + random() * 0.4);
      const child = d.clone().applyAxisAngle(side, tilt).applyAxisAngle(d, turn + ((k + wobble() * 0.4) / n) * Math.PI * 2);
      grow(p, child, length * plan.shrink * (0.85 + random() * 0.3), thin, level + 1);
    }
  };
  grow(new THREE.Vector3(), UP.clone(), plan.trunk, plan.radius, 0);
  return tree;
}

/** Bark around the branches: one smooth tube per branch. grain holds metres along and around it */
export function barkGeometry({ branches }: Tree) {
  const position: number[] = [];
  const normal: number[] = [];
  const grain: number[] = [];
  const [d, side, other, out] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (const { points, radii, level } of branches) {
    const sides = [9, 7, 5, 4][Math.min(level, 3)];
    side.set(0, 0, 1);
    let far = 0;
    const rings = points.map((p, i) => {
      d.copy(points[Math.min(i + 1, points.length - 1)]).sub(points[Math.max(i - 1, 0)]).normalize();
      // Carry the last direction on, so the tube never twists
      side.addScaledVector(d, -side.dot(d)).normalize();
      other.crossVectors(d, side);
      if (i) far += p.distanceTo(points[i - 1]);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const a = (k / sides) * Math.PI * 2;
        out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        return { at: p.clone().addScaledVector(out, radii[i]), out: out.clone(), grain: [far, a * radii[0]] };
      });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
      const [a, b, c, e] = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]];
      for (const v of [a, b, c, a, c, e]) {
        position.push(...v.at.toArray());
        normal.push(...v.out.toArray());
        grain.push(...v.grain);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("grain", new THREE.Float32BufferAttribute(grain, 2));
  return g;
}
