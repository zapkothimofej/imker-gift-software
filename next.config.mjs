/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/web/journal": ["./db/supabase-root.crt"],
    "/api/beta": ["./db/supabase-root.crt"],
    "/api/beta/photos": ["./db/supabase-root.crt"],
    "/api/beta/journal": ["./db/supabase-root.crt"],
    "/api/beta/transcribe": ["./db/supabase-root.crt"],
  },
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(self)" },
        ],
      },
      {
        source: "/:file(.*\\.(?:webp|png|svg|woff2|ico))",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/app/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/app/cloud",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

import { existsSync } from "node:fs";

export default function config(phase) {
  // Both production domains serve the mobile API as well as the website.
  if (phase === "phase-production-build" && process.env.VERCEL_ENV === "production") {
    for (const path of ["app/api/beta/route.ts", "app/api/beta/journal/route.ts",
      "app/api/beta/transcribe/route.ts", "app/api/web/journal/route.ts", "db/supabase-root.crt"]) {
      if (!existsSync(path)) throw new Error("Missing production dependency: " + path);
    }
  }
  return nextConfig;
}
