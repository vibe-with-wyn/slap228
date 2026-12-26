import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Prevent stale Turbopack dev module-factory crashes when dependencies change
    turbopackFileSystemCacheForDev: false,
  },
  async headers() {
    const immutableHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ];
    return [
      { source: "/fonts/:path*", headers: immutableHeaders },
      { source: "/stickers/:path*", headers: immutableHeaders },
      { source: "/slap228-sticker.webp", headers: immutableHeaders },
      { source: "/slap228-nav-kid.webp", headers: immutableHeaders },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
