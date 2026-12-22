// Writes the generated guide files. Types, defaults and ranges come from
// packages/react, words from apps/demo/src/guides and code from
// apps/demo/src/recipes. Build react-glaze first.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  PRESETS,
  RIM_LIGHT_DEFAULTS,
  normalizeGlassSettings,
  normalizeRimLight,
} from "../packages/react/dist/index.js";
import {
  AVOID,
  LOOK_NOTES,
  LOOK_RULES,
  PRESET_NOTES,
  RECIPES,
  RULES,
} from "../apps/demo/src/guides/content.ts";
import * as notes from "../apps/demo/src/guides/props.ts";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const source = (path) =>
  ts.createSourceFile(
    path,
    read(`packages/react/src/${path}`),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

const declarations = new Map();
for (const path of ["types.ts", "morph-types.ts"])
  for (const node of source(path).statements)
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node))
      declarations.set(node.name.text, node);

function members(type) {
  const node = declarations.get(type);
  let list;
  if (ts.isInterfaceDeclaration(node)) list = node.members;
  else {
    list = [];
    const visit = (child) => {
      if (ts.isTypeLiteralNode(child)) list.push(...child.members);
      else if (!ts.isTypeReferenceNode(child)) ts.forEachChild(child, visit);
    };
    visit(node.type);
  }
  return list
    .filter(ts.isPropertySignature)
    .map((member) => ({
      name: member.name.getText(),
      type: typeText(member.type),
      comment: ts
        .getJSDocCommentsAndTags(member)
        .map((doc) => doc.getText())
        .join(" "),
    }));
}
/** The text of a union we declared ourselves, such as GlassShape. */
function unionText(name) {
  const type = declarations.get(name)?.type;
  if (!type || !ts.isUnionTypeNode(type)) return undefined;
  return type.types.some(ts.isTypeLiteralNode)
    ? undefined
    : type.types.map((part) => part.getText()).join(" | ");
}
/** A type as written, with our own unions spelled out. */
function typeText(node) {
  const text = node.getText().replace(/\s+/g, " ");
  if (text === 'CSSProperties["width"]' || text === 'CSSProperties["height"]')
    return "number | string";
  return unionText(text) ?? text;
}
/** Defaults written in the parameters of a component. */
function parameterDefaults(path) {
  const found = {};
  const visit = (node) => {
    if (ts.isBindingElement(node) && node.initializer) {
      const name = (node.propertyName ?? node.name).getText();
      found[name] ??= node.initializer.getText();
    }
    ts.forEachChild(node, visit);
  };
  visit(source(path));
  return found;
}

const show = (value) => (value === undefined ? "" : JSON.stringify(value));
function numericRange(normalize, name) {
  const [low, high] = [-1e9, 1e9].map((value) => normalize(name, value));
  return low < high ? `${low} to ${high}` : "";
}
function rows(name, declared, words, describe) {
  const types = new Map(declared.map((member) => [member.name, member]));
  const missing = [...types.keys()].filter((key) => !(key in words));
  const stale = Object.keys(words).filter((key) => !types.has(key));
  if (missing.length || stale.length)
    throw new Error(
      `${name} in src/guides/props.ts does not match the package. Missing: ${missing.join(", ") || "none"}. Unknown: ${stale.join(", ") || "none"}.`,
    );
  return Object.entries(words).map(([key, note]) => ({
    name: key,
    type: types.get(key).type,
    ...describe(key, types.get(key)),
    ...note,
  }));
}

