// Flat mirror on still water: draws the world upside down into a picture, and only the part of it
// that the water can show, so the picture stays small and most of the island is skipped.
import * as THREE from "three";

const NEAR = 0.1;

export class Mirror {
  readonly uniforms = {
    uMirror: { value: null as THREE.Texture | null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    /** 1 while the picture is fresh */
    uMirrored: { value: 0 },
  };
  readonly camera = new THREE.PerspectiveCamera();
  private target = new THREE.WebGLRenderTarget(768, 384, { type: THREE.HalfFloatType });
  private corners: THREE.Vector3[];
  private turn = 0;

  constructor({ x, z, hx, hz }: { x: number; z: number; hx: number; hz: number }, private level: number) {
    this.uniforms.uMirror.value = this.target.texture;
    this.corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => new THREE.Vector3(x + i * hx, level, z + k * hz));
  }

  /** Puts the camera under the water, looking up where `eye` looks down. False when the water is out of sight */
  aim(eye: THREE.PerspectiveCamera) {
    const { camera } = this;
    const flip = (v: THREE.Vector3) => v.setY(-v.y);
    eye.updateMatrixWorld();
    const place = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
    if (place.y <= this.level) return false;
    const look = flip(new THREE.Vector3(0, 0, -1).transformDirection(eye.matrixWorld));
    camera.up.copy(flip(new THREE.Vector3(0, 1, 0).transformDirection(eye.matrixWorld)));
    camera.position.set(place.x, 2 * this.level - place.y, place.z);
    camera.lookAt(look.add(camera.position));
    camera.updateMatrixWorld();

    // Only as wide and high as the water is on the screen
    const seen = new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, camera.matrixWorldInverse);
    let [left, right, low, high] = [1, -1, 1, -1];
    const corners = this.corners.map((c) => new THREE.Vector4(c.x, c.y, c.z, 1).applyMatrix4(seen));
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4];
      const outline = a.w > NEAR ? [a] : [];
      // An edge that runs past the camera counts up to there
      if (a.w > NEAR !== b.w > NEAR) outline.push(a.clone().lerp(b, (NEAR - a.w) / (b.w - a.w)));
      for (const p of outline) [left, right, low, high] = [Math.min(left, p.x / p.w), Math.max(right, p.x / p.w), Math.min(low, p.y / p.w), Math.max(high, p.y / p.w)];
    });
    [left, right, low, high] = [left, right, low, high].map((v) => Math.min(1, Math.max(-1, v)));
    if (right - left < 0.01 || high - low < 0.01) return false;
    const [sx, sy] = [2 / (right - left), 2 / (high - low)];
    camera.projectionMatrix
      .set(sx, 0, 0, (-sx * (left + right)) / 2, 0, sy, 0, (-sy * (low + high)) / 2, 0, 0, 1, 0, 0, 0, 0, 1)
      .multiply(eye.projectionMatrix);

    // The near plane lies on the water, so the bed does not get in the way (Lengyel's oblique frustum)
    const p = camera.projectionMatrix.elements;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.level - 0.02).applyMatrix4(camera.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const far = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(far));
    [p[2], p[6], p[10], p[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    this.uniforms.uMirrorMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
    return true;
  }

  /** hidden: things not worth a second drawing */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, hidden: THREE.Object3D[]) {
    // Ripples hide that the picture is one frame old every other time
    if (this.uniforms.uMirrored.value && ++this.turn % 2) return;
    const on = this.aim(eye);
    this.uniforms.uMirrored.value = on ? 1 : 0;
    if (!on) return;
    const seen = hidden.filter((o) => o.visible);
    for (const o of seen) o.visible = false;
    const { autoUpdate } = renderer.shadowMap;
    const color = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    // The shadows of the last frame are good enough
    renderer.shadowMap.autoUpdate = false;
    // Where nothing stands, the water shows the sky by itself
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(color, alpha);
    renderer.shadowMap.autoUpdate = autoUpdate;
    for (const o of seen) o.visible = true;
  }
}
