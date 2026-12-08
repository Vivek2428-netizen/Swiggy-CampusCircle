import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The cloud preview serves this dev server behind a proxied hostname.
  // Add your own preview hostname here if you deploy the demo somewhere else.
  allowedDevOrigins: [
    "yyh9fu88ic-3000.agent37.app",
    "8fh2s6guqq-3000.agent37.app",
    "localhost",
    "127.0.0.1",
  ],
  // Native-ish server packages must not be bundled by the Next compiler.
  serverExternalPackages: ["nodemailer", "pg"],
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
