import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Uploaded files can be up to 1 MB (UPLOAD_LIMITS); the form around them needs a little more.
    serverActions: { bodySizeLimit: "2mb" },
  },
  async headers() {
    return [
      {
        // Every page except the sample preview, which sets its own frame rule.
        source: "/((?!preview/sample).*)",
        headers: [
          // The dashboard may only be framed by itself (the preview frame).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Sign-in links carry a token in the URL: never send it to another site.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
