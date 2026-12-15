// Runs in headless Chromium (see capture.mjs). Drives the three.js reference engine and records what it sends
// to WebGL2: the studio-environment command stream, every program's sources, the uniforms of one draw, and
// the DFG lookup table. The runtime replays/compiles these instead of shipping three.
import * as THREE from "three";
import { environment, addLights, createShadow, updateMaterial } from "./reference/material.js";
import { createOpticalMaterial } from "./reference/sampling.js";
import { MorphRenderer } from "./reference/morph-renderer.js";
import { REFERENCE } from "../../src/presets.js";
import type { GlassSettings } from "../../src/types.js";

type Value = unknown;
const ids = new WeakMap<object, number>();
let nextId = 1;
const idOf = (o: object) => {
  if (!ids.has(o)) ids.set(o, nextId++);
  return ids.get(o)!;
};
const base64 = (v: ArrayBufferView) => {
  const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const locationNames = new WeakMap<WebGLUniformLocation, string>();
function encode(v: Value): Value {
  if (v === undefined) return null;
  if (v === null || typeof v !== "object") return v;
  if (v instanceof WebGLUniformLocation) return { u: locationNames.get(v) };
  if (ArrayBuffer.isView(v)) return { a: v.constructor.name, d: base64(v) };
  if (Array.isArray(v)) return v.map(encode);
  if (/^WebGL/.test(v.constructor.name)) return { o: idOf(v) };
  if (v instanceof HTMLCanvasElement) return { image: `${v.width}x${v.height}` };
  throw new Error(`Cannot record ${v.constructor.name}`);
}

let target: WebGL2RenderingContext | null = null;
let ops: Value[][] | null = null;
const sources = new WeakMap<WebGLShader, string>();
const attached = new WeakMap<WebGLProgram, WebGLShader[]>();
const programs = new WeakMap<WebGLProgram, { vertex: string; fragment: string }>();
let contextAttributes: Value = null;
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attributes?: unknown) {
  if (type === "webgl2" && attributes) contextAttributes = attributes;
  return getContext.call(this, type as "webgl2", attributes as WebGLContextAttributes);
} as typeof getContext;
// Attribute locations other than the bound "position" are the driver's choice; three reads them back with
// getAttribLocation. Ops that take one are recorded with the attribute's name (see emit.mjs).
const ATTRIBUTE_OPS = /^(enableVertexAttribArray|disableVertexAttribArray|vertexAttrib\w*)$/;
const currentProgram = new WeakMap<WebGL2RenderingContext, WebGLProgram | null>();
const attributeNames = new WeakMap<WebGLProgram, Map<number, string>>();
const P = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
const skip = /^(get(?!Extension$)|is|check|readPixels$|finish$|flush$)/;
for (const name of Object.getOwnPropertyNames(P)) {
  const d = Object.getOwnPropertyDescriptor(P, name)!;
  if (typeof d.value !== "function" || name === "constructor") continue;
  const original = d.value as (...a: unknown[]) => unknown;
  P[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
    const result = original.apply(this, args);
    if (name === "getUniformLocation" && result) locationNames.set(result as WebGLUniformLocation, args[1] as string);
    if (name === "shaderSource") sources.set(args[0] as WebGLShader, args[1] as string);
    if (name === "attachShader") attached.set(args[0] as WebGLProgram, [...(attached.get(args[0] as WebGLProgram) ?? []), args[1] as WebGLShader]);
    if (name === "linkProgram") {
      const [vs, fs] = attached.get(args[0] as WebGLProgram)!.map((s) => sources.get(s)!);
      programs.set(args[0] as WebGLProgram, { vertex: vs, fragment: fs });
      const program = args[0] as WebGLProgram, names = new Map<number, string>();
      const count = this.getProgramParameter(program, this.ACTIVE_ATTRIBUTES) as number;
      for (let i = 0; i < count; i++) {
        const { name: attribute } = this.getActiveAttrib(program, i)!;
        names.set(this.getAttribLocation(program, attribute), attribute);
      }
      attributeNames.set(program, names);
    }
    if (name === "useProgram") currentProgram.set(this, args[0] as WebGLProgram | null);
    if (ops && this === target && !skip.test(name)) {
      const op: Value[] = [name];
      if (result && typeof result === "object" && /^WebGL/.test(result.constructor.name) && name !== "getExtension")
        op.push({ r: idOf(result) });
      const encoded = args.map(encode);
      if (ATTRIBUTE_OPS.test(name)) {
        const program = currentProgram.get(this);
        const attribute = program && attributeNames.get(program)?.get(args[0] as number);
        if (!attribute) throw new Error(`${name}(${args[0]}) without an active attribute in the current program`);
        encoded[0] = { attr: attribute, i: args[0] };
      }
      ops.push([...op, ...encoded]);
    }
    return result;
  };
}
const record = <T,>(gl: WebGL2RenderingContext, run: () => T): [T, Value[][]] => {
  target = gl;
  ops = [];
  const result = run();
  const out = ops;
  ops = null;
  target = null;
  return [result, out];
};

