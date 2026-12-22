import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ResolvingMetadata } from "next";
import Link from "next/link";
import { BrandIcon } from "@/components/brand/BrandIcon";
import { LookProvider } from "@/components/guides/LookChoice";
import { RecipeDemo } from "@/components/guides/RecipeDemo";
import { Stage } from "@/components/guides/Stage";
import { CodeExample } from "@/components/components/CodeExample";
import {
  AVOID,
  INTRODUCTION,
  LOOK_NOTES,
  LOOK_RULES,
  RECIPES,
  RULES,
} from "@/guides/content";
import type { SourceFile } from "@/guides/prompt";
import reference from "@/guides/reference.generated.json";
import { pageMetadata } from "@/lib/seo";
export async function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
) {
  return pageMetadata("/guides", await parent);
}

// The page is static, so the files are read once, during the build.
const source = async (file: string) =>
  (
    await readFile(path.join(process.cwd(), "src/recipes", file), "utf8")
  ).trim();

async function load(file: string) {
  return { name: path.basename(file), code: await source(file) };
}

function Source({ file, open }: { file: SourceFile; open?: boolean }) {
  const code = <CodeExample code={file.code} label={file.name} />;
  if (open) return code;
  return (
    <details className="guides-file">
      <summary>{file.name}</summary>
      {code}
    </details>
  );
}

function Props({ list }: { list: typeof reference.glass }) {
  return (
    <ul className="guides-props">
      {list.map((prop) => (
        <li key={prop.name}>
          <div>
            <code className="guides-prop-name">{prop.name}</code>
            <code>{prop.type}</code>
            {prop.default && (
              <span>
                Default <code>{prop.default}</code>
              </span>
            )}
            {prop.range && <span>From {prop.range}</span>}
          </div>
          <div>
            <p>{prop.effect}</p>
            <p>{prop.when}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function GuidesPage() {
  const looks = await load("looks.ts");
  const scene = await Promise.all(
    ["GlassScene.tsx", "GlassScene.module.css"].map(load),
  );
  const recipes = await Promise.all(
    RECIPES.map(async (recipe) => ({
      recipe,
      files: await Promise.all(
        [
          `examples/${recipe.example}.tsx`,
          `${recipe.component}.tsx`,
          `${recipe.component}.module.css`,
        ].map(load),
      ),
    })),
  );
  return (
    <LookProvider>
      <div className="guides-page">
        <header className="components-header">
          <div className="studio-brand">
            <Link
              href="/"
              className="landing-brand"
              aria-label="React Glaze home"
            >
              <BrandIcon />
              <span>React Glaze</span>
            </Link>
            <h1>Guides</h1>
          </div>
          <nav aria-label="React Glaze">
            <Link href="/components">Studio</Link>
            <Link href="/compare">Compare</Link>
            <a href="https://github.com/Stianlars1/react-glaze">GitHub</a>
          </nav>
        </header>
        <main>
          <section className="guides-intro">
            <h2>Make a glass control.</h2>
            <p>{INTRODUCTION}</p>
            <p>
              Using an agent? Send it to <a href="/llms.txt">llms.txt</a>. The{" "}
              <a href="/llms-full.txt">complete guide</a> has the same code and
              every prop in one text file.
            </p>
          </section>

          <Stage />

          <nav aria-label="On this page" className="guides-contents">
            {RECIPES.map((recipe) => (
              <a key={recipe.id} href={`#${recipe.id}`}>
                {recipe.title}
              </a>
            ))}
            <a href="#looks">Looks and presets</a>
            <a href="#avoid">When not to use glass</a>
            <a href="#props">All props</a>
          </nav>

          <section id="start" className="guides-section">
            <h2>Before you start</h2>
            <div className="guides-columns">
              <ul className="guides-list">
                {RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <div>
                <CodeExample code="npm install react-glaze" label="Terminal" />
                <p className="guides-hint">
                  Every recipe uses looks.ts. The photo examples also stand
                  inside GlassScene. The recipes use CSS modules, which work in
                  Next.js and Vite.
                </p>
                <Source file={looks} />
                {scene.map((file) => (
                  <Source key={file.name} file={file} />
                ))}
              </div>
            </div>
          </section>

          {recipes.map(({ recipe, files }) => (
            <section
              key={recipe.id}
              id={recipe.id}
              className="guides-section"
              aria-labelledby={`${recipe.id}-title`}
            >
              <h2 id={`${recipe.id}-title`}>{recipe.title}</h2>
              <p className="guides-summary">{recipe.summary}</p>
              <RecipeDemo
                recipe={recipe}
                files={[
                  looks,
                  ...(recipe.scene === "photo" ? scene : []),
                  ...files,
                ]}
              />
              <div className="guides-columns">
                <div>
                  <ul className="guides-list">
                    {recipe.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                  <p className="guides-avoid">
                    <strong>Do not use it</strong> {recipe.avoid}
                  </p>
                </div>
                <div>
                  {files.map((file, index) => (
                    <Source key={file.name} file={file} open={index === 0} />
                  ))}
                </div>
              </div>
            </section>
          ))}

          <section id="looks" className="guides-section">
            <h2>Looks and presets</h2>
            <p className="guides-summary">
              One object restyles every recipe. All six are in looks.ts.
            </p>
            <div className="guides-columns">
              <ul className="guides-list">
                {LOOK_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <Source file={looks} open />
            </div>
            <ul className="guides-props">
              {Object.values(LOOK_NOTES).map((look) => (
                <li key={look.title}>
                  <strong>{look.title}</strong>
                  <p>{look.use}</p>
                </li>
              ))}
            </ul>
            <h3>All presets</h3>
            <ul className="guides-props">
              {reference.presets.map((preset) => (
                <li key={preset.name}>
                  <code className="guides-prop-name">{preset.name}</code>
                  <p>{preset.use}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="avoid" className="guides-section">
            <h2>When not to use glass</h2>
            <ul className="guides-list">
              {AVOID.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section id="props" className="guides-section">
            <h2>All props</h2>
            <p className="guides-summary">
              These belong to LiquidGlass. Defaults are for the liquid preset.
              The menu, actions and group components are in the{" "}
              <a href="/llms-full.txt">complete guide</a>.
            </p>
            <Props list={reference.glass} />
            <h3>The rimLight object</h3>
            <Props list={reference.rim} />
          </section>
        </main>
        <footer className="components-footer">
          <span>React 19 / Open source / MIT</span>
          <Link href="https://github.com/Stianlars1/react-glaze">
            View the source
          </Link>
        </footer>
      </div>
    </LookProvider>
  );
}
