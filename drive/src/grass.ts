// A meadow in one draw call. The blades fill a rectangle that follows the camera: each blade
// jumps to the other side when it leaves, always landing on the same spots of the island.
import * as THREE from "three";
import { seeded } from "./noise";
import { CLOUD_LIGHT, THIN, patch } from "./shaders";
import { FEW_TAPS } from "./softShadows";

const SPREAD = new THREE.Vector2(84, 70);

export class Grass {
  readonly mesh: THREE.Mesh;
  private center = { value: new THREE.Vector2() };

  constructor(private blades: number) {
    const r = seeded(5);
    const columns = Math.ceil(Math.sqrt((blades * SPREAD.x) / SPREAD.y));
    const rows = Math.ceil(blades / columns);
    // Shuffled, so drawing only the first part thins the meadow evenly
    const order = Uint32Array.from({ length: blades }, (_, i) => i);
    for (let i = blades - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const data = new Float32Array(blades * 9);
    for (let i = 0; i < blades; i++) {
      const x = ((order[i] % columns) + r()) / columns;
      const y = (Math.floor(order[i] / columns) + r()) / rows;
      for (let corner = 0; corner < 3; corner++) data.set([x, y, corner], i * 9 + corner * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(data, 3));

    const material = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), "grass", {
      uniforms: { uCenter: this.center, uSpread: { value: SPREAD } },
      head: FEW_TAPS + "varying vec2 vGround; varying vec3 vBlade, vLie;\n",
      vertex: [
        ["#include <common>", "#include <common>\nuniform vec2 uCenter, uSpread;"],
        ["#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0., 1., 0.);"],
        ["#include <begin_vertex>", `
          vec2 cell = position.xy * uSpread;
          vec2 root = cell + uSpread * floor((uCenter - cell) / uSpread + .5);
          vGround = root;
          vec2 uvArea = areaUv(root);
          float r1 = random(position.xy), r2 = random(position.yx + 4.7), r3 = random(position.xy * 1.7 + 2.1);
          float density = texture2D(uField, uvArea).r;
          vec4 marks = texture2D(uTracks, uvArea), land = landAt(root);
          vLie = landUp(land);
          float tuft = texture2D(uNoise, root * .11).r;
          float grown = step(r1 * .92 + .04, density * (.55 + tuft * .75));
          vec2 margin = abs(root - uCenter) / uSpread;
          float height = grown * (.24 + .42 * tuft + .22 * r2) * (.55 + .45 * density) * smoothstep(.5, .43, max(margin.x, margin.y));
          vec2 away = root - uCar.xz;
          float near = length(away);
          float pushed = smoothstep(1.75, .7, near) * step(uCar.y - land.x, 1.6);
          float flat_ = max(marks.r * .85, pushed * .8);
          float snowy = snowOn(root);
          // Most blades are buried, dry yellow tips of the others look out
          height *= (1. - snowy * mix(.35, 1., step(.4, fract(r1 * 7.7)))) * (1. - flat_ * .75) * (1. - smoothstep(.2, .8, uAbove));
          // Broad side roughly to the camera, or half the meadow would be too thin to see
          vec2 toEye = normalize(cameraPosition.xz - root);
          float turn = (r3 - .5) * 1.9;
          vec2 side = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(-toEye.y, toEye.x);
          float corner = position.z;
          vec3 transformed = vec3(root.x, land.x, root.y);
          if (corner < 1.5) transformed.xz += side * (corner - .5) * (.045 + .035 * r1) * grown;
          else {
            vec2 lean = (vec2(r1, r3) - .5) * .55 + windAt(root) * .75;
            lean += near > .01 ? away / near * pushed * 1.3 : vec2(0.);
            transformed.xz += lean * height;
            transformed.y += height * (1.05 - .35 * dot(lean, lean));
          }
          vec3 tint = meadow(root) * (.8 + .5 * r3);
          vBlade = corner < 1.5 ? tint * .42 : tint * 1.55;
          vBlade = mix(vBlade, mix(vec3(.66, .55, .33), snowColor(1.), corner < 1.5 ? .8 : r2 * .7), snowy * .92);
          vBlade *= 1. - .3 * marks.r;`],
      ],
      fragment: [
        ["#include <color_fragment>", "diffuseColor.rgb = vBlade;"],
        ["#include <normal_fragment_begin>", "vec3 normal = normalize((viewMatrix * vec4(vLie, 0.)).xyz);\nvec3 nonPerturbedNormal = normal;"],
        THIN(0.55), CLOUD_LIGHT,
      ],
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** share: how much of the meadow to draw, 0 to 1 */
  setShare(share: number) {
    this.mesh.geometry.setDrawRange(0, Math.floor(this.blades * share) * 3);
    this.mesh.visible = share > 0;
  }

  /** The camera looks past its focus: put most of the blades ahead of it */
  update(focus: THREE.Vector3, eye: THREE.Vector3) {
    const dx = focus.x - eye.x;
    const dz = focus.z - eye.z;
    const k = 9 / (Math.hypot(dx, dz) || 1);
    this.center.value.set(focus.x + dx * k, focus.z + dz * k);
  }
}
