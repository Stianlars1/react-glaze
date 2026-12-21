import { glassOnlyWrapper, hasCapturedAppearance } from "./appearance.js";
import { CanvasTexture } from "./gl/texture.js";
import { captureBackdrop } from "./capture.js";
import {
  permitsRegionalCapture,
  placementChange,
  regionalChange,
} from "./capture-changes.js";
import { LiveMediaSource } from "./live-media-source.js";
import { findLiveImage } from "./live-media-image.js";
import { includesCaptureNode } from "./capture-filter.js";
import { waitForCaptureImages } from "./resources.js";
import { imageStateChanged, rememberImageState } from "./image-state.js";
import { withCaptureLock } from "./capture-lock.js";
import {
  backdropSize,
  boundedPixelRatio,
  SurfaceResolution,
} from "./resolution.js";
import { affectsRimGeometry } from "./rim-light-motion.js";
import { createQueue } from "./queue.js";
import { createViewportInvalidation, readLayoutViewport } from "./viewport.js";
import { observeDocumentScroll } from "./scroll.js";
import type { SurfaceDraw } from "./atlas.js";
import type { RendererPool } from "./pool.js";
import { Contour } from "./contour/renderer.js";
import { mountSource } from "./contour/live.js";
import { notifyError } from "./notify.js";
import type { GlassOptions } from "../types.js";
let Physical: typeof RendererPool;
import { isViewportAnchored } from "./presentation.js";
import type { Snapshot } from "./pool.js";
import type { GlassSettings, GlassCallbacks, GlassHandle } from "../types.js";

interface View {
  resolution: SurfaceResolution;
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  settings: GlassSettings;
  callbacks: GlassCallbacks;
  visible: boolean;
  ready: boolean;
  renders: number;
  lastMetrics: number;
  renderer?: RendererPool;
  presentationSelected?: boolean;
  replaceCanvas?: () => void;
}
interface Motion {
  animation: Animation;
  source: boolean;
  view: boolean;
  placement?: Element;
}
const placementKeys = new Set([
  "offset",
  "computedOffset",
  "easing",
  "composite",
  "transform",
  "transformOrigin",
  "opacity",
  "translate",
  "scale",
  "rotate",
  "borderRadius",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
]);
let pool: RendererPool | undefined;
let directOwner: View | undefined;
const groups = new Map<HTMLElement, Backdrop>();
export function findBackdrop(host: HTMLElement): HTMLElement {
  for (
    let node = host.parentElement;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const style = getComputedStyle(node),
      color = style.backgroundColor;
    const alpha = color.startsWith("rgba")
      ? Number(color.match(/[\d.]+/g)?.[3])
      : color.includes("/")
        ? Number(color.split("/")[1].replace(")", "").trim())
        : color === "transparent"
          ? 0
          : 1;
    if (alpha === 1 && Number(style.opacity) === 1) return node;
  }
  return document.body;
}
function releaseSource(
  canvas?: HTMLCanvasElement,
  liveSource?: LiveMediaSource,
) {
  if (liveSource) liveSource.dispose();
  else if (canvas) canvas.width = canvas.height = 0;
}

