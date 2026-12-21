import type { GlassSettings } from "../../types.js";
type XY = { x: number; y: number };
// Damping ratio and angular frequency (1/s), fitted to the thumb of UISlider
// and UISwitch in iOS 26.5: a quick press that overshoots by about 12% and a
// slower release that dips just below rest.
const PRESS = [0.54, 31] as const;
const RELEASE = [0.68, 14] as const;
export class Motion {
  private prev?: XY & { now: number };
  private lag = { x: 0, y: 0 };
  private tail = { x: 0, y: 0 };
  private lift = 0;
  private speed = 0;
  private last = 0;
  private pressed = false;
  private hold = 0;
  private abort = new AbortController();
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  constructor(
    host: HTMLElement,
    private wake: () => void,
    private settings: () => GlassSettings,
  ) {
    if (host.tagName !== "BUTTON") return;
    const options = { signal: this.abort.signal };
    const down = () => {
      if (
        !settings().pressLift ||
        host.matches(":disabled") ||
        this.reduced.matches
      )
        return;
      this.pressed = true;
      this.last = performance.now() - 16;
      this.hold = this.last + 121;
      wake();
    };
    const up = (cancel = false) => {
      if (!this.pressed) return;
      this.pressed = false;
      if (cancel) this.hold = 0;
      if (this.lift === 1) this.last = performance.now();
      wake();
    };
    const pointer = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      down();
      if (!this.pressed) return;
      const controller = new AbortController();
      const end = (e: PointerEvent) => {
        if (e.pointerId !== event.pointerId) return;
        controller.abort();
        up(e.type === "pointercancel");
      };
      options.signal.addEventListener("abort", () => controller.abort(), {
        once: true,
        signal: controller.signal,
      });
      window.addEventListener("pointerup", end, {
        signal: controller.signal,
        capture: true,
      });
      window.addEventListener("pointercancel", end, {
        signal: controller.signal,
        capture: true,
      });
    };
    host.addEventListener("pointerdown", pointer, options);
    let key = false;
    host.addEventListener(
      "keydown",
      (e) => {
        if (!e.repeat && (e.key === "Enter" || e.key === " ")) {
          key = true;
          down();
        }
      },
      options,
    );
    host.addEventListener(
      "keyup",
      (e) => {
        if (e.key === "Enter" || e.key === " ") {
          key = false;
          up();
        }
      },
      options,
    );
    host.addEventListener(
      "blur",
      () => {
        if (key) {
          key = false;
          up(true);
        }
      },
      options,
    );
    window.addEventListener("blur", () => up(true), options);
  }
  sample(x: number, y: number, now: number) {
    const s = this.settings();
    const reduced = (s.jelly || s.pressLift) && this.reduced.matches;
    const dt = this.prev ? (now - this.prev.now) / 1000 : 0;
    const tail = this.tail,
      lag = this.lag;
    if (!reduced && s.jelly && this.prev && dt > 0 && dt <= 0.12) {
      const dx = x - this.prev.x,
        dy = y - this.prev.y,
        k = dt / 0.043,
        decay = Math.exp(-k);
      const gain = 1 / Math.max(k, Math.hypot(dx, dy) / 180);
      const tx = dx * gain,
        ty = dy * gain;
      tail.x = tx + (tail.x - tx + k * (lag.x - tx)) * decay;
      tail.y = ty + (tail.y - ty + k * (lag.y - ty)) * decay;
      lag.x = tx + (lag.x - tx) * decay;
      lag.y = ty + (lag.y - ty) * decay;
      if (Math.hypot(lag.x, lag.y, tail.x, tail.y) > 0.025) this.wake();
      else tail.x = tail.y = lag.x = lag.y = 0;
    } else tail.x = tail.y = lag.x = lag.y = 0;
    this.prev = { x, y, now };
    if (!s.pressLift || reduced) {
      this.pressed = false;
      this.hold = this.lift = this.speed = 0;
    }
    if (this.pressed || this.hold || this.lift) {
      const target = this.pressed || now < this.hold ? 1 : 0;
      const h = Math.max(0, now - this.last) / 1000,
        [damping, rate] = target ? PRESS : RELEASE;
      this.last = now;
      // The exact solution of the spring, so it does not depend on frame rate.
      const pull = damping * rate,
        swing = rate * Math.sqrt(1 - damping * damping);
      const delta = this.lift - target,
        side = (this.speed + pull * delta) / swing;
      const decay = Math.exp(-pull * h),
        cos = Math.cos(swing * h),
        sin = Math.sin(swing * h);
      this.lift = target + decay * (delta * cos + side * sin);
      this.speed =
        decay *
        ((swing * side - pull * delta) * cos -
          (swing * delta + pull * side) * sin);
      if (Math.abs(this.lift - target) + Math.abs(this.speed) / rate < 0.0005) {
        this.lift = target;
        this.speed = this.hold = 0;
      } else this.wake();
    }
    const norm = Math.hypot(48, tail.x, tail.y);
    const k = s.jelly / norm;
    const stretch = (0.065 * k * (tail.x * tail.x - tail.y * tail.y)) / norm;
    return {
      lift: this.lift * s.pressLift,
      scale: Math.exp(stretch),
      slant: (0.13 * k * tail.x * tail.y) / norm,
      tx: k * tail.x,
      ty: k * tail.y,
    };
  }
  dispose() {
    this.abort.abort();
  }
}
