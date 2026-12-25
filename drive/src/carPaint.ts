// One material for the whole car. Every corner carries its own finish (roughness, metal, lacquer),
// so paint, glass, rubber and chrome share a draw call. Mud, scratches and bare metal are added
// on top while driving.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { split, tint } from "./geo";
import { C } from "./palette";
import { patch, shared } from "./shaders";

/** roughness, metal, lacquer */
export const FINISH = {
  /** The color comes from uBody, see below */
  paint: [0.42, 0.12, 1],
  /** Lacquer that keeps its own color */
  trim: [0.4, 0.12, 1],
  satin: [0.5, 0, 0.6],
  glass: [0.06, 0.35, 1],
  plastic: [0.55, 0, 0.12],
  rubber: [0.92, 0, 0],
  chrome: [0.16, 1, 0.3],
  steel: [0.42, 1, 0],
  cloth: [0.95, 0, 0],
} as const;

export type Finish = keyof typeof FINISH;

/** Collects pieces of the car */
export class Kit {
  private list: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, hex: string, finish: Finish, matrix?: THREE.Matrix4, smooth = 0.6) {
    const g = tint(toCreasedNormals(geometry, smooth), hex, matrix);
    // The car has a paint shop of its own
    g.deleteAttribute("skin").deleteAttribute("edge");
    const n = g.attributes.position.count;
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) data.set(FINISH[finish], i * 3);
    g.setAttribute("finish", new THREE.BufferAttribute(data, 3));
    this.list.push(g);
    return this;
  }

  /** grain: longest edge in metres, for pieces that must be able to bend. stiff: what is added to them and is too solid to bend */
  build(grain = 0, stiff?: Kit) {
    const g = mergeGeometries(this.list)!;
    const soft = grain ? split(g, grain) : g;
    const done = stiff ? mergeGeometries([soft, ...stiff.list])! : soft;
    done.setAttribute("wear", new THREE.BufferAttribute(new Float32Array(done.attributes.position.count), 1));
    return done;
  }
}

export class CarPaint {
  readonly material: THREE.MeshPhysicalMaterial;
  /** 0 = washed, 1 = after a day in the dunes */
  private mud = { value: 0 };
  private wet = { value: 0 };
  /** How much snow lies on it */
  private white = { value: 0 };
  private body = { value: new THREE.Color(C.yellow) };
  private metal = { value: FINISH.paint[1] as number };

