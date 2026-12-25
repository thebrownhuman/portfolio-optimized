// Small geometry kit. Everything that never moves goes through Batch, which merges it into a
// few vertex-coloured meshes: the whole island costs a handful of draw calls.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { RoundRect } from "./layout";
import { skinOf, stuffOf } from "./skin";

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export const at = (x = 0, y = 0, z = 0, ry = 0, scale: number | Vec3 = 1, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")),
    typeof scale === "number" ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale)
  );

const color = new THREE.Color();
const size = new THREE.Vector3();
let pieces = 0;

/** Loose triangles with nothing but positions and normals */
function loose({ index, attributes }: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) {
    const from = attributes[name].array;
    if (!index) {
      g.setAttribute(name, new THREE.BufferAttribute(from.slice(), 3));
      continue;
    }
    const to = new Float32Array(index.count * 3);
    for (let i = 0; i < index.count; i++) {
      const k = index.array[i] * 3;
      to[i * 3] = from[k];
      to[i * 3 + 1] = from[k + 1];
      to[i * 3 + 2] = from[k + 2];
    }
    g.setAttribute(name, new THREE.BufferAttribute(to, 3));
  }
  return g;
}

/** Same geometry with one flat colour per vertex, its grain and its edges, ready to merge */
export function tint(geometry: THREE.BufferGeometry, hex: string, matrix?: THREE.Matrix4, flat = false) {
  const g = loose(geometry);
  if (matrix) g.applyMatrix4(matrix);
  if (flat) g.computeVertexNormals();
  color.set(hex);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const { r, g: green, b } = color;
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = r;
    colors[i + 1] = green;
    colors[i + 2] = b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (matrix) size.setFromMatrixScale(matrix);
  else size.set(1, 1, 1);
  // Steps of the golden ratio: neighbours never look alike
  const { skin, edge } = skinOf(geometry, g.attributes.position.array, size, stuffOf(hex), (pieces++ * 0.618034) % 1);
  g.setAttribute("skin", new THREE.BufferAttribute(skin, 4));
  g.setAttribute("edge", new THREE.BufferAttribute(edge, 4));
  return g;
}

export class Batch {
  private cells = new Map<string, THREE.BufferGeometry[]>();

  /** cell: size of the square areas that are merged together, so far ones can be culled */
  constructor(private cell = Infinity) {}

  add(geometry: THREE.BufferGeometry, hex: string, matrix?: THREE.Matrix4, flat = false) {
    return this.addTinted(tint(geometry, hex, matrix, flat));
  }

  /** Geometry that already has its colours */
  addTinted(g: THREE.BufferGeometry) {
    let key = "0";
    if (this.cell !== Infinity) {
      g.computeBoundingSphere();
      const c = g.boundingSphere!.center;
      key = `${Math.floor(c.x / this.cell)},${Math.floor(c.z / this.cell)}`;
    }
    const list = this.cells.get(key);
    if (list) list.push(g);
    else this.cells.set(key, [g]);
    return this;
  }

  merged() {
    return [...this.cells.values()].map((list) => mergeGeometries(list)!);
  }

