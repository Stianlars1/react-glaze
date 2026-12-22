import type { Look } from "../recipes/looks.ts";

/** A look as the text of an object literal. */
export function lookBody({ glass, colors }: Look, indent = "") {
  const lines = (values: object) =>
    Object.entries(values)
      .map(([key, value]) => {
        const name = /^\w+$/.test(key) ? key : `"${key}"`;
        return `${indent}    ${name}: ${JSON.stringify(value)},`;
      })
      .join("\n");
  return `{
${indent}  glass: {
${lines(glass)}
${indent}  },
${indent}  colors: {
${lines(colors)}
${indent}  },
${indent}}`;
}
