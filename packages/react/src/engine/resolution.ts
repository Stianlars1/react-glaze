export const MAX_PIXELS = 2_097_152;
export const MAX_DIMENSION = 4096;

export function boundedPixelRatio(
  width: number,
  height: number,
  requested: number,
) {
  return Math.min(
    requested,
    MAX_DIMENSION / Math.max(1, width, height),
    Math.sqrt(MAX_PIXELS / Math.max(1, width * height)),
  );
}
export function backdropSize(root: HTMLElement) {
  const style = getComputedStyle(root);
  return {
    width:
      root.clientWidth +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.borderRightWidth),
    height:
      root.clientHeight +
      parseFloat(style.borderTopWidth) +
      parseFloat(style.borderBottomWidth),
  };
}

export function drawingBufferSize(
  currentWidth: number,
  currentHeight: number,
  width: number,
  height: number,
  budget = MAX_PIXELS,
) {
  const grownWidth = Math.max(currentWidth, width),
    grownHeight = Math.max(currentHeight, height);
  return grownWidth * grownHeight <= budget
    ? { width: grownWidth, height: grownHeight }
    : { width, height };
}

// Stay at native resolution on small controls. Large moving surfaces share a
// smaller per-surface budget until placement settles, even on a static source.
export const SETTLE_MS = 64;
const MOVING_PIXELS = 114_688;
export class SurfaceResolution {
  private previous?: { x: number; y: number; width: number; height: number };
  private settleAt = 0;

  ratio(
    width: number,
    height: number,
    requested: number,
    rect: DOMRect,
    root: DOMRect,
    now: number,
    animating: boolean,
    schedule: (delay: number) => void,
  ) {
    const full = boundedPixelRatio(width, height, requested);
    const area = width * height;
    if (area <= 16_384) return full;
    const moving = Math.max(1, Math.min(1.5, Math.sqrt(MOVING_PIXELS / area)));
    if (full <= moving) return full;

    const x = rect.left - root.left,
      y = rect.top - root.top;
    const p = this.previous;
    if (
      animating ||
      (p &&
        (Math.abs(x - p.x) >= 1 / 64 ||
          Math.abs(y - p.y) >= 1 / 64 ||
          Math.abs(rect.width - p.width) >= 1 / 64 ||
          Math.abs(rect.height - p.height) >= 1 / 64))
    )
      this.settleAt = now + SETTLE_MS;
    this.previous = { x, y, width: rect.width, height: rect.height };
    if (now >= this.settleAt) return full;
    schedule(this.settleAt - now);
    return moving;
  }
}
