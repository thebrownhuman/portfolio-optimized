// 3D letters and canvas-drawn signs
import * as THREE from "three";
import data from "./glyphs.json";
import { icons, type IconName } from "./icons";
import { C } from "./palette";
import { CLOUD_LIGHT, patch } from "./shaders";

const glyphs = data.glyphs as Record<string, { advance: number; commands: (string | number)[][] }>;
const CAP = 0.617; // Baloo 2 capital height in em

/** One extruded capital, centred on its own box; height in metres */
export function letter(ch: string, height: number, depth: number) {
  const scale = height / (CAP * data.unitsPerEm);
  const path = new THREE.ShapePath();
  for (const [type, ...n] of glyphs[ch].commands) {
    const v = (n as number[]).map((k) => k * scale);
    if (type === "M") path.moveTo(v[0], v[1]);
    else if (type === "L") path.lineTo(v[0], v[1]);
    else if (type === "Q") path.quadraticCurveTo(v[0], v[1], v[2], v[3]);
    else if (type === "C") path.bezierCurveTo(v[0], v[1], v[2], v[3], v[4], v[5]);
  }
  const geometry = new THREE.ExtrudeGeometry(path.toShapes(), {
    depth, curveSegments: 4, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1,
  });
  geometry.center();
  geometry.computeBoundingBox();
  return { geometry, size: geometry.boundingBox!.getSize(new THREE.Vector3()), advance: glyphs[ch].advance * scale };
}

export type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
export const FONT = '"Baloo 2", system-ui, sans-serif';

export function canvasTexture(w: number, h: number, draw: Draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Text that shrinks to fit maxWidth. y is the vertical middle */
export function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, maxWidth = Infinity, weight = 800, align: CanvasTextAlign = "center") {
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.font = `${weight} ${size}px ${FONT}`;
  const wide = ctx.measureText(text).width;
  if (wide > maxWidth) ctx.font = `${weight} ${(size * maxWidth) / wide}px ${FONT}`;
  // Baloo's line box sits high: nudge capitals to the optical middle
  ctx.fillText(text, x, y + size * 0.07);
}

export function drawIcon(ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number, fill: string) {
  const icon = icons[name];
  const s = size / Math.max(icon.w, icon.h);
  ctx.save();
  ctx.translate(x - (icon.w * s) / 2, y - (icon.h * s) / 2);
  ctx.scale(s, s);
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(icon.d));
  ctx.restore();
}

const signs = new Set<THREE.MeshStandardMaterial>();

/** Printed board: lit like everything else, with enough light of its own to stay readable in shade */
export function panel(width: number, height: number, texture: THREE.Texture, transparent = false) {
  const material = new THREE.MeshStandardMaterial({
    map: texture, emissiveMap: texture, emissive: "#ffffff", emissiveIntensity: 0.22, roughness: 0.55, transparent, depthWrite: !transparent,
  });
  // Headlights close by must not bleach the print, least of all at night when it glows by itself
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, diffuseColor.rgb * (1.4 - emissive.r * 1.35));
      reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.25 - emissive.r * .24));`);
  };
  signs.add(material);
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}

/** Boards are lit from inside at night */
export function setSignGlow(night: number) {
  for (const s of signs) s.emissiveIntensity = 0.22 + night * 0.62;
}

/** Paint on the ground, worn by the weather */
export function decal(width: number, depth: number, texture: THREE.Texture, y = 0.045) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    patch(new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }), "decal", {
      head: "varying vec2 vGround;\n",
      vertex: [["#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.)).xz;"]],
      fragment: [["#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= 1. - snowOn(vGround) * (1. - texture2D(uTracks, areaUv(vGround)).r * .7);"], CLOUD_LIGHT],
    })
  );
  mesh.position.y = y;
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;
  return mesh;
}

export const signText = (lines: { text: string; size: number; y: number; fill?: string; weight?: number }[], bg: string): Draw =>
  (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (const l of lines) write(ctx, l.text, w / 2, l.y * h, l.size, l.fill ?? C.ink, w * 0.9, l.weight ?? 800);
  };
