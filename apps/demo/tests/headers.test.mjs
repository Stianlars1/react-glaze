import assert from "node:assert/strict";
import test from "node:test";
import matcher from "next/dist/compiled/path-to-regexp/index.js";
import nextConfig from "../next.config.ts";

const rules = await nextConfig.headers();

/** What the browser gets for a path. The last matching rule wins, as in Next.js. */
const header = (path, key) =>
  rules
    .filter(({ source }) => matcher.pathToRegexp(source).test(path))
    .flatMap(({ headers }) => headers)
    .findLast((entry) => entry.key.toLowerCase() === key)?.value;

test("no route sends its address, with the shared setup in it, in the Referer header", () => {
  for (const path of ["/", "/components", "/guides", "/compare", "/compare/pane", "/playground", "/research.html", "/quality.html", "/_next/static/chunks/a.css", "/_next/image", "/images/a.webp", "/fonts/inter-600.ttf"])
    assert.equal(header(path, "referrer-policy"), "strict-origin", path);
});

test("only the standalone research pages are kept out of search by a header", () => {
  for (const path of ["/research.html", "/quality.html"])
    assert.equal(header(path, "x-robots-tag"), "noindex, follow");
  assert.equal(header("/compare", "x-robots-tag"), undefined);
});
