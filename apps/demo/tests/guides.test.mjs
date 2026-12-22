import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { buildGuides } from "../../../scripts/generate-llms.mjs";
import { RECIPES, RULES } from "../src/guides/content.ts";
import { agentPrompt, lookSource, recipeLine } from "../src/guides/prompt.ts";
import { brandLooks, contrastOf } from "../src/guides/brand-looks.ts";
import { buildLooks, PATH } from "../../../scripts/generate-looks.mjs";
import { LOOKS } from "../src/recipes/looks.ts";

const root = new URL("../../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const { version } = JSON.parse(read("packages/react/package.json"));

test("generated guide files match the package, the words and the recipes", () => {
  for (const [path, expected] of Object.entries({
    [PATH]: buildLooks(),
    ...buildGuides(),
  }))
    assert.ok(
      read(path) === expected,
      `${path} is out of date. Run pnpm llms:generate and commit the result.`,
    );
});

test("every recipe file is part of the complete guide", () => {
  const full = read("apps/demo/public/llms-full.txt");
  const folder = "apps/demo/src/recipes/";
  const files = [folder, `${folder}examples/`].flatMap((path) =>
    readdirSync(new URL(path, root))
      .filter((name) => /\.(tsx?|css)$/.test(name))
      .map((name) => path + name),
  );
  assert.equal(files.length, 3 + RECIPES.length * 3);
  for (const path of files)
    assert.ok(full.includes(read(path).trim()), `${path} is missing`);
});

test("the short file names the current version and only links to pages that exist", () => {
  const short = read("apps/demo/public/llms.txt");
  assert.match(short, new RegExp(`version ${version.replaceAll(".", "\\.")}\\b`));
  for (const [, path] of short.matchAll(/https:\/\/react-glaze\.app\/([\w.-]+)/g))
    assert.ok(
      existsSync(new URL(`apps/demo/public/${path}`, root)) ||
        existsSync(new URL(`apps/demo/src/app/${path}/page.tsx`, root)),
      `/${path} does not exist`,
    );
});

const chosen = Object.entries(LOOKS).map(([name, look]) => ({
  name,
  code: `LOOKS.${name}`,
  title: name,
  use: "Test.",
  look,
}));

test("the copied lines and looks compile against the recipes", () => {
  const folder = fileURLToPath(new URL("apps/demo/src/recipes/", root));
  const file = `${folder}copied.check.tsx`;
  const code = `
import { ${RECIPES.map(({ component }) => component).join(", ")} } from "./all";
import { LOOKS, type Look } from "./looks";
declare const volume: number, wifi: boolean;
declare const setVolume: (value: number) => void, setWifi: (value: boolean) => void;
declare const items: { href: string; label: string }[];
${chosen.map(lookSource).join("\n")}
export const looks: Look[] = [${Object.keys(LOOKS)}];
export const lines = [${chosen.flatMap((look) => RECIPES.map((recipe) => recipeLine(recipe, look)))}];
`;
  const virtual = {
    [file]: code,
    [`${folder}all.ts`]: RECIPES.map(({ component }) => `export * from "./${component}";`).join("\n"),
  };
  const options = {
    ...ts.convertCompilerOptionsFromJson(
      ts.readConfigFile(fileURLToPath(new URL("apps/demo/tsconfig.json", root)), ts.sys.readFile).config.compilerOptions,
      fileURLToPath(new URL("apps/demo/", root)),
    ).options,
    incremental: false,
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile } = host;
  host.fileExists = (path) => path in virtual || fileExists(path);
  host.readFile = (path) => virtual[path] ?? readFile(path);
  host.getSourceFile = (path, target) => {
    const text = host.readFile(path);
    return text === undefined ? undefined : ts.createSourceFile(path, text, target, true);
  };
  const styles = fileURLToPath(new URL("apps/demo/node_modules/next/types/global.d.ts", root));
  const program = ts.createProgram([file, styles], options, host);
  const problems = ts.getPreEmitDiagnostics(program, program.getSourceFile(file));
  assert.deepEqual(problems.map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, " ")), []);
});

test("the agent prompt carries the code, the rules and the chosen look", () => {
  const files = [{ name: "looks.ts", code: "export const LOOKS = {};" }];
  const text = agentPrompt(RECIPES[0], files, chosen.find(({ name }) => name === "ember"));
  assert.match(text, /look=\{LOOKS\.ember\}/);
  assert.match(text, /```ts\nexport const LOOKS = \{\};\n```/);
  for (const note of [...RULES, ...RECIPES[0].notes]) assert.ok(text.includes(note));
});

// The glass mixes the picture with its color. Black and white are the extremes.
const over = (color, alpha, behind) =>
  `#${[1, 3, 5]
    .map((at) => {
      const [top, under] = [color, behind].map((hex) => parseInt(hex.slice(at, at + 2), 16));
      return Math.round(top * alpha + under * (1 - alpha)).toString(16).padStart(2, "0");
    })
    .join("")}`;
function checkLook(name, { glass, colors }, minimum) {
  const at = (a, b, least, what) => {
    const found = contrastOf(a, b);
    assert.ok(found >= least, `${name}, ${what}: ${found.toFixed(2)} is below ${least}`);
  };
  const alpha = (value) => Number(value.match(/\/ ([\d.]+)\)/)[1]);
  const fallback = colors["--fallback"];
  const opacity = fallback.length === 9 ? parseInt(fallback.slice(7), 16) / 255 : 1;
  for (const picture of ["#000000", "#ffffff"]) {
    // Multiplied by black is black, and by white is the color itself.
    const lit = picture === "#000000" ? picture : glass.color;
    const surfaces = {
      glass: over(lit, glass.transmission ?? 1, glass.color),
      fallback: over(fallback.slice(0, 7), opacity, picture),
    };
    for (const [surface, color] of Object.entries(surfaces)) {
      at(colors["--text"], color, minimum, `${surface} over ${picture}`);
      for (const state of ["--hover", "--selected"])
        at(colors["--text"], over("#000000", alpha(colors[state]), color), minimum, `${state} on ${surface} over ${picture}`);
    }
  }
  at(colors["--text"], colors["--card"], minimum, "card");
  at(colors["--on-accent"], colors["--accent"], minimum, "panel button");
  for (const part of ["--focus", "--accent", "--rail"]) at(colors[part], colors["--card"], 3, part);
}

test("the contrast formula gives the known WCAG values", () => {
  assert.equal(contrastOf("#000000", "#ffffff"), 21);
  assert.ok(Math.abs(contrastOf("#767676", "#ffffff") - 4.54) < 0.01);
  assert.ok(Math.abs(contrastOf("#ff0000", "#ffffff") - 4) < 0.01);
});

test("every look keeps its contrast over black and white", () => {
  for (const [name, look] of Object.entries(LOOKS)) checkLook(name, look, 4.5);
});

test("looks from any brand color pass AA and AAA", () => {
  for (const color of ["#0a6fe8", "#ffe600", "#000000", "#ffffff", "#7f7f7f", "#ff0033", "rebeccapurple"])
    for (const [level, minimum] of [["AA", 4.5], ["AAA", 7]])
      for (const [name, look] of Object.entries(brandLooks(color, level)))
        checkLook(`${color} ${level} ${name}`, look, minimum);
  assert.throws(() => brandLooks("not a color"));
});

test("the old showcase address moves permanently to the guides", async () => {
  const { default: config } = await import("../next.config.ts");
  assert.deepEqual(await config.redirects(), [
    { source: "/showcase", destination: "/guides", permanent: true },
  ]);
});
