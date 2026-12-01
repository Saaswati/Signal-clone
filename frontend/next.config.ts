import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the floating "N" dev badge (it never appears in production builds anyway).
  devIndicators: false,
  reactStrictMode: true,
};

export default nextConfig;
