"use client";
import Image from "next/image";
import type { ComponentType } from "react";
import type { Recipe } from "@/guides/content";
import { agentPrompt, recipeLine, type SourceFile } from "@/guides/prompt";
import { ButtonExample } from "@/recipes/examples/ButtonExample";
import { LinkExample } from "@/recipes/examples/LinkExample";
import { NavbarExample } from "@/recipes/examples/NavbarExample";
import { PanelExample } from "@/recipes/examples/PanelExample";
import { SliderExample } from "@/recipes/examples/SliderExample";
import { SwitchExample } from "@/recipes/examples/SwitchExample";
import { GlassScene } from "@/recipes/GlassScene";
import type { Look } from "@/recipes/looks";
import { CopyButton } from "./CopyButton";
import { LookPicker, useLook } from "./LookChoice";
import { cardStyle } from "./Stage";

const examples: Record<
  string,
  { Example: ComponentType<{ look?: Look }>; photo?: string }
> = {
  button: { Example: ButtonExample, photo: "/images/funningur.jpg" },
  link: { Example: LinkExample, photo: "/art/soft.png" },
  slider: { Example: SliderExample },
  switch: { Example: SwitchExample },
  navbar: { Example: NavbarExample, photo: "/images/gasadalur.jpg" },
  panel: { Example: PanelExample, photo: "/images/lighthouse.jpg" },
};

export function RecipeDemo({
  recipe,
  files,
}: {
  recipe: Recipe;
  files: readonly SourceFile[];
}) {
  const chosen = useLook();
  const { look } = chosen;
  const { Example, photo } = examples[recipe.id];
  const line = recipeLine(recipe, chosen);
  return (
    <>
      {photo ? (
        <div className={`guides-scene guides-scene-${recipe.id}`}>
          <GlassScene
            backdrop={
              <Image
                src={photo}
                alt=""
                fill
                sizes="(max-width: 80rem) 100vw, 80rem"
              />
            }
          >
            <Example look={look} />
          </GlassScene>
        </div>
      ) : (
        <div className="guides-surface" style={cardStyle(look)}>
          <Example look={look} />
          <p>Hold the thumb to see the glass.</p>
        </div>
      )}
      <div className="guides-toolbar">
        <LookPicker />
      </div>
      <div className="guides-snippet">
        <pre tabIndex={0} role="group" aria-label={`${recipe.title} in one line`}>
          <code>{line}</code>
        </pre>
        <CopyButton text={line} format="line">
          Copy line
        </CopyButton>
        <CopyButton text={agentPrompt(recipe, files, chosen)} format="agent">
          Copy for agent
        </CopyButton>
      </div>
    </>
  );
}
