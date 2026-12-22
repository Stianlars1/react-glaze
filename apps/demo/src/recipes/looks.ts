import type { CSSProperties } from "react";
import type { GlassMaterial, GlassPreset } from "react-glaze";

/** One look restyles every recipe. Copy the ones you need, or add your own. */
export interface Look {
  /** Props for LiquidGlass. enabled: false shows the fallback instead. */
  glass: { preset: GlassPreset; enabled?: boolean } & Partial<GlassMaterial>;
  /** Colors for the CSS: the text, the fallback and everything beside the glass. */
  colors: CSSProperties & Record<`--${string}`, string>;
}

const darkText = {
  "--text": "#111111",
  "--hover": "rgb(0 0 0 / 0.05)",
  "--selected": "rgb(0 0 0 / 0.1)",
  "--focus": "#0a5bd3",
  "--rail": "#c9c9ce",
};
const whiteText = {
  "--text": "#ffffff",
  "--hover": "rgb(0 0 0 / 0.12)",
  "--selected": "rgb(0 0 0 / 0.24)",
  "--focus": "#ffffff",
  "--rail": "#6e6e73",
};

export const LOOKS = {
  /** White frosted glass. The usual choice in a light interface. */
  daylight: {
    glass: { preset: "frosted", transmission: 0.45, color: "#ffffff" },
    colors: {
      ...darkText,
      "--fallback": "rgb(255 255 255 / 0.85)",
      "--accent": "#0a6fe8",
      "--card": "#f2f2f7",
    },
  },
  /** Smoked glass for a dark interface. */
  midnight: {
    glass: { preset: "frosted", color: "#595959" },
    colors: {
      ...whiteText,
      "--hover": "rgb(255 255 255 / 0.07)",
      "--selected": "rgb(255 255 255 / 0.14)",
      "--fallback": "rgb(28 28 30 / 0.85)",
      "--accent": "#0a6fe8",
      "--card": "#1c1c1e",
    },
  },
  /** Blue glass for the one action that matters most. */
  cobalt: {
    glass: { preset: "frosted", transmission: 0.5, color: "#1f5fd6" },
    colors: {
      ...whiteText,
      "--fallback": "#1f5fd6",
      "--accent": "#2f6fe4",
      "--card": "#121a2b",
    },
  },
  /** Warm, burnt orange glass. */
  ember: {
    glass: { preset: "frosted", transmission: 0.5, color: "#b5441c" },
    colors: {
      ...whiteText,
      "--fallback": "#b5441c",
      "--accent": "#c94f1f",
      "--card": "#231512",
    },
  },
  /** Pale green glass with dark green text. */
  mint: {
    glass: { preset: "frosted", transmission: 0.35, color: "#c9f5e3" },
    colors: {
      ...darkText,
      "--text": "#06281c",
      "--fallback": "rgb(201 245 227 / 0.9)",
      "--accent": "#0b7a55",
      "--focus": "#0b5a40",
      "--rail": "#b9cfc6",
      "--card": "#eaf6f1",
    },
  },
  /** Clear glass, dimmed enough for white text. The photo stays sharp. */
  crystal: {
    glass: { preset: "liquid", color: "#707070" },
    colors: {
      ...whiteText,
      "--fallback": "rgb(40 40 44 / 0.8)",
      "--accent": "#0a6fe8",
      "--card": "#1c1c1e",
    },
  },
} satisfies Record<string, Look>;

export type LookName = keyof typeof LOOKS;
