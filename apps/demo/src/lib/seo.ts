import type { Metadata, ResolvedMetadata } from "next";

export const SITE_URL = "https://react-glaze.app";
export const SITE_NAME = "React Glaze";
export const REPOSITORY_URL = "https://github.com/Stianlars1/react-glaze";
export const PACKAGE_URL = "https://www.npmjs.com/package/react-glaze";

export const PUBLIC_ROUTES = ["/", "/showcase", "/components", "/guides"] as const;
type PublicRoute = (typeof PUBLIC_ROUTES)[number];

const pages = {
  "/": {
    title: "React Glaze - Liquid glass for React",
    description:
      "Liquid glass for React 19 and Next.js. Build with a configurable wrapper, morphing menus, spring-driven actions and composable surfaces.",
  },
  "/components": {
    title: "Studio",
    description: "Try liquid glass in React. Drag a live lens, compare a reference, tune dispersion and motion, then copy the JSX.",
  },
  "/guides": {
    title: "Guides",
    description:
      "Copy a liquid glass button, link, slider, switch, navbar or panel for React. Runnable recipes with native elements, plus every prop, default and range.",
  },
  "/showcase": {
    title: "Showcase - Roam",
    description:
      "Explore React Glaze in Roam, an interactive Faroe Islands trip planner with responsive photographs, native controls, dialogs and liquid glass.",
  },
} satisfies Record<PublicRoute, { title: string; description: string }>;

export function canonicalUrl(route: PublicRoute): string {
  return route === "/" ? SITE_URL : new URL(route, SITE_URL).href;
}

export function pageMetadata(
  route: PublicRoute,
  parent?: Pick<ResolvedMetadata, "openGraph" | "twitter">,
): Metadata {
  const { title, description } = pages[route];
  const socialTitle = route === "/" ? title : `${title} | ${SITE_NAME}`;

  return {
    title: route === "/" ? { absolute: title } : title,
    description,
    alternates: { canonical: canonicalUrl(route) },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      title: socialTitle,
      description,
      url: canonicalUrl(route),
      ...(parent?.openGraph?.images ? { images: parent.openGraph.images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      ...(parent?.twitter?.images ? { images: parent.twitter.images } : {}),
    },
  };
}

export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  description: pages["/"].description,
  title: {
    default: pages["/"].title,
    template: `%s | ${SITE_NAME}`,
  },
  robots: { index: true, follow: true },
  verification: {
    google: "zbVq5PHYBf89Y-BqpKcn9MyRvkXZmdlXBKPftHBtSHo",
  },
};

export const siteStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      alternateName: "react-glaze",
      url: canonicalUrl("/"),
      description: pages["/"].description,
      inLanguage: "en",
      about: { "@id": `${SITE_URL}/#source-code` },
    },
    {
      "@type": "SoftwareSourceCode",
      "@id": `${SITE_URL}/#source-code`,
      name: SITE_NAME,
      description: pages["/"].description,
      url: canonicalUrl("/"),
      codeRepository: REPOSITORY_URL,
      image: `${SITE_URL}/brand/icon-512.png`,
      programmingLanguage: "TypeScript",
      runtimePlatform: "React 19",
      license: `${REPOSITORY_URL}/blob/main/LICENSE`,
      sameAs: [PACKAGE_URL],
      author: { "@type": "Person", name: "Stian Larsen" },
    },
  ],
};

export function serializeJsonLd(value: Record<string, unknown>): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
