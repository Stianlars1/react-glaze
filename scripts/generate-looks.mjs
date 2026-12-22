// Writes the ready-made looks. Every color comes from one brand color through
// tintful, so a look is changed here and never by hand in looks.ts.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { brandLooks } from "../apps/demo/src/guides/brand-looks.ts";
import { lookBody } from "../apps/demo/src/guides/look-source.ts";

export const PATH = "apps/demo/src/recipes/looks.ts";
const BLUE = "#0a6fe8";
const SOURCES = [
  ["daylight", BLUE, "light", "White frosted glass. The usual choice in a light interface."],
  ["midnight", BLUE, "dark", "Smoked glass for a dark interface."],
  ["cobalt", BLUE, "tinted", "Blue glass for the one action that matters most."],
  ["ember", "#b5441c", "tinted", "Warm, burnt orange glass."],
  ["mint", "#2fbf8f", "pale", "Pale green glass with dark green text."],
  ["crystal", BLUE, "clear", "Clear glass, dimmed enough for white text. The photo stays sharp."],
];

export function buildLooks() {
  return `import type { CSSProperties } from "react";
import type { GlassMaterial, GlassPreset } from "react-glaze";

/** One look restyles every recipe. Copy the ones you need, or add your own. */
export interface Look {
  /** Props for LiquidGlass. enabled: false shows the fallback instead. */
  glass: { preset: GlassPreset; enabled?: boolean } & Partial<GlassMaterial>;
  /** Colors for the CSS: the text, the fallback and everything beside the glass. */
  colors: CSSProperties & Record<\`--\${string}\`, string>;
}

// The colors come from tintful, one brand color for each look. Text has a
// contrast of at least 4.5:1 (WCAG AA) over any picture.
export const LOOKS = {
${SOURCES.map(
  ([name, brand, variant, comment]) =>
    `  /** ${comment} From ${brand}. */\n  ${name}: ${lookBody(brandLooks(brand)[variant], "  ")},`,
).join("\n")}
} satisfies Record<string, Look>;

export type LookName = keyof typeof LOOKS;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL(`../${PATH}`, import.meta.url), buildLooks());
  console.log(`Wrote ${PATH}`);
}
