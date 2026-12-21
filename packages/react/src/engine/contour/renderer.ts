import type { GlassBackdrop, GlassSettings } from "../../types.js";
import { resolveRadii } from "../radii.js";
import { SurfaceResolution } from "../resolution.js";
import { surfaceLayout } from "../surface-layout.js";
import { acquire, type Backend } from "./device.js";
import { Motion } from "./motion.js";

export interface Pane {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  settings: GlassSettings;
  resolution: SurfaceResolution;
  /** Asks the owner for a new canvas element, which arrives through adopt(). */
  replaceCanvas?: () => void;
}
// A lost GPU is acquired again, but not forever when it keeps failing.
const MAX_LOSSES = 8;
// A backend that lived this long was healthy: its loss counts as the first.
// Well above the two seconds Windows waits before it resets a hung GPU, or a
// first draw that hangs would be retried without end.
const HEALTHY = 5_000;
const MAX_DELAY = 30_000;
// How much a full press lift grows the glass, as the thumb of UISlider does.
const LIFT = 0.55;
function color(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}
const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));
export class Contour {
  private backend?: Backend;
  private disposed = false;
  private loading = false;
  private image?: GlassBackdrop["image"];
  private revision = -1;
  private state = new Map<
    Pane,
    {
      motion: Motion;
      key?: string;
      styleKey?: string;
      image?: GlassBackdrop["image"];
    }
  >();
  constructor(
    private wake: () => void,
    private fail: (error: Error) => void,
  ) {}
  private losses = 0;
  private since = 0;
  private retry?: ReturnType<typeof setTimeout>;
  // Hide the panes through fail(), then let the next draw acquire a new
  // backend. Every pane repaints because its key is gone.
  private lost(error: Error) {
    if (this.disposed) return;
    const old = this.backend;
    const healthy = old && performance.now() - this.since >= HEALTHY;
    this.losses = healthy ? 1 : this.losses + 1;
    this.backend = undefined;
    this.image = undefined;
    this.revision = -1;
    for (const state of this.state.values())
      state.key = state.image = undefined;
    old?.dispose();
    clearTimeout(this.retry);
    if (this.losses <= MAX_LOSSES)
      this.retry = setTimeout(
        () => {
          this.loading = false;
          this.wake();
        },
        this.losses < 2 ? 0 : Math.min(MAX_DELAY, 500 * 2 ** (this.losses - 2)),
      );
    // Last, because an onError that throws must not cancel the retry.
    this.fail(error);
  }
  /** True once a backend can draw. */
  get ready() {
    return Boolean(this.backend);
  }
  /** Acquiring, backing off or given up: wake() is called when that changes. */
  get waiting() {
    return this.loading && !this.backend;
  }
  private start() {
    if (this.loading) return;
    this.loading = true;
    // The device can go before this promise delivers it.
    let dead = false;
    acquire((e) => {
      dead = true;
      this.lost(e);
    })
      .then((d) => {
        if (this.disposed || dead) {
          d.dispose();
          return;
        }
        this.backend = d;
        this.since = performance.now();
        this.wake();
      })
      .catch((e) => {
        if (this.disposed) return;
        // A driver that is still resetting can refuse the first attempts.
        if (this.losses) this.lost(e);
        else this.fail(e);
      });
  }
  forget(p: Pane) {
    const state = this.state.get(p);
    if (state) state.key = state.image = undefined;
  }
  /** Moves a pane to a new canvas and keeps the backend and its loss count. */
  adopt(p: Pane, canvas: HTMLCanvasElement) {
    this.backend?.release(p.canvas);
    p.canvas = canvas;
    const state = this.state.get(p);
    if (state) state.key = state.styleKey = state.image = undefined;
  }
  remove(p: Pane) {
    this.backend?.release(p.canvas);
    this.state.get(p)?.motion.dispose();
    this.state.delete(p);
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.retry);
    for (const p of this.state.keys()) this.remove(p);
    this.backend?.dispose();
    this.image = undefined;
  }
  draw(
    p: Pane,
    source: GlassBackdrop,
    now: number,
    animating: boolean,
    settle: (ms: number) => void,
  ) {
    const d = this.backend;
    if (!d) {
      this.start();
      return;
    }
    const { host, canvas, settings: s } = p;
    // A canvas keeps its first context type for life. After a loss the other
    // backend may take over, and it needs an element of its own.
    const painted = canvas.dataset.renderer;
    if (painted && painted !== d.name && p.replaceCanvas) {
      p.replaceCanvas();
      return;
    }
    const r = host.getBoundingClientRect(),
      b = source.bounds;
    if (!(r.width && r.height && b.width && b.height)) {
      this.forget(p);
      return;
    }
    const begin = performance.now();
    let state = this.state.get(p);
    if (!state) {
      state = { motion: new Motion(host, this.wake, () => p.settings) };
      this.state.set(p, state);
    }
    const style = getComputedStyle(host);
    const { layoutWidth: lw, layoutHeight: lh } = surfaceLayout(
      host,
      style,
      r,
      b,
    );
    const x = r.left - b.left,
      y = r.top - b.top;
    const motion = state.motion.sample(x + r.width / 2, y + r.height / 2, now);
    const lift = motion.lift;
    const press = host.tagName === "BUTTON" ? s.pressLift : 0;
    const padX = Math.ceil(lw * (s.jelly * 0.35 + press * 0.32));
    const padY = Math.ceil(lh * (s.jelly * 0.35 + press * 0.32));
    const cw = lw + padX * 2,
      ch = lh + padY * 2;
    const ratio = p.resolution.ratio(
      cw,
      ch,
      Math.min(devicePixelRatio || 1, s.maxDpr),
      r,
      b as DOMRect,
      now,
      animating,
      settle,
    );
    const width = Math.max(1, Math.round(cw * ratio)),
      height = Math.max(1, Math.round(ch * ratio));
    const radii = resolveRadii(lw, lh, style);
    const key = [
      source.revision,
      x,
      y,
      r.width,
      r.height,
      b.width,
      b.height,
      width,
      height,
      lw,
      lh,
      ...radii,
      ...Object.values(motion),
      ...Object.values(s),
    ].join(",");
    const reused = state.image === source.image && state.key === key;
    const result = {
      reused,
      backend: d.name,
      geometryCount: 0,
      copyMs: 0,
      renderMs: 0,
    };
    if (reused) {
      if (canvas.style.visibility !== "visible")
        canvas.style.visibility = "visible";
      return result;
    }
    if (this.image !== source.image || this.revision !== source.revision) {
      d.upload(source.image);
      this.image = source.image;
      this.revision = source.revision;
    }
    // Both sides grow alike around the center.
    const sx = motion.scale * (1 + LIFT * lift),
      sy = (1 + LIFT * lift) / motion.scale;
    const boxW = lw * sx,
      boxH = lh * sy;
    const dx = -lw * motion.tx * 0.025,
      dy = -lh * motion.ty * 0.025;
    const px = cw / 2 + dx - boxW / 2,
      py = ch / 2 + dy - boxH / 2;
    const radiiPx = radii.map(([a, c]) => [a * sx * ratio, c * sy * ratio]);
    const gain = s.lighting === "responsive" ? 1 : 0;
    const lx = (gain * (x + r.width / 2 - b.width / 2) * 1920) / b.width;
    const ly = (gain * (y + r.height / 2 - b.height / 2) * 1080) / b.height;
    const distance = Math.max(300, 920 + lx),
      angle = Math.atan2(-ly, distance * 0.47);
    const spread = Math.sqrt(
      Math.hypot(230, 930) / Math.hypot(-230 - lx, 930 - ly),
    );
    const shade = color(s.attenuationColor);
    const rgb = color(s.color);
    const tint = rgb.map(
      (v, i) =>
        v * clamp(1 - ((1 - shade[i]) * 0.08) / s.attenuationDistance, 0, 1),
    );
    const bend = clamp(
      ((s.thickness * 1.04 * (s.ior - 1)) / 0.29) * Math.sqrt(s.depth / 0.21),
      0,
      0.95,
    );
    // Blur radius in output pixels. The default roughness (0.015) stays below
    // the threshold, so clear glass never reads or builds a mip level.
    const sigma = 32 * s.roughness ** 1.65 * ratio;
    const mix = clamp((sigma - 0.25) / 0.75, 0, 1);
    const soft = mix * mix * (3 - 2 * mix);
    const params = {
      scope: [width, height, bend * (1 + 0.15 * lift), 0],
      rect: [px * ratio, py * ratio, boxW * ratio, boxH * ratio],
      form: [motion.slant * boxH * 0.5 * ratio, 1, 2.05, 0],
      lamp: [0.77, 0.64, Math.sqrt(s.envMapIntensity) * (0.9 + 0.18 * lift), 0],
      finish: [
        s.dispersion / 0.005,
        s.edgeLight,
        0.45 * motion.tx,
        0.45 * motion.ty,
      ],
      strip: [
        Math.cos(angle),
        -Math.sin(angle),
        Math.sqrt(920 / Math.hypot(distance, ly)),
        spread,
      ],
      projection: [
        lx / 1280,
        ly / 880,
        1.02 * (Math.atan2(-230 - lx, 930 - ly) - Math.atan2(-230, 930)),
        Math.min(1, Math.hypot(lx, ly) / 240),
      ],
      windowUV: [
        (x - (padX * r.width) / lw) / b.width,
        (y - (padY * r.height) / lh) / b.height,
        (cw * r.width) / lw / b.width,
        (ch * r.height) / lh / b.height,
      ],
      tint: [...tint, 0],
      tone: [...rgb, 1 - s.transmission],
      material: [
        sigma,
        s.exposure,
        s.clearcoat * (1 - 0.65 * s.clearcoatRoughness),
        soft,
      ],
      radiiA: [...radiiPx[0], ...radiiPx[1]],
      radiiB: [...radiiPx[2], ...radiiPx[3]],
    };
    result.copyMs = d.draw(canvas, params, width, height);
    result.renderMs = performance.now() - begin - result.copyMs;
    const css = canvas.style;
    const styleKey = [
      cw,
      ch,
      padX,
      padY,
      style.borderLeftWidth,
      style.borderTopWidth,
      s.shadowOpacity,
      lift,
    ].join();
    if (styleKey !== state.styleKey) {
      state.styleKey = styleKey;
      css.inset = "auto";
      css.left = -(padX + parseFloat(style.borderLeftWidth || "0")) + "px";
      css.top = -(padY + parseFloat(style.borderTopWidth || "0")) + "px";
      css.width = cw + "px";
      css.height = ch + "px";
      css.filter = s.shadowOpacity
        ? `drop-shadow(0 ${2 + lift * 7}px ${4 + lift * 9}px rgba(0,0,0,${s.shadowOpacity}))`
        : "none";
    }
    if (css.visibility !== "visible") css.visibility = "visible";
    if (canvas.dataset.renderer !== d.name) canvas.dataset.renderer = d.name;
    state.key = key;
    state.image = source.image;
    return result;
  }
}
