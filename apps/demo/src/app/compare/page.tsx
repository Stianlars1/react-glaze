import type { ResolvingMetadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrandIcon } from "@/components/brand/BrandIcon";
import { Compare } from "@/components/compare/Compare";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
) {
  return pageMetadata("/compare", await parent);
}

export default function ComparePage() {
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
          <h1>Compare</h1>
        </div>
        <nav aria-label="React Glaze">
          <Link href="/components">Studio</Link>
          <Link href="/guides">Guides</Link>
          <a href="https://github.com/Stianlars1/react-glaze">GitHub</a>
        </nav>
      </header>
      <main>
        <section className="guides-intro">
          <h2>See two kinds of glass at once.</h2>
          <p>
            Choose a look or a preset for each side and change the props. Each
            side is its own page with its own GPU device, so one can run on
            WebGPU and the other on WebGL2.
          </p>
        </section>
        <Suspense
          fallback={
            <p className="compare-loading">
              The comparison starts in your browser and needs JavaScript.
            </p>
          }
        >
          <Compare />
        </Suspense>
        <section className="guides-section">
          <h2>What the numbers mean</h2>
          <ul className="guides-list">
            <li>
              Runs on is the engine that drew the glass, as the library reports
              it. It can differ from the engine you asked for.
            </li>
            <li>
              Time to onReady runs from when the glass is mounted until the
              library calls onReady. It includes loading the engine. Both sides
              start at the same time and share your computer, so use Start both
              again and look at more than one run.
            </li>
            <li>
              Last draw is the time the main thread spent on the last drawing
              the library reported a time for. It is not the time the GPU used.
              The library reports at most twice a second, and very short
              drawings are left out because browsers round their clock.
            </li>
            <li>
              Lose the GPU removes the device or the context on one side, as a
              driver reset does. The library should call onError, show the CSS
              background and then draw the glass again. The physical presets need
              the old context back, and this page returns it after 300 ms.
            </li>
          </ul>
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
