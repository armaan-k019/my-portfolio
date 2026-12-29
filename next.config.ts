import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stamped at build time, so on Vercel it is the deploy time. The site guide
  // birds mention it now and then (src/lib/guide/quips.ts).
  env: {
    SITE_LAST_UPDATED: new Date().toISOString(),
  },
  async redirects() {
    return [
      {
        source: "/projects/urban-gpt",
        destination: "/projects/datum",
        permanent: true,
      },
      // The demos are gone; old links to them land on the website's home.
      { source: "/demos/:path*", destination: "/home", permanent: true },
      // The lab is its own deploy; /lab is kept for old links.
      {
        source: "/lab",
        destination: "https://lab.armaankazi.com",
        permanent: false,
      },
    ];
  },
  // Says that building with Turbopack is meant, since there is a webpack config too.
  turbopack: {},
  webpack: (config, { isServer }) => {
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
      };
    }
    return config;
  },
};

export default nextConfig;
