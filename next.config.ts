import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The control tower reads agents/*/system-prompt.md and io-schema.json at request time.
  outputFileTracingIncludes: {
    "/admin/**": ["./agents/**/*"],
  },
  async headers() {
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    // Pages that show a customer's data, or whose URL is itself the key to it:
    // never send the URL onward, never index, never keep a shared copy.
    const personal = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/:path*", headers: base },
      { source: "/r/:path*", headers: personal },
      { source: "/pay/:path*", headers: personal },
      { source: "/admin/:path*", headers: personal },
      { source: "/admin", headers: personal },
      { source: "/api/:path*", headers: personal },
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
