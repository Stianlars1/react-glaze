import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { buildGuides } from "../../../scripts/generate-llms.mjs";
import { RECIPES } from "../src/guides/content.ts";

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
      .filter((name) => /\.(tsx|css)$/.test(name))
      .map((name) => path + name),
  );
  assert.equal(files.length, 2 + RECIPES.length * 3);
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
