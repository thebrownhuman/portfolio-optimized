// Flowers in the meadow, in clusters of one kind. One mesh; the shader lets them sway and
// lie down under the car.
import * as THREE from "three";
import { pathDistance, roadDistance } from "./layout";
import { seeded } from "./noise";
import { CLOUD_LIGHT, THIN, patch } from "./shaders";
import { AREA, grassDensity } from "./terrain";
import { FEW_TAPS } from "./softShadows";

const KINDS = [
  { petals: "#fff6ec", heart: "#f2a51a", size: 1 },
  { petals: "#ffb321", heart: "#a34a12", size: 0.95 },
  { petals: "#f0503a", heart: "#3a1420", size: 1.15 },
  { petals: "#f48ab4", heart: "#ffe07a", size: 1.05 },
  { petals: "#a48af0", heart: "#ffd75a", size: 0.9 },
];

export function buildFlowers(clusters: number) {
  const r = seeded(77);
  const position: number[] = [];
  const color: number[] = [];
  const root: number[] = [];
  const paint = new THREE.Color();
  const stem = new THREE.Color("#4d6b22");
  const push = (x: number, z: number, height: number, c: THREE.Color, shade: number, ...points: number[]) => {
    for (let i = 0; i < points.length; i += 3) {
      position.push(points[i], points[i + 1], points[i + 2]);
      color.push(c.r * shade, c.g * shade, c.b * shade);
      root.push(x, z, height);
    }
  };
  for (let made = 0, tries = 0; made < clusters && tries < clusters * 40; tries++) {
    const [cx, cz] = [(r() * 2 - 1) * AREA.hx, (r() * 2 - 1) * AREA.hz];
    if (grassDensity(cx, cz) < 0.55) continue;
    made++;
    const kind = KINDS[Math.floor(r() * KINDS.length)];
    const spread = 1 + r() * 2.2;
    for (let n = 9 + r() * 22; n > 0; n--) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * spread;
      const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
      if (roadDistance(x, z) < 0.5 || pathDistance(x, z) < 0.3) continue;
      const h = 0.42 + r() * 0.42;
      const size = (0.085 + r() * 0.05) * kind.size;
      push(x, z, h, stem, 0.8 + r() * 0.4, x - 0.014, 0, z, x + 0.014, 0, z, x, h, z);
      // Petals around a heart, the whole head tipped a little to the south so it can be seen
      const spin = r() * 6;
      const tip = 0.35 + r() * 0.5;
      const at = (angle: number, radius: number, lift: number): [number, number, number] => {
        const [px, pz] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
        return [x + px, h + lift * Math.cos(tip) - pz * Math.sin(tip), z + pz * Math.cos(tip) + lift * Math.sin(tip)];
      };
      paint.set(kind.petals);
      const light = 0.8 + r() * 0.35;
      for (let i = 0; i < 6; i++) {
        const b = spin + (i / 6) * Math.PI * 2;
        push(x, z, h, paint, light * (i % 2 ? 1 : 0.88), ...at(b, size * 0.15, 0), ...at(b - 0.44, size * 0.85, 0.018), ...at(b, size * 1.25, 0.012));
        push(x, z, h, paint, light * (i % 2 ? 1 : 0.88) * 0.95, ...at(b, size * 0.15, 0), ...at(b, size * 1.25, 0.012), ...at(b + 0.44, size * 0.85, 0.018));
      }
      paint.set(kind.heart);
      for (let i = 0; i < 5; i++) push(x, z, h, paint, 1, ...at((i / 5) * 6.283, size * 0.34, 0.02), ...at(((i + 1) / 5) * 6.283, size * 0.34, 0.02), ...at(0, 0, 0.045));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute("root", new THREE.Float32BufferAttribute(root, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const material = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "flowers", {
    head: FEW_TAPS + "varying vec2 vGround;\n",
    vertex: [
      ["#include <common>", "#include <common>\nattribute vec3 root;"],
      ["#include <begin_vertex>", `#include <begin_vertex>
        vGround = root.xy;
        float tall = clamp(position.y / root.z, 0., 1.);
        vec2 off = root.xy - uCar.xz;
        float near = length(off);
        float land = landAt(root.xy).x;
        float under = smoothstep(1.7, .8, near) * step(uCar.y - land, 1.6);
        float pressed = max(under * .85, texture2D(uTracks, areaUv(root.xy)).r * .8);
        transformed.xz += (windAt(root.xy) * .38 + off / max(near, .01) * under * .7) * tall * tall * root.z;
        float snowy = snowOn(root.xy);
        transformed.y = transformed.y * (1. - pressed) * (1. - snowy * .55) + land;
        vColor.rgb = mix(vColor.rgb, snowColor(1.), snowy * .6);`],
    ],
    fragment: [
      ["#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;"],
      THIN(0.8), CLOUD_LIGHT,
    ],
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
