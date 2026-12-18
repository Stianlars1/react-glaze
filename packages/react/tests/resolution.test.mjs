import test from "node:test";
import assert from "node:assert/strict";
import { boundedPixelRatio } from "../dist/engine/resolution.js";
import { surfaceLayout } from "../dist/engine/surface-layout.js";

test("a scaled ancestor changes projected sampling without shrinking the local glass", () => {
  const root = { left: 10, top: 20, width: 1000, height: 500 };
  const style = { boxSizing: "border-box", width: "400px", height: "100px" };
  const rect = { left: 510, top: 220, width: 200, height: 50 };
  const box = surfaceLayout({}, style, rect, root);
  assert.equal(box.layoutWidth, 400);
  assert.equal(box.layoutHeight, 100);
  assert.equal(box.repeatX, 224 / 1000);
  assert.equal(box.repeatY, 74 / 500);
  assert.equal(box.offsetX, 488 / 1000);
  assert.equal(box.offsetY, 1 - 262 / 500);
  assert.equal(box.centerX, 200);
  assert.equal(box.centerY, 50);
});

test("retina sources follow the view budget and large roots have bounded texture memory", () => {
  assert.equal(boundedPixelRatio(390, 720, 1.5), 1.5);
  for (const [w, h] of [
    [1200, 720],
    [4000, 8000],
    [390, 60000],
  ]) {
    const ratio = boundedPixelRatio(w, h, 2);
    assert.ok(w * h * ratio * ratio <= 2097152 + 1e-5);
    assert.ok(Math.max(w, h) * ratio <= 4096 + 1e-5);
  }
});

test("mixed surface sizes reuse a drawing buffer while pathological aspect ratios stay bounded", async () => {
  const { drawingBufferSize } = await import("../dist/engine/resolution.js");
  let buffer = { width: 0, height: 0 };
  for (const [w, h] of [
    [228, 120],
    [254, 132],
    [280, 144],
    [358, 180],
  ])
    buffer = drawingBufferSize(buffer.width, buffer.height, w, h);
  assert.deepEqual(buffer, { width: 358, height: 180 });
  assert.deepEqual(
    drawingBufferSize(buffer.width, buffer.height, 228, 120),
    buffer,
  );
  assert.deepEqual(drawingBufferSize(4000, 100, 100, 4000), {
    width: 100,
    height: 4000,
  });
});

test("a moving rail settles at Retina without degrading a small control or exceeding a custom cap", async () => {
  const { SurfaceResolution, SETTLE_MS } =
    await import("../dist/engine/resolution.js");
  const quality = new SurfaceResolution();
  const origin = { left: 0, top: 0, width: 1170, height: 196 };
  const timers = [];
  const ratio = (time, x, width = 1218, max = 2) =>
    quality.ratio(
      width,
      width === 1218 ? 244 : 80,
      max,
      { ...origin, left: x },
      origin,
      time,
      false,
      (ms) => timers.push(ms),
    );
  assert.equal(ratio(0, 0), 2);
  assert.ok(ratio(16, 10) < 2);
  assert.deepEqual(timers, [SETTLE_MS]);
  assert.equal(ratio(16 + SETTLE_MS, 10), 2);
  assert.equal(ratio(200, 20, 80), 2);
  assert.equal(ratio(220, 30, 1218, 1), 1);
});

test("the atlas submits adjacent surfaces before copying and flushes before overflowing", async () => {
  const { drawAtlas } = await import("../dist/engine/atlas.js");
  const events = [];
  const job = (width, height) => ({
    width,
    height,
    draw: (x, y) => events.push(["draw", x, y]),
    present: (x, y) => events.push(["copy", x, y]),
  });
  drawAtlas([job(1000, 900), job(500, 500), job(1200, 700)], 0, (w, h) =>
    events.push(["buffer", w, h]),
  );
  assert.deepEqual(events, [
    ["buffer", 1200, 1600],
    ["draw", 0, 0],
    ["draw", 0, 900],
    ["copy", 0, 0],
    ["copy", 0, 900],
    ["buffer", 500, 500],
    ["draw", 0, 0],
    ["copy", 0, 0],
  ]);
});
