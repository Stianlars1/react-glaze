import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMaterial, updateMaterial } from "../dist/engine/material.js";
import { createOpticalMaterial } from "../dist/engine/sampling.js";
import { CanvasTexture } from "../dist/engine/gl/texture.js";
import { compose, invert4, orthographic } from "../dist/engine/gl/math.js";
import { objectUniforms, physicalUniforms } from "../dist/engine/gl/physical.js";
import { literal } from "../dist/engine/gl/context.js";
import { PRESETS, REFERENCE, resolveSettings } from "../dist/presets.js";

// Every uniform of one glass draw recorded from three@0.185.1 by scripts/capture-gl (a sphere at z 0.32,
// camera -2..2, a 64x48 source, REFERENCE settings). The runner must send the same float32 values.
const reference = JSON.parse(
  readFileSync(new URL("../scripts/capture-gl/reference-uniforms.json", import.meta.url)),
).glass;

function recorder() {
  const sent = new Map();
  const set = (method) => (_program, name, ...args) => sent.set(name, [method, ...args]);
  return {
    sent,
    runner: {
      captured: (_program, name, value) => sent.set(name, [...value]),
      f1: set("uniform1f"),
      f2: set("uniform2f"),
      f3: set("uniform3f"),
      f4: set("uniform4f"),
      i1: set("uniform1i"),
      m3: (_p, name, m) => sent.set(name, ["uniformMatrix3fv", false, m]),
      m4: (_p, name, m) => sent.set(name, ["uniformMatrix4fv", false, m]),
      bindTexture() {},
      bindEnvironment() {},
      bindDfg() {},
    },
  };
}
const float32 = (value) => {
  const decoded = literal(value);
  if (ArrayBuffer.isView(decoded) || Array.isArray(decoded)) return [...new Float32Array(decoded)];
  return typeof value === "number" ? Math.fround(value) : value;
};

test("glass uniforms match the values three sends for the same settings", () => {
  const { sent, runner } = recorder();
  const material = createMaterial(),
    optical = createOpticalMaterial(),
    texture = new CanvasTexture({ width: 64, height: 48 }, "srgb");
  updateMaterial(material, REFERENCE);
  optical.update(texture, REFERENCE, 0, 0);
  runner.m4(null, "projectionMatrix", orthographic(-2, 2, 2, -2, 0.1, 30));
  physicalUniforms(runner, null, material, optical.uniforms, REFERENCE.exposure);
  const view = invert4(compose({ x: 0, y: 0, z: 12 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }));
  objectUniforms(runner, null, view, compose({ x: 0, y: 0, z: 0.32 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }));
  const shadowOnly = new Set(["mapTransform", "map"]);
  for (const [name, expected] of Object.entries(reference)) {
    if (shadowOnly.has(name)) continue;
    assert.ok(sent.has(name), `${name} is not set`);
    assert.deepEqual(sent.get(name).map(float32), expected.map(float32), name);
  }
});

// three sends scene.environmentIntensity (1) instead of material.envMapIntensity when the environment comes from
// scene.environment, so 0.3.0 and earlier ignored this setting. The runner sends the material value.
test("envMapIntensity reaches the shader", () => {
  for (const value of [0, 0.55, 3]) {
    const { sent, runner } = recorder();
    const settings = resolveSettings({ envMapIntensity: value }),
      material = createMaterial(),
      optical = createOpticalMaterial();
    updateMaterial(material, settings);
    optical.update(new CanvasTexture({ width: 64, height: 48 }, "srgb"), settings, 0, 0);
    physicalUniforms(runner, null, material, optical.uniforms, settings.exposure);
    assert.deepEqual(sent.get("envMapIntensity"), ["uniform1f", value]);
  }
});

test("every preset keeps the intensity 0.3.0 and earlier rendered", () => {
  for (const [name, preset] of Object.entries(PRESETS)) assert.equal(preset.envMapIntensity, 1, name);
});

test("canvas textures count versions like three and release every context once", () => {
  const texture = new CanvasTexture({ width: 8, height: 8 });
  assert.equal(texture.version, 1);
  texture.needsUpdate = true;
  assert.equal(texture.version, 2);
  let released = 0;
  texture.onDispose(() => released++);
  texture.dispose();
  texture.dispose();
  assert.equal(released, 1);
});
