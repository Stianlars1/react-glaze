import type { Look } from "../recipes/looks.ts";
import { LOOK_RULES, RULES, type Recipe } from "./content.ts";
import { lookBody } from "./look-source.ts";

export interface SourceFile {
  name: string;
  code: string;
}
/** A ready-made look, or one made from the visitor's color. */
export interface ChosenLook {
  name: string;
  /** How the code refers to it, such as LOOKS.ember or brandTinted. */
  code: string;
  title: string;
  use: string;
  look: Look;
}

const list = (items: readonly string[]) =>
  items.map((item) => `- ${item}`).join("\n");

export const recipeLine = (recipe: Recipe, { code }: Pick<ChosenLook, "code">) =>
  recipe.line.replace("LOOKS.daylight", code);

/** One look as code, without the rest of looks.ts. */
export const lookSource = ({ name, look }: Pick<ChosenLook, "name" | "look">) =>
  `export const ${name} = ${lookBody(look)} as const;\n`;

/** The look and its rules, as text to paste in a chat with an agent. */
export function lookPrompt(chosen: ChosenLook) {
  return `Use this liquid glass look from React Glaze in my project.

${chosen.title}: ${chosen.use}

\`\`\`ts
${lookSource(chosen)}\`\`\`

The controls that take it are in https://react-glaze.app/llms-full.txt: button, icon button, link, slider, switch, navbar and panel. Read that file first, then copy the controls my project needs and pass them this object as look. For your own element, spread glass on LiquidGlass, set colors as its style, and use var(--text) and var(--fallback) in its CSS.

${list(LOOK_RULES)}

Rules for all glass:

${list(RULES)}
`;
}

/** Everything an agent needs to add one recipe, as text to paste in a chat. */
export function agentPrompt(
  recipe: Recipe,
  files: readonly SourceFile[],
  chosen: ChosenLook,
) {
  return `Add the React Glaze ${recipe.title.toLowerCase()} below to this project, in the look "${chosen.name}".

Install react-glaze if it is missing. Put the files in one folder, with the example in a folder called examples. Keep the native elements, the focus styles and the CSS fallback. Change the text and the event handler to fit my app, and ask me if you do not know where it belongs. Then test it in a browser with a mouse and with the keyboard.

Use it like this:

${recipeLine(recipe, chosen)}

About this control:

${list(recipe.notes)}
- Do not use it: ${recipe.avoid}

Rules for all glass:

${list(RULES)}

${chosen.code === chosen.name ? `The look, to put beside looks.ts and import:\n\n\`\`\`ts\n${lookSource(chosen)}\`\`\`\n\n` : ""}${files.map(({ name, code }) => `${name}\n\n\`\`\`${name.split(".").pop()}\n${code}\n\`\`\``).join("\n\n")}

Every prop and the other controls: https://react-glaze.app/llms-full.txt
`;
}
