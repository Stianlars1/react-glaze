import test from "node:test";
import assert from "node:assert/strict";

// Minimal browser surface for mounting one glass view without rendering it.
const noop = () => {};
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}
let animationQueries = 0;
function element(parent = null) {
  return Object.assign(new EventTarget(), {
    parentElement: parent,
    childNodes: [],
    dataset: {},
    style: {},
    clientWidth: 320,
    clientHeight: 200,
    contains: () => false,
    querySelectorAll: () => [],
    getAnimations: () => {
      animationQueries++;
      return [];
    },
  });
}
function installBrowser(t) {
  const body = element();
  const browser = {
    window: Object.assign(new EventTarget(), { scrollX: 0, scrollY: 0 }),
    document: Object.assign(new EventTarget(), {
      body,
      head: element(),
      documentElement: { clientWidth: 320, clientHeight: 200 },
      hidden: false,
      fonts: Object.assign(new EventTarget(), { ready: Promise.resolve() }),
    }),
    devicePixelRatio: 1,
    MutationObserver: Observer,
    ResizeObserver: Observer,
    IntersectionObserver: Observer,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: noop,
    matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
    getComputedStyle: () => ({
      backgroundColor: "rgb(0, 0, 0)",
      opacity: "1",
    }),
  };
  const saved = Object.keys(browser).map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ]);
  Object.assign(globalThis, browser);
  t.after(() => {
    for (const [key, descriptor] of saved)
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
  });
  return body;
}

test("new callback identities do not query the backdrop's animations", async (t) => {
  const body = installBrowser(t);
  const { mountGlass } = await import("../dist/engine/index.js");
  const { REFERENCE } = await import("../dist/presets.js");
  const root = element(body),
    host = element(root),
    canvas = element(host);
  const handle = mountGlass(host, canvas, { ...REFERENCE }, {});
  try {
    const mounted = animationQueries;
    assert.ok(mounted > 0, "mounting checks running animations once");
    // A parent re-render with inline callbacks and unchanged settings.
    for (let i = 0; i < 5; i++)
      handle.update(
        { ...REFERENCE },
        { onReady: () => {}, onMetrics: () => {} },
      );
    assert.equal(animationQueries, mounted);
    // A content mode change reclassifies the host's running animations.
    handle.update({ ...REFERENCE, contentMode: "refracted" }, {});
    assert.equal(animationQueries, mounted + 1);
    // Enabling and disabling still reconsider visibility and motion.
    handle.update(
      { ...REFERENCE, contentMode: "refracted", enabled: false },
      {},
    );
    assert.equal(canvas.style.visibility, "hidden");
    handle.update({ ...REFERENCE }, {});
    assert.equal(animationQueries, mounted + 2);
  } finally {
    // Before the browser globals are restored by t.after.
    handle.dispose();
  }
});
