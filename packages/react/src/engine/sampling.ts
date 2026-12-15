import type { CanvasTexture } from "./gl/texture.js";
import type { GlassSettings } from "../types.js";

// Direct sampling of the automatic DOM snapshot. The stock PBR lighting/Fresnel/dispersion/attenuation
// remain (three's physical shader, captured at build time); no screen-sized opaque pass. These are the
// custom uniforms the captured shader adds; see scripts/capture-gl/reference/sampling.ts for its source.
export interface OpticalState {
  backdrop: CanvasTexture | null;
  liquidUv: [number, number, number, number];
  liquidSize: [number, number];
  liquidReference: number;
  liquidResponsive: number;
  liquidSceneOffset: [number, number];
  transmission: number;
  thickness: number;
  attenuationDistance: number;
  dispersion: number;
}

export function createOpticalMaterial() {
  const uniforms: OpticalState = {
    backdrop: null,
    liquidUv: [0, 0, 0, 0],
    liquidSize: [0, 0],
    liquidReference: 0,
    liquidResponsive: 0,
    liquidSceneOffset: [0, 0],
    transmission: 1,
    thickness: 1.25,
    attenuationDistance: 16,
    dispersion: 0.028,
  };
  return {
    uniforms,
    update(texture: CanvasTexture, s: GlassSettings, offsetX = 0, offsetY = 0) {
      uniforms.liquidResponsive = s.lighting === "responsive" ? 1 : 0;
      uniforms.liquidReference = s.optics === "reference" ? 1 : 0;
      uniforms.liquidSceneOffset = [offsetX, offsetY];
      uniforms.transmission = s.transmission;
      uniforms.thickness = s.thickness;
      uniforms.attenuationDistance = s.attenuationDistance;
      uniforms.dispersion = s.dispersion;
      uniforms.backdrop = texture;
      uniforms.liquidUv = [texture.offset.x, texture.offset.y, texture.repeat.x, texture.repeat.y];
      uniforms.liquidSize = [texture.image.width, texture.image.height];
    },
  };
}
