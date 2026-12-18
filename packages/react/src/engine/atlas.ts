import { MAX_PIXELS, MAX_DIMENSION } from "./resolution.js";

export interface SurfaceDraw {
  width: number;
  height: number;
  draw(x: number, y: number): void;
  present(x: number, y: number): void;
}

// Draw all non-overlapping viewports before the first canvas copy. Otherwise
// WebKit can wait for the GPU separately after every surface. The atlas lives
// only for this flush and uses the existing bounded WebGL drawing buffer.
export function drawAtlas(
  jobs: SurfaceDraw[],
  bufferWidth: number,
  resize: (width: number, height: number) => void,
) {
  if (!jobs.length) return;
  const tiles: { job: SurfaceDraw; x: number; y: number }[] = [];
  let x = 0,
    y = 0,
    width = 0,
    height = 0;
  const flush = () => {
    resize(width, height);
    for (const tile of tiles) tile.job.draw(tile.x, tile.y);
    for (const tile of tiles) tile.job.present(tile.x, tile.y);
    tiles.length = x = y = width = height = 0;
  };
  // Tallest first keeps each shelf as short as possible. Each individual
  // surface is already constrained by boundedPixelRatio.
  jobs.sort((a, b) => b.height - a.height);
  const shelf = jobs.reduce(
    (w, job) => Math.max(w, job.width),
    Math.max(bufferWidth, 1536),
  );
  // Prefer another page to shrinking a warm buffer and growing it again
  // when alternating a landscape rail with several taller panels.
  const pageHeight = Math.min(
    MAX_DIMENSION,
    Math.floor(MAX_PIXELS / Math.max(1, bufferWidth)),
  );
  for (const job of jobs) {
    if (x + job.width > shelf) {
      x = 0;
      y = height;
    }
    if (
      tiles.length &&
      (y + job.height > pageHeight ||
        Math.max(width, x + job.width) * Math.max(height, y + job.height) >
          MAX_PIXELS)
    )
      flush();
    tiles.push({ job, x, y });
    x += job.width;
    width = Math.max(width, x);
    height = Math.max(height, y + job.height);
  }
  flush();
}
