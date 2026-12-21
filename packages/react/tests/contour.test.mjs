import test from "node:test";
import assert from "node:assert/strict";

// A fake GPU and just enough DOM to drive the Contour engine frame by frame.
const noop = () => {};
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}
function install(t) {
  // Views are disposed while the fake browser is still there.
  const cleanups = [];
  t.after(() => cleanups.reverse().forEach((clean) => clean()));
  const gpu = { devices: [], draws: 0, mips: 0, requests: 0, available: true, onDevice: noop };
  const device = () => {
    let lose;
    const d = {
      destroyed: false,
      lost: new Promise((resolve) => (lose = resolve)),
      lose: () => lose({ message: "test" }),
      destroy() {
        d.destroyed = true;
        lose({ message: "destroyed" });
      },
      createShaderModule: () => ({}),
      createRenderPipelineAsync: async () => ({ getBindGroupLayout: noop, main: true }),
      createRenderPipeline: () => ({ getBindGroupLayout: noop }),
      createSampler: () => ({}),
      createBuffer: () => ({ destroy: noop }),
      createBindGroup: () => ({}),
      createTexture: ({ size, mipLevelCount, format }) => ({
        width: size[0], height: size[1], mipLevelCount, format,
        createView: () => ({}), destroy: noop,
      }),
      createCommandEncoder: () => ({
        beginRenderPass: () => ({
          setPipeline: (p) => (p.main ? gpu.draws++ : gpu.mips++),
          setBindGroup: noop, draw: noop, end: noop,
        }),
        finish: noop,
      }),
      queue: { copyExternalImageToTexture: noop, writeBuffer: noop, submit: noop },
    };
    gpu.devices.push(d);
    gpu.onDevice(d);
    return d;
  };
  const frames = [];
  const globals = {
    navigator: {
      gpu: {
        requestAdapter: async () => ++gpu.requests && gpu.available ? { requestDevice: async () => device() } : null,
        getPreferredCanvasFormat: () => "bgra8unorm",
      },
    },
    window: new EventTarget(),
    matchMedia: () => ({ matches: false }),
    devicePixelRatio: 1, innerWidth: 1000, innerHeight: 1000,
    HTMLImageElement: class {},
    IntersectionObserver: Observer,
    requestAnimationFrame: (f) => frames.push(f),
    cancelAnimationFrame: noop,
    getComputedStyle: () => ({
      boxSizing: "border-box", width: "200px", height: "100px",
      borderLeftWidth: "0px", borderTopWidth: "0px",
      borderTopLeftRadius: "20px", borderTopRightRadius: "20px",
      borderBottomRightRadius: "20px", borderBottomLeftRadius: "20px",
    }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    cleanups.push(() => saved ? Object.defineProperty(globalThis, key, saved) : delete globalThis[key]);
  }
  const wait = setTimeout; // a test may mock the global one
  const frame = async () => {
    // Module imports and device promises settle between frames.
    await new Promise((r) => wait(r, 15));
    for (const f of frames.splice(0)) f(performance.now());
  };
  return { gpu, cleanups, run: async (n) => { while (n--) await frame(); } };
}
const rect = { left: 10, top: 10, right: 210, bottom: 110, width: 200, height: 100 };
const pane = () => ({
  host: { tagName: "DIV", getBoundingClientRect: () => rect },
  canvas: {
    dataset: {}, style: {}, width: 0, height: 0,
    getContext: (type) => type === "2d"
      ? { clearRect: noop, drawImage: noop }
      : { configure: noop, unconfigure: noop, getCurrentTexture: () => ({ createView: noop }) },
  },
});
const image = { width: 64, height: 32 };
const backdrop = () => ({ image, bounds: { left: 0, top: 0, width: 640, height: 320 }, revision: 1 });

async function mount({ cleanups }, props = {}, source = backdrop, extra) {
  const { mountSource } = await import("../dist/engine/contour/live.js");
  const { resolveSettings } = await import("../dist/presets.js");
  const log = [];
  const p = pane(), settings = resolveSettings({ preset: "liquid", ...props });
  const callbacks = { onReady: () => log.push("ready"), onError: () => log.push("error") };
  const handle = mountSource(p.host, p.canvas, settings, callbacks, source, extra);
  cleanups.push(() => handle.dispose());
  return { ...p, handle, log, settings, callbacks };
}

test("a lost GPU is acquired again and the glass repaints", async (t) => {
  const env = install(t), { gpu, run } = env;
  const view = await mount(env);
  await run(4);
  assert.deepEqual(view.log, ["ready"]);
  const before = gpu.draws;
  gpu.devices[0].lose();
  await run(6);
  assert.equal(gpu.devices.length, 2);
  assert.deepEqual(view.log, ["ready", "error", "ready"]);
  assert.ok(gpu.draws > before);
  assert.equal(view.canvas.style.visibility, "visible");
});

test("glass asks for an unused canvas when the other backend takes over", async (t) => {
  const env = install(t), { run } = env;
  let replaced = 0;
  const view = await mount(env, {}, backdrop, () => replaced++);
  view.canvas.dataset.renderer = "contour-webgl2";
  await run(4);
  assert.ok(replaced > 0);
  assert.deepEqual(view.log, []);
});

test("an inline backdrop callback keeps one device and is still the one that is read", async (t) => {
  const env = install(t), { gpu, run } = env;
  const view = await mount(env);
  await run(4);
  let reads = 0;
  for (let i = 0; i < 10; i++) {
    view.handle.update(view.settings, view.callbacks, () => (reads++, backdrop()));
    await run(1);
  }
  await run(2);
  assert.equal(gpu.devices.length, 1);
  assert.equal(gpu.devices[0].destroyed, false);
  assert.deepEqual(view.log, ["ready"]);
  assert.ok(reads > 0);
});

test("panes that share a callback can move to a new one without a new device", async (t) => {
  const env = install(t), { gpu, run } = env;
  const a = await mount(env), b = await mount(env);
  await run(4);
  const next = () => backdrop();
  a.handle.update(a.settings, a.callbacks, next);
  b.handle.update(b.settings, b.callbacks, next);
  await run(4);
  assert.equal(gpu.devices.length, 1);
  assert.equal(gpu.devices[0].destroyed, false);
  assert.deepEqual([a.log, b.log], [["ready"], ["ready"]]);
  a.handle.dispose();
  b.handle.dispose();
  assert.equal(gpu.devices[0].destroyed, true);
});

test("only frosted glass builds mip levels", async (t) => {
  const env = install(t), { gpu, run } = env;
  const clear = await mount(env);
  await run(4);
  assert.ok(gpu.draws > 0);
  assert.equal(gpu.mips, 0);
  clear.handle.dispose();
  await mount(env, { preset: "frosted" });
  await run(4);
  assert.equal(gpu.mips, 6);
});

test("a device that is lost before it can be used is replaced", async (t) => {
  const env = install(t), { gpu, run } = env;
  const view = await mount(env);
  await run(4);
  gpu.onDevice = (d) => gpu.devices.length === 2 && d.lose();
  gpu.devices[0].lose();
  await run(50);
  assert.equal(gpu.devices.length, 3);
  assert.equal(view.log.at(-1), "ready");
});

test("a GPU that never comes back is retried a limited number of times", async (t) => {
  const env = install(t), { gpu, run } = env;
  let reads = 0;
  const view = await mount(env, {}, () => (reads++, backdrop()));
  await run(4);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  gpu.available = false;
  gpu.devices[0].lose();
  for (let i = 0; i < 15; i++) {
    await run(3);
    t.mock.timers.tick(30_000);
  }
  await run(3);
  assert.equal(gpu.requests, 9); // the first one, then eight attempts
  assert.equal(view.canvas.style.visibility, "hidden");
  const settled = reads;
  await run(5);
  assert.equal(reads, settled, "the callback is not polled without a backend");
});

test("losses with a healthy period between them do not add up", async (t) => {
  const env = install(t), { gpu, run } = env;
  const real = performance.now.bind(performance);
  let skew = 0;
  t.mock.method(performance, "now", () => real() + skew);
  const view = await mount(env);
  await run(4);
  for (let i = 1; i <= 10; i++) {
    skew += 6_000;
    gpu.devices.at(-1).lose();
    await run(6);
    assert.equal(gpu.devices.length, i + 1, `recovers at once after loss ${i}`);
    assert.equal(view.canvas.style.visibility, "visible");
  }
});

test("a device that is lost again right away is not replaced at once", async (t) => {
  const env = install(t), { gpu, run } = env;
  await mount(env);
  await run(4);
  gpu.devices[0].lose();
  await run(6);
  assert.equal(gpu.devices.length, 2);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  gpu.devices[1].lose();
  await run(3);
  t.mock.timers.tick(499);
  await run(3);
  assert.equal(gpu.devices.length, 2);
  t.mock.timers.tick(1);
  await run(3);
  assert.equal(gpu.devices.length, 3);
});

test("an onError that throws does not stop the recovery of any group", async (t) => {
  const env = install(t), { gpu, run } = env;
  const first = await mount(env), second = await mount(env, {}, () => backdrop());
  await run(4);
  assert.equal(gpu.devices.length, 1);
  first.callbacks.onError = () => {
    throw new Error("from the app");
  };
  const reported = [];
  for (const type of ["unhandledRejection", "uncaughtException"]) {
    const listeners = process.listeners(type);
    process.removeAllListeners(type);
    process.on(type, (e) => reported.push(e.message));
    env.cleanups.push(() => {
      process.removeAllListeners(type);
      listeners.forEach((l) => process.on(type, l));
    });
  }
  gpu.devices[0].lose();
  await run(6);
  assert.deepEqual(reported, ["from the app"], "the app still sees its error");
  assert.equal(gpu.devices.length, 2);
  assert.deepEqual(second.log, ["ready", "error", "ready"]);
  for (const view of [first, second])
    assert.equal(view.canvas.style.visibility, "visible");
});

test("a replaced canvas keeps the backend that asked for it", async (t) => {
  const env = install(t), { gpu, run } = env;
  const fresh = pane().canvas;
  const view = await mount(env, {}, backdrop, () =>
    view.handle.update(view.settings, view.callbacks, undefined, fresh));
  view.canvas.dataset.renderer = "contour-webgl2";
  await run(5);
  assert.equal(gpu.devices.length, 1);
  assert.equal(gpu.devices[0].destroyed, false);
  assert.deepEqual(view.log, ["ready"]);
  assert.equal(fresh.dataset.renderer, "contour-webgpu");
});

test("every pane repaints when a new callback brings another image", async (t) => {
  const env = install(t), { gpu, run } = env;
  const a = await mount(env), b = await mount(env);
  await run(4);
  const before = gpu.draws;
  const other = { width: 64, height: 32 };
  const next = () => ({ ...backdrop(), image: other });
  for (const v of [a, b]) v.handle.update(v.settings, v.callbacks, next);
  await run(3);
  assert.equal(gpu.draws - before, 2);
});

test("a group does not take in a pane that has moved on", async (t) => {
  const env = install(t), { run } = env;
  const a = await mount(env);
  await run(4);
  const reads = [];
  const next = () => (reads.push("next"), backdrop());
  const last = () => (reads.push("last"), backdrop());
  a.handle.update(a.settings, a.callbacks, next);
  const b = await mount(env, {}, next);
  let seen;
  b.callbacks.onReady = () => (seen ??= reads.at(-1));
  b.handle.update(b.settings, b.callbacks, last);
  await run(6);
  assert.equal(seen, "last");
});

test("WebGL2 turns the rim the same way as WebGPU while jelly drags it", async () => {
  // GL counts window rows from the bottom and uv from the top, so its
  // vertical derivative has the opposite sign of the one in WGSL.
  const { shader: glsl } = await import("../dist/engine/contour/glsl.js");
  const { shader: wgsl } = await import("../dist/engine/contour/wgsl.js");
  assert.match(glsl, /vec2\(dFdx\(z\),-dFdy\(z\)\)/);
  assert.match(wgsl, /vec2f\(dpdx\(z\),dpdy\(z\)\)/);
});

test("press lift follows the thumb of UISlider in iOS 26", async (t) => {
  // Measured on iOS 26.5: 37x24 grows to 57.35x37.2 around a fixed center.
  const env = install(t), { gpu, run } = env;
  let clock = 1000, sent;
  t.mock.method(performance, "now", () => clock);
  gpu.onDevice = (d) => (d.queue.writeBuffer = (_b, _o, values) => (sent = values));
  const p = pane();
  p.host = Object.assign(new EventTarget(), p.host, { tagName: "BUTTON", matches: () => false });
  const { mountSource } = await import("../dist/engine/contour/live.js");
  const { resolveSettings } = await import("../dist/presets.js");
  const handle = mountSource(p.host, p.canvas, resolveSettings({ preset: "liquid", pressLift: 1 }), {}, backdrop);
  env.cleanups.push(() => handle.dispose());
  const pointer = (target, type) =>
    target.dispatchEvent(Object.assign(new Event(type), { isPrimary: true, button: 0, pointerId: 1 }));
  const record = async (frames) => {
    const scales = [];
    while (frames--) {
      clock += 10;
      await run(1);
      const [width, height, , , x, y, w, h] = sent;
      assert.ok(Math.abs(w / h - 2) < 1e-3, "both sides grow alike");
      assert.ok(Math.abs(y + h / 2 - height / 2) < 0.01, "the center stays put");
      assert.ok(x >= 0 && y >= 0 && x + w <= width, "nothing is cut off");
      scales.push(h / 100);
    }
    return scales;
  };
  await run(4);
  pointer(p.host, "pointerdown");
  const press = await record(50);
  const top = Math.max(...press), at = press.indexOf(top) * 10;
  assert.ok(Math.abs(top - 1.615) < 0.02, `peak ${top}`);
  assert.ok(at >= 90 && at <= 140, `peak after ${at} ms`);
  assert.ok(Math.abs(press.at(-1) - 1.55) < 0.002);
  pointer(window, "pointerup");
  const release = await record(120);
  assert.ok(Math.abs(Math.min(...release) - 0.975) < 0.01, `low ${Math.min(...release)}`);
  assert.equal(release.at(-1), 1);
});

test("a pane mounted together with a new inline callback joins the running group", async (t) => {
  const env = install(t), { gpu, run } = env;
  const a = await mount(env);
  await run(4);
  const next = () => backdrop();
  a.handle.update(a.settings, a.callbacks, next);
  const b = await mount(env, {}, next);
  await run(5);
  assert.equal(gpu.devices.length, 1);
  assert.equal(gpu.devices[0].destroyed, false);
  assert.deepEqual([a.log, b.log], [["ready"], ["ready"]]);
});

test("WebGL2 takes over with a new canvas, and its scratch buffer stays bounded", async (t) => {
  const env = install(t), { gpu, run } = env;
  let replaced = 0;
  const first = await mount(env, {}, backdrop, () => replaced++);
  await run(4);
  const gl = new Proxy({}, { get: (_, key) => /^[A-Z_\d]+$/.test(String(key)) ? key : () => ({}) });
  let resizes = 0;
  const sheet = Object.assign(new EventTarget(), { getContext: () => gl });
  for (const side of ["width", "height"]) {
    let value = 300;
    Object.defineProperty(sheet, side, { get: () => value, set: (v) => { value = v; resizes++; } });
  }
  globalThis.document = { createElement: () => sheet };
  env.cleanups.unshift(() => delete globalThis.document);
  gpu.available = false;
  gpu.devices[0].lose();
  await run(5);
  assert.ok(replaced > 0);
  assert.notEqual(first.log.at(-1), "ready");
  first.handle.dispose();

  const { webgl } = await import("../dist/engine/contour/webgl.js");
  const backend = webgl(noop);
  resizes = 0;
  for (let i = 0; i < 10; i++)
    for (const [w, h] of [[3456, 128], [560, 2100]])
      backend.draw(first.canvas, { material: [0, 1, 1, 0] }, w, h);
  assert.equal(resizes, 2); // one side for each pane, then never again
  let peak = 0;
  for (const [w, h] of [[4096, 128], [128, 4096], [4096, 128]]) {
    backend.draw(first.canvas, { material: [0, 1, 1, 0] }, w, h);
    peak = Math.max(peak, sheet.width * sheet.height);
    assert.ok(sheet.width >= w && sheet.height >= h);
  }
  assert.ok(peak <= 4 * 2_097_152, "extreme shapes do not keep a huge buffer");
  backend.dispose();
});