  constructor() {
    this.material = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.04, roughness: 1, metalness: 1 }), "car", {
      uniforms: { uMud: this.mud, uDamp: this.wet, uWhite: this.white, uBody: this.body, uBodyMetal: this.metal },
      head: "varying vec3 vSpot; varying vec3 vFinish; varying float vWear, vTop; varying vec2 vGround; varying float vOver;\n",
      vertex: [
        ["#include <common>", "#include <common>\nattribute vec3 finish; attribute float wear;"],
        ["#include <begin_vertex>", `#include <begin_vertex>
          vSpot = position; vFinish = finish; vWear = wear;
          vec4 inWorld = modelMatrix * vec4(position, 1.);
          vGround = inWorld.xz;
          vOver = inWorld.y - landAt(vGround).x;
          vTop = normalize(mat3(modelMatrix) * normal).y;`],
      ],
      fragment: [
        ["#include <common>", "#include <common>\nuniform float uMud, uDamp, uBodyMetal, uWhite;\nuniform vec3 uBody;\nvec3 finishNow;"],
        ["#include <roughnessmap_fragment>", `
          finishNow = vFinish;
          {
            // Bodywork is modelled in yellow, whose red says how light each piece is
            float body = step(abs(vFinish.x - .42) + abs(vFinish.y - .12), .004);
            diffuseColor.rgb = mix(diffuseColor.rgb, uBody * diffuseColor.r, body);
            finishNow.y = mix(finishNow.y, uBodyMetal, body);
            vec2 q = vSpot.zy + vSpot.x * vec2(.31, .17);
            vec4 a = texture2D(uNoise, q * .23), b = texture2D(uNoise, q * .9), c = texture2D(uNoise, q * vec2(.5, 3.1));
            // Scraped: lacquer gone, primer, then bare metal along the scratches
            float scrape = smoothstep(.62, .95, vWear * (.75 + .5 * b.r) + (c.g - .5) * .55 * step(.02, vWear));
            float painted = step(.8, vFinish.z);
            float bare = smoothstep(1.02, 1.25, vWear * .8 + c.r * .6) * scrape * painted;
            vec3 under = mix(diffuseColor.rgb * .5 + .05, vec3(.17, .155, .15), painted);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(under, vec3(.56, .54, .52), bare), scrape * .92);
            finishNow = mix(finishNow, vec3(.5, bare, 0.), scrape);
            // Mud: thrown up from below, thickest behind the wheels
            float low = smoothstep(.95, -.25, vSpot.y) + .35 * step(.9, vFinish.x);
            float wheels = max(smoothstep(.95, .3, abs(vSpot.z - 1.05)), smoothstep(.95, .3, abs(vSpot.z + 1.05)));
            float cover = uMud * low * (.75 + .45 * wheels);
            float mud = smoothstep(1.02 - cover, 1.14 - cover * .9, a.r * .62 + b.g * .42);
            float film = clamp(cover * .5 * (.5 + b.r), 0., .55);
            vec3 earth = mix(vec3(.22, .115, .055), vec3(.42, .245, .125), b.r);
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, earth, film * .7), earth * (.75 + .4 * b.a), mud);
            finishNow = mix(mix(finishNow, vec3(.8, 0., .1), film), vec3(.95, 0., 0.), mud);
            finishNow.x = mix(finishNow.x, finishNow.x * .35, uDamp);
            diffuseColor.rgb *= 1. - uDamp * .25 * finishNow.x;
            vec2 above = vSpot.xz;
            float flakes = texture2D(uNoise, above * .55).r * .6 + texture2D(uNoise, above * 2.3).g * .4;
            float lies = smoothstep(.9 - uWhite * .75, 1.02 - uWhite * .75, flakes) * smoothstep(.55, .85, vTop + (flakes - .5) * .3) * step(.01, uWhite);
            diffuseColor.rgb = mix(diffuseColor.rgb, snowColor(flakes), lies);
            finishNow = mix(finishNow, vec3(.85, 0., 0.), lies);
          }
          float roughnessFactor = finishNow.x;`],
        ["#include <metalnessmap_fragment>", "float metalnessFactor = finishNow.y;"],
        ["#include <lights_physical_fragment>", `#include <lights_physical_fragment>
          material.clearcoat *= finishNow.z;`],
        ["#include <lights_fragment_end>", `#include <lights_fragment_end>
          { float shade = cloudShade(vGround); reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade; clearcoatSpecularDirect *= shade;
            reflectedLight.indirectDiffuse += diffuseColor.rgb * (lampLight(vGround) + groundBounce(vec3(vGround.x, vOver, vGround.y), inverseTransformDirection(normal, viewMatrix)));
            float scan = abs(vGround.y - uScan.x);
            reflectedLight.indirectDiffuse += vec3(.12, 1.5, 2.4) * uScan.y * (smoothstep(.05, .01, scan) * 1.6 + exp(-scan * 7.) * .22); }`],
      ],
    });
  }

  /** Snow settles on a parked car and blows off at speed */
  snow(falling: number, speed: number, dt: number) {
    const w = this.white;
    w.value = THREE.MathUtils.clamp(w.value + dt * (falling * 0.035 - w.value * Math.max(0, speed - 5) * 0.012 - (falling > 0.05 ? 0 : 0.02)), 0, 1);
  }

  /** metal: 0 = plain, 1 = solid metal under the lacquer */
  spray(hex: string, metal: number) {
    this.body.value.set(hex);
    this.metal.value = metal;
  }

  /** What the paint mirrors, and how strongly */
  reflect(sky: THREE.Texture | null, strength: number) {
    if (this.material.envMap !== sky) {
      this.material.envMap = sky;
      this.material.needsUpdate = true;
    }
    this.material.envMapIntensity = strength;
  }

  /** dirt: metres driven over earth since the last call */
  drive(dirt: number, inWater: boolean, dt: number) {
    if (inWater) {
      this.wet.value = 1;
      this.mud.value = Math.max(0, this.mud.value - dt * 0.9);
    } else {
      this.wet.value = Math.max(shared.uRain.value, this.wet.value - dt * 0.06);
      this.mud.value = Math.max(0, this.mud.value - dt * 0.05 * shared.uRain.value);
      // Wet cars pick up far more
      this.mud.value = Math.min(1, this.mud.value + dirt * (0.0016 + 0.004 * this.wet.value));
    }
  }

  wash() {
    this.mud.value = this.wet.value = 0;
  }
}
