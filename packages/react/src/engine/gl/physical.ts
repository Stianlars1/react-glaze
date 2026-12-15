// Uniforms of three's MeshPhysicalMaterial program as react-glaze configures it (see the reference copy in
// scripts/capture-gl/reference). Values that never change were captured from three as GLASS_CONSTANTS.
import { GLASS_CONSTANTS, SOURCES } from "./captured.js";
import type { Program, Runner } from "./context.js";
import type { MaterialState } from "../material.js";
import type { OpticalState } from "../sampling.js";
import { multiply4, normalMatrix, type Mat4 } from "./math.js";

const VARIANT_DEFINES = ["#define USE_CLEARCOAT", "#define USE_DISPERSION"] as const;
const variants = new Map<string, string>();

/** three compiles one program per (clearcoat > 0, dispersion > 0); the template has both defines. */
export function physicalProgram(
  runner: Runner,
  family: string,
  sources: { readonly vertex: number; readonly fragment: number },
  material: MaterialState,
) {
  const clearcoat = material.clearcoat > 0,
    dispersion = material.dispersion > 0;
  const key = `${family}:${Number(clearcoat)}${Number(dispersion)}`;
  let fragment = variants.get(key);
  if (fragment === undefined) {
    const drop: string[] = [];
    if (!clearcoat) drop.push(VARIANT_DEFINES[0]);
    if (!dispersion) drop.push(VARIANT_DEFINES[1]);
    fragment = SOURCES[sources.fragment]
      .split("\n")
      .filter((line) => !drop.includes(line))
      .join("\n");
    variants.set(key, fragment);
  }
  return runner.program(key, SOURCES[sources.vertex], fragment);
}

export function physicalUniforms(
  runner: Runner,
  program: Program,
  material: MaterialState,
  optical: OpticalState,
  exposure: number,
) {
  for (const [name, value] of Object.entries(GLASS_CONSTANTS)) runner.captured(program, name, value);
  runner.f1(program, "envMapIntensity", material.envMapIntensity);
  runner.f1(program, "toneMappingExposure", exposure);
  runner.f4(program, "liquidUv", ...optical.liquidUv);
  runner.f2(program, "liquidSize", ...optical.liquidSize);
  runner.f1(program, "liquidReference", optical.liquidReference);
  runner.f2(program, "liquidSceneOffset", ...optical.liquidSceneOffset);
  runner.f1(program, "liquidResponsive", optical.liquidResponsive);
  runner.f3(program, "diffuse", ...material.color);
  runner.f1(program, "roughness", material.roughness);
  runner.f1(program, "ior", material.ior);
  runner.f1(program, "clearcoat", material.clearcoat);
  runner.f1(program, "clearcoatRoughness", material.clearcoatRoughness);
  runner.f1(program, "dispersion", optical.dispersion);
  runner.f1(program, "transmission", optical.transmission);
  runner.f1(program, "thickness", optical.thickness);
  runner.f1(program, "attenuationDistance", optical.attenuationDistance);
  runner.f3(program, "attenuationColor", ...material.attenuationColor);
  runner.i1(program, "liquidBackdrop", 0);
  if (optical.backdrop) runner.bindTexture(0, optical.backdrop);
  runner.i1(program, "envMap", 1);
  runner.bindEnvironment(1);
  runner.i1(program, "dfgLUT", 2);
  runner.bindDfg(2);
}

/** Object3D matrices: world = parent (identity scene) x local; modelView = view x world. */
export function objectUniforms(runner: Runner, program: Program, view: Mat4, local: Mat4, normals = true) {
  const world = multiply4([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], local);
  const modelView = multiply4(view, world);
  runner.m4(program, "modelViewMatrix", modelView);
  if (normals) {
    runner.m3(program, "normalMatrix", normalMatrix(modelView));
    runner.m4(program, "modelMatrix", world);
  }
}