class Backdrop {
  views = new Set<View>();
  private texture: CanvasTexture | undefined;
  private abort = new AbortController();
  private mutation: MutationObserver;
  private resize: ResizeObserver;
  private intersection: IntersectionObserver;
  private captures = 0;
  private sourceMs = 0;
  private sourceStartedAt = 0;
  private sourceValid = false;
  private capturedSize?: Snapshot["layout"];
  private liveSource: LiveMediaSource | undefined;
  private liveSourceAllowed = false;
  private preparingLiveSource = false;
  private templateChanges = new Set<Element>();
  private pendingPresentation:
    | { promise: Promise<void>; resolve: () => void }
    | undefined;
  private appearance = new WeakMap<HTMLElement, boolean>();
  private imageStates = new WeakMap<
    HTMLImageElement,
    ReturnType<typeof rememberImageState>
  >();
  private contour = new Contour(
    () => this.queue.viewChanged(),
    (e) => this.fail(e, false),
  );
  private contextAvailable = pool?.available ?? true;
  private motionFrame = 0;
  private animations: Motion[] = [];
  private active = true;
  private disposed = false;
  private media = matchMedia("(prefers-reduced-motion: reduce)");
  private viewportUpdates: ReturnType<typeof createViewportInvalidation>;
  private queue = createQueue<Snapshot>({
    captureInterval: 1000 / 12,
    capture: async (begin) => {
      await document.fonts.ready;
      await waitForCaptureImages(
        this.root,
        includesCaptureNode,
        this.abort.signal,
      );
      // Present the ready native image before starting a caption/template job.
      // This wait owns no global capture lock and is released on hide/disposal.
      await this.pendingPresentation?.promise;
      return withCaptureLock(this.abort.signal, () => {
        begin();
        return this.capture();
      });
    },
    commit: (s) => this.commit(s),
    render: () => this.render(),
    release: (s) => {
      releaseSource(s.canvas, s.liveSource);
    },
    onError: (e) => this.fail(e),
  });
  constructor(readonly root: HTMLElement) {
    const opts = { signal: this.abort.signal };
    this.viewportUpdates = createViewportInvalidation(
      readLayoutViewport(),
      () => this.sourceChanged(),
    );
    observeDocumentScroll(
      () => {
        this.viewportUpdates.scroll();
        this.queue.viewChanged();
      },
      () => this.active,
      this.abort.signal,
    );
    this.mutation = new MutationObserver((records) => {
      let source = false,
        hardChange = false,
        outside = false,
        motionChanged = false,
        view = false;
      const regional: Element[] = [];
      let localChangesOnly = true;
      for (const record of records) {
        const node =
          record.target instanceof Element
            ? record.target
            : record.target.parentElement;
        if (!node || node.closest("[data-liquid-layer]")) continue;
        // DOMTokenList and style setters can notify even for identical writes.
        if (
          record.oldValue !== null &&
          (record.attributeName === "class" ||
            record.attributeName === "style") &&
          node.getAttribute(record.attributeName) === record.oldValue
        )
          continue;
        const moved = this.containedHost(node);
        if (moved) view = true;
        if (node.closest("[data-liquid-overlay]")) {
          // A visibility/class change can start a Web Animation on the
          // excluded ancestor. Continuous style writes already request draws.
          if (moved && record.attributeName !== "style") motionChanged = true;
          continue;
        }
        const host = node.closest<HTMLElement>("[data-liquid-host]");
        if (
          !host &&
          moved &&
          node !== this.root &&
          placementChange(record) &&
          glassOnlyWrapper(node, moved)
        )
          continue;
        if (host) {
          if (host.dataset.liquidMode === "sharp") {
            view = true;
            continue;
          }
          const current = hasCapturedAppearance(host),
            previous = this.appearance.get(host) ?? true;
          this.appearance.set(host, current);
          if (current !== previous) motionChanged = true;
          if (!current && !previous) {
            view = true;
            continue;
          }
        }
        // Opening one disclosure can move a sibling without changing the
        // outer size. Never sample the previous layout at its new position.
        if (record.attributeName === "open" && node.localName === "details") {
          this.sourceValid = false;
          hardChange = true;
        }
        source = true;
        const changed = regionalChange(record);
        if (changed) regional.push(changed);
        else localChangesOnly = false;
        if (!host) outside = true;
        if (
          record.type === "attributes" &&
          ["src", "srcset", "href"].includes(record.attributeName ?? "")
        )
          hardChange = true;
      }
      if (outside) this.refreshAppearance();
      if (outside || motionChanged) this.detectMotion();
      if (source)
        this.sourceChanged(
          !hardChange,
          localChangesOnly ? regional : undefined,
        );
      if (view) this.queue.viewChanged(true);
    });
    this.mutation.observe(root, {
      subtree: true,
      attributes: true,
      characterData: true,
      childList: true,
      attributeOldValue: true,
      characterDataOldValue: true,
    });
    for (
      let ancestor = root.parentElement;
      ancestor;
      ancestor = ancestor.parentElement
    )
      this.mutation.observe(ancestor, {
        attributes: true,
        attributeFilter: ["class", "style"],
      });
    if (!root.contains(document.head))
      this.mutation.observe(document.head, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    for (const event of [
      "pointerover",
      "pointerout",
      "pointerdown",
      "pointerup",
      "focusin",
      "focusout",
    ])
      root.addEventListener(event, () => this.queue.viewChanged(), opts);
    this.resize = new ResizeObserver((entries) => {
      // Excluded overlays cannot change the captured pixels by resizing.
      if (
        entries.some(
          ({ target }) =>
            target === root || !target.closest("[data-liquid-overlay]"),
        )
      ) {
        if (this.refreshAppearance()) this.detectMotion();
        this.sourceChanged();
      }
      this.queue.viewChanged();
    });
    this.resize.observe(root);
    this.intersection = new IntersectionObserver((entries) => {
      const wasActive = this.active;
      let appeared = false;
      for (const e of entries) {
        for (const v of this.views)
          if (v.host === e.target) {
            appeared ||= e.isIntersecting && !v.visible;
            v.visible = e.isIntersecting;
          }
      }
      this.visibility();
      // Another visible view may keep the queue active through this transition.
      if (appeared && wasActive) this.queue.viewChanged();
    });
    root.addEventListener(
      "load",
      (event) => {
        if (event.target instanceof HTMLImageElement) {
          const image = event.target;
          if (
            !includesCaptureNode(image) ||
            !imageStateChanged(image, this.imageStates.get(image))
          )
            return;
          this.sourceChanged(false, [image]);
          return;
        }
        this.sourceChanged();
      },
      {
        ...opts,
        capture: true,
      },
    );
    root.addEventListener("input", () => this.sourceChanged(), opts);
    root.addEventListener(
      "error",
      (event) => {
        if (
          event.target instanceof HTMLImageElement &&
          includesCaptureNode(event.target)
        )
          this.sourceChanged();
      },
      { ...opts, capture: true },
    );
    const settleMotion = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target && this.containedHost(target)) this.queue.viewChanged();
      const host = target?.closest<HTMLElement>("[data-liquid-host]");
      if (target?.closest("[data-liquid-overlay]")) {
        this.detectMotion();
        return;
      }
      const current = host ? hasCapturedAppearance(host) : true;
      const previous = host ? (this.appearance.get(host) ?? true) : true;
      if (host) this.appearance.set(host, current);
      if (
        host &&
        (host.dataset.liquidMode === "sharp" || (!current && !previous))
      ) {
        if (target === host) this.queue.viewChanged();
      } else this.sourceChanged(true);
      this.detectMotion();
    };
    root.addEventListener("animationstart", () => this.detectMotion(), opts);
    root.addEventListener("transitionrun", () => this.detectMotion(), opts);
    for (const name of [
      "animationend",
      "animationcancel",
      "transitionend",
      "transitioncancel",
    ])
      root.addEventListener(name, settleMotion, opts);
    window.addEventListener(
      "resize",
      () => {
        if (!this.active) {
          this.viewportUpdates.cancel();
          return;
        }
        if (this.refreshAppearance()) this.detectMotion();
        this.viewportUpdates.resize(readLayoutViewport());
        this.queue.viewChanged();
      },
      opts,
    );
    window.addEventListener(
      "scroll",
      (e) => {
        if (
          e.target !== document &&
          e.target !== window &&
          root.contains(e.target as Node)
        )
          this.sourceChanged();
      },
      { ...opts, passive: true, capture: true },
    );
    document.addEventListener(
      "visibilitychange",
      () => this.visibility(),
      opts,
    );
    document.fonts.addEventListener(
      "loadingdone",
      () => this.sourceChanged(),
      opts,
    );
    this.media.addEventListener("change", () => this.detectMotion(), opts);
  }
  add(view: View) {
    this.views.add(view);
    this.appearance.set(view.host, hasCapturedAppearance(view.host));
    this.resize.observe(view.host);
    this.intersection.observe(view.host);
    this.sourceChanged();
    this.visibility();
  }
  attachPresentation(view: View) {
    if (view.presentationSelected) return;
    view.presentationSelected = true;
    if (directOwner || !isViewportAnchored(view.host)) return;
    const fail = (error: Error) => {
      view.canvas.style.visibility = "hidden";
      view.ready = false;
      view.callbacks.onError?.(error);
    };
    view.renderer = new Physical(
      {
        onContextLost: () =>
          fail(new Error("WebGL context lost; waiting for restoration")),
        onContextRestored: () => this.queue.viewChanged(),
        onError: fail,
      },
      view.canvas,
    );
    directOwner = view;
  }
  update(
    view: View,
    next: GlassSettings,
    callbacks: GlassCallbacks,
    canvas?: HTMLCanvasElement,
  ) {
    const changed = Object.keys(next).some(
      (key) =>
        next[key as keyof GlassSettings] !==
        view.settings[key as keyof GlassSettings],
    );
    if (canvas && canvas !== view.canvas) {
      this.contour.adopt(view, canvas);
      this.queue.viewChanged();
    }
    const source =
      view.settings.contentMode !== next.contentMode ||
      view.settings.enabled !== next.enabled ||
      view.settings.maxDpr !== next.maxDpr;
    view.settings = next;
    view.callbacks = callbacks;
    if (!next.enabled) view.canvas.style.visibility = "hidden";
    if (source) this.sourceChanged();
    if (changed) this.queue.viewChanged();
    // Visibility and motion classification read only these source settings.
    // Parent re-renders with new callbacks must not force a style flush
    // through getAnimations().
    if (source) this.visibility();
  }
  remove(view: View) {
    (view.renderer ?? pool)?.forget(view.canvas);
    view.renderer?.dispose();
    if (directOwner === view) directOwner = undefined;
    this.contour.remove(view);
    this.views.delete(view);
    this.appearance.delete(view.host);
    this.resize.unobserve(view.host);
    this.intersection.unobserve(view.host);
    if (!this.views.size) this.dispose();
    else {
      this.sourceChanged();
      this.visibility();
    }
  }
  private visibility() {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    this.active =
      this.contextAvailable &&
      !document.hidden &&
      !connection?.saveData &&
      [...this.views].some((v) => v.visible && v.settings.enabled);
    this.queue.setActive(this.active);
    if (!this.active) {
      this.cancelSettle();
      this.viewportUpdates.cancel();
      this.finishPresentation();
    }
    for (const v of this.views)
      if (!this.active || !v.visible || !v.settings.enabled) {
        this.contour.forget(v);
        (v.renderer ?? pool)?.forget(v.canvas);
        v.canvas.style.visibility = "hidden";
      }
    this.detectMotion();
  }
  private refreshAppearance() {
    let changed = false;
    for (const view of this.views) {
      if (view.settings.contentMode === "sharp") continue;
      const current = hasCapturedAppearance(view.host);
      if (current !== this.appearance.get(view.host)) changed = true;
      this.appearance.set(view.host, current);
    }
    return changed;
  }
  private containedHost(node: Element) {
    for (const { host } of this.views) if (node.contains(host)) return host;
  }
  private placementAnimation(animation: Animation) {
    if (!(animation.effect instanceof KeyframeEffect)) return false;
    return animation.effect
      .getKeyframes()
      .every((frame) =>
        Object.keys(frame).every((key) => placementKeys.has(key)),
      );
  }
  private detectMotion() {
    if (this.motionFrame) {
      cancelAnimationFrame(this.motionFrame);
      this.motionFrame = 0;
    }
    if (!this.active || this.media.matches || this.disposed) return;
    this.animations = this.root
      .getAnimations({ subtree: true })
      .flatMap<Motion>((animation) => {
        if (animation.playState !== "running") return [];
        const target =
          animation.effect instanceof KeyframeEffect
            ? animation.effect.target
            : null;
        if (target instanceof Element) {
          if (target.closest("[data-liquid-layer]")) return [];
          const moved = this.containedHost(target);
          const placement =
            moved &&
            animation.effect instanceof KeyframeEffect &&
            affectsRimGeometry(animation.effect.getKeyframes())
              ? target
              : undefined;
          if (target.closest("[data-liquid-overlay]"))
            return moved
              ? [{ animation, source: false, view: true, placement }]
              : [];
          const host = target.closest<HTMLElement>("[data-liquid-host]");
          if (
            host &&
            (host.dataset.liquidMode === "sharp" ||
              (!hasCapturedAppearance(host) &&
                this.placementAnimation(animation)))
          )
            return target === host
              ? [{ animation, source: false, view: true, placement }]
              : [];
          if (moved) {
            const source =
              target === this.root ||
              !this.placementAnimation(animation) ||
              !glassOnlyWrapper(target, moved);
            return [{ animation, source, view: true, placement }];
          }
        }
        return [{ animation, source: true, view: false }];
      });
    if (this.animations.some((motion) => motion.view)) this.queue.viewChanged();
    if (this.animations.length)
      this.motionFrame = requestAnimationFrame(() => this.tickMotion());
  }
  private tickMotion() {
    this.motionFrame = 0;
    if (this.disposed || !this.active || this.media.matches) return;
    const running = this.animations.filter(
      ({ animation }) => animation.playState === "running",
    );
    if (running.some((a) => a.source)) this.sourceChanged(true);
    // Include the final pose, even for a Web Animation with no CSS end event.
    if (this.animations.some((a) => a.view)) this.queue.viewChanged();
    this.animations = running;
    if (running.length)
      this.motionFrame = requestAnimationFrame(() => this.tickMotion());
  }
  private sourceChanged(continuous = false, elements?: Element[]) {
    if (
      this.liveSource &&
      this.liveSourceAllowed &&
      elements?.length &&
      permitsRegionalCapture(document)
    ) {
      if (
        elements.includes(this.liveSource.image) &&
        !this.pendingPresentation &&
        this.active
      ) {
        let resolve!: () => void;
        const promise = new Promise<void>((done) => {
          resolve = done;
        });
        this.pendingPresentation = { promise, resolve };
      }
      for (const element of elements)
        if (element !== this.liveSource.image)
          this.templateChanges.add(element);
      this.queue.viewChanged();
      // The selected decoded image is a live input. Text changes in the same
      // batch still refresh the browser-painted template asynchronously.
      if (elements.every((element) => element === this.liveSource!.image))
        return;
    } else {
      this.liveSourceAllowed = false;
      this.templateChanges.clear();
      this.finishPresentation();
    }
    this.queue.sourceChanged(
      continuous && !this.preparingLiveSource && !this.liveSource,
    );
  }
  private finishPresentation() {
    this.pendingPresentation?.resolve();
    this.pendingPresentation = undefined;
  }
  private async capture(): Promise<Snapshot> {
    const start = performance.now();
    this.imageStates = new WeakMap(
      [...this.root.querySelectorAll("img")]
        .filter(includesCaptureNode)
        .map((image) => [image, rememberImageState(image)]),
    );
    const size = backdropSize(this.root);
    const requested = Math.max(
      ...[...this.views]
        .filter((v) => v.visible && v.settings.enabled)
        .map((v) => Math.min(devicePixelRatio || 1, v.settings.maxDpr)),
      0.5,
    );
    const pixelRatio = boundedPixelRatio(size.width, size.height, requested);
    const width = Math.max(1, Math.floor(size.width * pixelRatio));
    const height = Math.max(1, Math.floor(size.height * pixelRatio));
    const options = {
      // Optimizers such as Next Image identify distinct resources in the query.
      includeQueryParams: true,
      pixelRatio,
      filter: includesCaptureNode,
    };
    const image =
      !this.animations.some((animation) => animation.source) &&
      permitsRegionalCapture(document)
        ? findLiveImage(this.root)
        : undefined;
    this.preparingLiveSource = Boolean(image);
    let liveSource =
      this.liveSource &&
      image === this.liveSource.image &&
      this.liveSourceAllowed
        ? await this.liveSource.refresh(options, [...this.templateChanges])
        : undefined;
    if (this.abort.signal.aborted) {
      liveSource?.dispose();
      this.abort.signal.throwIfAborted();
    }
    if (!liveSource && image) {
      liveSource = await LiveMediaSource.create(this.root, image, options);
      if (this.abort.signal.aborted) {
        liveSource?.dispose();
        this.abort.signal.throwIfAborted();
      }
    }
    const canvas =
      liveSource?.canvas ?? (await captureBackdrop(this.root, options));
    return {
      canvas,
      layout: size,
      width,
      height,
      liveSource,
      duration: performance.now() - start,
      startedAt: start,
    };
  }
  private commit(snapshot: Snapshot) {
    const previous = this.texture?.image;
    if (
      this.texture &&
      this.texture.image.width === snapshot.width &&
      this.texture.image.height === snapshot.height
    ) {
      this.texture.image = snapshot.canvas;
      this.texture.needsUpdate = true;
    } else {
      this.texture?.dispose();
      // sRGB, mipmapped (LinearMipmapLinear), anisotropy 1: three's settings.
      this.texture = new CanvasTexture(snapshot.canvas, "srgb");
    }
    releaseSource(previous, this.liveSource);
    this.liveSource = snapshot.liveSource;
    if (this.liveSource)
      this.liveSource.onImageReady = () => this.queue.viewChanged();
    this.liveSourceAllowed = Boolean(this.liveSource);
    this.preparingLiveSource = false;
    this.templateChanges.clear();
    this.captures++;
    if (this.liveSource)
      this.imageStates.set(
        this.liveSource.image,
        rememberImageState(this.liveSource.image),
      );
    if (this.refreshAppearance()) this.detectMotion();
    this.sourceMs = snapshot.duration;
    this.sourceStartedAt = snapshot.startedAt;
    this.capturedSize = snapshot.layout;
    this.sourceValid = true;
  }
  private settleTimer?: ReturnType<typeof setTimeout>;
  private scheduleSettle = (delay: number) => {
    if (this.settleTimer !== undefined) return;
    this.settleTimer = setTimeout(() => {
      this.settleTimer = undefined;
      if (this.active && !this.disposed) this.queue.viewChanged();
    }, Math.ceil(delay));
  };
  private cancelSettle() {
    clearTimeout(this.settleTimer);
    this.settleTimer = undefined;
  }
  private render() {
    if (!this.texture || !this.sourceValid || !this.active || this.disposed)
      return;
    try {
      // A render may run before ResizeObserver or while a replacement
      // snapshot is decoding. Keep the last good canvas until sizes agree.
      // Compare CSS dimensions, not DPR-scaled pixels or transformed bounds.
      const size = backdropSize(this.root);
      if (
        this.capturedSize?.width !== size.width ||
        this.capturedSize.height !== size.height
      ) {
        this.sourceValid = false;
        this.sourceChanged();
        return;
      }
      let mediaReady = false;
      if (this.liveSource && this.liveSourceAllowed) {
        const result = this.liveSource.render();
        mediaReady = result === "updated" || result === "unchanged";
        if (result === "updated") {
          this.texture.needsUpdate = true;
          this.imageStates.set(
            this.liveSource.image,
            rememberImageState(this.liveSource.image),
          );
        } else if (result === "unsupported") this.sourceChanged();
      }
      const moving = this.animations.flatMap(({ animation, placement }) =>
        placement && animation.playState === "running" ? [placement] : [],
      );
      const active = [];
      for (const view of this.views) {
        if (!view.settings.enabled) continue;
        const animating = moving.some((node) => node.contains(view.host));
        // A newly revealed surface can start animating one frame before
        // IntersectionObserver reports the change. Draw its first pose now.
        if (!view.visible) {
          if (!animating) continue;
          const r = view.host.getBoundingClientRect();
          if (
            !r.width ||
            !r.height ||
            r.right <= 0 ||
            r.bottom <= 0 ||
            r.left >= innerWidth ||
            r.top >= innerHeight
          )
            continue;
        }
        if (view.settings.engine === "physical") this.attachPresentation(view);
        active.push({ view, animating });
      }
      if (
        active.some(
          ({ view }) => view.settings.engine === "physical" && !view.renderer,
        )
      )
        pool ??= new Physical({
          onContextLost: () => {
            for (const group of groups.values()) {
              group.contextAvailable = false;
              group.fail(
                new Error("WebGL context lost; waiting for restoration"),
              );
              group.visibility();
            }
          },
          onContextRestored: () => {
            for (const group of groups.values()) {
              group.contextAvailable = true;
              group.sourceChanged();
              group.queue.viewChanged();
              group.visibility();
            }
          },
          onError: (error) => {
            for (const group of groups.values()) group.fail(error);
          },
        });
      const now = performance.now();
      const batch: SurfaceDraw[] = [];
      const pending = [];
      const snapshot = {
        image: this.texture.image,
        revision: this.texture.version,
        bounds: this.root.getBoundingClientRect(),
      };
      for (const { view, animating } of active) {
        const result =
          view.settings.engine === "contour"
            ? this.contour.draw(
                view,
                snapshot,
                now,
                animating,
                this.scheduleSettle,
              )
            : (view.renderer ?? pool)?.draw(
                view.host,
                view.canvas,
                this.root,
                this.texture,
                view.settings,
                batch,
                view.resolution,
                now,
                animating,
                this.scheduleSettle,
              );
        if (result) pending.push({ view, result });
      }
      pool?.flush(batch);
      for (const { view, result } of pending) {
        if (!this.views.has(view)) continue;
        const { reused, ...timing } = result;
        if (mediaReady) this.finishPresentation();
        if (!reused) view.renders++;
        if (!view.ready) {
          view.ready = true;
          view.callbacks.onReady?.();
        }
        if (performance.now() - view.lastMetrics > 500) {
          view.lastMetrics = performance.now();
          view.callbacks.onMetrics?.({
            renders: view.renders,
            captures: this.captures,
            sourceMs: this.sourceMs,
            sourceAgeMs: performance.now() - this.sourceStartedAt,
            sourceWidth: this.texture.image.width,
            sourceHeight: this.texture.image.height,
            ...timing,
            ...this.queue.metrics,
            backend:
              "backend" in result
                ? (result.backend as "contour-webgl2" | "contour-webgpu")
                : "three-webgl2",
          });
        }
      }
    } catch (e) {
      this.fail(e, false);
    }
  }
  private disposeSource() {
    releaseSource(this.texture?.image, this.liveSource);
    this.liveSource = undefined;
    this.texture?.dispose();
    this.texture = undefined;
  }
  private fail(error: unknown, invalidateSource = true) {
    this.finishPresentation();
    if (invalidateSource) {
      this.sourceValid = false;
      this.disposeSource();
      this.liveSourceAllowed = false;
      this.preparingLiveSource = false;
      this.imageStates = new WeakMap();
    }
    const e =
      error instanceof Error ? error : new Error("Background capture failed");
    for (const view of this.views) {
      (view.renderer ?? pool)?.forget(view.canvas);
      view.canvas.style.visibility = "hidden";
      view.ready = false;
      notifyError(view.callbacks, e);
    }
  }
  private dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.finishPresentation();
    this.cancelSettle();
    this.contour.dispose();
    this.queue.dispose();
    this.viewportUpdates.dispose();
    this.abort.abort();
    this.mutation.disconnect();
    this.resize.disconnect();
    this.intersection.disconnect();
    this.disposeSource();
    if (this.motionFrame) cancelAnimationFrame(this.motionFrame);
    groups.delete(this.root);
    if (!groups.size) {
      pool?.dispose();
      pool = undefined;
    }
  }
}
export function mountGlass(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  settings: GlassSettings,
  callbacks: GlassCallbacks,
  legacy?: typeof RendererPool,
  source?: GlassOptions["getBackdrop"],
  replaceCanvas?: () => void,
): GlassHandle {
  if (legacy) Physical = legacy;
  if (
    source &&
    settings.engine === "contour" &&
    settings.contentMode === "sharp"
  )
    return mountSource(
      host,
      canvas,
      settings,
      callbacks,
      source,
      replaceCanvas,
    );

  const root = findBackdrop(host);
  let group = groups.get(root);
  if (!group) {
    group = new Backdrop(root);
    groups.set(root, group);
  }
  const view: View = {
    resolution: new SurfaceResolution(),
    host,
    canvas,
    settings,
    callbacks,
    visible: true,
    ready: false,
    renders: 0,
    lastMetrics: -Infinity,
    replaceCanvas,
  };
  group.add(view);
  let disposed = false;
  return {
    update(next, cb, _source, replacement) {
      if (!disposed) group.update(view, next, cb, replacement);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.remove(view);
    },
  };
}
