// Cloth in the wind: flags, bunting and washing. All of it is one mesh that the graphics card moves
import * as THREE from "three";
import { CLOUD_LIGHT, patch } from "./shaders";

type Vec3 = [number, number, number];

/** Rows of a woven picture, one letter per square: "." is a hole, the others stand for a colour */
export type Weave = string[];

export const CHEQUERS: Weave = Array.from({ length: 6 }, (_, j) => Array.from({ length: 10 }, (_, i) => ((i + j) % 2 ? "a" : "b")).join(""));
/** A band along the pole, and a swallow tail */
export const PENNON: Weave = ["bbaaaaaaaaaa", "bbaaaaaaaaaa", "bbaaaaaaaaa.", "bbaaaaaaaa..", "bbaaaaaaaa..", "bbaaaaaaaaa.", "bbaaaaaaaaaa", "bbaaaaaaaaaa"];
export const SHIRT: Weave = ["aaabbbaaa", "aaaabaaaa", "aaaaaaaaa", ".aaaaaaa.", "..aaaaa..", "..aaaaa..", "..aaaaa..", "..aaaaa.."];
export const TOWEL: Weave = ["aaaa", "bbbb", "aaaa", "bbbb", "aaaa", "bbbb", "aaaa", "bbbb", "aaaa"];
export const SOCK: Weave = ["bb.", "aa.", "aa.", "aa.", "aaa", "aaa"];

/** How the wind lifts it: from a pole it streams out, from a line it swings */
const POLE = 0;
const LINE = 1;

export class Cloth {
  private position: number[] = [];
  private color: number[] = [];
  private tied: number[] = [];
  private hang: number[] = [];

  private corner(kind: number, [x, y, z]: Vec3, u: number, v: number, shift: number, c: THREE.Color) {
    // Where it hangs without wind: enough for its shadow
    this.position.push(x + u, y - v, z);
    this.tied.push(kind === LINE ? x + u : x, y, z);
    this.hang.push(kind === LINE ? 0 : u, v, shift, kind);
    this.color.push(c.r, c.g, c.b);
  }

  private weave(kind: number, at: Vec3, width: number, height: number, picture: Weave, colors: Record<string, string>) {
    const shift = Math.abs(Math.sin(at[0] * 12.9 + at[2] * 4.1));
    const [w, h] = [width / picture[0].length, height / picture.length];
    const ink = Object.fromEntries(Object.entries(colors).map(([k, hex]) => [k, new THREE.Color(hex)]));
    picture.forEach((row, j) => [...row].forEach((letter, i) => {
      if (letter === ".") return;
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) this.corner(kind, at, (i + a) * w, (j + b) * h, shift, ink[letter]);
    }));
  }

  /** at: the top of the flag, on the pole */
  flag(at: Vec3, width: number, height: number, picture: Weave, colors: Record<string, string>) {
    this.weave(POLE, at, width, height, picture, colors);
  }

  /** at: its left end on the line, which runs along x */
  washing(at: Vec3, width: number, height: number, picture: Weave, colors: Record<string, string>) {
    this.weave(LINE, at, width, height, picture, colors);
  }

  /** One little triangle of a string of them */
  pennant(at: Vec3, size: number, hex: string) {
    const c = new THREE.Color(hex);
    const shift = Math.abs(Math.sin(at[0] * 3.7));
    this.corner(LINE, at, -size / 2, 0, shift, c);
    this.corner(LINE, at, 0, size * 1.25, shift, c);
    this.corner(LINE, at, size / 2, 0, shift, c);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute("tied", new THREE.Float32BufferAttribute(this.tied, 3));
    g.setAttribute("hang", new THREE.Float32BufferAttribute(this.hang, 4));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), "cloth", {
      head: "varying vec2 vGround;\n",
      vertex: [
        ["#include <common>", `#include <common>
          attribute vec3 tied; attribute vec4 hang;
          vec3 clothAt, clothUp;
          void drape() {
            vec2 wind = windAt(tied.xz);
            float force = clamp(length(wind) * 1.3 + .1, 0., 1.), t = uTime + hang.z * 40.;
            float u = hang.x, v = hang.y;
            if (hang.w < .5) {
              // Streams out from the pole: the weaker the wind, the lower it hangs
              float turn = atan(wind.y, wind.x) + sin(t * .7) * .2, droop = mix(1.05, .08, force);
              vec3 way = vec3(cos(turn) * cos(droop), -sin(droop), sin(turn) * cos(droop)), side = vec3(-sin(turn), 0., cos(turn));
              float a = u * 3.1 - t * 6.5 + v * 1.1, size = (.05 + .17 * force) * smoothstep(0., 1.1, u);
              clothAt = tied + way * u + vec3(0., -v, 0.) + side * sin(a) * size;
              clothUp = normalize(side - way * cos(a) * 3.1 * size);
            } else {
              float a = sign(wind.y + .001) * (.08 + force * .75) + sin(t * 2.7 + v * 1.4) * (.06 + .16 * force);
              float ripple = sin(v * 6. - t * 5. + tied.x * 3.) * .05 * v;
              clothAt = tied + vec3(ripple * .4, -cos(a) * v, sin(a) * v + ripple);
              clothUp = vec3(0., sin(a), cos(a));
            }
          }`],
        ["#include <beginnormal_vertex>", "drape();\nvec3 objectNormal = clothUp;"],
        ["#include <begin_vertex>", "vec3 transformed = clothAt;\nvGround = clothAt.xz;"],
      ],
      fragment: [
        CLOUD_LIGHT,
        // Thin enough for the sun to shine through
        ["#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * uSunColor * .09 * cloudShade(vGround);\n#include <opaque_fragment>"],
      ],
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}
