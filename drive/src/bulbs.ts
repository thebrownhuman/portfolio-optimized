// Coloured light bulbs. Rows of them can run: a glow goes from bulb to bulb
import * as THREE from "three";
import { HEAD, shared } from "./shaders";

export interface Bulb {
  x: number; y: number; z: number; size: number; color: string;
  /** Place in its row, in turns of the running light. Without one it shines quietly */
  row?: number;
}

export class Bulbs {
  readonly mesh: THREE.Mesh;
  private party = { value: 0 };

  constructor(list: Bulb[]) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.IcosahedronGeometry(1, 1).getAttribute("position"));
    const spot: number[] = [];
    const glow: number[] = [];
    const c = new THREE.Color();
    for (const b of list) {
      c.set(b.color);
      spot.push(b.x, b.y, b.z, b.size);
      glow.push(c.r, c.g, c.b, b.row === undefined ? -1 : b.row);
    }
    g.setAttribute("spot", new THREE.InstancedBufferAttribute(new Float32Array(spot), 4));
    g.setAttribute("glow", new THREE.InstancedBufferAttribute(new Float32Array(glow), 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...shared, uParty: this.party },
      vertexShader: HEAD + /* glsl */ `
        uniform float uParty;
        attribute vec4 spot, glow;
        varying vec3 vGlow; varying float vRim;
        void main() {
          float on = .8 + .2 * sin(uTime * 1.7 + spot.x * 5.);
          if (glow.w >= 0.) {
            on = .16 + pow(fract(glow.w - uTime * .75), 3.);
            on = mix(on, step(.5, fract(glow.w * 2. + uTime * 3.5)) * 1.6, step(.01, uParty));
          }
          vGlow = glow.rgb * (.3 + on * mix(1.1, 4.6, uNight));
          vec4 p = viewMatrix * vec4(spot.xyz + position * spot.w, 1.);
          vRim = normalize(mat3(viewMatrix) * position).z;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: HEAD + /* glsl */ `
        varying vec3 vGlow; varying float vRim;
        void main() {
          gl_FragColor = vec4(vGlow * (.55 + .8 * vRim * vRim), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
  }

  /** Makes the rows flash for a while */
  celebrate(seconds: number) {
    this.party.value = seconds;
  }

  update(dt: number) {
    this.party.value = Math.max(0, this.party.value - dt);
  }
}
