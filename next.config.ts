import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(self), clipboard-read=(), clipboard-write=()",
  },
];

const nextConfig: NextConfig = {
  compress: true,
  serverExternalPackages: ["firebase-admin", "jose", "jwks-rsa"],
  // pdfjs-dist is client-only — prevent server-side bundling
  transpilePackages: [],
  experimental: {
    agentUpgrade: "security",
  },

  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const denyHeaders = [
      { key: "Cache-Control", value: "no-store" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    return [
      // Block direct HTTP access to sensitive files
      { source: "/.env",          headers: denyHeaders },
      { source: "/.env.:path*",   headers: denyHeaders },
      { source: "/.gitignore",    headers: denyHeaders },
      // Reader page: override X-Frame-Options to SAMEORIGIN (fullscreen API needs it)
      {
        source: "/read/:path*",
        headers: [
          ...securityHeaders.filter((h) => h.key !== "X-Frame-Options"),
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store, private" },
        ],
      },
      { source: "/(.*)", headers: securityHeaders },
      ...(isProd ? [
        {
          source: "/_next/static/(.*)",
          headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
        },
        {
          source: "/(.*)\\.(png|jpg|jpeg|webp|avif|svg|ico|woff2)",
          headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
        },
      ] : []),
    ];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
};

export default nextConfig;
