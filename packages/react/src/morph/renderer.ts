import { createOpticalMaterial } from "../engine/sampling.js";
import { createMaterial, updateMaterial } from "../engine/material.js";
import type { GlassSettings } from "../types.js";
import { boundedPixelRatio } from "../engine/resolution.js";
import { Runner, type Program } from "../engine/gl/context.js";
import { MORPH, MORPH_SHADOW, POOL_ONLY, SOURCES } from "../engine/gl/captured.js";
import { planeGeometry, type Geometry } from "../engine/gl/geometry.js";
import { CanvasTexture } from "../engine/gl/texture.js";
import { compose, invert4, orthographic, type Mat4 } from "../engine/gl/math.js";
import {
  objectUniforms,
  physicalProgram,
  physicalUniforms,
} from "../engine/gl/physical.js";
import { MAX_SURFACES, type Size, type Surface } from "./model.js";

// The field shaders (FIELD_GLSL in ./field.ts, spliced into three's physical shader) are compiled from the
// sources captured at build time; scripts/capture-gl/reference/morph-renderer.ts holds their origin.
const UNIT = (1.42 * 1.08 * 2) / 280;
const ZERO = { x: 0, y: 0, z: 0 },
  ONE = { x: 1, y: 1, z: 1 };

export class MorphRenderer {
  private runner: Runner;
  // OrthographicCamera(-1, 1, 1, -1, 0.1, 40) at z = 12, resized in resize().
  private projection: Mat4 = orthographic(-1, 1, 1, -1, 0.1, 40);
  private view = invert4(compose({ x: 0, y: 0, z: 12 }, ZERO, ONE));
  private optical = createOpticalMaterial();
  private material = createMaterial();
  readonly settings: GlassSettings;
  private baseThickness: number;
  // three uploads whole uniform arrays; slots past uCount keep earlier values (Vector4 starts at 0,0,0,1).
  private shapes = Array.from({ length: MAX_SURFACES }, () => [0, 0, 0, 1]);
  private radii = Array.from({ length: MAX_SURFACES }, () => 0);
  private count = 0;
  private bridge = 22;
  private sizeUniform: [number, number] = [1, 1];
  private depth = 0.44;
  private light: [number, number] = [-0.707, 0.707];
  private flat = 0;
  private shadowOpacity = 0.16;
  private meshZ: number;
  private mesh: Geometry = planeGeometry(1, 1);
  private shadow: Geometry = planeGeometry(1, 1);
  private source?: CanvasTexture;
  private disposed = false;
  private size: Size = { w: 1, h: 1 };
  private lost = false;
  private failed = false;
  private abort = new AbortController();
  frames = 0;
  lastSubmissionMs = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    settings: GlassSettings,
    onError: (message: string) => void,
    onRestore: () => void,
  ) {
    this.settings = { ...settings };
    this.baseThickness = settings.thickness;
    // three's autoClear = false skips the pool renderer's clears while the environment is built.
    this.runner = new Runner(
      canvas,
      (gl, program, vertex, fragment) => {
        this.failed = true;
        onError(
          gl.getShaderInfoLog(fragment) ||
            gl.getShaderInfoLog(vertex) ||
            gl.getProgramInfoLog(program) ||
            "Shader compilation failed",
        );
      },
      POOL_ONLY,
    );
    updateMaterial(this.material, this.settings);
    this.meshZ = 0.32 + this.settings.depth * 0.72;
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.lost = true;
        onError("Graphics context lost; native controls remain available.");
      },
      { signal: this.abort.signal },
    );
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        if (this.disposed) return;
        try {
          this.lost = false;
          this.failed = false;
          this.runner.initialize();
          if (this.source) this.source.needsUpdate = true;
          onRestore();
        } catch (error) {
          this.failed = true;
          onError(String(error));
        }
      },
      { signal: this.abort.signal },
    );
  }

  resize(size: Size) {
    if (this.disposed || size.w < 1 || size.h < 1) return;
    this.size = size;
    const dpr = boundedPixelRatio(
      size.w,
      size.h,
      Math.min(devicePixelRatio || 1, this.settings.maxDpr),
    );
    // three's setDrawingBufferSize(width, height, 1).
    this.canvas.width = Math.floor(Math.round(size.w * dpr));
    this.canvas.height = Math.floor(Math.round(size.h * dpr));
    this.sizeUniform = [size.w, size.h];
    const left = (-size.w * UNIT) / 2,
      top = (size.h * UNIT) / 2;
    this.projection = orthographic(left, -left, top, -top, 0.1, 40);
    this.mesh.dispose();
    this.shadow.dispose();
    this.mesh = planeGeometry(size.w * UNIT, size.h * UNIT);
    this.shadow = planeGeometry(size.w * UNIT, size.h * UNIT);
  }

  setSource(canvas: HTMLCanvasElement) {
    if (this.disposed) {
      canvas.width = canvas.height = 0;
      return;
    }
    const old = this.source;
    // sRGB, linear filtering with mipmaps: three's settings for this texture.
    this.source = new CanvasTexture(canvas, "srgb");
    this.source.needsUpdate = true;
    old?.dispose();
    if (old?.image) old.image.width = old.image.height = 0;
  }

  setLight(x: number, y: number) {
    if (Math.hypot(x, y) > 0.1) {
      // Vector2.normalize: divide by length (or 1).
      const scale = 1 / (Math.sqrt(x * x + -y * -y) || 1);
      this.light = [x * scale, -y * scale];
    }
  }

  get available() {
    return !this.disposed && !this.lost && !this.failed;
  }

  configure(settings: GlassSettings, refraction: number) {
    Object.assign(this.settings, settings);
    this.baseThickness = settings.thickness;
    updateMaterial(this.material, this.settings);
    this.depth = settings.depth;
    this.shadowOpacity = settings.shadowOpacity;
    this.meshZ = 0.32 + settings.depth * 0.72;
    this.setRefraction(refraction);
  }

  setRefraction(strength: number) {
    const normalized = Number.isFinite(strength)
      ? Math.max(0, Math.min(3, strength))
      : 1;
    this.settings.thickness = this.baseThickness * normalized;
    this.material.thickness = this.settings.thickness;
  }

  draw(surfaces: Surface[], bridge: number, flat = false) {
    if (!this.available || !this.source || !this.settings.enabled) return false;
    const visible = surfaces
      .filter((s) => s.w > 0.01 && s.h > 0.01)
      .slice(0, MAX_SURFACES);
    this.count = visible.length;
    this.bridge = bridge;
    this.flat = Number(flat);
    visible.forEach((s, i) => {
      this.shapes[i] = [s.x, s.y, s.w, s.h];
      this.radii[i] = s.r;
    });
    const center = visible[0] ?? { x: this.size.w / 2, y: this.size.h / 2 };
    this.optical.update(
      this.source,
      this.settings,
      (center.x - this.size.w / 2) * UNIT,
      (this.size.h / 2 - center.y) * UNIT,
    );
    const dpr = this.canvas.width / this.size.w;
    const padding = bridge + 38;
    const left = Math.max(
      0,
      Math.min(...visible.map((s) => s.x - s.w / 2)) - padding,
    );
    const right = Math.min(
      this.size.w,
      Math.max(...visible.map((s) => s.x + s.w / 2)) + padding,
    );
    const top = Math.max(
      0,
      Math.min(...visible.map((s) => s.y - s.h / 2)) - padding,
    );
    const bottom = Math.min(
      this.size.h,
      Math.max(...visible.map((s) => s.y + s.h / 2)) + padding,
    );
    const gl = this.runner.gl;
    // three's clear(): colour, depth (depth writes on) and stencil.
    gl.disable(gl.SCISSOR_TEST);
    gl.depthMask(true);
    gl.stencilMask(0xffffffff);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    if (!visible.length || right <= left || bottom <= top) return true;
    gl.scissor(
      Math.floor(left * dpr),
      Math.floor((this.size.h - bottom) * dpr),
      Math.ceil((right - left) * dpr),
      Math.ceil((bottom - top) * dpr),
    );
    gl.enable(gl.SCISSOR_TEST);
    const started = performance.now();
    this.render();
    this.lastSubmissionMs = performance.now() - started;
    this.frames++;
    return this.available;
  }

  private fieldUniforms(program: Program) {
    const r = this.runner;
    r.m4(program, "projectionMatrix", this.projection);
    r.f2(program, "uSize", ...this.sizeUniform);
    const location = r.location(program, "uShapes[0]");
    if (location) r.gl.uniform4fv(location, new Float32Array(this.shapes.flat()));
    const radii = r.location(program, "uRadii[0]");
    if (radii) r.gl.uniform1fv(radii, this.radii);
    r.i1(program, "uCount", this.count);
    r.f1(program, "uBridge", this.bridge);
  }
  // three's render() of the two transparent meshes in renderOrder: the field shadow, then the glass.
  private render() {
    const r = this.runner,
      gl = r.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const shadow = r.program(
      "morph-shadow",
      SOURCES[MORPH_SHADOW.vertex],
      SOURCES[MORPH_SHADOW.fragment],
    );
    if (this.failed) return;
    r.use(shadow);
    r.state(true, false);
    this.fieldUniforms(shadow);
    r.f1(shadow, "uShadowOpacity", this.shadowOpacity);
    objectUniforms(
      r,
      shadow,
      this.view,
      compose({ x: 0, y: 0, z: -0.5 }, ZERO, ONE),
      false,
    );
    r.draw(shadow, this.shadow);
    const glass = physicalProgram(r, "morph", MORPH, this.material);
    if (this.failed) return;
    r.use(glass);
    r.state(true, false);
    this.fieldUniforms(glass);
    physicalUniforms(
      r,
      glass,
      this.material,
      this.optical.uniforms,
      this.settings.exposure,
    );
    r.f1(glass, "uDepth", this.depth);
    r.f1(glass, "uRim", 0.95);
    r.f2(glass, "uLight", ...this.light);
    r.f1(glass, "uFlat", this.flat);
    r.f1(glass, "uBodyLens", 1);
    objectUniforms(
      r,
      glass,
      this.view,
      compose({ x: 0, y: 0, z: this.meshZ }, ZERO, ONE),
    );
    r.draw(glass, this.mesh);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    this.mesh.dispose();
    this.shadow.dispose();
    this.source?.dispose();
    if (this.source?.image)
      this.source.image.width = this.source.image.height = 0;
    this.runner.dispose();
  }
}
