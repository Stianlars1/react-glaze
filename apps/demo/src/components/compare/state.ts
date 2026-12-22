import { normalizeGlassSettings, PRESETS } from "react-glaze";
import type { GlassMaterial, GlassPreset, GlassSettings } from "react-glaze";
import reference from "../../guides/reference.generated.json" with { type: "json" };
import { LOOKS, type Look, type LookName } from "../../recipes/looks.ts";

export const SIDES = ["a", "b"] as const;
export type SideName = (typeof SIDES)[number];

/** The props with a slider. Ranges come from the package, steps are ours. */
const STEPS = {
  roughness: 0.005,
  transmission: 0.05,
  thickness: 0.01,
  ior: 0.01,
  dispersion: 0.001,
  edgeLight: 0.05,
  envMapIntensity: 0.05,
  shadowOpacity: 0.01,
  jelly: 0.05,
  pressLift: 0.01,
} satisfies Partial<Record<keyof GlassSettings, number>>;
export type SliderProp = keyof typeof STEPS;
export const SLIDERS = Object.entries(STEPS).map(([name, step]) => {
  const prop = reference.glass.find((item) => item.name === name)!;
  const [min, max] = prop.range.split(" to ").map(Number);
  return { name: name as SliderProp, min, max, step, effect: prop.effect };
});
export const COLOR_EFFECT = reference.glass.find(
  ({ name }) => name === "color",
)!.effect;

export const BACKDROPS = {
  village: { title: "Village", src: "/images/funningur.jpg" },
  waterfall: { title: "Waterfall", src: "/images/gasadalur.jpg" },
  soft: { title: "Soft forms", src: "/art/soft.png" },
  metal: { title: "Hard light", src: "/art/metal.png" },
  text: { title: "Text", src: "" },
  contrast: { title: "Black and white", src: "" },
} as const;
export type Backdrop = keyof typeof BACKDROPS;

/** Where the glass is, from -1 to 1 on each axis, so both sides agree. */
export interface Position {
  x: number;
  y: number;
}
export const MIDDLE: Position = { x: 0, y: 0 };

export type Changes = Partial<Record<SliderProp, number>> & { color?: string };
/** A preset such as "liquid", or a look such as "look:midnight". */
export type Setup = GlassPreset | `look:${LookName}`;
export interface Side {
  setup: Setup;
  changes: Changes;
  /** Hides WebGPU from this side, so that WebGL2 is used. */
  webgl: boolean;
}
export type CompareState = Record<SideName, Side> & {
  backdrop: Backdrop;
  position: Position;
};

export const DEFAULT_STATE: CompareState = {
  a: { setup: "liquid", changes: {}, webgl: false },
  b: { setup: "look:daylight", changes: {}, webgl: false },
  backdrop: "village",
  position: MIDDLE,
};

export const PRESET_NAMES = Object.keys(PRESETS) as GlassPreset[];
export const LOOK_NAMES = Object.keys(LOOKS) as LookName[];
const lookOf = (setup: Setup): Look | undefined =>
  setup.startsWith("look:") ? LOOKS[setup.slice(5) as LookName] : undefined;

/** The props that differ from a plain LiquidGlass. */
export function glassProps({ setup, changes }: Side) {
  const base: { preset: GlassPreset } & Partial<GlassMaterial> = lookOf(setup)
    ?.glass ?? { preset: setup as GlassPreset };
  return { ...base, ...changes };
}
export const settingsOf = (side: Side) =>
  normalizeGlassSettings(glassProps(side));
/**
 * Presets have no colors for the CSS. Clear glass can have anything behind it,
 * so their white label gets a dark outline.
 */
export function cssColors({ setup }: Side): {
  color: string;
  background: string;
  textShadow?: string;
} {
  const colors = lookOf(setup)?.colors;
  return colors
    ? { color: colors["--text"], background: colors["--fallback"] }
    : {
        color: "#ffffff",
        background: "#0f0f11d9",
        textShadow: "0 0 2px #000, 0 0 2px #000, 0 0 6px #000",
      };
}

/** The same button as on the page, ready to paste. */
export function toJsx(side: Side) {
  const props = Object.entries({ ...glassProps(side), shape: "pill" }).map(
    ([name, value]) =>
      typeof value === "string" ? `${name}="${value}"` : `${name}={${value}}`,
  );
  const { color, background, textShadow } = cssColors(side);
  return `<LiquidGlass
  as="button"
  ${props.join("\n  ")}
  style={{
    padding: "14px 22px",
    border: 0,
    color: "${color}",${textShadow ? `\n    textShadow: "${textShadow}",` : ""}
    background: "${background}", // Shown when there is no GPU.
  }}
>
  Liquid glass
</LiquidGlass>`;
}

/** Drops a value that equals the setup, so links and JSX stay short. The order
 * is fixed, so a shared link gives the same JSX as the page it came from. */
export function change(side: Side, next: Changes): Side {
  const start = settingsOf({ ...side, changes: {} });
  const all = { ...side.changes, ...next };
  const names = ["color", ...SLIDERS.map(({ name }) => name)] as const;
  const changes: Changes = Object.fromEntries(
    names
      .filter((name) => name in all && all[name] !== start[name])
      .map((name) => [name, all[name]]),
  );
  return { ...side, changes };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Keeps the glass inside the picture. Three decimals are under a pixel. */
export function place(x: unknown, y: unknown): Position {
  const [left, top] = [x, y].map((value) =>
    // The last part turns -0 into 0, which JSON cannot tell apart.
    isNumber(value) ? Math.round(clamp(value, -1, 1) * 1000) / 1000 || 0 : 0,
  );
  return { x: left, y: top };
}

export const encodeState = (state: CompareState) => JSON.stringify(state);

function parseSide(value: unknown, fallback: Side): Side {
  if (!isRecord(value)) return fallback;
  const known: readonly unknown[] = [
    ...PRESET_NAMES,
    ...LOOK_NAMES.map((name) => `look:${name}`),
  ];
  const setup = known.includes(value.setup)
    ? (value.setup as Setup)
    : fallback.setup;
  const side: Side = { setup, changes: {}, webgl: value.webgl === true };
  if (!isRecord(value.changes)) return side;
  const next: Changes = {};
  for (const { name, min, max } of SLIDERS) {
    const number = value.changes[name];
    if (isNumber(number)) next[name] = clamp(number, min, max);
  }
  const { color } = value.changes;
  if (typeof color === "string" && /^#[\da-f]{6}$/i.test(color))
    next.color = color.toLowerCase();
  return change(side, next);
}

/** Reads a shared link. Anything unknown falls back to the default. */
export function decodeState(text: string | null): CompareState {
  let value: unknown;
  try {
    value = JSON.parse(text ?? "");
  } catch {
    return DEFAULT_STATE;
  }
  if (!isRecord(value)) return DEFAULT_STATE;
  const position = isRecord(value.position) ? value.position : MIDDLE;
  return {
    a: parseSide(value.a, DEFAULT_STATE.a),
    b: parseSide(value.b, DEFAULT_STATE.b),
    backdrop:
      typeof value.backdrop === "string" &&
      Object.hasOwn(BACKDROPS, value.backdrop)
        ? (value.backdrop as Backdrop)
        : DEFAULT_STATE.backdrop,
    position: place(position.x, position.y),
  };
}
