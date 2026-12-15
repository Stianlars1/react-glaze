import test from "node:test";
import assert from "node:assert/strict";
import { Runner } from "../dist/engine/gl/context.js";

// A WebGL2 stand-in: every method is a no-op that counts its calls, except the few the error paths read.
function fakeGl({ linkFails = () => false } = {}) {
  const calls = new Map();
  const count = (name) => calls.set(name, (calls.get(name) ?? 0) + 1);
  let id = 0;
  const own = {
    VERTEX_SHADER: 35633,
    FRAGMENT_SHADER: 35632,
    LINK_STATUS: 35714,
    SHADER_TYPE: 35663,
    MAX_TEXTURE_SIZE: 3379,
    getParameter: () => 4096,
    isContextLost: () => false,
    createProgram: () => (count("createProgram"), { kind: "program", id: ++id, shaders: [] }),
    createShader: (type) => (count("createShader"), { kind: "shader", id: ++id, type }),
    attachShader: (program, shader) => program.shaders.push(shader),
    getAttachedShaders: (program) => program.shaders,
    getShaderParameter: (shader) => shader.type,
    getProgramParameter: (program) => !linkFails(program),
    deleteShader: () => count("deleteShader"),
    getAttribLocation: () => 0,
    getExtension: (name) => (count(`getExtension:${name}`), name === "WEBGL_lose_context" ? { loseContext: () => count("loseContext") } : {}),
  };
  const gl = new Proxy(own, {
    get: (target, name) => (name in target ? target[name] : () => (count(name), { kind: String(name), id: ++id })),
  });
  return { gl, calls };
}
const canvas = (gl) => ({ getContext: () => gl, addEventListener() {} });

test("a glass program that fails to link is compiled once and throws on every use, as with three", () => {
  let created = false;
  const { gl, calls } = fakeGl({ linkFails: () => created });
  const runner = new Runner(canvas(gl), () => {
    throw new Error("LiquidGlass shader compilation failed");
  });
  created = true;
  const before = calls.get("createProgram") ?? 0;
  assert.throws(() => runner.program("glass", "vertex", "fragment"), /compilation failed/);
  assert.throws(() => runner.program("glass", "vertex", "fragment"), /compilation failed/);
  assert.throws(() => runner.program("glass", "vertex", "fragment"), /compilation failed/);
  assert.equal(calls.get("createProgram") - before, 1, "the failed program is compiled again");
  // three deletes the shaders only after the handler returns; a throwing handler keeps them.
  assert.equal(calls.get("deleteShader") ?? 0, 8, "only the environment stream's own shaders are deleted");
});

test("a morph program that fails to link is reported once and its shaders are deleted", () => {
  let created = false;
  const { gl, calls } = fakeGl({ linkFails: () => created });
  const reports = [];
  const runner = new Runner(canvas(gl), (_gl, program, vertex, fragment) => reports.push([program, vertex, fragment]));
  created = true;
  const deleted = calls.get("deleteShader") ?? 0;
  const first = runner.program("morph", "vertex", "fragment");
  assert.equal(runner.program("morph", "vertex", "fragment"), first);
  assert.equal(reports.length, 1);
  assert.equal(reports[0][1].type, gl.VERTEX_SHADER);
  assert.equal(reports[0][2].type, gl.FRAGMENT_SHADER);
  assert.equal(calls.get("deleteShader") - deleted, 2);
});

test("a failed environment program reaches the shader error handler", () => {
  const { gl } = fakeGl({ linkFails: () => true });
  const reports = [];
  new Runner(canvas(gl), (_gl, program, vertex, fragment) => reports.push([program, vertex, fragment]));
  // The captured studio environment links four programs.
  assert.equal(reports.length, 4);
  for (const [program, vertex, fragment] of reports) {
    assert.deepEqual(program.shaders, [vertex, fragment], "the shaders of the failed program");
    assert.equal(vertex.type, gl.VERTEX_SHADER);
    assert.equal(fragment.type, gl.FRAGMENT_SHADER);
  }
});

test("a throwing handler during the environment replay releases the new context", () => {
  const { gl: failing, calls } = fakeGl({ linkFails: () => true });
  assert.throws(
    () =>
      new Runner(canvas(failing), () => {
        throw new Error("LiquidGlass shader compilation failed");
      }),
    /compilation failed/,
  );
  assert.equal(calls.get("loseContext"), 1);
});

test("context restoration checks the environment programs again and recompiles lazily", () => {
  let failing = false;
  const { gl, calls } = fakeGl({ linkFails: (program) => failing && program.shaders.length > 0 });
  const reports = [];
  const runner = new Runner(canvas(gl), () => reports.push(1));
  runner.program("glass", "vertex", "fragment");
  const compiled = calls.get("createProgram");
  failing = true;
  runner.initialize();
  assert.equal(reports.length, 4, "every environment program of the restored context is checked");
  failing = false;
  runner.program("glass", "vertex", "fragment");
  assert.equal(calls.get("createProgram") - compiled, 5, "four environment programs, then the glass program again");
});
