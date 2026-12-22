import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { buildGuides } from "../../../scripts/generate-llms.mjs";
import { RECIPES, RULES } from "../src/guides/content.ts";
import { agentPrompt, lookSource, recipeLine } from "../src/guides/prompt.ts";
import { LOOKS } from "../src/recipes/looks.ts";

const root = new URL("../../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const { version } = JSON.parse(read("packages/react/package.json"));

test("generated guide files match the package, the words and the recipes", () => {
  for (const [path, expected] of Object.entries(buildGuides()))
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

test("the copied lines and looks compile against the recipes", () => {
  const folder = fileURLToPath(new URL("apps/demo/src/recipes/", root));
  const file = `${folder}copied.check.tsx`;
  const code = `
import { ${RECIPES.map(({ component }) => component).join(", ")} } from "./all";
import { LOOKS, type Look } from "./looks";
declare const volume: number, wifi: boolean;
declare const setVolume: (value: number) => void, setWifi: (value: boolean) => void;
declare const items: { href: string; label: string }[];
${Object.keys(LOOKS).map(lookSource).join("\n")}
export const looks: Look[] = [${Object.keys(LOOKS)}];
export const lines = [${Object.keys(LOOKS).flatMap((look) => RECIPES.map((recipe) => recipeLine(recipe, look)))}];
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
  const text = agentPrompt(RECIPES[0], files, "ember");
  assert.match(text, /look=\{LOOKS\.ember\}/);
  assert.match(text, /```ts\nexport const LOOKS = \{\};\n```/);
  for (const note of [...RULES, ...RECIPES[0].notes]) assert.ok(text.includes(note));
});

// WCAG contrast of the look's own colors. The glass itself is measured in a
// browser, since its brightness depends on the shader and the picture.
test("text keeps 4.5:1 on the solid colors of every look", () => {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  for (const [name, { glass, colors }] of Object.entries(LOOKS)) {
    assert.ok(contrast(colors["--text"], glass.color) >= 4.5, `${name}: glass`);
    assert.ok(contrast(colors["--text"], colors["--card"]) >= 4.5, `${name}: card`);
    assert.ok(contrast("#ffffff", colors["--accent"]) >= 4.5, `${name}: panel button`);
    assert.ok(contrast(colors["--focus"], colors["--card"]) >= 3, `${name}: focus`);
    assert.ok(contrast(colors["--accent"], colors["--card"]) >= 3, `${name}: accent`);
  }
});

test("the old showcase address moves permanently to the guides", async () => {
  const { default: config } = await import("../next.config.ts");
  assert.deepEqual(await config.redirects(), [
    { source: "/showcase", destination: "/guides", permanent: true },
  ]);
});
