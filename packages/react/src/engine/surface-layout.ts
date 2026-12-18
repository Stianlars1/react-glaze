import { layoutDimension } from "./geometry-cache.js";

type Bounds = Pick<DOMRect, "left" | "top" | "width" | "height">;

// The canvas inherits the host transform. Its CSS dimensions, mesh and corner
// radii therefore stay in the untransformed border box throughout a zoom.
export function surfaceLayout(
  host: HTMLElement,
  style: CSSStyleDeclaration,
  rect: Bounds,
  root: Bounds,
) {
  let width = parseFloat(style.width),
    height = parseFloat(style.height);
  if (style.boxSizing !== "border-box") {
    width +=
      parseFloat(style.paddingLeft) +
      parseFloat(style.paddingRight) +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.borderRightWidth);
    height +=
      parseFloat(style.paddingTop) +
      parseFloat(style.paddingBottom) +
      parseFloat(style.borderTopWidth) +
      parseFloat(style.borderBottomWidth);
  }
  const layoutWidth = layoutDimension(width || host.offsetWidth || rect.width);
  const layoutHeight = layoutDimension(
    height || host.offsetHeight || rect.height,
  );
  const pad = 24;
  // Project the local overscan into the same viewport space as the backdrop.
  const scaleX = rect.width / layoutWidth,
    scaleY = rect.height / layoutHeight;
  const px = pad * scaleX,
    py = pad * scaleY;
  return {
    layoutWidth,
    layoutHeight,
    pad,
    repeatX: (rect.width + 2 * px) / root.width,
    repeatY: (rect.height + 2 * py) / root.height,
    offsetX: (rect.left - px - root.left) / root.width,
    offsetY: 1 - (rect.top + rect.height + py - root.top) / root.height,
    centerX: (rect.left + rect.width / 2 - root.left - root.width / 2) / scaleX,
    centerY: (root.top + root.height / 2 - rect.top - rect.height / 2) / scaleY,
  };
}
