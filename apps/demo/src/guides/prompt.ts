import { LOOKS, type Look, type LookName } from "../recipes/looks.ts";
import { LOOK_NOTES, LOOK_RULES, RULES, type Recipe } from "./content.ts";

export interface SourceFile {
  name: string;
  code: string;
}

const list = (items: readonly string[]) =>
  items.map((item) => `- ${item}`).join("\n");

export const recipeLine = (recipe: Recipe, look: LookName) =>
  recipe.line.replace("LOOKS.daylight", `LOOKS.${look}`);

/** One look as code, without the rest of looks.ts. */
export function lookSource(name: LookName) {
  const { glass, colors }: Look = LOOKS[name];
  const lines = (values: object, quote: boolean) =>
    Object.entries(values)
      .map(
        ([key, value]) =>
          `    ${quote ? `"${key}"` : key}: ${JSON.stringify(value)},`,
      )
      .join("\n");
  return `export const ${name} = {
  glass: {
${lines(glass, false)}
  },
  colors: {
${lines(colors, true)}
  },
} as const;
`;
}

/** The look and its rules, as text to paste in a chat with an agent. */
export function lookPrompt(name: LookName) {
  return `Use this liquid glass look from React Glaze in my project.

${LOOK_NOTES[name].title}: ${LOOK_NOTES[name].use}

\`\`\`ts
${lookSource(name)}\`\`\`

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
  look: LookName,
) {
  return `Add the React Glaze ${recipe.title.toLowerCase()} below to this project, in the look "${look}".

Install react-glaze if it is missing. Put the files in one folder, with the example in a folder called examples. Keep the native elements, the focus styles and the CSS fallback. Change the text and the event handler to fit my app, and ask me if you do not know where it belongs. Then test it in a browser with a mouse and with the keyboard.

Use it like this:

${recipeLine(recipe, look)}

About this control:

${list(recipe.notes)}
- Do not use it: ${recipe.avoid}

Rules for all glass:

${list(RULES)}

${files.map(({ name, code }) => `${name}\n\n\`\`\`${name.split(".").pop()}\n${code}\n\`\`\``).join("\n\n")}

Every prop and the other controls: https://react-glaze.app/llms-full.txt
`;
}
