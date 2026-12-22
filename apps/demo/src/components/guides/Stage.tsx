"use client";
import Image from "next/image";
import { useId, useState, type CSSProperties } from "react";
import { LOOK_NOTES } from "@/guides/content";
import { lookPrompt, lookSource } from "@/guides/prompt";
import { ButtonExample } from "@/recipes/examples/ButtonExample";
import { NavbarExample } from "@/recipes/examples/NavbarExample";
import { PanelExample } from "@/recipes/examples/PanelExample";
import { SliderExample } from "@/recipes/examples/SliderExample";
import { SwitchExample } from "@/recipes/examples/SwitchExample";
import { GlassScene } from "@/recipes/GlassScene";
import { LOOKS, type Look } from "@/recipes/looks";
import { CopyButton } from "./CopyButton";
import { LookPicker, useLook } from "./LookChoice";

const BACKDROPS = [
  { name: "Village", src: "/images/funningur.jpg" },
  { name: "Waterfall", src: "/images/gasadalur.jpg" },
  { name: "Lighthouse", src: "/images/lighthouse.jpg" },
  { name: "Soft forms", src: "/art/soft.png" },
];

/** The solid card that the slider and the switch need behind them. */
export const cardStyle = ({ colors }: Look): CSSProperties => ({
  background: colors["--card"],
  color: colors["--text"],
});

/** All six recipes together, in the chosen look. */
export function Stage() {
  const { name } = useLook();
  const look: Look = LOOKS[name];
  const [backdrop, setBackdrop] = useState(BACKDROPS[0]);
  const group = useId();
  return (
    <section className="guides-stage" aria-label="All controls in one look">
      <div className="guides-stage-scene">
        <GlassScene
          backdrop={
            <Image
              src={backdrop.src}
              alt=""
              fill
              preload
              sizes="(max-width: 80rem) 100vw, 80rem"
            />
          }
        >
          <NavbarExample look={look} />
          <PanelExample look={look} />
          <div className="guides-stage-actions">
            <ButtonExample look={look} />
          </div>
          <div className="guides-stage-card" style={cardStyle(look)}>
            <SwitchExample look={look} />
            <SliderExample look={look} />
          </div>
        </GlassScene>
      </div>
      <div className="guides-toolbar">
        <LookPicker />
        <fieldset className="guides-choice">
          <legend>Background</legend>
          {BACKDROPS.map((option) => (
            <label key={option.name}>
              <input
                type="radio"
                name={group}
                checked={option === backdrop}
                onChange={() => setBackdrop(option)}
              />
              {option.name}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="guides-snippet">
        <p>
          <strong>{LOOK_NOTES[name].title}</strong> {LOOK_NOTES[name].use}
        </p>
        <CopyButton text={lookSource(name)} format="look">
          Copy this look
        </CopyButton>
        <CopyButton text={lookPrompt(name)} format="agent">
          Copy for agent
        </CopyButton>
      </div>
    </section>
  );
}
