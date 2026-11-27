import type { NextConfig } from "next";

/**
 * GitHub Pages (demo with the mock API): `STATIC_EXPORT=1 BASE_PATH=/crm-inmobiliario pnpm build`
 * writes a static site to `out/`. Without those variables it is the normal app (Amplify).
 */
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.BASE_PATH ?? "";

const nextConfig: NextConfig = {
  // Lets a second dev server (e.g. the editor's preview) run without sharing .next with yours.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  ...(staticExport ? { output: "export" as const, trailingSlash: true, basePath: basePath || undefined } : {}),
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_STATIC_EXPORT: staticExport ? "1" : "",
  },
};

export default nextConfig;
