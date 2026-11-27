import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (e.g. the editor's preview) run without sharing .next with yours.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
