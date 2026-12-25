// Tyre marks: a picture of the whole island, seen from above, that wheels draw into.
// Red = ground pressed down, green = rubber left on the road. It fades over a minute or two.
import * as THREE from "three";
import { shared } from "./shaders";
import { AREA } from "./terrain";
import { WHEEL_WIDTH } from "./vehicle";

const FADE_EVERY = 0.5;

export class Tracks {
  private target: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private fade = new THREE.Scene();
  private camera = new THREE.Camera();
  private corners = new Float32Array(4 * 4 * 3);
  private marks = new Float32Array(4 * 4 * 2);
  private geometry = new THREE.BufferGeometry();
  private last: (THREE.Vector2 | null)[] = [null, null, null, null];
  private dirty = false;
  private sinceFade = 0;

  constructor(private renderer: THREE.WebGLRenderer, size: number) {
    this.target = new THREE.WebGLRenderTarget(size, Math.round((size * AREA.hz) / AREA.hx), {
      format: THREE.RGFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter,
    });
    shared.uTracks.value = this.target.texture;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.setRenderTarget(null);

    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.corners, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("mark", new THREE.BufferAttribute(this.marks, 2).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let w = 0; w < 4; w++) for (const k of [0, 1, 2, 2, 1, 3]) index.push(w * 4 + k);
    this.geometry.setIndex(index);
    const material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec2 mark; varying vec2 m; varying float side;
        void main() { m = mark; side = position.z; gl_Position = vec4(position.x / ${AREA.hx.toFixed(1)}, position.y / ${AREA.hz.toFixed(1)}, 0., 1.); }`,
      fragmentShader: "varying vec2 m; varying float side; void main() { gl_FragColor = vec4(m * smoothstep(1., .55, abs(side)), 0., 1.); }",
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);

    const wash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: "void main() { gl_FragColor = vec4(1.5 / 255., 1.2 / 255., 0., 0.); }",
    }));
    wash.frustumCulled = false;
    this.fade.add(wash);
  }

  /** Wheel i touches the ground here; null when it is in the air */
  wheel(i: number, x: number, z: number, press: number, rubber: number) {
    const from = this.last[i];
    if (from && Math.hypot(from.x - x, from.y - z) < 0.12) return;
    this.last[i] = new THREE.Vector2(x, z);
    if (!from || from.distanceTo(this.last[i]!) > 3) return;
    const dir = this.last[i]!.clone().sub(from).normalize();
    const [sx, sz] = [(-dir.y * WHEEL_WIDTH) / 2 * 1.25, (dir.x * WHEEL_WIDTH) / 2 * 1.25];
    // A little overlap, so the pieces join up in bends
    from.addScaledVector(dir, -0.05);
    this.corners.set([from.x - sx, from.y - sz, -1, from.x + sx, from.y + sz, 1, x - sx, z - sz, -1, x + sx, z + sz, 1], i * 12);
    for (let k = 0; k < 4; k++) this.marks.set([press, rubber], (i * 4 + k) * 2);
    this.dirty = true;
  }

  lift(i: number) {
    this.last[i] = null;
  }

  render(dt: number) {
    this.sinceFade += dt;
    const wash = this.sinceFade > FADE_EVERY;
    if (!wash && !this.dirty) return;
    const { renderer } = this;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    if (wash) {
      this.sinceFade = 0;
      renderer.render(this.fade, this.camera);
    }
    if (this.dirty) {
      this.geometry.attributes.position.needsUpdate = this.geometry.attributes.mark.needsUpdate = true;
      renderer.render(this.scene, this.camera);
      this.corners.fill(0);
      this.dirty = false;
    }
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }
}
