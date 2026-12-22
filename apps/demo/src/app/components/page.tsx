import type { ResolvingMetadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { BrandIcon } from "@/components/brand/BrandIcon";
import { ComponentsExplorer } from "@/components/components/ComponentsExplorer";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
) {
  return pageMetadata("/components", await parent);
}

function ComponentsExplorerFallback() {
  return (
    <div className="components-playground" aria-busy="true">
      <p className="components-example-status" role="status">
        Loading the component explorer...
      </p>
    </div>
  );
}

export default function ComponentsPage() {
  return (
    <div className="components-page">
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
          <h1>Studio</h1>
        </div>
        <nav aria-label="React Glaze">
          <Link href="/guides">Guides</Link>
          <Link href="/showcase">Showcase</Link>
          <a href="https://github.com/Stianlars1/react-glaze">GitHub</a>
          <a href="https://www.npmjs.com/package/react-glaze">npm</a>
        </nav>
      </header>
      <main>
        <Suspense fallback={<ComponentsExplorerFallback />}>
          <ComponentsExplorer />
        </Suspense>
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
