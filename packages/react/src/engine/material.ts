import type { GlassSettings } from "../types.js";
import { linearColor } from "./gl/math.js";
import { planeGeometry } from "./gl/geometry.js";
import { CanvasTexture } from "./gl/texture.js";

// The studio environment and lights are adapted from the frozen Drawn To studio (see THIRD-PARTY-NOTICES.md).
// They are rendered by three at build time; scripts/capture-gl records the GL calls the runner replays.

/** The physical-material values the glass shader reads (three's MeshPhysicalMaterial, linear colours). */
export interface MaterialState {
  color: [number, number, number];
  roughness: number;
  thickness: number;
  ior: number;
  dispersion: number;
  clearcoat: number;
  clearcoatRoughness: number;
  attenuationColor: [number, number, number];
  attenuationDistance: number;
  envMapIntensity: number;
}

// MeshPhysicalMaterial defaults.
export const createMaterial = (): MaterialState => ({
  color: [1, 1, 1],
  roughness: 1,
  thickness: 0,
  ior: 1.5,
  dispersion: 0,
  clearcoat: 0,
  clearcoatRoughness: 0,
  attenuationColor: [1, 1, 1],
  attenuationDistance: Infinity,
  envMapIntensity: 1,
});

export function createShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 125);
  g.addColorStop(0, "rgba(10,17,20,1)");
  g.addColorStop(0.45, "rgba(10,17,20,.42)");
  g.addColorStop(1, "rgba(10,17,20,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return {
    texture: new CanvasTexture(canvas, "none"),
    geometry: planeGeometry(1, 1),
    opacity: 1,
    position: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    dispose() {
      this.texture.dispose();
      this.geometry.dispose();
    },
  };
}

export function updateMaterial(material: MaterialState, s: GlassSettings) {
  material.color = linearColor(s.color);
  material.roughness = s.roughness;
  material.thickness = s.thickness;
  material.ior = s.ior;
  material.dispersion = s.dispersion;
  material.clearcoat = s.clearcoat;
  material.clearcoatRoughness = s.clearcoatRoughness;
  material.attenuationColor = linearColor(s.attenuationColor);
  material.attenuationDistance = s.attenuationDistance;
  material.envMapIntensity = s.envMapIntensity;
}
