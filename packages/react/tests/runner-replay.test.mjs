import test from "node:test";
import assert from "node:assert/strict";
import { Runner } from "../dist/engine/gl/context.js";

const TEXTURE0 = 0x84c0;
const MAX_COMBINED_TEXTURE_IMAGE_UNITS = 0x8b4d;
// A WebGL2 stand-in that rejects texture units the "device" does not have, as a real context does.
function fakeGl(units) {
  const active = [];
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
  };
  const gl = new Proxy(own, { get: (target, name) => (name in target ? target[name] : () => ({})) });
  return { gl, active };
}

for (const units of [16, 32, 64]) {
  test(`the environment replay uses the device's spare texture unit (${units} units), like three`, () => {
    const { gl, active } = fakeGl(units);
    new Runner({ getContext: () => gl, addEventListener() {} }, () => {});
    assert.ok(active.includes(units - 1), `unit ${units - 1} is used`);
    assert.ok(active.every((unit) => unit < units));
  });
}
