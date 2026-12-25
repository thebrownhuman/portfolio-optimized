// Leafy crowns and bushes: each puff is a ball of leaf cards whose light comes from the
// ball's shape, not from the cards. All puffs of the island are one instanced mesh.
import * as THREE from "three";
import { seeded } from "./noise";
import { CLOUD_LIGHT, THIN, patch } from "./shaders";
import { FEW_TAPS } from "./softShadows";
import { canvasTexture } from "./text";

/** Size of the square areas that are drawn together, so that those out of sight cost nothing */
const CELL = 24;

/** A twig with leaves, white: colour comes from the instance */
function twigTexture() {
  const r = seeded(3);
  const texture = canvasTexture(256, 256, (ctx, w) => {
    ctx.translate(w / 2, w / 2);
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 * 2.6 + r() * 0.5;
      const d = 14 + (i / 15) * 70 + r() * 8;
      const shade = Math.round(168 + r() * 87);
      ctx.save();
      ctx.rotate(a);
      ctx.translate(d, 0);
      ctx.rotate((r() - 0.5) * 1.1);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.beginPath();
      ctx.moveTo(-32, 0);
      ctx.quadraticCurveTo(-4, -23, 34, 0);
      ctx.quadraticCurveTo(-4, 23, -32, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,90,90,.5)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      ctx.restore();
    }
  });
  texture.generateMipmaps = true;
  return texture;
}

