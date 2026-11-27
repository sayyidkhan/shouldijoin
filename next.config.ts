import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_BASE_PATH: process.env.APP_BASE_PATH || '' },
  basePath: process.env.APP_BASE_PATH || undefined,
};

export default nextConfig;
