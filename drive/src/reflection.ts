// Photographs of real skies (Poly Haven, CC0), blurred for every roughness: what car paint,
// glass and metal mirror.
import * as THREE from "three";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";

const files = {
  sunset: () => import("@pmndrs/assets/hdri/sunset.exr.js"),
  night: () => import("@pmndrs/assets/hdri/night.exr.js"),
};

export async function loadReflection(renderer: THREE.WebGLRenderer, name: keyof typeof files) {
  const { default: url } = await files[name]();
  const picture = await new EXRLoader().loadAsync(url);
  picture.mapping = THREE.EquirectangularReflectionMapping;
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromEquirectangular(picture);
  picture.dispose();
  maker.dispose();
  return texture;
}