  build(material: THREE.Material, cast = true, receive = true) {
    const group = new THREE.Group();
    for (const g of this.merged()) {
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    return group;
  }
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (top: number, bottom: number, h: number, sides = 10) => new THREE.CylinderGeometry(top, bottom, h, sides);
export const blob = (r: number, detail = 1) => new THREE.IcosahedronGeometry(r, detail);

/** Tube between two points */
export function rod(a: Vec3, b: Vec3, r: number, sides = 6) {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const g = cyl(r, r, dir.length(), sides);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return g.applyMatrix4(new THREE.Matrix4().compose(from.addScaledVector(dir, 0.5), q, new THREE.Vector3(1, 1, 1)));
}

export interface Section { z: number; w: number; bottom: number; top: number; r?: number; topW?: number }

/** Body panel from rounded cross-sections along z. topW narrows the upper edge (a cabin) */
export function loft(sections: Section[], steps = 3) {
  const ring = (s: Section) => {
    const points: Vec3[] = [];
    const h = s.top - s.bottom;
    const r = Math.min(s.r ?? 0.08, h / 2, s.w / 2);
    const corners: [number, number, number][] = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
    for (const [sx, sy, quarter] of corners) {
      for (let i = 0; i <= steps; i++) {
        const a = ((quarter + i / steps) * Math.PI) / 2;
        const y = sy * (h / 2 - r) + Math.sin(a) * r;
        const narrow = 1 + ((s.topW ?? s.w) / s.w - 1) * (y / h + 0.5);
        points.push([(sx * (s.w / 2 - r) + Math.cos(a) * r) * narrow, s.bottom + h / 2 + y, s.z]);
      }
    }
    return points;
  };
  const rings = sections.map(ring);
  const n = rings[0].length;
  const tris: number[] = [];
  const push = (...p: Vec3[]) => p.forEach((v) => tris.push(...v));
  for (let s = 0; s < rings.length - 1; s++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i]];
      // Sections run from back (-z) to front (+z)
      push(a, b, c, a, c, d);
    }
  }
  const [first, last] = [rings[0], rings[rings.length - 1]];
  for (let i = 1; i < n - 1; i++) {
    push(first[0], first[i + 1], first[i]);
    push(last[0], last[i], last[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
  g.computeVertexNormals();
  return g;
}

/** Plate cut from a sheet, its edges broken: outline in x/y, thickness along +z */
export function plate(outline: Vec2[], depth: number, bevel = 0, holes: Vec2[][] = []) {
  const points = (list: Vec2[]) => list.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(points(outline));
  shape.holes.push(...holes.map((h) => new THREE.Path(points(h))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });
  return g.translate(0, 0, bevel);
}

/** Puts a drawing on a plane: where its origin goes, and which way its x and y run */
export function onto(origin: Vec3, right: Vec3, up: Vec3) {
  const [x, y] = [right, up].map((v) => new THREE.Vector3(...v).normalize());
  return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(...origin);
}

/**
 * Body with flat faces and the same on both sides. half: the left outline of each cross-section from
 * the floor up, sections run from back (-z) to front (+z). Only the bands from..to are made, 0 brings
 * the floor along and the number of points closes the top
 */
export function hull(sections: { z: number; half: Vec2[] }[], from: number, to: number) {
  const tris: number[] = [];
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => tris.push(...a, ...b, ...c, ...a, ...c, ...d);
  const spot = ({ z, half }: (typeof sections)[number], i: number, s = 1): Vec3 => (i < half.length ? [s * half[i][0], half[i][1], z] : spot({ z, half }, half.length * 2 - 1 - i, -s));
  sections.forEach((back, k) => {
    const n = back.half.length;
    const front = sections[k + 1];
    if (front) {
      for (let i = from; i < to; i++) {
        quad(spot(back, i), spot(back, i + 1), spot(front, i + 1), spot(front, i));
        if (i < n - 1) quad(spot(front, i, -1), spot(front, i + 1, -1), spot(back, i + 1, -1), spot(back, i, -1));
      }
      if (from === 0) quad(spot(back, 0, -1), spot(back, 0), spot(front, 0), spot(front, 0, -1));
    }
    if (k > 0 && front) return;
    for (let i = from; i < Math.min(to, n - 1); i++) {
      const [a, b, c, d] = [spot(back, i), spot(back, i + 1), spot(back, i + 1, -1), spot(back, i, -1)];
      if (k) quad(a, b, c, d);
      else quad(d, c, b, a);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
  g.computeVertexNormals();
  return g;
}

/** Wheel arch: half ring in the y/z plane, extruded along x */
export function arch(inner: number, outer: number, width: number, start = 0, end = Math.PI) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, start, end, false);
  shape.absarc(0, 0, inner, end, start, true);
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 7 });
  return g.translate(0, 0, -width / 2).rotateY(Math.PI / 2);
}

export function roundRectShape({ hx, hz, r }: RoundRect) {
  const s = new THREE.Shape();
  s.moveTo(-hx + r, -hz);
  s.lineTo(hx - r, -hz);
  s.absarc(hx - r, -hz + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hx, hz - r);
  s.absarc(hx - r, hz - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hx + r, hz);
  s.absarc(-hx + r, hz - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hx, -hz + r);
  s.absarc(-hx + r, -hz + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export const grow = <T extends RoundRect>(s: T, by: number): T => ({ ...s, hx: s.hx + by, hz: s.hz + by, r: s.r + by });

/** Shape laid flat on the ground, facing up */
export const flat = (shape: THREE.Shape, segments = 14) => new THREE.ShapeGeometry(shape, segments).rotateX(-Math.PI / 2);

/** Point and direction on a rounded rectangle's outline; distance in metres from (hx, 0) */
export function alongRoundRect(s: RoundRect & { x?: number; z?: number }, distance: number) {
  const p = outline(s, distance);
  return { ...p, x: p.x + (s.x ?? 0), z: p.z + (s.z ?? 0) };
}
function outline(s: RoundRect, distance: number) {
  const { hx, hz, r } = s;
  const sideZ = 2 * (hz - r);
  const sideX = 2 * (hx - r);
  const bend = (Math.PI / 2) * r;
  const total = 2 * (sideX + sideZ) + 4 * bend;
  let d = (((distance + sideZ / 2) % total) + total) % total;
  const arc = (cx: number, cz: number, from: number) => {
    const a = from + d / r;
    return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, angle: a + Math.PI / 2 };
  };
  if (d < sideZ) return { x: hx, z: -hz + r + d, angle: Math.PI / 2, total };
  d -= sideZ;
  if (d < bend) return { ...arc(hx - r, hz - r, 0), total };
  d -= bend;
  if (d < sideX) return { x: hx - r - d, z: hz, angle: Math.PI, total };
  d -= sideX;
  if (d < bend) return { ...arc(-hx + r, hz - r, Math.PI / 2), total };
  d -= bend;
  if (d < sideZ) return { x: -hx, z: hz - r - d, angle: -Math.PI / 2, total };
  d -= sideZ;
  if (d < bend) return { ...arc(-hx + r, -hz + r, Math.PI), total };
  d -= bend;
  if (d < sideX) return { x: -hx + r + d, z: -hz, angle: 0, total };
  d -= sideX;
  return { ...arc(hx - r, -hz + r, -Math.PI / 2), total };
}

/** Boulder: a ball pushed in by random planes, with sun-bleached top and earthy foot */
/** A block broken out of layered stone: flat top and bottom, steep sides, sharper edges than a boulder */
export function crag(random: () => number, hex: string, matrix: THREE.Matrix4) {
  const sides = Array.from({ length: 7 }, (_, i) => {
    const a = ((i + random() * 0.7) / 7) * Math.PI * 2;
    return { n: new THREE.Vector3(Math.cos(a), (random() - 0.4) * 0.5, Math.sin(a)).normalize(), d: 0.5 + random() * 0.22 };
  });
  const flat = [1, -1].map((y) => ({ n: new THREE.Vector3((random() - 0.5) * 0.35, y, (random() - 0.5) * 0.35).normalize(), d: 0.44 + random() * 0.1 }));
  const chips = Array.from({ length: 3 }, () => ({ n: new THREE.Vector3(random() * 2 - 1, random(), random() * 2 - 1).normalize(), d: 0.62 + random() * 0.12 }));
  return cut(new THREE.IcosahedronGeometry(1, 7), [...sides, ...flat, ...chips], hex, matrix);
}

export function rock(random: () => number, hex: string, matrix: THREE.Matrix4) {
  const cuts = Array.from({ length: 11 }, () => {
    const n = new THREE.Vector3(random() * 2 - 1, random() * 1.6 - 0.5, random() * 2 - 1).normalize();
    return { n, d: 0.62 + random() * 0.3 };
  });
  return cut(new THREE.IcosahedronGeometry(1, 3), cuts, hex, matrix);
}

/** Pushes everything outside the planes back onto them */
function cut(g: THREE.BufferGeometry, cuts: { n: THREE.Vector3; d: number }[], hex: string, matrix: THREE.Matrix4) {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const { n, d } of cuts) {
      const over = v.dot(n) - d;
      if (over > 0) v.addScaledVector(n, -over * 0.94);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const t = tint(g, hex, matrix, true);
  const normals = t.attributes.normal;
  const colors = t.attributes.color;
  for (let i = 0; i < normals.count; i++) {
    const k = 0.78 + 0.34 * Math.max(0, normals.getY(i));
    colors.setXYZ(i, colors.getX(i) * k, colors.getY(i) * k, colors.getZ(i) * k);
  }
  return t;
}

/** Cuts triangles until no edge is longer than `max`, so the shape can bend. Loose triangles only */
export function split(geometry: THREE.BufferGeometry, max: number) {
  const names = Object.keys(geometry.attributes);
  const sizes = names.map((n) => geometry.attributes[n].itemSize);
  const stride = sizes.reduce((a, b) => a + b, 0);
  const start = names.slice(0, names.indexOf("position")).reduce((a, _, i) => a + sizes[i], 0);
  const read = (i: number) => {
    const corner: number[] = [];
    names.forEach((n, k) => {
      for (let c = 0; c < sizes[k]; c++) corner.push(geometry.attributes[n].array[i * sizes[k] + c]);
    });
    return corner;
  };
  const out: number[] = [];
  const cut = (a: number[], b: number[], c: number[]) => {
    const length = (p: number[], q: number[]) => Math.sqrt((p[start] - q[start]) ** 2 + (p[start + 1] - q[start + 1]) ** 2 + (p[start + 2] - q[start + 2]) ** 2);
    const [ab, bc, ca] = [length(a, b), length(b, c), length(c, a)];
    const longest = Math.max(ab, bc, ca);
    if (longest <= max) return void out.push(...a, ...b, ...c);
    const middle = (p: number[], q: number[]) => p.map((v, i) => (v + q[i]) / 2);
    if (longest === ab) {
      const m = middle(a, b);
      cut(a, m, c);
      cut(m, b, c);
    } else if (longest === bc) {
      const m = middle(b, c);
      cut(a, b, m);
      cut(a, m, c);
    } else {
      const m = middle(c, a);
      cut(a, b, m);
      cut(m, b, c);
    }
  };
  for (let i = 0; i < geometry.attributes.position.count; i += 3) cut(read(i), read(i + 1), read(i + 2));
  const g = new THREE.BufferGeometry();
  const count = out.length / stride;
  let from = 0;
  names.forEach((name, k) => {
    const data = new Float32Array(count * sizes[k]);
    for (let i = 0; i < count; i++) for (let c = 0; c < sizes[k]; c++) data[i * sizes[k] + c] = out[i * stride + from + c];
    g.setAttribute(name, new THREE.BufferAttribute(data, sizes[k]));
    from += sizes[k];
  });
  return g;
}
