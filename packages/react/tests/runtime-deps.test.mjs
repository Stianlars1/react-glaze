import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dist = new URL("../dist/", import.meta.url);
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(new URL(`${entry.name}/`, dir)) : entry.name.endsWith(".js") ? [new URL(entry.name, dir)] : [],
  );

test("three is a build-time tool only: no runtime dependency and no import in the published code", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(pkg.dependencies.three, undefined);
  for (const file of files(dist))
    assert.doesNotMatch(readFileSync(file, "utf8"), /from\s*["']three(?:\/[^"']*)?["']|import\(\s*["']three(?:\/[^"']*)?["']\s*\)/, file.pathname);
});
