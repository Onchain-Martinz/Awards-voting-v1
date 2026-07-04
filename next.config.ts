import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Candidate photos and the event banner are arbitrary external URLs (see PRD 12.4).
  // We render them with plain <img> to keep image handling simple, so no
  // next/image remotePatterns config is required for the MVP.
  reactStrictMode: true,
};

export default nextConfig;
