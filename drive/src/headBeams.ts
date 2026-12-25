// Light of the headlamps in the air: soft cones with dust, rain or flakes drifting through them
import * as THREE from "three";
import { HEAD, shared } from "./shaders";

const LENGTH = 15;

export class HeadBeams {
  readonly group = new THREE.Group();
  private material = new THREE.ShaderMaterial({
    uniforms: { ...shared, uPower: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: HEAD + /* glsl */ `
      varying vec3 vN, vView, vAt; varying float vFar;
      void main() {
        vFar = position.z / ${LENGTH.toFixed(1)};
        vec4 q = modelMatrix * vec4(position, 1.);
        vAt = q.xyz;
        q = viewMatrix * q;
        vView = q.xyz;
        vN = normalMatrix * normal;
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: HEAD + /* glsl */ `
      uniform float uPower;
      varying vec3 vN, vView, vAt; varying float vFar;
      void main() {
        // Thick in the middle, nothing at the rim, and gone before it cuts into the ground
        float body = pow(abs(dot(normalize(vN), normalize(vView))), 2.2);
        float fade = pow(max(1. - vFar, 0.), 2.4) * smoothstep(0., .03, vFar) * smoothstep(-.05, .75, vAt.y);
        float drift = texture2D(uNoise, vAt.xz * .06 + vec2(uTime * .012, vAt.y * .11 - uTime * .006)).r;
        float grain = texture2D(uNoise, vAt.xz * .31 + vec2(vAt.y * .4 + uTime * .03, -uTime * .02)).r;
        float thick = .24 + .3 * uRain + .2 * uSnow;
        float a = body * fade * thick * (.35 + 1.1 * drift + .5 * grain) * uPower * (1. - uAbove);
        gl_FragColor = vec4(vec3(1., .87, .62) * a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  /** A cone ahead of every lamp: where it sits, how wide the light gets, how flat it is */
  constructor(lamps: { at: THREE.Vector3; wide: number; flat: number }[]) {
    for (const { at, wide, flat } of lamps) {
      const cone = new THREE.CylinderGeometry(wide, 0.1, LENGTH, 28, 1, true).translate(0, LENGTH / 2, 0).rotateX(Math.PI / 2).scale(1, flat, 1);
      const mesh = new THREE.Mesh(cone, this.material);
      mesh.position.copy(at);
      mesh.rotation.x = 0.05;
      mesh.renderOrder = 4;
      this.group.add(mesh);
    }
  }

  /** power 0 to 1; on: which lamps still work */
  set(power: number, on: boolean[]) {
    this.material.uniforms.uPower.value = power;
    this.group.visible = power > 0.01;
    this.group.children.forEach((mesh, i) => (mesh.visible = on[i]));
  }
}
