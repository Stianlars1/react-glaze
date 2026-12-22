"use client";
import {
  createContext,
  useContext,
  useId,
  useState,
  type ReactNode,
} from "react";
import { LOOK_NOTES } from "@/guides/content";
import { LOOKS, type LookName } from "@/recipes/looks";

const LookContext = createContext<{
  name: LookName;
  choose: (name: LookName) => void;
}>({ name: "daylight", choose: () => {} });

export const useLook = () => useContext(LookContext);

/** One choice for the whole page, so every control can be seen in one look. */
export function LookProvider({ children }: { children: ReactNode }) {
  const [name, choose] = useState<LookName>("daylight");
  return <LookContext value={{ name, choose }}>{children}</LookContext>;
}

const names = Object.keys(LOOKS) as LookName[];

export function LookPicker() {
  const { name, choose } = useLook();
  const group = useId();
  return (
    <fieldset className="guides-choice">
      <legend>Look</legend>
      {names.map((option) => (
        <label key={option}>
          <input
            type="radio"
            name={group}
            checked={name === option}
            onChange={() => choose(option)}
          />
          <span
            aria-hidden="true"
            className="guides-swatch"
            style={{ background: LOOKS[option].glass.color }}
          />
          {LOOK_NOTES[option].title}
        </label>
      ))}
    </fieldset>
  );
}
