import { generateTheme, serializeTheme, versions } from "tintful";
import type { Look } from "../recipes/looks.ts";

/** AA asks for 4.5:1 between text and background, AAA for 7:1. */
export type Contrast = "AA" | "AAA";
export type Variant = "light" | "dark" | "tinted" | "pale" | "clear";

type Tokens = Record<string, string>;

/** Fractions of black that .hover and .selected lay over the glass. */
const HOVER = { darkText: 0.05, whiteText: 0.12 };
const SELECTED = { darkText: 0.1, whiteText: 0.24 };

const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: number[], b: number[]) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
export const contrastOf = (a: string, b: string) =>
  ratio(channels(a), channels(b));

/** Both modes of a tintful theme as plain hex values. */
function themeTokens(brand: string, contrast: Contrast) {
  const theme = generateTheme({
    schemaVersion: versions.schema,
    profiles: versions,
    primary: { value: brand },
    neutral: { kind: "derived", hue: "weak" },
    contrast: { text: contrast === "AAA" ? "enhanced" : "standard" },
  });
  if (!theme.ok) throw new Error(theme.errors[0].message);
  const output = serializeTheme(theme.theme, {
    adapter: { id: "canonical", profile: "strict", version: "1" },
    container: "json",
    output: { colorSyntax: "hex", targetGamut: "srgb" },
  });
  if (!output.ok) throw new Error(output.errors[0].message);
  if (output.qualityStatus === "fail")
    throw new Error(`${brand} does not give a palette that passes ${contrast}.`);
  const { content } = output.artifacts[0];
  const modes = (
    typeof content === "string" ? JSON.parse(content) : content
  ) as Record<"light" | "dark", Tokens>;
  /** Follows references such as {ramp.neutral.2} to the color itself. */
  const read = (mode: "light" | "dark") => (name: string) => {
    let value = modes[mode][name];
    while (value?.startsWith("{")) value = modes[mode][value.slice(1, -1)];
    if (!value) throw new Error(`tintful has no ${mode} ${name}.`);
    return value;
  };
  return { light: read("light"), dark: read("dark") };
}

/**
 * Five looks from one brand color. tintful checks the solid colors. The glass
 * also shows a picture nobody knows, so it is checked against the worst one:
 * white behind white text, and black behind dark text.
 */
export function brandLooks(
  brand: string,
  contrast: Contrast = "AA",
): Record<Variant, Look> {
  const minimum = contrast === "AAA" ? 7 : 4.5;
  const { light, dark } = themeTokens(brand, contrast);

  /** The clearest glass that keeps dark text readable over black. */
  const clearest = (color: string, text: string) => {
    for (let percent = 50; percent > 0; percent -= 5) {
      const left = (1 - percent / 100) * (1 - SELECTED.darkText);
      const worst = channels(color).map((value) => value * left);
      if (ratio(worst, channels(text)) >= minimum) return percent / 100;
    }
    return 0;
  };
  /** The lightest gray that keeps white text readable over white. */
  const gray = [9, 8, 7, 6, 5]
    .map((step) => dark(`ramp.neutral.${step}`))
    .find((color) => contrastOf(color, "#ffffff") >= minimum)!;

  const colors = (
    read: typeof light,
    text: string,
    fallback: string,
    card: string,
  ): Look["colors"] => {
    const tone = read === light ? "darkText" : "whiteText";
    return {
      "--text": text,
      "--fallback": fallback,
      "--hover": `rgb(0 0 0 / ${HOVER[tone]})`,
      "--selected": `rgb(0 0 0 / ${SELECTED[tone]})`,
      "--accent": read("action.primary.solid"),
      "--on-accent": read("action.primary.foreground"),
      "--card": card,
      "--rail": read("border.control"),
      "--focus": read("focus.ring.outer"),
    };
  };
  const ink = "#000000";
  const deep = light("ramp.brand.primary.12");
  const paleColor = light("ramp.brand.primary.4");
  // The solid color of the light mode is made for white text.
  const solid = [10, 11, 12]
    .map((step) => light(`ramp.brand.primary.${step}`))
    .find((color) => contrastOf(color, "#ffffff") >= minimum)!;
  const smoke = `${dark("surface")}d9`;

  return {
    light: {
      glass: {
        preset: "frosted",
        color: "#ffffff",
        transmission: clearest("#ffffff", ink),
      },
      colors: colors(light, ink, "#ffffffd9", light("ramp.neutral.2")),
    },
    dark: {
      glass: { preset: "frosted", color: gray },
      colors: colors(dark, "#ffffff", smoke, dark("surfaceRaised")),
    },
    tinted: {
      glass: { preset: "frosted", color: solid, transmission: 0.5 },
      colors: colors(dark, "#ffffff", solid, dark("ramp.brand.primary.2")),
    },
    pale: {
      glass: {
        preset: "frosted",
        color: paleColor,
        transmission: clearest(paleColor, deep),
      },
      colors: colors(light, deep, paleColor, light("ramp.brand.primary.2")),
    },
    clear: {
      glass: { preset: "liquid", color: gray },
      colors: colors(dark, "#ffffff", smoke, dark("surfaceRaised")),
    },
  };
}
