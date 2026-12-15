// Regenerates src/engine/gl/captured.ts from three.js (devDependency) in headless Chromium.
//   node scripts/capture-gl/capture.mjs [--json out.json]
// Needs a Chromium: set CHROME_PATH, or install one with `npx playwright-core install chromium`.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { emit } from "./emit.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const bundle = await build({
  entryPoints: [join(here, "page.ts")],
  bundle: true,
  write: false,
  format: "iife",
  logLevel: "warning",
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--force-color-profile=srgb"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.setContent(`<!doctype html><html><body><script>${bundle.outputFiles[0].text}</script></body></html>`);
const capture = await page.evaluate(() => window.__capture);
await browser.close();
if (!capture?.ok || errors.length) throw new Error(capture?.error ?? errors.join("\n"));
const json = process.argv.indexOf("--json");
if (json > 0) await writeFile(process.argv[json + 1], JSON.stringify(capture));
const out = join(here, "../../src/engine/gl/captured.ts");
const { ts, reference } = emit(capture);
await writeFile(out, ts);
await writeFile(join(here, "reference-uniforms.json"), JSON.stringify(reference, null, 1) + "\n");
console.log(`wrote ${out}`);
