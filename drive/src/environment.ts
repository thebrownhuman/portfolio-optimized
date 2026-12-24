// Sky, sea, sun and the day / night change
import * as THREE from "three";
import { ISLAND } from "./layout";
import { DAY, NIGHT } from "./palette";

const c = (hex: string) => new THREE.Color(hex);

export class Environment {
  readonly sun = new THREE.DirectionalLight(DAY.sun, DAY.sunI);
  readonly hemi = new THREE.HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemiI);
  /** 0 = day, 1 = night */
  night = 0;
  private target = 0;
  private sea: THREE.ShaderMaterial;
  private dome: THREE.ShaderMaterial;
  private fog: THREE.Fog;
  private offset = new THREE.Vector3(-20, 31, 29);

  constructor(private scene: THREE.Scene, shadowSize: number) {
    this.fog = new THREE.Fog(DAY.sky, 75, 230);
    scene.fog = this.fog;
    scene.background = c(DAY.sky);

    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(shadowSize);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -30;
    cam.right = cam.top = 30;
    cam.near = 1;
    cam.far = 110;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    sun.shadow.intensity = 0.85;
    scene.add(sun, sun.target, this.hemi);

    this.sea = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        deep: { value: c(DAY.sea) },
        far: { value: c(DAY.seaFar) },
        foam: { value: c("#fff3dd") },
        island: { value: new THREE.Vector3(ISLAND.hx, ISLAND.hz, ISLAND.r) },
        eye: { value: new THREE.Vector3() },
        light: { value: 1 },
      },
      vertexShader: `varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `
        varying vec3 w; uniform float time, light; uniform vec3 deep, far, foam, island, eye;
        float shore(vec2 p){ vec2 q = abs(p) - island.xy + island.z; return length(max(q,0.)) + min(max(q.x,q.y),0.) - island.z; }
        void main(){
          float d = shore(w.xz);
          // Uneven edge, so waves do not look like a contour map
          float wob = sin(w.x*.21 + time*.5)*.7 + sin(w.z*.27 - time*.4)*.7 + sin((w.x+w.z)*.55)*.25;
          float k = d + wob;
          vec3 col = mix(deep*1.45, deep, smoothstep(0., 22., d));
          float wave = fract(k*.13 - time*.16);
          float line = smoothstep(.0,.05,wave) * (1.-smoothstep(.09,.16,wave));
          col = mix(col, foam*light, line * (1.-smoothstep(3., 17., d)) * .75);
          col = mix(foam*light, col, smoothstep(.5, 1.3, k - sin(time*.9)*.5));
          float glint = smoothstep(.985, 1., sin(w.x*.9 + time)*sin(w.z*1.3 - time*.7));
          col += glint * .22 * light;
          col = mix(col, far, smoothstep(70., 240., distance(eye, w)));
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), this.sea);
    water.position.y = -0.75;
    scene.add(water);

    this.dome = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { low: { value: c(DAY.sky) }, high: { value: c(DAY.top) }, night: { value: 0 } },
      vertexShader: `varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 p; uniform vec3 low, high; uniform float night;
        float hash(vec2 v){ return fract(sin(dot(v, vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          vec3 n = normalize(p);
          vec3 col = mix(low, high, smoothstep(.02, .55, n.y));
          float s = distance(n, normalize(vec3(-.42,.17,-.9)));
          col = mix(col, vec3(1.,.93,.78), (1.-smoothstep(.075,.08,s)) * (night > .5 ? .85 : 1.));
          vec2 g = vec2(atan(n.x,n.z)*40., n.y*60.);
          col += step(.985, hash(floor(g))) * night * smoothstep(.05,.3,n.y) * .7;
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), this.dome);
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    scene.add(dome);
  }

  get isNight() {
    return this.target === 1;
  }

  toggle() {
    this.target = this.target ? 0 : 1;
    return this.target === 1;
  }

  /** Returns true while the light is changing */
  update(time: number, dt: number, focus: THREE.Vector3, eye: THREE.Vector3) {
    this.sea.uniforms.time.value = time;
    this.sea.uniforms.eye.value.copy(eye);
    // Move the shadow area in whole texels, or its edges shimmer while driving
    const step = 60 / this.sun.shadow.mapSize.x;
    const x = Math.round(focus.x / step) * step;
    const z = Math.round(focus.z / step) * step;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).add(this.offset);

    if (this.night === this.target) return false;
    const by = dt / 1.4;
    this.night = this.target ? Math.min(1, this.night + by) : Math.max(0, this.night - by);
    const n = this.night * this.night * (3 - 2 * this.night);
    const mix = (out: THREE.Color, key: "sky" | "top" | "sun" | "hemiSky" | "hemiGround" | "sea" | "seaFar") =>
      out.set(DAY[key]).lerp(new THREE.Color(NIGHT[key]), n);
    mix(this.fog.color, "sky");
    (this.scene.background as THREE.Color).copy(this.fog.color);
    mix(this.dome.uniforms.low.value, "sky");
    mix(this.dome.uniforms.high.value, "top");
    this.dome.uniforms.night.value = n;
    mix(this.sea.uniforms.deep.value, "sea");
    mix(this.sea.uniforms.far.value, "seaFar");
    this.sea.uniforms.light.value = 1 - n * 0.55;
    mix(this.sun.color, "sun");
    mix(this.hemi.color, "hemiSky");
    mix(this.hemi.groundColor, "hemiGround");
    this.sun.intensity = THREE.MathUtils.lerp(DAY.sunI, NIGHT.sunI, n);
    this.hemi.intensity = THREE.MathUtils.lerp(DAY.hemiI, NIGHT.hemiI, n);
    return true;
  }
}
