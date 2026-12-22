"use client";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Contrast, Variant } from "@/guides/brand-looks";
import { LOOK_NOTES } from "@/guides/content";
import type { ChosenLook } from "@/guides/prompt";
import { LOOKS, type Look, type LookName } from "@/recipes/looks";

type Choice = LookName | `brand${Capitalize<Variant>}`;
type BrandLooks = Record<Variant, Look>;

const VARIANTS = {
  brandLight: ["light", "Light", "White glass with your color in the controls."],
  brandDark: ["dark", "Dark", "Smoked glass with your color in the controls."],
  brandTinted: ["tinted", "Tinted", "Glass in your color, with white text."],
  brandPale: ["pale", "Pale", "Glass in a pale shade of your color."],
  brandClear: ["clear", "Clear", "Clear glass with your color in the controls."],
} as const satisfies Record<string, readonly [Variant, string, string]>;
type BrandChoice = keyof typeof VARIANTS;
const isBrand = (choice: Choice): choice is BrandChoice => choice in VARIANTS;

interface LookState extends ChosenLook {
  choice: Choice;
  choose: (choice: Choice) => void;
  brand: BrandLooks | null;
  setBrand: (looks: BrandLooks) => void;
}
const LookContext = createContext<LookState | null>(null);

export function useLook() {
  const state = useContext(LookContext);
  if (!state) throw new Error("useLook needs a LookProvider.");
  return state;
}

/** One choice for the whole page, so every control can be seen in one look. */
export function LookProvider({ children }: { children: ReactNode }) {
  const [choice, choose] = useState<Choice>("daylight");
  const [brand, setBrand] = useState<BrandLooks | null>(null);
  const state = useMemo((): LookState => {
    const shared = { choice, choose, brand, setBrand };
    if (brand && isBrand(choice)) {
      const [variant, title, use] = VARIANTS[choice];
      return {
        ...shared,
        name: choice,
        code: choice,
        title,
        use,
        look: brand[variant],
      };
    }
    const name = isBrand(choice) ? "daylight" : choice;
    return {
      ...shared,
      name,
      code: `LOOKS.${name}`,
      ...LOOK_NOTES[name],
      look: LOOKS[name],
    };
  }, [choice, brand]);
  return <LookContext value={state}>{children}</LookContext>;
}

export function LookPicker() {
  const { name, brand, choose } = useLook();
  const group = useId();
  const options: [Choice, string, Look][] = [
    ...(Object.keys(LOOKS) as LookName[]).map(
      (key): [Choice, string, Look] => [key, LOOK_NOTES[key].title, LOOKS[key]],
    ),
    ...(brand
      ? (Object.keys(VARIANTS) as BrandChoice[]).map(
          (key): [Choice, string, Look] => [
            key,
            `Your ${VARIANTS[key][0]}`,
            brand[VARIANTS[key][0]],
          ],
        )
      : []),
  ];
  return (
    <fieldset className="guides-choice">
      <legend>Look</legend>
      {options.map(([key, title, look]) => (
        <label key={key}>
          <input
            type="radio"
            name={group}
            checked={name === key}
            onChange={() => choose(key)}
          />
          <span
            aria-hidden="true"
            className="guides-swatch"
            style={{ background: look.glass.color }}
          />
          {title}
        </label>
      ))}
    </fieldset>
  );
}

const HEX = /^#[\da-f]{6}$/i;
const MESSAGES = {
  idle: "One color gives five looks.",
  unread: "Use a color without transparency, such as #7c3aed.",
  offline: "The palette did not load. Change the color to try again.",
};

/** Makes five looks from one color. The palette engine loads on first use. */
export function BrandColor() {
  const { choice, choose, setBrand } = useLook();
  const [color, setColor] = useState("");
  const [contrast, setContrast] = useState<Contrast>("AA");
  const [status, setStatus] = useState<"made" | keyof typeof MESSAGES>("idle");
  const [made, setMade] = useState("");
  const worker = useRef<Worker>(null);
  const wanted = useRef("");
  const group = useId();

  const receive = useRef<(looks: BrandLooks) => void>(undefined);
  useEffect(() => {
    receive.current = (looks) => {
      setStatus("made");
      setBrand(looks);
      if (!isBrand(choice)) choose("brandTinted");
    };
  });
  useEffect(() => {
    const value = color.trim();
    wanted.current = value + contrast;
    if (!value) return;
    const timer = setTimeout(() => {
      if (!worker.current) {
        worker.current = new Worker(
          new URL("./brand.worker.ts", import.meta.url),
          { type: "module" },
        );
        worker.current.onmessage = ({ data }) => {
          // Only the newest color counts. Older answers are thrown away.
          if (data.color + data.contrast !== wanted.current) return;
          if (!data.looks) return setStatus("unread");
          setMade(`${data.color}, ${data.contrast}`);
          receive.current?.(data.looks);
        };
        // A worker that did not load never answers, so the next try needs a new one.
        worker.current.onerror = () => {
          worker.current?.terminate();
          worker.current = null;
          setStatus("offline");
        };
      }
      worker.current.postMessage({ color: value, contrast });
      // Wait longer for a value that may still be half typed.
    }, HEX.test(value) ? 150 : 700);
    return () => clearTimeout(timer);
  }, [color, contrast]);
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );

  const enter = (value: string) => {
    setColor(value);
    if (!value.trim()) setStatus("idle");
  };

  return (
    <div className="guides-brand">
      <label className="guides-brand-color">
        Your color
        <span>
          <input
            type="color"
            aria-label="Pick your color"
            value={HEX.test(color) ? color : "#0a6fe8"}
            onChange={(event) => enter(event.target.value)}
          />
          <input
            type="text"
            aria-label="Your color as text"
            aria-invalid={status === "unread"}
            placeholder="#7c3aed"
            autoComplete="off"
            spellCheck={false}
            value={color}
            onChange={(event) => enter(event.target.value)}
          />
        </span>
      </label>
      <fieldset className="guides-choice" disabled={!color.trim()}>
        <legend>Text contrast for your color</legend>
        {(["AA", "AAA"] as const).map((level) => (
          <label key={level}>
            <input
              type="radio"
              name={group}
              checked={contrast === level}
              onChange={() => setContrast(level)}
            />
            {level}
          </label>
        ))}
      </fieldset>
      <p>
        <span role="status">
          {status === "made"
            ? `Five looks are made from ${made}.`
            : MESSAGES[status]}
        </span> The palette comes from{" "}
        <a href="https://tintful.app">Tintful</a>.
      </p>
    </div>
  );
}
