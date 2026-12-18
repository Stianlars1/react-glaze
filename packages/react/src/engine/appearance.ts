// An empty, unpainted wrapper has no foreground pixels to recapture when it
// moves. Be conservative for DOM content, pseudo-elements and box decoration.
export function hasCapturedAppearance(
  host: HTMLElement,
  excluded?: Element,
): boolean {
  for (const child of host.childNodes) {
    if (child === excluded) continue;
    if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim())
      return true;
    if (
      child instanceof Element &&
      !child.matches("[data-liquid-layer], [data-liquid-overlay]")
    )
      return true;
  }
  const style = getComputedStyle(host);
  if (
    !["transparent", "rgba(0, 0, 0, 0)"].includes(style.backgroundColor) ||
    style.backgroundImage !== "none" ||
    style.boxShadow !== "none" ||
    (style.backdropFilter && style.backdropFilter !== "none")
  )
    return true;
  if (
    [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ].some((value) => parseFloat(value) > 0)
  )
    return true;
  if (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0)
    return true;
  return ["::before", "::after"].some((pseudo) => {
    const style = getComputedStyle(host, pseudo);
    return (
      style.display !== "none" && !["none", "normal"].includes(style.content)
    );
  });
}

// Only skip capture along a transparent chain leading to a single sharp
// surface. A painted sibling or wrapper must still move in the snapshot.
export function glassOnlyWrapper(wrapper: Element, host: HTMLElement) {
  if (
    host.dataset.liquidMode !== "sharp" ||
    host.dataset.liquidEnabled !== "true"
  )
    return false;
  for (let child = host; child.parentElement; child = child.parentElement) {
    const parent = child.parentElement;
    if (hasCapturedAppearance(parent, child)) return false;
    if (parent === wrapper) return true;
  }
  return false;
}
