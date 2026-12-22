import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ResolvingMetadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BrandIcon } from "@/components/brand/BrandIcon";
import { CodeExample } from "@/components/components/CodeExample";
import {
  AVOID,
  INTRODUCTION,
  LOOKS,
  RECIPES,
  RULES,
} from "@/guides/content";
import reference from "@/guides/reference.generated.json";
import { pageMetadata } from "@/lib/seo";
import { GlassScene } from "@/recipes/GlassScene";
import { ButtonExample } from "@/recipes/examples/ButtonExample";
import { LinkExample } from "@/recipes/examples/LinkExample";
import { NavbarExample } from "@/recipes/examples/NavbarExample";
import { PanelExample } from "@/recipes/examples/PanelExample";
import { SliderExample } from "@/recipes/examples/SliderExample";
import { SwitchExample } from "@/recipes/examples/SwitchExample";

const examples: Record<string, { example: React.ReactNode; photo?: string }> = {
  button: { example: <ButtonExample />, photo: "/images/funningur.jpg" },
  link: { example: <LinkExample />, photo: "/art/soft.png" },
  slider: { example: <SliderExample /> },
  switch: { example: <SwitchExample /> },
  navbar: { example: <NavbarExample />, photo: "/images/gasadalur.jpg" },
  panel: { example: <PanelExample />, photo: "/images/funningur.jpg" },
};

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

async function Source({ file, open }: { file: string; open?: boolean }) {
  const name = path.basename(file);
  const code = <CodeExample code={await source(file)} label={name} />;
  if (open) return code;
  return (
    <details className="guides-file">
      <summary>{name}</summary>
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

export default function GuidesPage() {
  return (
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
          <Link href="/showcase">Showcase</Link>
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
        </section>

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
                The photo examples stand inside this scene. The recipes use CSS
                modules, which work in Next.js and Vite.
              </p>
              <Source file="GlassScene.tsx" />
              <Source file="GlassScene.module.css" />
            </div>
          </div>
        </section>

        {RECIPES.map((recipe) => {
          const { example, photo } = examples[recipe.id];
          return (
            <section
              key={recipe.id}
              id={recipe.id}
              className="guides-section"
              aria-labelledby={`${recipe.id}-title`}
            >
              <h2 id={`${recipe.id}-title`}>{recipe.title}</h2>
              <p className="guides-summary">{recipe.summary}</p>
              {photo ? (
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
                  {example}
                </GlassScene>
              ) : (
                <div className="guides-surface">
                  {example}
                  <p>Hold the thumb to see the glass.</p>
                </div>
              )}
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
                  <Source file={`examples/${recipe.example}.tsx`} open />
                  <Source file={`${recipe.component}.tsx`} />
                  <Source file={`${recipe.component}.module.css`} />
                </div>
              </div>
            </section>
          );
        })}

        <section id="looks" className="guides-section">
          <h2>Looks and presets</h2>
          <p className="guides-summary">
            Three looks cover most interfaces. Start with one of them.
          </p>
          <ul className="guides-props">
            {LOOKS.map((look) => (
              <li key={look.name}>
                <div>
                  <strong>{look.name}</strong>
                  <code>{look.props}</code>
                  <span>Text: {look.text}</span>
                </div>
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
            These belong to LiquidGlass. Defaults are for the liquid preset. The
            menu, actions and group components are in the{" "}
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
  );
}
