import type { NextConfig } from "next";

// Static export so we can host on GitHub Pages (no server / no Vercel CPU).
// All data lives in browser localStorage.
const nextConfig: NextConfig = {
  output: "export",
  // Repo path becomes the base path on GH Pages (https://skywayoo.github.io/tax_calc/)
  basePath: process.env.GITHUB_PAGES ? "/tax_calc" : undefined,
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
