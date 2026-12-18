import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@juriscope/legal-engine"],
  // Browsers still probe /favicon.ico; serve the app icon instead of a 404.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon.svg" }];
  },
};

export default nextConfig;
