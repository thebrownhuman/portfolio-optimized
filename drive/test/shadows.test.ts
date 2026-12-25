import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { shadowBlur, softenShadows } from "../src/softShadows";

describe("soft shadows", () => {
  it("takes the place of three's own shadow test, and leaves the other types alone", () => {
    const renderer = { shadowMap: {} } as THREE.WebGLRenderer;
    softenShadows(renderer);
    expect(renderer.shadowMap).toEqual({ enabled: true, type: THREE.BasicShadowMap });
    const code = THREE.ShaderChunk.shadowmap_pars_fragment;
    expect(code.indexOf("hardShadow(")).toBeGreaterThan(code.lastIndexOf("float getShadow("));
    // Ours must sit in the branch for plain shadow maps, behind the ones for PCF and VSM
    expect(code.lastIndexOf("#else", code.indexOf("SHADOW_LOOKS"))).toBeGreaterThan(code.indexOf("SHADOWMAP_TYPE_VSM"));
  });

  it("blurs the same number of metres however large the lit area is", () => {
    const camera = (half: number, far: number) => new THREE.OrthographicCamera(-half, half, half, -half, 1, far);
    const metres = (c: THREE.OrthographicCamera, gap: number) => (gap / (c.far - c.near)) * shadowBlur(c, true) * (c.right - c.left);
    expect(metres(camera(38, 130), 10)).toBeCloseTo(0.5);
    expect(metres(camera(90, 280), 10)).toBeCloseTo(0.5);
    expect(shadowBlur(camera(38, 130), false)).toBeLessThan(0);
  });
});
