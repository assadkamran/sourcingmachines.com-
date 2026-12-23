import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle, used for the preview deployment.
  output: "standalone",
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Resized photos kept on disk. The default is half of the free space.
  images: { maximumDiskCacheSize: 1_000_000_000 },
  experimental: {
    // Photo uploads: 10 MB per file plus form overhead.
    serverActions: { bodySizeLimit: "11mb" },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // No limit on script sources yet: that needs a per-request value, which
        // prerendered pages cannot have. See docs/SECURITY.md.
        {
          key: "Content-Security-Policy",
          value:
            "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
        },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
      ],
    },
  ],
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
