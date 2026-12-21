import type {
  GlassOptions,
  GlassHandle,
  GlassCallbacks,
  GlassSettings,
} from "../../types.js";
import { Contour, type Pane } from "./renderer.js";
import { notifyError } from "../notify.js";
import { SurfaceResolution } from "../resolution.js";

type Source = NonNullable<GlassOptions["getBackdrop"]>;
interface Entry extends Pane {
  visible: boolean;
  ready: boolean;
  callbacks: GlassCallbacks;
  renders: number;
  last: number;
  /** The callback of the latest render; differs from live.read until the next tick. */
  read: Source;
  live: Live;
}
const sources = new Map<Source, Live>();
class Live {
  private entries = new Map<HTMLElement, Entry>();
  private frame = 0;
  private observer = new IntersectionObserver((changes) => {
    for (const change of changes) {
      const v = this.entries.get(change.target as HTMLElement);
      if (v) {
        v.visible = change.isIntersecting;
        if (!v.visible) this.renderer.forget(v);
      }
    }
    this.wake();
  });
  private renderer = new Contour(
    () => this.wake(),
    (e) => this.fail(e),
  );
  constructor(private read: Source) {}
  private wake() {
    if (!this.frame && this.entries.size)
      this.frame = requestAnimationFrame((now) => this.tick(now));
  }
  private fail(error: Error) {
    for (const e of this.entries.values()) {
      e.ready = false;
      e.canvas.style.visibility = "hidden";
      notifyError(e.callbacks, error);
    }
  }
  private tick(now: number) {
    this.frame = 0;
    this.regroup();
    if (!this.entries.size || this.renderer.waiting) return;
    const active = Array.from(this.entries.values()).filter(
      (e) => e.settings.enabled,
    );
    if (!active.some((e) => e.visible)) return;
    try {
      const start = performance.now();
      const source = this.read();
      const sourceMs = performance.now() - start;
      for (const e of active) {
        // A freshly unhidden control may already need paint before its
        // IntersectionObserver record arrives on the following frame.
        if (!e.visible) {
          const r = e.host.getBoundingClientRect();
          if (
            !r.width ||
            !r.height ||
            r.left >= innerWidth ||
            r.right <= 0 ||
            r.top >= innerHeight ||
            r.bottom <= 0
          )
            continue;
        }
        if (!source) {
          if (e.canvas.style.visibility !== "hidden")
            e.canvas.style.visibility = "hidden";
          this.renderer.forget(e);
          continue;
        }
        const result = this.renderer.draw(e, source, now, false, () => {});
        if (!result) continue;
        if (!e.ready) {
          e.ready = true;
          e.callbacks.onReady?.();
        }
        if (!result.reused) e.renders++;
        if (now - e.last > 500) {
          e.last = now;
          e.callbacks.onMetrics?.({
            ...result,
            sourceMs,
            renders: e.renders,
            sourceAgeMs: 0,
            captures: 0,
            captureAttempts: 0,
            discardedCaptures: 0,
            sourceWidth: source.image.width,
            sourceHeight: source.image.height,
          });
        }
      }
      this.wake();
    } catch (error) {
      this.fail(error as Error);
    }
  }
  add(e: Entry) {
    e.live = this;
    this.entries.set(e.host, e);
    this.observer.observe(e.host);
    this.wake();
  }
  update(
    e: Entry,
    settings: GlassSettings,
    callbacks: GlassCallbacks,
    canvas?: HTMLCanvasElement,
  ) {
    if (canvas && canvas !== e.canvas) this.renderer.adopt(e, canvas);
    e.settings = settings;
    e.callbacks = callbacks;
    if (!settings.enabled) e.canvas.style.visibility = "hidden";
    this.wake();
  }
  // An inline callback has a new identity on every render. By the next frame
  // every pane of that render has its new one, so a group that still agrees
  // keeps its GPU state and only reads from the new callback.
  private regroup() {
    const entries = [...this.entries.values()];
    if (entries.every((e) => e.read === this.read)) return;
    const next = entries[0].read;
    const other = sources.get(next);
    // A pane mounted in the same render already opened a group for the new
    // callback. Take it in while it has nothing to draw with.
    if (
      entries.every((e) => e.read === next) &&
      (!other || (this.renderer.ready && !other.renderer.ready))
    ) {
      const joining = other ? [...other.entries.values()] : [];
      for (const e of joining) other!.drop(e);
      sources.delete(this.read);
      this.read = next;
      sources.set(next, this);
      // One of them may already have moved on to yet another callback.
      for (const e of joining) liveFor(e.read).add(e);
      return;
    }
    for (const e of entries)
      if (e.read !== this.read) {
        liveFor(e.read).add(e);
        this.drop(e);
      }
  }
  drop(e: Entry) {
    if (!this.entries.delete(e.host)) return;
    this.observer.unobserve(e.host);
    this.renderer.remove(e);
    if (!this.entries.size) {
      sources.delete(this.read);
      this.observer.disconnect();
      cancelAnimationFrame(this.frame);
      this.renderer.dispose();
    }
  }
}
function liveFor(source: Source) {
  let live = sources.get(source);
  if (!live) {
    live = new Live(source);
    sources.set(source, live);
  }
  return live;
}
export function mountSource(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  settings: GlassSettings,
  callbacks: GlassCallbacks,
  source: Source,
  replaceCanvas?: () => void,
): GlassHandle {
  const live = liveFor(source);
  const entry: Entry = {
    live,
    read: source,
    host,
    canvas,
    settings,
    callbacks,
    visible: true,
    ready: false,
    renders: 0,
    last: -Infinity,
    resolution: new SurfaceResolution(),
    replaceCanvas,
  };
  live.add(entry);
  let disposed = false;
  return {
    update(next, cb, read, canvas) {
      if (disposed) return;
      if (read) entry.read = read;
      entry.live.update(entry, next, cb, canvas);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      entry.live.drop(entry);
    },
  };
}
