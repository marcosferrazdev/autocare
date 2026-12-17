import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep build workers bounded on the shared 2-CPU VPS. Runtime is unaffected.
  experimental: { cpus: 1 },
};

export default nextConfig;
