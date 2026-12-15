// Turns a capture (see page.ts) into src/engine/gl/captured.ts.
// Op encoding: [name, ...args]. A "create*" op's first argument is the id of the object it returns.
// Arguments: "@n" GL object n, "$name" uniform location in the current program, "%n" SOURCES[n],
// "~Type:base64" typed array; anything else is literal.
const VARIANT_DEFINES = ["#define USE_CLEARCOAT", "#define USE_DISPERSION"];
const GLASS_CONSTANTS = [
  "viewMatrix", "cameraPosition", "isOrthographic",
  "directionalLights[0].direction", "directionalLights[0].color",
  "directionalLights[1].direction", "directionalLights[1].color",
  "hemisphereLights[0].direction", "hemisphereLights[0].skyColor", "hemisphereLights[0].groundColor",
  "emissive", "metalness", "opacity", "specularIntensity", "specularColor",
  "envMapIntensity", "envMapRotation", "ambientLightColor", "transmissionSamplerSize",
];

export function emit(capture) {
  const sources = [], sourceIndex = new Map();
  const src = (s) => {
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
    throw new Error(`unexpected argument ${JSON.stringify(v)}`);
  };
  const op = ([name, ...args]) => {
    if (args[0] && typeof args[0] === "object" && "r" in args[0]) args[0] = id(args[0].r);
    if (name === "shaderSource") return [name, arg(args[0]), `%${src(args[1])}`];
    return [name, ...args.map((a, i) => (i === 0 && name.startsWith("create") && typeof a === "number" ? a : arg(a)))];
  };
  // The pool stream is the morph stream plus a few clears (the pool renderer auto-clears).
  const pool = capture.pool.envPool.map(op);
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
    return { vertex: src(base.vertex), fragment: src(base.fragment) };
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
