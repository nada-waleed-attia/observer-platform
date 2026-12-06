// EDIT BY NADA: The frontend resolves central integration fixtures from the repository root; the Staging rewrite remains opt-in.
import type { NextConfig } from "next";
import path from "node:path";
import { stagingRewrites } from "./src/lib/staging-connection.mjs";

const nextConfig: NextConfig = {
  // Keep the existing local 127.0.0.1 links connected to the development runtime.
  allowedDevOrigins: ["127.0.0.1"],
  // PDFKit loads bundled font resources through Node package imports at runtime.
  serverExternalPackages: ["pdfkit"],
  /* config options here */
  // EDIT BY NADA: Include the central integration folder in module resolution without changing the app directory.
  turbopack: {
    root: path.resolve(__dirname, ".."),
  },
  // EDIT BY NADA: Preserve the legacy dashboard URL without colliding with Next's root index.html build artifact.
  async rewrites() { return { beforeFiles: [{ source: "/index.html", destination: "/dashboard" }], afterFiles: stagingRewrites() }; },
};

export default nextConfig;
