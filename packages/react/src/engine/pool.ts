import { resolveRadii, isFullEllipse } from "./radii.js";
import { createMaterial, createShadow, updateMaterial } from "./material.js";
import { Runner } from "./gl/context.js";
import { GLASS, GLASS_SHADOW, SOURCES } from "./gl/captured.js";
import { compose, invert4, orthographic, type Vec3 } from "./gl/math.js";
import {
  objectUniforms,
  physicalProgram,
  physicalUniforms,
} from "./gl/physical.js";
import type { CanvasTexture } from "./gl/texture.js";
import type { Geometry } from "./gl/geometry.js";
import { WORLD_WIDTH } from "./geometry.js";
import { GeometryCache } from "./geometry-cache.js";
import { drawAtlas, type SurfaceDraw } from "./atlas.js";
import { surfaceLayout } from "./surface-layout.js";
import { createOpticalMaterial } from "./sampling.js";
import { type SurfaceResolution, drawingBufferSize } from "./resolution.js";
import { sameFrame, type FrameState } from "./frame-state.js";
import type { GlassSettings } from "../types.js";
import type { LiveMediaSource } from "./live-media-source.js";

export interface Snapshot {
  layout: { width: number; height: number };
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  duration: number;
  startedAt: number;
  liveSource?: LiveMediaSource;
}
interface PoolCallbacks {
  onContextLost: () => void;
  onContextRestored: () => void;
  onError: (error: Error) => void;
}
export class RendererPool {
  private runner: Runner;
  // The camera sits at z = 12 looking down -z (OrthographicCamera, near 0.1, far 30).
  private view = invert4(
    compose({ x: 0, y: 0, z: 12 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }),
  );
  private optical = createOpticalMaterial();
  private material = createMaterial();
  private shadow = createShadow();
  private geometries = new GeometryCache(32);
  private abort = new AbortController();
  private disposed = false;
  private contextLost = false;
  private bufferWidth = 0;
  private bufferHeight = 0;
  private frames = new WeakMap<HTMLCanvasElement, FrameState>();
  constructor(
    private callbacks: PoolCallbacks,
    canvas: HTMLCanvasElement = document.createElement("canvas"),
  ) {
    this.runner = new Runner(canvas, () => {
      throw new Error("LiquidGlass shader compilation failed");
    });
    this.shadow.position = { x: 0.04, y: -0.05, z: -0.52 };
    const options = { signal: this.abort.signal };
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.contextLost = true;
        this.frames = new WeakMap();
        // Release handles while the old context is lost; the runner forgets the
        // rest on restoration without deleting objects of the lost context.
        this.geometries.dispose();
        this.callbacks.onContextLost();
      },
      options,
    );
    // The studio environment is rebuilt from the captured stream; programs,
    // buffers and textures are created again lazily.
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        if (this.disposed) return;
        try {
          this.runner.initialize();
          this.bufferWidth = this.bufferHeight = 0;
          this.frames = new WeakMap();
          this.contextLost = false;
          this.callbacks.onContextRestored();
        } catch (error) {
          this.callbacks.onError(
            error instanceof Error ? error : new Error(String(error)),
          );
        }
      },
      options,
    );
  }
  get available() {
    return !this.disposed && !this.contextLost;
  }
  draw(
    host: HTMLElement,
    canvas: HTMLCanvasElement,
    root: HTMLElement,
    texture: CanvasTexture,
    s: GlassSettings,
    batch: SurfaceDraw[],
    resolution: SurfaceResolution,
    now: number,
    animating: boolean,
    scheduleSettle: (delay: number) => void,
  ) {
    if (this.disposed || this.contextLost) return;
    const rect = host.getBoundingClientRect(),
      rootRect = root.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rootRect.width <= 0 ||
      rootRect.height <= 0
    ) {
      this.forget(canvas);
      return;
    }
    const hostStyle = getComputedStyle(host);
    const {
      layoutWidth,
      layoutHeight,
      pad,
      repeatX,
      repeatY,
      offsetX,
      offsetY,
      centerX,
      centerY,
    } = surfaceLayout(host, hostStyle, rect, rootRect);
    const radii = resolveRadii(layoutWidth, layoutHeight, hostStyle);
    if (s.shape === "lens" && !isFullEllipse(layoutWidth, layoutHeight, radii))
      s = { ...s, shape: "rounded" };
    const sourceLens = s.optics === "reference" && s.shape === "lens";
    const lensScaleX =
      sourceLens && rootRect.width < rootRect.height ? 1.1 : 1.08;
    const worldWidth = sourceLens ? 2 * 1.42 * lensScaleX : WORLD_WIDTH;
    const cssWidth = layoutWidth + pad * 2,
      cssHeight = layoutHeight + pad * 2;
    const dpr = resolution.ratio(
        cssWidth,
        cssHeight,
        Math.min(devicePixelRatio || 1, s.maxDpr),
        rect,
        rootRect,
        now,
        animating,
        scheduleSettle,
      ),
      unit = worldWidth / layoutWidth,
      worldH = layoutHeight * unit;
    const width = Math.max(1, Math.floor(cssWidth * dpr)),
      height = Math.max(1, Math.floor(cssHeight * dpr));
    const sceneX = centerX * unit,
      sceneY = centerY * unit;
    const borderLeft = parseFloat(hostStyle.borderLeftWidth),
      borderTop = parseFloat(hostStyle.borderTopWidth);
    const frame: FrameState = {
      host,
      root,
      texture,
      version: texture.version,
      image: texture.image,
      style: canvas.style.cssText,
      settings: s,
      // Preserve exact sampling coordinates; geometry's existing 1/64px
      // normalization must not hide fractional optical movement.
      inputs: [
        layoutWidth,
        layoutHeight,
        rect.width,
        rect.height,
        rootRect.width,
        rootRect.height,
        texture.image.width,
        texture.image.height,
        repeatX,
        repeatY,
        offsetX,
        offsetY,
        sceneX,
        sceneY,
        dpr,
        width,
        height,
        borderLeft,
        borderTop,
        ...radii.flat(),
      ],
    };
    const layerStyle = {
      width: `${cssWidth}px`,
      height: `${cssHeight}px`,
      left: `${-pad - borderLeft}px`,
      top: `${-pad - borderTop}px`,
      right: "auto",
      bottom: "auto",
    };
    if (
      canvas.style.visibility === "visible" &&
      canvas.width === width &&
      canvas.height === height &&
      sameFrame(this.frames.get(canvas), frame)
    )
      return {
        reused: true,
        renderMs: 0,
        copyMs: 0,
        geometryCount: this.geometries.size,
      };
    // A failed draw/copy can clear the previous output. Only successful
    // presentation below may make this destination reusable again.
    this.forget(canvas);
    const direct = canvas === this.runner.canvas;
    const result = { reused: false, renderMs: 0, copyMs: 0, geometryCount: 0 };
    const draw = (x: number, y: number) => {
      const left = -worldWidth / 2 - pad * unit,
        top = worldH / 2 + pad * unit;
      const projection = orthographic(left, -left, top, -top, 0.1, 30);
      const geometry = this.geometries.get(
        layoutWidth,
        layoutHeight,
        s,
        s.shape === "lens" ? undefined : radii,
      );
      const meshScale = sourceLens
        ? {
            x: lensScaleX,
            y: (lensScaleX * layoutHeight) / layoutWidth,
            z: s.depth,
          }
        : { x: 1, y: 1, z: 1 };
      const meshRotation = { x: 0, y: 0, z: s.shape === "lens" ? -0.1 : 0 };
      updateMaterial(this.material, s);
      this.shadow.opacity = s.shadowOpacity;
      if (s.optics === "reference" && s.shape === "lens") {
        this.shadow.scale = { x: 3.8, y: 3.8, z: 1 };
        this.shadow.position = { x: 0.11, y: -0.13, z: -0.52 };
      } else {
        this.shadow.scale = { x: WORLD_WIDTH * 1.15, y: worldH * 1.2, z: 1 };
        this.shadow.position = { x: 0.04, y: -0.05, z: -0.52 };
      }
      texture.repeat.set(repeatX, repeatY);
      texture.offset.set(offsetX, offsetY);
      this.optical.update(texture, s, sceneX, sceneY);
      const start = performance.now();
      this.render(
        x,
        y,
        width,
        height,
        projection,
        geometry,
        {
          position: { x: 0, y: 0, z: 0.32 },
          rotation: meshRotation,
          scale: meshScale,
        },
        s.exposure,
      );
      result.renderMs = performance.now() - start;
      result.geometryCount = this.geometries.size;
    };
    const present = (x: number, y: number) => {
      if (!direct) {
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas 2D is unavailable");
        const start = performance.now();
        // A full replacement also clears the transparent margin.
        context.globalCompositeOperation = "copy";
        context.drawImage(
          this.runner.canvas,
          x,
          this.bufferHeight - y - height,
          width,
          height,
          0,
          0,
          width,
          height,
        );
        result.copyMs = performance.now() - start;
      }
      if (canvas.style.visibility !== "visible")
        canvas.style.visibility = "visible";
      this.frames.set(canvas, {
        ...frame,
        settings: { ...s },
        style: canvas.style.cssText,
      });
    };
    for (const [key, value] of Object.entries(layerStyle))
      if (canvas.style.getPropertyValue(key) !== value)
        canvas.style.setProperty(key, value);
    if (direct) {
      this.resize(width, height);
      draw(0, 0);
      present(0, 0);
    } else {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      batch.push({ width, height, draw, present });
    }
    return result;
  }
  flush(batch: SurfaceDraw[]) {
    drawAtlas(batch, this.bufferWidth, (w, h) => {
      const size = drawingBufferSize(this.bufferWidth, this.bufferHeight, w, h);
      this.resize(size.width, size.height);
    });
  }
  private resize(width: number, height: number) {
    if (width !== this.runner.canvas.width) this.runner.canvas.width = width;
    if (height !== this.runner.canvas.height)
      this.runner.canvas.height = height;
    this.bufferWidth = width;
    this.bufferHeight = height;
  }
  forget(canvas: HTMLCanvasElement) {
    this.frames.delete(canvas);
  }
  // One frame as three's render() draws it: auto-clear, the opaque glass, then the blended shadow.
  private render(
    x: number,
    y: number,
    width: number,
    height: number,
    projection: number[],
    geometry: Geometry,
    mesh: { position: Vec3; rotation: Vec3; scale: Vec3 },
    exposure: number,
  ) {
    const { runner } = this,
      gl = runner.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(x, y, width, height);
    gl.scissor(x, y, width, height);
    gl.enable(gl.SCISSOR_TEST);
    runner.clear();
    const glass = physicalProgram(runner, "glass", GLASS, this.material);
    runner.use(glass);
    runner.state(false, true);
    runner.m4(glass, "projectionMatrix", projection);
    physicalUniforms(
      runner,
      glass,
      this.material,
      this.optical.uniforms,
      exposure,
    );
    objectUniforms(
      runner,
      glass,
      this.view,
      compose(mesh.position, mesh.rotation, mesh.scale),
    );
    runner.draw(glass, geometry);
    const shadow = runner.program(
      "glass-shadow",
      SOURCES[GLASS_SHADOW.vertex],
      SOURCES[GLASS_SHADOW.fragment],
    );
    runner.use(shadow);
    runner.state(true, false);
    runner.m4(shadow, "projectionMatrix", projection);
    // Texture.matrix for offset 0, repeat 1, rotation 0 (Matrix3.setUvTransform).
    runner.m3(shadow, "mapTransform", [1, -0, 0, 0, 1, 0, 0, 0, 1]);
    runner.f3(shadow, "diffuse", 1, 1, 1);
    runner.f1(shadow, "opacity", this.shadow.opacity);
    runner.i1(shadow, "map", 0);
    runner.bindTexture(0, this.shadow.texture);
    objectUniforms(
      runner,
      shadow,
      this.view,
      compose(this.shadow.position, { x: 0, y: 0, z: 0 }, this.shadow.scale),
      false,
    );
    runner.draw(shadow, this.shadow.geometry);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.frames = new WeakMap();
    this.abort.abort();
    this.geometries.dispose();
    this.shadow.dispose();
    this.runner.dispose();
  }
}