function reference() {
  const base = normalizeGlassSettings({});
  const wrapper = [
    ...["GlassMaterial", "GlassSettings", "GlassOptions"].flatMap(members),
    { name: "as", type: unionText("GlassTag"), comment: "" },
  ];
  const glass = rows("LIQUID_GLASS", wrapper, notes.LIQUID_GLASS, (key) => ({
    default:
      key === "as"
        ? show("div")
        : key === "preset"
          ? show("liquid")
          : key === "rimLight"
            ? "false"
            : show(base[key]),
    range:
      typeof base[key] === "number"
        ? numericRange(
            (name, value) =>
              normalizeGlassSettings({ shape: "rounded", [name]: value })[name],
            key,
          )
        : "",
  }));
  const rim = rows(
    "RIM_LIGHT",
    members("RimLightSettings"),
    notes.RIM_LIGHT,
    (key) => ({
      default: show(RIM_LIGHT_DEFAULTS[key]),
      range:
        typeof RIM_LIGHT_DEFAULTS[key] === "number"
          ? numericRange((name, value) => normalizeRimLight({ [name]: value })[name], key)
          : "",
    }),
  );
  const groupDefaults = parameterDefaults("LiquidGlassGroup.tsx");
  const menuDefaults = parameterDefaults("morph/menu/Menu.tsx");
  const menuSource = read("packages/react/src/morph/menu/Menu.tsx");
  const size = (name) => {
    const match = menuSource.match(
      new RegExp(`${name} = boundedSize\\(\\w+, (?:mode === "panel" \\? \\d+ : )?(\\d+)\\)`),
    );
    if (!match) throw new Error(`No default found for ${name} in Menu.tsx.`);
    return match[1];
  };
  // Morph ranges are only written in the comments of the types.
  const morph = (defaults) => (key, member) => ({
    default:
      key === "triggerSize" || key === "actionSize"
        ? size(key)
        : (defaults[key] ?? ""),
    range:
      member.type === "number"
        ? (member.comment
            .match(/(-?\d+)(?:-| to )(\d+)/)
            ?.slice(1)
            .join(" to ") ?? "")
        : "",
  });
  const own = (type) => members(type).filter(({ name }) => name !== "ref");
  return {
    glass,
    rim,
    group: rows("GROUP_OPTIONS", own("GlassGroupOptions"), notes.GROUP_OPTIONS, morph(groupDefaults)),
    menu: rows("MENU_PROPS", own("GlassMenuBaseProps").concat(members("LiquidGlassMenuProps")), notes.MENU_PROPS, morph(menuDefaults)),
    actions: rows(
      "ACTIONS_PROPS",
      members("LiquidGlassActionsProps").filter(({ name }) => name !== "direction"),
      notes.ACTIONS_PROPS,
      morph(menuDefaults),
    ),
    groupComponent: rows("GROUP_PROPS", own("LiquidGlassGroupProps").filter(({ name }) => name !== "children"), notes.GROUP_PROPS, morph(groupDefaults)),
    surface: rows("SURFACE_PROPS", own("LiquidGlassSurfaceProps").filter(({ name }) => name !== "children").map((member) => member.name === "as" ? { ...member, type: unionText("GlassTag") } : member), notes.SURFACE_PROPS, morph(parameterDefaults("LiquidGlassSurface.tsx"))),
    presets: Object.entries(PRESETS).map(([name, settings]) => ({
      name,
      changes: Object.fromEntries(
        Object.entries(settings).filter(([key, value]) => value !== base[key]),
      ),
      use: PRESET_NOTES[name],
    })),
  };
}

const cell = (text) => text.replaceAll("|", "\\|");
const code = (text) => (text ? `\`${cell(text)}\`` : "");
const table = (list) =>
  [
    "| Prop | Type | Default | Range | Effect | When to change it |",
    "| --- | --- | --- | --- | --- | --- |",
    ...list.map(
      (row) =>
        `| ${code(row.name)} | ${code(row.type)} | ${code(row.default)} | ${row.range} | ${cell(row.effect)} | ${cell(row.when)} |`,
    ),
  ].join("\n");
const bullets = (list) => list.map((item) => `- ${item}`).join("\n");
const fence = (path) => {
  const name = path.replace("apps/demo/", "");
  return `${name}\n\n\`\`\`${path.split(".").pop()}\n${read(path).trim()}\n\`\`\``;
};
const recipeFiles = (recipe) => [
  `apps/demo/src/recipes/examples/${recipe.example}.tsx`,
  `apps/demo/src/recipes/${recipe.component}.tsx`,
  `apps/demo/src/recipes/${recipe.component}.module.css`,
];

