/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/beta": ["./db/supabase-root.crt"],
    "/api/beta/journal": ["./db/supabase-root.crt"],
    "/api/beta/transcribe": ["./db/supabase-root.crt"],
  },
  reactStrictMode: true,
};

export default nextConfig;
