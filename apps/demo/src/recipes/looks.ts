import type { CSSProperties } from "react";
import type { GlassMaterial, GlassPreset } from "react-glaze";

/** One look restyles every recipe. Copy the ones you need, or add your own. */
export interface Look {
  /** Props for LiquidGlass. enabled: false shows the fallback instead. */
  glass: { preset: GlassPreset; enabled?: boolean } & Partial<GlassMaterial>;
  /** Colors for the CSS: the text, the fallback and everything beside the glass. */
  colors: CSSProperties & Record<`--${string}`, string>;
}

// The colors come from tintful, one brand color for each look. Text has a
// contrast of at least 4.5:1 (WCAG AA) over any picture.
export const LOOKS = {
  /** White frosted glass. The usual choice in a light interface. From #0a6fe8. */
  daylight: {
    glass: {
      preset: "frosted",
      color: "#ffffff",
      transmission: 0.45,
    },
    colors: {
      "--text": "#000000",
      "--fallback": "#ffffffd9",
      "--hover": "rgb(0 0 0 / 0.05)",
      "--selected": "rgb(0 0 0 / 0.1)",
      "--accent": "#0966d6",
      "--on-accent": "#ffffff",
      "--card": "#f2f3f5",
      "--rail": "#747b84",
      "--focus": "#1474ee",
    },
  },
  /** Smoked glass for a dark interface. From #0a6fe8. */
  midnight: {
    glass: {
      preset: "frosted",
      color: "#61666e",
    },
    colors: {
      "--text": "#ffffff",
      "--fallback": "#0f0f11d9",
      "--hover": "rgb(0 0 0 / 0.12)",
      "--selected": "rgb(0 0 0 / 0.24)",
      "--accent": "#2681fc",
      "--on-accent": "#000000",
      "--card": "#17181a",
      "--rail": "#61666e",
      "--focus": "#2681fc",
    },
  },
  /** Blue glass for the one action that matters most. From #0a6fe8. */
  cobalt: {
    glass: {
      preset: "frosted",
      color: "#0966d6",
      transmission: 0.5,
    },
    colors: {
      "--text": "#ffffff",
      "--fallback": "#0966d6",
      "--hover": "rgb(0 0 0 / 0.12)",
      "--selected": "rgb(0 0 0 / 0.24)",
      "--accent": "#2681fc",
      "--on-accent": "#000000",
      "--card": "#060f1e",
      "--rail": "#61666e",
      "--focus": "#2681fc",
    },
  },
  /** Warm, burnt orange glass. From #b5441c. */
  ember: {
    glass: {
      preset: "frosted",
      color: "#af4622",
      transmission: 0.5,
    },
    colors: {
      "--text": "#ffffff",
      "--fallback": "#af4622",
      "--hover": "rgb(0 0 0 / 0.12)",
      "--selected": "rgb(0 0 0 / 0.24)",
      "--accent": "#d25e38",
      "--on-accent": "#000000",
      "--card": "#190b07",
      "--rail": "#6c6462",
      "--focus": "#d25e38",
    },
  },
  /** Pale green glass with dark green text. From #2fbf8f. */
  mint: {
    glass: {
      preset: "frosted",
      color: "#beecd7",
      transmission: 0.25,
    },
    colors: {
      "--text": "#003622",
      "--fallback": "#beecd7",
      "--hover": "rgb(0 0 0 / 0.05)",
      "--selected": "rgb(0 0 0 / 0.1)",
      "--accent": "#008259",
      "--on-accent": "#ffffff",
      "--card": "#e8f8f0",
      "--rail": "#757c79",
      "--focus": "#009366",
    },
  },
  /** Clear glass, dimmed enough for white text. The photo stays sharp. From #0a6fe8. */
  crystal: {
    glass: {
      preset: "liquid",
      color: "#61666e",
    },
    colors: {
      "--text": "#ffffff",
      "--fallback": "#0f0f11d9",
      "--hover": "rgb(0 0 0 / 0.12)",
      "--selected": "rgb(0 0 0 / 0.24)",
      "--accent": "#2681fc",
      "--on-accent": "#000000",
      "--card": "#17181a",
      "--rail": "#61666e",
      "--focus": "#2681fc",
    },
  },
} satisfies Record<string, Look>;

export type LookName = keyof typeof LOOKS;
