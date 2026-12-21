import { shader } from "./glsl.js";
import type { Backend } from "./device.js";
import { drawingBufferSize, MAX_PIXELS } from "../resolution.js";
// All WebGL panes share one scratch buffer. Each source owns a texture.
let shared: ReturnType<typeof createContext> | undefined;
function createContext() {
  const sheet = document.createElement("canvas");
  const gl = sheet.getContext("webgl2", {
    alpha: true,
    depth: false,
    antialias: false,
  });
  if (!gl) throw Error("WebGL2 unavailable");
  const listeners = new Set<(error: Error) => void>();
  const lost = () => {
    shared = undefined;
    for (const notify of listeners) notify(new Error("Contour context lost"));
  };
  sheet.addEventListener("webglcontextlost", lost);
  const program = gl.createProgram();
  for (const [type, code] of [
    [
      gl.VERTEX_SHADER,
      `#version 300 es
 out vec2 uv;
 void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(2.*p-1.,0.,1.);}`,
    ],
    [gl.FRAGMENT_SHADER, shader],
  ] as const) {
    const s = gl.createShader(type);
    if (!s) throw Error("WebGL shader unavailable");
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s) ?? "Shader compile error");
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? "Shader link error");
  gl.useProgram(program);
  const locations: Record<string, WebGLUniformLocation | null> = {};
  return { sheet, gl, program, locations, listeners, lost };
}
export function webgl(onLoss: (e: Error) => void): Backend {
  const context = (shared ??= createContext());
  const { sheet, gl, program, locations, listeners, lost } = context;
  listeners.add(onLoss);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  let mipmapped = false;
  return {
    name: "contour-webgl2",
    upload(src) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (mipmapped)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      mipmapped = false;
    },
    draw(c, u, w, h) {
      if (sheet.width < w || sheet.height < h) {
        // Grow within a budget: a wide and a tall pane must not take turns
        // resizing, but extreme shapes must not add up to a huge buffer.
        // A full-width header beside a full-height sidebar at 2x fits.
        const size = drawingBufferSize(
          sheet.width,
          sheet.height,
          w,
          h,
          4 * MAX_PIXELS,
        );
        // The side that shrinks goes first, so the buffer never peaks.
        if (size.width < sheet.width) sheet.width = size.width;
        if (size.height !== sheet.height) sheet.height = size.height;
        if (size.width !== sheet.width) sheet.width = size.width;
      }
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Only frosted panes read the smaller levels, once per backdrop upload.
      if (u.material[3] > 0 && !mipmapped) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        mipmapped = true;
      }
      gl.viewport(0, 0, w, h);
      for (const key in u)
        gl.uniform4fv(
          (locations[key] ??= gl.getUniformLocation(program, key)),
          u[key],
        );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const start = performance.now();
      const ctx = c.getContext("2d");
      if (!ctx) throw Error("Canvas unavailable");
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(sheet, 0, sheet.height - h, w, h, 0, 0, w, h);
      return performance.now() - start;
    },
    release() {},
    dispose() {
      gl.deleteTexture(tex);
      listeners.delete(onLoss);
      if (listeners.size) return;
      if (shared === context) shared = undefined;
      sheet.removeEventListener("webglcontextlost", lost);
      gl.deleteProgram(program);
      if (!gl.isContextLost())
        gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
