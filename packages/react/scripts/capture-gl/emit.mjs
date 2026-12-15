// Turns a capture (see page.ts) into src/engine/gl/captured.ts.
// Op encoding: [name, ...args]. A "create*" op's first argument is the id of the object it returns.
// Arguments: "@n" GL object n, "$name" uniform location in the current program, "%n" SOURCES[n],
// "~Type:base64" typed array, "#spareTextureUnit" three's spare unit (TEXTURE0 + MAX_COMBINED_TEXTURE_IMAGE_UNITS - 1
// of the context that replays the stream), "#attribute:name" the location of attribute `name` in the current program
// (three's getAttribLocation; only "position" is bound, to 0, and stays literal); anything else is literal.
const VARIANT_DEFINES = ["#define USE_CLEARCOAT", "#define USE_DISPERSION"];
const GLASS_CONSTANTS = [
  "viewMatrix", "cameraPosition", "isOrthographic",
  "directionalLights[0].direction", "directionalLights[0].color",
  "directionalLights[1].direction", "directionalLights[1].color",
  "hemisphereLights[0].direction", "hemisphereLights[0].skyColor", "hemisphereLights[0].groundColor",
  "emissive", "metalness", "opacity", "specularIntensity", "specularColor",
  // envMapIntensity is not constant: the runner sends material.envMapIntensity (three always sent
  // scene.environmentIntensity, 1, for an environment from scene.environment, so the setting had no effect).
  "envMapRotation", "ambientLightColor", "transmissionSamplerSize",
];

// Drops what the GLSL compiler would discard anyway: // comments, indentation, blank lines and #if branches
// that are inactive for certain. Driver macros (GL_*, __*) and the per-variant defines stay unresolved, so
// their branches are kept with their directives. #define lines in live code are all kept.
const UNRESOLVED = new Set(["USE_CLEARCOAT", "USE_DISPERSION"]);
const UNKNOWN = Symbol("unknown");
export function shrink(source) {
  const macros = new Map();
  const unknown = (name) => UNRESOLVED.has(name) || /^(GL_|__)/.test(name) || macros.get(name) === UNKNOWN;
  const evaluate = (expression) => {
    let open = false;
    const js = expression
      .replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => {
        const name = a ?? b;
        if (unknown(name)) open = true;
        return macros.has(name) ? "1" : "0";
      })
      .replace(/\b[A-Za-z_]\w*\b/g, (name) => {
        if (unknown(name)) open = true;
        const value = macros.get(name);
        if (value === undefined) return "0";
        if (!/^-?\d+$/.test(value)) open = true;
        return value;
      });
    if (open) return UNKNOWN;
    if (!/^[\d\s()!&|<>=+-]*$/.test(js)) throw new Error(`cannot evaluate #if ${expression}`);
    return Boolean(Function(`return (${js});`)());
  };
  // Frame: { kept } for a conditional emitted as is; otherwise { active, taken } for one resolved here.
  const stack = [], out = [];
  const live = () => stack.every((f) => f.kept || f.active);
  const certain = () => stack.every((f) => !f.kept);
  for (const raw of source.split("\n")) {
    const line = raw.replace(/\/\/.*$/, "").trim();
    const directive = /^#\s*(\w+)\s*(.*)$/.exec(line);
    const name = directive?.[1], rest = directive?.[2] ?? "";
    if (name === "if" || name === "ifdef" || name === "ifndef") {
      if (!live()) {
        stack.push({ active: false, taken: true });
        continue;
      }
      const value = name === "if" ? evaluate(rest) : name === "ifdef" ? evaluate(`defined(${rest})`) : evaluate(`!defined(${rest})`);
      if (value === UNKNOWN) {
        stack.push({ kept: true });
        out.push(line);
      } else stack.push({ active: value, taken: value });
      continue;
    }
    if (name === "elif" || name === "else" || name === "endif") {
      const frame = stack.at(-1);
      if (!frame) throw new Error(`unbalanced #${name}`);
      if (name === "endif") stack.pop();
      if (frame.kept) {
        out.push(line);
        continue;
      }
      if (name === "endif") continue;
      stack.pop();
      const outer = live();
      stack.push(frame);
      if (!outer || frame.taken) {
        frame.active = false;
        continue;
      }
      const value = name === "else" ? true : evaluate(rest);
      if (value === UNKNOWN) {
        // Earlier branches were inactive and dropped: this branch opens a kept conditional of its own.
        stack[stack.length - 1] = { kept: true };
        out.push(`#if ${rest}`);
      } else frame.active = frame.taken = value;
      continue;
    }
    if (!live()) continue;
    if (name === "define" || name === "undef") {
      const [, macro, value = ""] = /^(\w+)\s*(.*)$/.exec(rest);
      if (name === "undef") macros.delete(macro);
      else macros.set(macro, certain() ? value.trim() : UNKNOWN);
      if (!certain() && name === "undef") macros.set(macro, UNKNOWN);
    }
    if (line) out.push(line);
  }
  if (stack.length) throw new Error("unterminated #if");
  return out.join("\n");
}

