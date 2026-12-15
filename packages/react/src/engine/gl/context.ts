// A small WebGL2 runner in place of three's WebGLRenderer. It creates the context with three's attributes,
// replays the studio-environment command stream captured from three (see scripts/capture-gl), compiles the
// captured programs, and uploads geometry and canvas textures the way three does.
import { CONTEXT_ATTRIBUTES, DFG, ENV, ENV_TEXTURE, SOURCES, type Op } from "./captured.js";
import type { Geometry } from "./geometry.js";
import type { CanvasTexture, TextureImage } from "./texture.js";

type GL = WebGL2RenderingContext;
export type Image = TextureImage & TexImageSource;

export interface Program {
  program: WebGLProgram;
  locations: Map<string, WebGLUniformLocation | null>;
  attributes: Map<string, number>;
  /** Shaders of a program that failed to link, kept until the error handler has returned. */
  failure?: { vertex: WebGLShader; fragment: WebGLShader };
}

export type ShaderErrorHandler = (gl: GL, program: WebGLProgram, vertex: WebGLShader, fragment: WebGLShader) => void;

const decoded = new Map<string, ArrayBufferView>();
function typedArray(value: string) {
  let result = decoded.get(value);
  if (!result) {
    const split = value.indexOf(":");
    const type = value.slice(1, split);
    const binary = atob(value.slice(split + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const Type = { Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array }[type];
    if (!Type) throw new Error(`Unsupported captured array ${type}`);
    result = new Type(bytes.buffer);
    decoded.set(value, result);
  }
  return result;
}

/** Decodes a captured literal: "~Type:base64" typed arrays, nested arrays, anything else as is. */
export function literal(value: unknown): unknown {
  if (typeof value === "string" && value.startsWith("~")) return typedArray(value);
  if (Array.isArray(value)) return value.map(literal);
  return value;
}

let resizeCanvas: HTMLCanvasElement | undefined;
// three's resizeImage: images larger than the GPU allows are drawn into a smaller canvas first.
function fitImage(image: Image, maxSize: number): Image {
  if (image.width <= maxSize && image.height <= maxSize) return image;
  const scale = maxSize / Math.max(image.width, image.height);
  const width = Math.floor(scale * image.width),
    height = Math.floor(scale * image.height);
  resizeCanvas ??= document.createElement("canvas");
  resizeCanvas.width = width;
  resizeCanvas.height = height;
  resizeCanvas.getContext("2d")!.drawImage(image as CanvasImageSource, 0, 0, width, height);
  return resizeCanvas;
}

interface TextureEntry {
  texture: WebGLTexture;
  version: number;
  width: number;
  height: number;
  release: () => void;
}
interface GeometryEntry {
  buffers: Map<string, WebGLBuffer>;
  index: WebGLBuffer;
  vaos: Map<Program, WebGLVertexArrayObject>;
  release: () => void;
}

/** Locations the environment replay has looked up, per program. */
interface Locations {
  uniforms: Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>;
  attributes: Map<WebGLProgram, Map<string, number>>;
}
/** An attribute the linked program does not use: three skips the op. */
const INACTIVE = Symbol("inactive attribute");

export class Runner {
  readonly gl: GL;
  /** Increases on every (re)initialisation; objects from an older generation belong to a lost context. */
  private generation = 0;
  private objects = new Map<number, unknown>();
  private programs = new Map<string, Program>();
  private textures = new Map<CanvasTexture<Image>, TextureEntry>();
  private geometries = new Map<Geometry, GeometryEntry>();
  private dfg: WebGLTexture | null = null;
  private maxTextureSize = 0;
  constructor(
    readonly canvas: HTMLCanvasElement,
    private onShaderError: ShaderErrorHandler,
    private skip: readonly number[] = [],
  ) {
    const gl = canvas.getContext("webgl2", {
      ...CONTEXT_ATTRIBUTES,
    } as WebGLContextAttributes) as GL | null;
    if (!gl) throw new Error("Error creating WebGL context.");
    this.gl = gl;
    try {
      this.initialize();
    } catch (error) {
      // A handler that throws (the pool's) leaves no live context behind for a later retry to pile on.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      throw error;
    }
  }

  /** Builds the context state and the studio environment, as on creation and after context restoration. */
  initialize() {
    const gl = this.gl;
    // Objects of the previous generation belong to the lost context: forget them without deleting.
    this.generation++;
    for (const entry of [...this.textures.values()]) entry.release();
    for (const entry of [...this.geometries.values()]) entry.release();
    this.objects = new Map();
    this.programs = new Map();
    this.textures = new Map();
    this.geometries = new Map();
    this.dfg = null;
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const call = gl as unknown as Record<string, (...args: unknown[]) => unknown>;
    let current: WebGLProgram | null = null;
    const locations: Locations = { uniforms: new Map(), attributes: new Map() };
    const skip = new Set(this.skip);
    ENV.forEach((op: Op, index) => {
      if (skip.has(index)) return;
      const name = op[0] as string;
      if (name.startsWith("create")) {
        this.objects.set(op[1] as number, call[name](...op.slice(2).map((a) => this.argument(a, current, locations))));
        return;
      }
      const args = op.slice(1).map((a) => this.argument(a, current, locations));
      // three sets up only the attributes the linked program reports active (location >= 0).
      if (args[0] === INACTIVE) return;
      if (name === "useProgram") current = args[0] as WebGLProgram | null;
      call[name](...args);
      // three checks every program it links, the environment's included.
      if (name === "linkProgram") this.checkEnvironmentProgram(args[0] as WebGLProgram);
    });
  }
  private argument(value: unknown, program: WebGLProgram | null, locations: Locations): unknown {
    if (typeof value !== "string") return literal(value);
    if (value[0] === "@") return this.objects.get(Number(value.slice(1))) ?? null;
    if (value[0] === "%") return SOURCES[Number(value.slice(1))];
    // three's spare texture unit depends on the device (MAX_COMBINED_TEXTURE_IMAGE_UNITS).
    if (value === "#spareTextureUnit")
      return this.gl.TEXTURE0 + (this.gl.getParameter(this.gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number) - 1;
    if (value[0] === "$") {
      let names = locations.uniforms.get(program!);
      if (!names) locations.uniforms.set(program!, (names = new Map()));
      const name = value.slice(1);
      if (!names.has(name)) names.set(name, this.gl.getUniformLocation(program!, name));
      return names.get(name);
    }
    // Attribute locations other than the bound "position" are the driver's choice, read back as three does.
    if (value.startsWith("#attribute:")) {
      let names = locations.attributes.get(program!);
      if (!names) locations.attributes.set(program!, (names = new Map()));
      const name = value.slice("#attribute:".length);
      if (!names.has(name)) names.set(name, this.gl.getAttribLocation(program!, name));
      const location = names.get(name)!;
      return location < 0 ? INACTIVE : location;
    }
    return literal(value);
  }

  get environment() {
    return this.objects.get(ENV_TEXTURE) as WebGLTexture;
  }

  /** Compiles once per context, as three's WebGLProgram does (attribute 0 is bound to "position"). */
  program(key: string, vertex: string, fragment: string) {
    let info = this.programs.get(key);
    if (info) {
      if (info.failure) this.reportFailure(info);
      return info;
    }
    const gl = this.gl;
    const program = gl.createProgram()!;
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, vertex);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fs, fragment);
    gl.compileShader(fs);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, "position");
    gl.linkProgram(program);
    info = { program, locations: new Map(), attributes: new Map() };
    for (const name of ["position", "normal", "uv"])
      info.attributes.set(name, gl.getAttribLocation(program, name));
    // Cached before the error handler runs, so a handler that throws does not make every
    // later frame compile the program again.
    this.programs.set(key, info);
    if (gl.getProgramParameter(program, gl.LINK_STATUS) === false) {
      info.failure = { vertex: vs, fragment: fs };
      this.reportFailure(info);
    } else {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    }
    return info;
  }
  /**
   * Like three's onFirstUse: a handler that throws (the pool) throws again on every use of the
   * program; one that returns (the morph renderer) reports once.
   */
  private reportFailure(info: Program) {
    const { vertex, fragment } = info.failure!;
    this.onShaderError(this.gl, info.program, vertex, fragment);
    info.failure = undefined;
    this.gl.deleteShader(vertex);
    this.gl.deleteShader(fragment);
  }
  private checkEnvironmentProgram(program: WebGLProgram) {
    const gl = this.gl;
    if (gl.isContextLost() || gl.getProgramParameter(program, gl.LINK_STATUS) !== false) return;
    const shaders = gl.getAttachedShaders(program) ?? [];
    const of = (type: number) => shaders.find((shader) => gl.getShaderParameter(shader, gl.SHADER_TYPE) === type)!;
    this.onShaderError(gl, program, of(gl.VERTEX_SHADER), of(gl.FRAGMENT_SHADER));
  }
  use(info: Program) {
    this.gl.useProgram(info.program);
  }
  location(info: Program, name: string) {
    let location = info.locations.get(name);
    if (location === undefined) {
      location = this.gl.getUniformLocation(info.program, name);
      info.locations.set(name, location);
    }
    return location;
  }
  /** Sets a uniform from a captured [method, ...args] tuple. */
  captured(info: Program, name: string, value: readonly unknown[]) {
    const location = this.location(info, name);
    if (!location) return;
    const [method, ...args] = value as [string, ...unknown[]];
    (this.gl as unknown as Record<string, (...a: unknown[]) => void>)[method](location, ...args.map(literal));
  }
  f1(info: Program, name: string, x: number) {
    const location = this.location(info, name);
    if (location) this.gl.uniform1f(location, x);
  }
  f2(info: Program, name: string, x: number, y: number) {
    const location = this.location(info, name);
    if (location) this.gl.uniform2f(location, x, y);
  }
  f3(info: Program, name: string, x: number, y: number, z: number) {
    const location = this.location(info, name);
    if (location) this.gl.uniform3f(location, x, y, z);
  }
  f4(info: Program, name: string, x: number, y: number, z: number, w: number) {
    const location = this.location(info, name);
    if (location) this.gl.uniform4f(location, x, y, z, w);
  }
  i1(info: Program, name: string, x: number) {
    const location = this.location(info, name);
    if (location) this.gl.uniform1i(location, x);
  }
  m3(info: Program, name: string, m: readonly number[]) {
    const location = this.location(info, name);
    if (location) this.gl.uniformMatrix3fv(location, false, new Float32Array(m));
  }
  m4(info: Program, name: string, m: readonly number[]) {
    const location = this.location(info, name);
    if (location) this.gl.uniformMatrix4fv(location, false, new Float32Array(m));
  }

  bindEnvironment(unit: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.environment);
  }
  /** three's DFG lookup table for the physical material (16x16 RG16F). */
  bindDfg(unit: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (this.dfg) {
      gl.bindTexture(gl.TEXTURE_2D, this.dfg);
      return;
    }
    this.dfg = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.dfg);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, 16, 16);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 16, gl.RG, gl.HALF_FLOAT, literal(DFG) as Uint16Array);
  }
  /** Binds a canvas texture, uploading it when its version changed (three's CanvasTexture defaults). */
  bindTexture(unit: number, texture: CanvasTexture<Image>) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    let entry = this.textures.get(texture);
    if (!entry) {
      const generation = this.generation;
      const created: TextureEntry = {
        texture: gl.createTexture()!,
        version: -1,
        width: 0,
        height: 0,
        release: () => {
          forget();
          if (this.textures.get(texture) === created) this.textures.delete(texture);
          if (generation === this.generation) gl.deleteTexture(created.texture);
        },
      };
      const forget = texture.onDispose(created.release);
      this.textures.set(texture, (entry = created));
    }
    gl.bindTexture(gl.TEXTURE_2D, entry.texture);
    if (entry.version === texture.version) return;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const image = fitImage(texture.image, this.maxTextureSize);
    if (entry.version >= 0 && (entry.width !== image.width || entry.height !== image.height)) {
      // Storage is immutable; a new size needs a new texture object.
      gl.deleteTexture(entry.texture);
      entry.texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      entry.version = -1;
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (entry.version < 0)
      gl.texStorage2D(
        gl.TEXTURE_2D,
        Math.log2(Math.max(image.width, image.height)) + 1,
        texture.colorSpace === "srgb" ? gl.SRGB8_ALPHA8 : gl.RGBA8,
        image.width,
        image.height,
      );
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    entry.version = texture.version;
    entry.width = image.width;
    entry.height = image.height;
  }

  /** Draws an indexed geometry with one vertex array per (geometry, program), as three does. */
  draw(info: Program, geometry: Geometry) {
    const gl = this.gl;
    let entry = this.geometries.get(geometry);
    if (!entry) {
      gl.bindVertexArray(null);
      const buffers = new Map<string, WebGLBuffer>();
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        const buffer = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, attribute.array, gl.STATIC_DRAW);
        buffers.set(name, buffer);
      }
      const index = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.index.array, gl.STATIC_DRAW);
      const generation = this.generation;
      const created: GeometryEntry = {
        buffers,
        index,
        vaos: new Map(),
        release: () => {
          forget();
          if (this.geometries.get(geometry) === created) this.geometries.delete(geometry);
          if (generation !== this.generation) return;
          for (const vao of created.vaos.values()) gl.deleteVertexArray(vao);
          for (const buffer of buffers.values()) gl.deleteBuffer(buffer);
          gl.deleteBuffer(index);
        },
      };
      const forget = geometry.onDispose(created.release);
      this.geometries.set(geometry, (entry = created));
    }
    let vao = entry.vaos.get(info);
    if (!vao) {
      vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      for (const [name, location] of info.attributes) {
        const attribute = geometry.attributes[name];
        if (location < 0 || !attribute) continue;
        gl.enableVertexAttribArray(location);
        gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.get(name)!);
        gl.vertexAttribPointer(location, attribute.itemSize, gl.FLOAT, false, attribute.itemSize * 4, 0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.index);
      entry.vaos.set(info, vao);
    } else gl.bindVertexArray(vao);
    const type = geometry.index.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    gl.drawElements(gl.TRIANGLES, geometry.index.count, type, 0);
    gl.bindVertexArray(null);
  }

  /** three's material state for an opaque (glass) or normally blended transparent (shadow) mesh. */
  state(transparent: boolean, depthWrite: boolean) {
    const gl = this.gl;
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    if (transparent) {
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else gl.disable(gl.BLEND);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(depthWrite);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  /** three's autoClear: colour, depth and stencil, with depth and colour writes on. */
  clear() {
    const gl = this.gl;
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.stencilMask(0xffffffff);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  }

  dispose() {
    for (const entry of [...this.textures.values()]) entry.release();
    for (const entry of [...this.geometries.values()]) entry.release();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
