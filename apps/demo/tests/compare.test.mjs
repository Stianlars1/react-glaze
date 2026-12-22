import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  describe,
  NO_REPORT,
  withMetrics,
} from "../src/components/compare/report.ts";
import {
  BACKDROPS,
  change,
  decodeState,
  DEFAULT_STATE,
  encodeState,
  LOOK_NAMES,
  place,
  PRESET_NAMES,
  settingsOf,
  SLIDERS,
  toJsx,
} from "../src/components/compare/state.ts";

const setups = [...PRESET_NAMES, ...LOOK_NAMES.map((name) => `look:${name}`)];
const decode = (value) => decodeState(JSON.stringify(value));
/** The whole trip through an address, as Copy link and a new tab do it. */
const travel = (state) => {
  const url = new URL("https://react-glaze.app/compare");
  url.searchParams.set("config", encodeState(state));
  return decodeState(new URL(url.href).searchParams.get("config"));
};

test("a shared link restores every setup, value, engine, backdrop and position", () => {
  const changes = Object.fromEntries(
    SLIDERS.map(({ name, min, max, step }) => [name, Number((min + Math.round((max - min) / 3 / step) * step).toFixed(3))]),
  );
  for (const setup of setups)
    for (const backdrop of Object.keys(BACKDROPS)) {
      const state = {
        a: change({ setup, changes: {}, webgl: true }, { ...changes, color: "#12ab9f" }),
        b: { setup, changes: {}, webgl: false },
        backdrop,
        position: place(-0.25, 0.7334),
      };
      assert.deepEqual(travel(state), state);
    }
  assert.deepEqual(travel(DEFAULT_STATE), DEFAULT_STATE);
});

test("a shared link gives the same code, also when the props were changed in another order", () => {
  const start = { setup: "liquid", changes: {}, webgl: false };
  const b = change(change(change(start, { ior: 1.5 }), { roughness: 0.4 }), { color: "#123456" });
  const state = { ...DEFAULT_STATE, b };
  assert.equal(toJsx(travel(state).b), toJsx(b));
  assert.equal(encodeState(travel(state)), encodeState(state));
});

test("a broken link opens the default comparison", () => {
  for (const text of [null, "", "{", "null", "1", "[]", '"liquid"', "%7B", "undefined"])
    assert.deepEqual(decodeState(text), DEFAULT_STATE, String(text));
  for (const value of [
    { a: null, b: [], backdrop: 3, position: "left" },
    { a: { setup: "gold" }, b: { setup: "look:gold", changes: "all" }, backdrop: "toString", position: [] },
    { a: { setup: "__proto__", webgl: "yes" }, b: { setup: 1, webgl: 1 }, backdrop: "__proto__" },
  ])
    assert.deepEqual(decode(value), DEFAULT_STATE, JSON.stringify(value));
});

test("one broken part does not take the rest of the link with it", () => {
  const { a, b, backdrop } = decode({
    a: { setup: "gold", changes: { ior: 1.5 } },
    b: { setup: "prism", changes: { ior: "1.5", jelly: null, color: "red", onClick: "alert(1)", roughness: 0.3 }, webgl: true },
    backdrop: "metal",
  });
  assert.deepEqual(a, { ...DEFAULT_STATE.a, changes: { ior: 1.5 } });
  assert.deepEqual(b, { setup: "prism", changes: { roughness: 0.3 }, webgl: true });
  assert.equal(backdrop, "metal");
});

test("values outside the range of the package are moved to the nearest limit", () => {
  for (const { name, min, max } of SLIDERS) {
    assert.ok(min < max, name);
    for (const [value, limit] of [[-1e9, min], [1e9, max]]) {
      const { a } = decode({ a: { setup: "liquid", changes: { [name]: value } } });
      assert.equal(settingsOf(a)[name], limit, `${name} ${value}`);
      assert.ok(Object.values(a.changes).every((found) => found === limit), name);
    }
  }
  // JSON can carry a number that is too large to be finite.
  assert.deepEqual(decodeState('{"a":{"setup":"liquid","changes":{"ior":1e999}}}').a.changes, {});
  assert.deepEqual(decode({ position: { x: 40, y: -40 } }).position, { x: 1, y: -1 });
  assert.deepEqual(decode({ position: { x: "1", y: null } }).position, { x: 0, y: 0 });
});

test("a value that is moved back to the setup leaves no trace", () => {
  const side = { setup: "look:daylight", changes: {}, webgl: false };
  const moved = change(side, { transmission: 0.8, color: "#ff0000" });
  assert.deepEqual(moved.changes, { transmission: 0.8, color: "#ff0000" });
  assert.deepEqual(change(moved, { transmission: 0.45, color: "#ffffff" }), side);
});

test("the copied code of every setup compiles and has the changed props", () => {
  const sides = setups.map((setup) =>
    change({ setup, changes: {}, webgl: false }, { roughness: 0.4, jelly: 0.2, color: "#123456" }),
  );
  for (const side of sides) {
    const text = toJsx(side);
    for (const part of ["roughness={0.4}", "jelly={0.2}", 'color="#123456"', 'shape="pill"'])
      assert.ok(text.includes(part), `${side.setup}: ${part}`);
  }
  const root = fileURLToPath(new URL("../", import.meta.url));
  const file = `${root}src/copied-compare.check.tsx`;
  const code = `import { LiquidGlass } from "react-glaze";\nexport const all = [${[
    ...sides,
    ...setups.map((setup) => ({ setup, changes: {}, webgl: false })),
  ].map(toJsx).join(",\n")}];`;
  const options = {
    ...ts.convertCompilerOptionsFromJson(ts.readConfigFile(`${root}tsconfig.json`, ts.sys.readFile).config.compilerOptions, root).options,
    incremental: false,
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (path) => path === file || fileExists(path);
  host.readFile = (path) => (path === file ? code : readFile(path));
  host.getSourceFile = (path, target) =>
    path === file ? ts.createSourceFile(path, code, target, true) : getSourceFile(path, target);
  const program = ts.createProgram([file], options, host);
  const problems = ts.getPreEmitDiagnostics(program, program.getSourceFile(file));
  assert.deepEqual(problems.map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, " ")), []);
});

test("a reused frame does not replace the time of the last real draw", () => {
  const drawn = withMetrics(NO_REPORT, { backend: "contour-webgpu", renderMs: 2.5 });
  assert.equal(drawn.draw, 2.5);
  const reused = withMetrics(drawn, { backend: "contour-webgpu", renderMs: 0 });
  assert.equal(reused.draw, 2.5);
  assert.equal(withMetrics(NO_REPORT, { backend: "contour-webgpu", renderMs: 0 }).draw, undefined);
  assert.equal(withMetrics(drawn, { backend: "contour-webgl2", renderMs: 0.4 }).draw, 0.4);
});

test("only a lost GPU is called a lost GPU", () => {
  const failed = (error) => describe({ backend: "", calls: 1, error }, false);
  // The three messages of react-glaze 0.4.3.
  for (const error of ["WebGPU device lost: destroyed", "Contour context lost", "WebGL context lost; waiting for restoration"])
    assert.match(failed(error), /^The GPU is gone/);
  for (const error of ["Background capture failed", "WebGL2 unavailable"]) {
    assert.doesNotMatch(failed(error), /GPU is gone/);
    assert.ok(failed(error).includes(error));
  }
  assert.equal(describe(undefined, false), "Starting.");
  assert.equal(describe(NO_REPORT, false), "Starting.");
});