function full(data, version) {
  const presets = data.presets
    .map(({ name, changes, use }) => {
      const list = Object.entries(changes)
        .map(([key, value]) => `${key} ${value}`)
        .join(", ");
      return `| ${code(name)} | ${use} | ${list || "none"} |`;
    })
    .join("\n");
  return `# React Glaze: complete guide

> Every prop, preset and recipe of react-glaze ${version}. Short version: https://react-glaze.app/llms.txt. The recipes run on https://react-glaze.app/guides.

This file is generated from the source code. Check the installed version first. If it is not ${version}, trust its type declarations over this file.

## Setup

Install \`react-glaze\` with the project's package manager. It needs React 19. There is no provider, no stylesheet and no Three.js to install.

The recipes use CSS modules, which work without setup in Next.js and Vite. In Next.js, a file with event handlers or hooks needs "use client". The recipes already have it where it is needed. All files are written for one folder, src/recipes, with the examples in src/recipes/examples.

## Rules

${bullets(RULES)}

## When not to use glass

${bullets(AVOID)}

## Looks

${bullets(LOOK_RULES)}

| Look | Use |
| --- | --- |
${Object.entries(LOOK_NOTES).map(([name, look]) => `| ${code(name)} | ${look.use} |`).join("\n")}

${fence("apps/demo/src/recipes/looks.ts")}

### Looks from your own brand color

Install tintful as a dev dependency. brandLooks("#7c3aed", "AA") returns light, dark, tinted, pale and clear. Run it in a build script and save the result, since the palette engine is large. It needs Node 22.20 or later. If your folder is not called recipes, change the import of looks.ts. Save this as make-looks.mjs beside brand-looks.ts and run node src/recipes/make-looks.mjs. It does not work when package.json has "type": "commonjs".

\`\`\`js
import { writeFileSync } from "node:fs";
import { brandLooks } from "./brand-looks.ts";

const looks = JSON.stringify(brandLooks("#7c3aed", "AA"), null, 2);
writeFileSync(
  "src/recipes/brand.ts",
  \`import type { Look } from "./looks";\\n\\nexport const BRAND = \${looks} satisfies Record<string, Look>;\\n\`,
);
\`\`\`

${fence("apps/demo/src/guides/brand-looks.ts")}

## Presets

| Preset | Use | Differs from liquid in |
| --- | --- | --- |
${presets}

## Recipes

### Scene

Button, link, navbar and panel need a picture behind them. This is a bounded, opaque ancestor for one or more of them. The glass finds it by itself. Change min-height, padding and border-radius in the CSS to fit your page.

${["tsx", "module.css"].map((type) => fence(`apps/demo/src/recipes/GlassScene.${type}`)).join("\n\n")}

${RECIPES.map(
  (recipe) => `### ${recipe.title}

${recipe.summary}

\`\`\`tsx
${recipe.line}
\`\`\`

${bullets(recipe.notes)}

Do not use it: ${recipe.avoid}

${
  recipe.scene === "photo"
    ? `Place it inside GlassScene, or over your own picture.`
    : `Place it on a solid card: background look.colors["--card"], text look.colors["--text"].`
}

${recipeFiles(recipe).map(fence).join("\n\n")}`,
).join("\n\n")}

## LiquidGlass props

All ordinary attributes, events and refs of the chosen element also work. Numbers outside the range are moved to the nearest limit. Other invalid values fall back to the preset. The default column is for \`preset="liquid"\`.

${table(data.glass)}

### rimLight object

${table(data.rim)}

## Morphing components

LiquidGlassMenu turns a button into a menu panel. LiquidGlassActions opens separate buttons from one trigger. LiquidGlassGroup and LiquidGlassSurface are the parts they are built from. Keyboard, focus and dismissal are included in the first two.

\`\`\`tsx
"use client";
import { LiquidGlassMenu } from "react-glaze";

export function DocumentMenu() {
  return (
    <LiquidGlassMenu
      label="Document"
      appearance="labels"
      direction="bottom"
      items={[
        { id: "save", label: "Save", onSelect: () => console.log("Save") },
        { id: "share", label: "Share", onSelect: () => console.log("Share") },
      ]}
    />
  );
}
\`\`\`

### Shared options

LiquidGlassMenu, LiquidGlassActions and LiquidGlassGroup all take these.

${table(data.group)}

### LiquidGlassMenu and LiquidGlassActions

${table(data.menu)}

### LiquidGlassActions only

${table(data.actions)}

### LiquidGlassGroup only

${table(data.groupComponent)}

### LiquidGlassSurface

${table(data.surface)}

Behavior, playback and limits: https://github.com/Stianlars1/react-glaze/blob/main/docs/components.md

## Check the result

- Look at the glass over your lightest and darkest background.
- Use only the keyboard. Focus must be visible on every control.
- Turn on reduced motion. The lift must stop.
- Set enabled: false in the glass of the look. Every control must still be readable and work.
- Test in Safari as well as Chrome. iPhone Safari is experimental.
`;
}

export function buildGuides() {
  const { version } = JSON.parse(read("packages/react/package.json"));
  const data = reference();
  return {
    "apps/demo/public/llms-full.txt": full(data, version),
    "apps/demo/src/guides/reference.generated.json": `${JSON.stringify(data, null, 2)}\n`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const [path, text] of Object.entries(buildGuides())) {
    writeFileSync(new URL(path, root), text);
    console.log(`Wrote ${path}`);
  }
