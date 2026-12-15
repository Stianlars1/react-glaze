import test from "node:test";
import assert from "node:assert/strict";
import { Runner } from "../dist/engine/gl/context.js";

const TEXTURE0 = 0x84c0;
const MAX_COMBINED_TEXTURE_IMAGE_UNITS = 0x8b4d;
// A WebGL2 stand-in that rejects texture units the "device" does not have, as a real context does.
function fakeGl(units, attributes = { position: 0, uv: 2, faceIndex: 3 }) {
  const active = [];
  const enabled = [];
  const pointers = [];
  const own = {
    TEXTURE0,
    MAX_COMBINED_TEXTURE_IMAGE_UNITS,
    MAX_TEXTURE_SIZE: 0x0d33,
    LINK_STATUS: 0x8b82,
    getParameter: (name) => (name === MAX_COMBINED_TEXTURE_IMAGE_UNITS ? units : 4096),
    isContextLost: () => false,
    getProgramParameter: () => true,
    activeTexture: (unit) => {
      if (unit - TEXTURE0 >= units) throw new Error(`INVALID_ENUM: texture unit ${unit - TEXTURE0} out of range`);
      active.push(unit - TEXTURE0);
    },
    getAttribLocation: (program, name) => {
      assert.ok(program, `attribute ${name} is looked up in a program`);
      return attributes[name] ?? -1;
    },
    enableVertexAttribArray: (index) => enabled.push(index),
    vertexAttribPointer: (index, size) => pointers.push([index, size]),
  };
  const gl = new Proxy(own, { get: (target, name) => (name in target ? target[name] : () => ({})) });
  return { gl, active, enabled, pointers };
}

for (const units of [16, 32, 64]) {
  test(`the environment replay uses the device's spare texture unit (${units} units), like three`, () => {
    const { gl, active } = fakeGl(units);
    new Runner({ getContext: () => gl, addEventListener() {} }, () => {});
    assert.ok(active.includes(units - 1), `unit ${units - 1} is used`);
    assert.ok(active.every((unit) => unit < units));
  });
}

// three reads attribute locations back with getAttribLocation after linking; only "position" is bound (to 0).
// A driver may assign the others differently, so the replay must not carry SwiftShader's numbers.
test("the environment replay uses the driver's attribute locations, like three", () => {
  const { gl, enabled, pointers } = fakeGl(16, { position: 0, uv: 1, faceIndex: 2 });
  new Runner({ getContext: () => gl, addEventListener() {} }, () => {});
  assert.deepEqual([...new Set(enabled)].sort(), [0, 1, 2]);
  // uv has two components, faceIndex one (three's PMREM geometry).
  assert.deepEqual(
    [...new Set(pointers.map((p) => p.join(":")))].sort(),
    ["0:3", "1:2", "2:1"],
  );
});

test("the environment replay looks attribute locations up in the program in use", () => {
  // The driver swaps uv and faceIndex between programs, by link order.
  const linked = new Map();
  let current = null;
  const where = (program) => (linked.get(program) % 2 ? { uv: 1, faceIndex: 2 } : { uv: 2, faceIndex: 1 });
  const { gl } = fakeGl(16);
  const seen = [];
  const own = {
    linkProgram: (program) => linked.set(program, linked.size),
    useProgram: (program) => (current = program),
    getAttribLocation: (program, name) => (name === "position" ? 0 : where(program)[name] ?? -1),
    vertexAttribPointer: (index, size) => index !== 0 && seen.push([where(current), index, size]),
  };
  const proxy = new Proxy(own, { get: (target, name) => (name in target ? target[name] : gl[name]) });
  new Runner({ getContext: () => proxy, addEventListener() {} }, () => {});
  const layouts = new Set(seen.map(([at]) => JSON.stringify(at)));
  assert.equal(layouts.size, 2, "both environment programs set up their attributes");
  for (const [at, index, size] of seen) assert.equal(size, index === at.uv ? 2 : 1, `location ${index} in ${JSON.stringify(at)}`);
});

test("the environment replay skips an attribute the driver reports inactive, like three", () => {
  const { gl, enabled, pointers } = fakeGl(16, { position: 0, uv: 1 });
  new Runner({ getContext: () => gl, addEventListener() {} }, () => {});
  assert.deepEqual([...new Set(enabled)].sort(), [0, 1]);
  assert.ok(pointers.every(([index]) => index >= 0 && index <= 1));
});