const glOf = (r: THREE.WebGLRenderer) => r.getContext() as WebGL2RenderingContext;
const glProgram = (r: THREE.WebGLRenderer, m: THREE.Material) => {
  const p = (r.properties.get(m) as { currentProgram?: { program: WebGLProgram } }).currentProgram;
  if (!p) throw new Error("material has no program");
  return programs.get(p.program)!;
};
const source = () => {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 48;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#3080c0";
  ctx.fillRect(0, 0, 64, 48);
  return c;
};
const variants: [string, Partial<GlassSettings>][] = [
  ["c1d1", { clearcoat: 1, dispersion: 0.028 }],
  ["c0d1", { clearcoat: 0, dispersion: 0.028 }],
  ["c1d0", { clearcoat: 1, dispersion: 0 }],
  ["c0d0", { clearcoat: 0, dispersion: 0 }],
];

function capturePool() {
  // Mirrors RendererPool's constructor order.
  const canvas = document.createElement("canvas");
  const optical = createOpticalMaterial();
  const shadow = createShadow();
  let renderer!: THREE.WebGLRenderer;
  // The context does not exist before the renderer does; record every call on it from its creation on.
  const stream: Value[][] = [];
  const recordAll = (run: () => void) => {
    ops = stream;
    run();
    ops = null;
  };
  // Record calls on whichever context the renderer creates.
  const getCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, a?: unknown) {
    const c = getCtx.call(this, type as "webgl2", a as WebGLContextAttributes);
    if (this === canvas && type === "webgl2") target = c as WebGL2RenderingContext;
    return c;
  } as typeof getCtx;
  let envTarget!: THREE.WebGLRenderTarget;
  recordAll(() => {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "default" });
    renderer.setClearColor(0, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    envTarget = environment(renderer);
  });
  HTMLCanvasElement.prototype.getContext = getCtx;
  const gl = glOf(renderer);
  target = null;
  const envTexture = idOf((renderer.properties.get(envTarget.texture) as { __webglTexture: WebGLTexture }).__webglTexture);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  camera.position.z = 12;
  scene.environment = envTarget.texture;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), optical.material);
  mesh.position.z = 0.32;
  shadow.position.set(0.04, -0.05, -0.52);
  scene.add(mesh, shadow);
  addLights(scene);
  renderer.setDrawingBufferSize(100, 80, 1);
  const texture = new THREE.CanvasTexture(source());
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 1;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const glass: Record<string, { vertex: string; fragment: string }> = {};
  let draw: Value[][] = [];
  for (const [key, v] of variants) {
    const s = { ...REFERENCE, ...v } as GlassSettings;
    updateMaterial(optical.material, s);
    optical.update(texture, s, 0, 0);
    const [, frame] = record(gl, () => renderer.render(scene, camera));
    if (key === "c1d1") draw = frame;
    glass[key] = glProgram(renderer, optical.material);
  }
  // three's spare texture unit (WebGLState.bindTexture without a slot) is TEXTURE0 + this - 1: device-dependent.
  const textureUnits = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
  return { envPool: stream, envTexture, glass, shadow: glProgram(renderer, shadow.material), draw, textureUnits };
}

function captureMorph() {
  const canvas = document.createElement("canvas");
  const stream: Value[][] = [];
  const getCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, a?: unknown) {
    const c = getCtx.call(this, type as "webgl2", a as WebGLContextAttributes);
    if (this === canvas && type === "webgl2") target = c as WebGL2RenderingContext;
    return c;
  } as typeof getCtx;
  const morph: Record<string, { vertex: string; fragment: string }> = {};
  let draw: Value[][] = [];
  let envTexture = 0;
  let shadow!: { vertex: string; fragment: string };
  let envMorph: Value[][] = [];
  for (const [key, v] of variants) {
    const s = { ...REFERENCE, ...v } as GlassSettings;
    ops = key === "c1d1" ? stream : null;
    const r = new MorphRenderer(canvas, s, (e) => console.error(e), () => {});
    ops = null;
    HTMLCanvasElement.prototype.getContext = getCtx;
    const gl = glOf(r.renderer);
    if (key === "c1d1") {
      envMorph = stream;
      const env = (r as unknown as { env: THREE.WebGLRenderTarget }).env;
      envTexture = idOf((r.renderer.properties.get(env.texture) as { __webglTexture: WebGLTexture }).__webglTexture);
    }
    r.resize({ w: 200, h: 100 });
    r.setSource(source());
    const [, frame] = record(gl, () => r.draw([{ x: 100, y: 50, w: 80, h: 40, r: 20 } as never], 22));
    if (key === "c1d1") draw = frame;
    morph[key] = glProgram(r.renderer, r.optical.material);
    shadow = glProgram(r.renderer, (r as unknown as { shadow: THREE.Mesh }).shadow.material as THREE.Material);
    r.dispose();
    target = null;
    if (key === "c1d1") break;
  }
  // Variants need a fresh renderer each (the env stream is captured from the first only).
  for (const [key, v] of variants.slice(1)) {
    const c2 = document.createElement("canvas");
    const s = { ...REFERENCE, ...v } as GlassSettings;
    const r = new MorphRenderer(c2, s, (e) => console.error(e), () => {});
    r.resize({ w: 200, h: 100 });
    r.setSource(source());
    r.draw([{ x: 100, y: 50, w: 80, h: 40, r: 20 } as never], 22);
    morph[key] = glProgram(r.renderer, r.optical.material);
    r.dispose();
  }
  return { envMorph, envTexture, morph, shadow, draw };
}

(window as unknown as { __capture: unknown }).__capture = (() => {
  try {
    const pool = capturePool();
    const morph = captureMorph();
    return { ok: true, contextAttributes, pool, morph };
  } catch (error) {
    return { ok: false, error: String((error as Error).stack ?? error) };
  }
})();