/** Cards on and inside a ball of radius 1 */
function puffGeometry(cards: number) {
  const r = seeded(17);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const depth: number[] = [];
  const index: number[] = [];
  const [dir, u, v, p, n, facing] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (let i = 0; i < cards; i++) {
    // Even spread over the ball
    const y = 1 - (2 * (i + 0.5)) / cards;
    const a = i * 2.39996 + r() * 0.4;
    const s = Math.sqrt(1 - y * y);
    dir.set(Math.cos(a) * s, y, Math.sin(a) * s);
    const out = 0.52 + 0.38 * Math.sqrt(r());
    facing.copy(dir).add(p.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize();
    u.crossVectors(facing, p.set(r() - 0.5, r() - 0.5, r() - 0.5)).normalize();
    v.crossVectors(facing, u);
    const size = 0.36 + r() * 0.14;
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.copy(dir).multiplyScalar(out).addScaledVector(u, cx * size).addScaledVector(v, cy * size);
      position.push(p.x, p.y, p.z);
      n.copy(p).normalize().lerp(dir, 0.5).normalize();
      normal.push(n.x, n.y, n.z);
      uv.push(cx * 0.5 + 0.5, cy * 0.5 + 0.5);
      depth.push(Math.min(1, p.length()), i / cards);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("leaf", new THREE.Float32BufferAttribute(depth, 2));
  g.setIndex(index);
  return g;
}

export class Foliage {
  private puffs: { matrix: THREE.Matrix4; color: THREE.Color; out: THREE.Vector3; light: number }[] = [];

  /** out: from the middle of the crown to this puff, so the crown is lit as one body. light: less inside */
  add(x: number, y: number, z: number, size: number, color: string, turn: number, squash = 0.85, out = new THREE.Vector3(), light = 1) {
    this.puffs.push({
      out,
      light,
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(size, size * squash, size)
      ),
      color: new THREE.Color(color),
    });
  }

  build(cards: number) {
    const material = patch(new THREE.MeshLambertMaterial({ map: twigTexture(), alphaTest: 0.42, side: THREE.DoubleSide }), "foliage", {
      head: FEW_TAPS + "varying vec2 vGround; varying vec4 vLeaf; varying float vSnow;\n",
      vertex: [
        ["#include <common>", "#include <common>\nattribute vec2 leaf; attribute vec4 crown;"],
        ["#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + crown.xyz * mat3(instanceMatrix) * 1.2 / length(instanceMatrix[0].xyz));"],
        ["#include <begin_vertex>", `#include <begin_vertex>
          vec3 middle = instanceMatrix[3].xyz;
          vGround = middle.xz + (mat3(instanceMatrix) * position).xz;
          vec2 gust = windAt(middle.xz) * .34 + (texture2D(uNoise, vGround * .16 + leaf.y * 3. - uTime * vec2(.16, .1)).rg - .5) * .34;
          float loose = .35 + .65 * smoothstep(-1., 1., position.y);
          transformed += (vec3(gust.x, -.25 * length(gust), gust.y) * loose) * mat3(instanceMatrix) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
          vLeaf = vec4(leaf, position.y, crown.w);
          vSnow = snowOn(middle.xz + position.xz * 2.) * smoothstep(-.35, .75, position.y + (fract(leaf.y * 53.) - .5) * .9);`],
      ],
      fragment: [
        ["#include <color_fragment>", `#include <color_fragment>
          diffuseColor.rgb *= mix(.32, 1.15, smoothstep(.45, 1., vLeaf.x)) * mix(.62, 1.12, smoothstep(-.9, .8, vLeaf.z)) * vLeaf.w;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.1, .7), fract(vLeaf.y * 37.) * .5);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowColor(fract(vLeaf.y * 71.)), vSnow * .92);`],
        ["#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;"],
        THIN(1), CLOUD_LIGHT,
      ],
    });
    const puff = puffGeometry(cards);
    const cells = new Map<string, typeof this.puffs>();
    for (const p of this.puffs) {
      const [x, , z] = p.matrix.elements.slice(12);
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      cells.set(key, [...(cells.get(key) ?? []), p]);
    }
    const group = new THREE.Group();
    for (const puffs of cells.values()) {
      const geometry = new THREE.BufferGeometry().copy(puff);
      // The leaves themselves are on the graphics card once
      for (const name in puff.attributes) geometry.setAttribute(name, puff.attributes[name]);
      geometry.setIndex(puff.index);
      geometry.setAttribute("crown", new THREE.InstancedBufferAttribute(new Float32Array(puffs.flatMap((p) => [...p.out.toArray(), p.light])), 4));
      const mesh = new THREE.InstancedMesh(geometry, material, puffs.length);
      puffs.forEach((p, i) => {
        mesh.setMatrixAt(i, p.matrix);
        mesh.setColorAt(i, p.color);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      // Cards run from top to bottom, and the upper ones already stop the sun
      mesh.onBeforeShadow = () => geometry.setDrawRange(0, Math.round(cards * 0.65) * 6);
      mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    return group;
  }
}

/** Palm crown: bent fronds with leaflets on both sides */
export function palmGeometry() {
  const r = seeded(8);
  const position: number[] = [];
  const leaf: number[] = [];
  const fronds = 11;
  for (let f = 0; f < fronds; f++) {
    const turn = (f / fronds) * Math.PI * 2 + r() * 0.3;
    const length = 2.3 + r() * 0.7;
    const lift = 0.55 + r() * 0.5;
    const rib = (t: number) => {
      const d = t * length;
      return new THREE.Vector3(Math.cos(turn) * d * (1 - t * 0.18), lift * d * 0.75 - 0.42 * d * d, Math.sin(turn) * d * (1 - t * 0.18));
    };
    const across = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
    const n = 15;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const [a, b] = [rib(t - 0.05), rib(t + 0.03)];
      const reach = 0.62 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) + 0.08;
      for (const s of [-1, 1]) {
        const tip = rib(Math.min(1.08, t + 0.16)).addScaledVector(across, s * reach);
        tip.y -= reach * (0.35 + r() * 0.3);
        position.push(a.x, a.y, a.z, b.x, b.y, b.z, tip.x, tip.y, tip.z);
        leaf.push(t, f / fronds, t, f / fronds, 1.3, f / fronds);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("leaf", new THREE.Float32BufferAttribute(leaf, 2));
  g.computeVertexNormals();
  // Lean the light towards the sky, or fronds facing away turn black
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const v = new THREE.Vector3(n.getX(i), Math.abs(n.getY(i)) + 0.9, n.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

export const palmMaterial = () =>
  patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), "palm", {
    head: FEW_TAPS + "varying vec2 vGround; varying vec2 vLeaf; varying float vSnow;\n",
    vertex: [
      ["#include <common>", "#include <common>\nattribute vec2 leaf;"],
      ["#include <begin_vertex>", `#include <begin_vertex>
        vGround = instanceMatrix[3].xz;
        vec2 gust = windAt(vGround + position.xz * 2.) * .5 * leaf.x * leaf.x;
        transformed += vec3(gust.x, -.3 * length(gust), gust.y) * mat3(instanceMatrix);
        vLeaf = leaf;
        vSnow = snowOn(vGround + position.xz) * smoothstep(1.25, .5, leaf.x);`],
    ],
    fragment: [
      ["#include <color_fragment>", "diffuseColor.rgb = mix(vec3(.05, .13, .03), vec3(.24, .36, .07), smoothstep(.1, 1.3, vLeaf.x)) * (.8 + .5 * fract(vLeaf.y * 7.3));\ndiffuseColor.rgb = mix(diffuseColor.rgb, snowColor(.8), vSnow * .8);"],
      ["#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;"],
      THIN(0.8), CLOUD_LIGHT,
    ],
  });
