import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const workspaceRoot = fileURLToPath(new URL("../..", import.meta.url));

const nextConfig: NextConfig = {
  turbopack: { root: workspaceRoot },
  outputFileTracingRoot: workspaceRoot,
  async redirects() {
    return [{ source: "/showcase", destination: "/guides", permanent: true }];
  },
  async headers() {
    return [
      // A shared setup is in the address (?config=...). Requests may name the site, never the address.
      {
        source: "/(.*)",
        headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
      },
      ...["/research.html", "/quality.html"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }],
      })),
    ];
  },
};

export default nextConfig;