export function emit(capture) {
  const sources = [], sourceIndex = new Map();
  const src = (s) => {
    s = shrink(s);
    if (!sourceIndex.has(s)) sourceIndex.set(s, sources.push(s) - 1);
    return sourceIndex.get(s);
  };
  const ids = new Map();
  const id = (n) => (ids.has(n) ? ids.get(n) : (ids.set(n, ids.size + 1), ids.size));
  const arg = (v) => {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(arg);
    if ("o" in v) return `@${id(v.o)}`;
    if ("u" in v) return `$${v.u}`;
    if ("a" in v) return `~${v.a}:${v.d}`;
    if ("attr" in v) {
      // Every program binds "position" to 0 before linking; any other location is the driver's choice.
      if (v.i === 0 && v.attr !== "position") throw new Error(`attribute ${v.attr} at the bound location 0`);
      return v.i === 0 ? 0 : `#attribute:${v.attr}`;
    }
    throw new Error(`unexpected argument ${JSON.stringify(v)}`);
  };
  const op = ([name, ...args]) => {
    if (args[0] && typeof args[0] === "object" && "r" in args[0]) args[0] = id(args[0].r);
    if (name === "shaderSource") return [name, arg(args[0]), `%${src(args[1])}`];
    return [name, ...args.map((a, i) => (i === 0 && name.startsWith("create") && typeof a === "number" ? a : arg(a)))];
  };
  // The pool stream is the morph stream plus a few clears (the pool renderer auto-clears).
  const pool = capture.pool.envPool.map(op);
  // The only device-dependent value in the stream: three binds textures it is not sampling to its last unit.
  const TEXTURE0 = 0x84c0, spare = TEXTURE0 + capture.pool.textureUnits - 1;
  for (const o of pool) {
    if (o[0] !== "activeTexture") continue;
    if (o[1] === spare) o[1] = "#spareTextureUnit";
    else if (o[1] - TEXTURE0 > 15) throw new Error(`activeTexture unit ${o[1] - TEXTURE0} may not exist on every device`);
  }
  const envTexture = id(capture.pool.envTexture);
  const ids2 = new Map(), id2 = (n) => (ids2.has(n) ? ids2.get(n) : (ids2.set(n, ids2.size + 1), ids2.size));
  const norm = (v) => (v && typeof v === "object" ? (Array.isArray(v) ? v.map(norm) : "o" in v || "r" in v ? { k: id2(v.o ?? v.r) } : v) : v);
  const morphOps = capture.morph.envMorph.map((o) => JSON.stringify(norm(o)));
  ids2.clear();
  const poolNorm = capture.pool.envPool.map((o) => JSON.stringify(norm(o)));
  const poolOnly = [];
  let j = 0;
  for (let i = 0; i < poolNorm.length; i++) {
    if (poolNorm[i] === morphOps[j]) j++;
    else if (/^\["(clear|stencilMask)"/.test(poolNorm[i])) poolOnly.push(i);
    else throw new Error(`pool and morph environment streams differ at ${i}: ${poolNorm[i].slice(0, 120)}`);
  }
  if (j !== morphOps.length) throw new Error("morph environment stream has extra operations");
  const ids3 = new Map(), id3 = (n) => (ids3.has(n) ? ids3.get(n) : (ids3.set(n, ids3.size + 1), ids3.size));
  capture.morph.envMorph.forEach((o) => JSON.stringify(o, (_key, v) => (v && typeof v === "object" && ("o" in v || "r" in v) ? (id3(v.o ?? v.r), v) : v)));
  if (id3(capture.morph.envTexture) !== envTexture) throw new Error("environment texture differs between renderers");

  const template = (family) => {
    const base = family.c1d1;
    for (const [key, drop] of [["c0d1", [0]], ["c1d0", [1]], ["c0d0", [0, 1]]]) {
      const expected = base.fragment.split("\n").filter((l) => !drop.some((d) => l === VARIANT_DEFINES[d])).join("\n");
      if (family[key].fragment !== expected || family[key].vertex !== base.vertex)
        throw new Error(`variant ${key} differs from the template by more than its defines`);
    }
    const result = { vertex: src(base.vertex), fragment: src(base.fragment) };
    // The runtime derives the variants by dropping these lines from the template.
    for (const define of VARIANT_DEFINES)
      if (sources[result.fragment].split("\n").filter((l) => l === define).length !== 1)
        throw new Error(`template must contain "${define}" exactly once`);
    return result;
  };
  const program = (p) => ({ vertex: src(p.vertex), fragment: src(p.fragment) });
  const uniforms = (draw, names) => {
    const out = {};
    for (const [name, ...args] of draw) {
      const loc = args[0];
      if (!/^uniform/.test(name) || !loc || typeof loc !== "object" || !("u" in loc)) continue;
      if (names && !names.includes(loc.u)) continue;
      out[loc.u] ??= [name, ...args.slice(1).map(arg)];
    }
    if (names) for (const n of names) if (!out[n]) throw new Error(`constant uniform ${n} was not captured`);
    return out;
  };
  const dfgOp = capture.pool.draw.find((o) => o[0] === "texSubImage2D" && o[5] === 16 && o[6] === 16);
  if (!dfgOp) throw new Error("DFG lookup table upload not found");
  const result = {
    CONTEXT_ATTRIBUTES: capture.contextAttributes,
    ENV: pool,
    ENV_TEXTURE: envTexture,
    POOL_ONLY: poolOnly,
    GLASS: template(capture.pool.glass),
    GLASS_SHADOW: program(capture.pool.shadow),
    MORPH: template(capture.morph.morph),
    MORPH_SHADOW: program(capture.morph.shadow),
    GLASS_CONSTANTS: uniforms(capture.pool.draw, GLASS_CONSTANTS),
    DFG: arg(dfgOp[9]),
    SOURCES: sources,
  };
  // Every uniform the reference draws set, for tests that compare the runtime against three.
  const reference = { glass: uniforms(capture.pool.draw), morph: uniforms(capture.morph.draw) };
  let ts = `// Generated by scripts/capture-gl/capture.mjs from three@0.185.1 (MIT, see THIRD-PARTY-NOTICES.md).\n// Do not edit by hand.\n/* eslint-disable */\n`;
  ts += `export type Op = (string | number | boolean | null | (string | number)[])[];\n`;
  for (const [k, v] of Object.entries(result)) ts += `export const ${k}${k === "SOURCES" ? ": string[]" : k === "ENV" ? ": Op[]" : ""} = ${JSON.stringify(v)}${k === "SOURCES" || k === "ENV" ? "" : " as const"};\n`;
  return { ts, reference };
}
